// Pixel Studio's own small server: it serves the built app from dist/, and makes voices with
// ElevenLabs so the key stays here and never reaches the browser. The browser only ever talks to
// this site, so filters that block outside sites (like NetFree) don't get in the way.
//
// Settings (in Railway, under the service's Variables):
//   ELEVENLABS_API_KEY   the ElevenLabs key. Without it the app works, and only typed voices are off.
//   ELEVENLABS_MODEL     the voice model (default eleven_v4, then eleven_v3 if that is refused).
//   ELEVENLABS_WORDS_MODEL, ELEVENLABS_MUSIC_MODEL, ELEVENLABS_VOICE_CHANGE_MODEL  other models, if wanted.
//   VOICE_DAILY_LETTERS  how many letters may be spoken each day, so the credits can't run out (default 20000).
import { createReadStream } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync, constants } from 'node:zlib'

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), 'dist')
const PORT = Number(process.env.PORT) || 8080
const KEY = process.env.ELEVENLABS_API_KEY?.trim() || ''
// The newest model first. If ElevenLabs refuses it, the one before it is tried.
const MODELS = process.env.ELEVENLABS_MODEL?.trim() ? [process.env.ELEVENLABS_MODEL.trim()] : ['eleven_v4', 'eleven_v3']
const DAILY_LETTERS = Number(process.env.VOICE_DAILY_LETTERS) || 20000
const MAX_LETTERS = 1000
const MUSIC_MODELS = process.env.ELEVENLABS_MUSIC_MODEL?.trim() ? [process.env.ELEVENLABS_MUSIC_MODEL.trim()] : ['music_v2', 'music_v1']
const WORDS_MODEL = process.env.ELEVENLABS_WORDS_MODEL?.trim() || 'scribe_v2'
const STS_MODEL = process.env.ELEVENLABS_VOICE_CHANGE_MODEL?.trim() || 'eleven_multilingual_sts_v2'
// A recording of a few minutes at most.
const MAX_RECORDING = 12 * 1024 * 1024
const API = process.env.ELEVENLABS_API_URL?.trim() || 'https://api.elevenlabs.io'

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.wasm': 'application/wasm',
  '.onnx': 'application/octet-stream',
  '.txt': 'text/plain; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.traineddata': 'application/octet-stream',
  '.gz': 'application/gzip',
}
const SQUEEZE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.webmanifest', '.svg', '.txt', '.wasm'])

// The same caching as public/_headers.
function cacheFor(path) {
  if (path === '/sw.js' || path === '/manifest.webmanifest' || path.endsWith('.html')) return 'no-cache'
  if (path.startsWith('/assets/') || path.startsWith('/models/')) return 'public, max-age=31536000, immutable'
  if (path.startsWith('/fonts/') || path.startsWith('/ocr/')) return 'public, max-age=2592000'
  return 'public, max-age=3600'
}

// Small text files are squeezed once and kept.
const squeezed = new Map()

async function serveFile(req, res, path) {
  const file = normalize(join(ROOT, decodeURIComponent(path)))
  if (file !== ROOT && !file.startsWith(ROOT + sep)) return send(res, 403, 'Not allowed')
  let info = await stat(file).catch(() => null)
  let served = file
  let shown = path
  if (info?.isDirectory()) {
    served = join(file, 'index.html')
    shown = '/index.html'
    info = await stat(served).catch(() => null)
  }
  if (!info?.isFile()) {
    // Addresses without a file ending open the app; a missing file is really missing.
    if (extname(path)) return send(res, 404, 'Not found')
    served = join(ROOT, 'index.html')
    shown = '/index.html'
    info = await stat(served).catch(() => null)
    if (!info) return send(res, 404, 'Not found')
  }
  const ext = extname(served).toLowerCase()
  const headers = {
    'Content-Type': TYPES[ext] ?? 'application/octet-stream',
    'Cache-Control': cacheFor(shown),
    'X-Content-Type-Options': 'nosniff',
    'Last-Modified': info.mtime.toUTCString(),
  }
  if (req.headers['if-modified-since'] && new Date(req.headers['if-modified-since']) >= new Date(info.mtime.toUTCString())) {
    res.writeHead(304, headers)
    return res.end()
  }
  if (SQUEEZE.has(ext) && info.size > 1024 && info.size < 30_000_000 && /\bbr\b/.test(req.headers['accept-encoding'] ?? '')) {
    const key = `${served}:${info.mtimeMs}`
    let body = squeezed.get(key)
    if (!body) {
      body = brotliCompressSync(await readFile(served), { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } })
      squeezed.set(key, body)
    }
    res.writeHead(200, { ...headers, 'Content-Encoding': 'br', 'Content-Length': body.length, Vary: 'Accept-Encoding' })
    return res.end(req.method === 'HEAD' ? undefined : body)
  }
  res.writeHead(200, { ...headers, 'Content-Length': info.size })
  if (req.method === 'HEAD') return res.end()
  createReadStream(served).pipe(res)
}

function send(res, status, text) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' })
  res.end(text)
}

function sendJson(res, status, value) {
  const body = JSON.stringify(value)
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(body)
}

// Each address may ask for a few voices a minute, and the whole site for so many letters a day.
const asked = new Map()
let today = ''
let lettersToday = 0

function allowed(req, letters) {
  const who = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '').split(',')[0].trim()
  const now = Date.now()
  const times = (asked.get(who) ?? []).filter((t) => now - t < 60_000)
  if (times.length >= 8) return 'busy'
  const day = new Date().toISOString().slice(0, 10)
  if (day !== today) {
    today = day
    lettersToday = 0
    asked.clear()
  }
  if (lettersToday + letters > DAILY_LETTERS) return 'used-up'
  times.push(now)
  asked.set(who, times)
  lettersToday += letters
  return null
}

async function readBody(req, limit = 20_000) {
  const parts = []
  let size = 0
  for await (const part of req) {
    size += part.length
    if (size > limit) throw new Error('too big')
    parts.push(part)
  }
  return JSON.parse(Buffer.concat(parts).toString('utf8'))
}

// Asks with each model in turn, until one isn't refused as a wrong request.
async function withModels(models, ask) {
  let r
  for (const [i, model] of models.entries()) {
    r = await ask(model)
    if (r.ok || i === models.length - 1 || ![400, 403, 404, 422].includes(r.status)) return r
    console.warn('ElevenLabs refused', model, r.status, (await r.text()).slice(0, 300))
  }
  return r
}

// How a line can be said, as the voice model is told it.
const FEELINGS = { happy: '[happy]', excited: '[excited]', softly: '[softly]', serious: '[serious]', sad: '[sad]', surprised: '[surprised]' }

// Men's voices from the ElevenLabs account, kept for an hour.
let voicesKept = null
async function voices() {
  if (voicesKept && Date.now() - voicesKept.at < 3_600_000) return voicesKept.list
  const r = await fetch(`${API}/v1/voices`, { headers: { 'xi-api-key': KEY } })
  if (!r.ok) throw new Error(`voices ${r.status}`)
  const data = await r.json()
  const list = (data.voices ?? [])
    .filter((v) => String(v.labels?.gender ?? '').toLowerCase() === 'male')
    .map((v) => ({ id: v.voice_id, name: String(v.name ?? '').split(/\s[-–]\s/)[0].slice(0, 40), age: v.labels?.age ?? '', accent: v.labels?.accent ?? '' }))
  voicesKept = { at: Date.now(), list }
  return list
}

async function speak(req, res) {
  let body
  try {
    body = await readBody(req)
  } catch {
    return sendJson(res, 400, { error: 'bad-request' })
  }
  const text = typeof body?.text === 'string' ? body.text.trim() : ''
  const voice = typeof body?.voice === 'string' ? body.voice : ''
  if (!text || text.length > MAX_LETTERS || !/^[A-Za-z0-9]{8,40}$/.test(voice)) return sendJson(res, 400, { error: 'bad-request' })
  if (body.feeling !== undefined && !Object.hasOwn(FEELINGS, body.feeling)) return sendJson(res, 400, { error: 'bad-request' })
  const list = await voices()
  if (!list.some((v) => v.id === voice)) return sendJson(res, 400, { error: 'bad-voice' })
  const stop = allowed(req, text.length)
  if (stop) return sendJson(res, 429, { error: stop })
  const r = await withModels(MODELS, (model) =>
    fetch(`${API}/v1/text-to-speech/${voice}/with-timestamps?output_format=mp3_44100_128`, {
      method: 'POST',
      headers: { 'xi-api-key': KEY, 'Content-Type': 'application/json' },
      // Only the newer models understand feelings; others would read them aloud.
      body: JSON.stringify({ text: body.feeling && /^eleven_v[3-9]/.test(model) ? `${FEELINGS[body.feeling]} ${text}` : text, model_id: model }),
    }),
  )
  if (!r.ok) {
    lettersToday -= text.length
    console.warn('ElevenLabs said', r.status, (await r.text()).slice(0, 300))
    return sendJson(res, 502, { error: 'voice-failed' })
  }
  const data = await r.json()
  const a = data.alignment ?? data.normalized_alignment ?? null
  sendJson(res, 200, {
    audio: data.audio_base64,
    letters: a ? { chars: a.characters, starts: a.character_start_times_seconds, ends: a.character_end_times_seconds } : null,
  })
}

// A recorded voice said again in another man's voice (pro: Voice changer, Speech to speech).
async function changeVoice(req, res, url) {
  const voice = url.searchParams.get('voice') ?? ''
  if (!/^[A-Za-z0-9]{8,40}$/.test(voice)) return sendJson(res, 400, { error: 'bad-request' })
  const type = String(req.headers['content-type'] ?? '')
  if (!/^(audio|video)\/[\w.+-]+/.test(type)) return sendJson(res, 400, { error: 'bad-request' })
  const parts = []
  let size = 0
  for await (const part of req) {
    size += part.length
    if (size > MAX_RECORDING) return sendJson(res, 413, { error: 'too-long' })
    parts.push(part)
  }
  if (!size) return sendJson(res, 400, { error: 'bad-request' })
  const list = await voices()
  if (!list.some((v) => v.id === voice)) return sendJson(res, 400, { error: 'bad-voice' })
  // Counted roughly by size: about a letter for every kilobyte of recording.
  const cost = Math.ceil(size / 1000)
  const stop = allowed(req, cost)
  if (stop) return sendJson(res, 429, { error: stop })
  const form = new FormData()
  form.append('audio', new Blob([Buffer.concat(parts)], { type: type.split(';')[0] }), 'voice')
  form.append('model_id', STS_MODEL)
  form.append('remove_background_noise', 'true')
  const r = await fetch(`${API}/v1/speech-to-speech/${voice}?output_format=mp3_44100_128`, { method: 'POST', headers: { 'xi-api-key': KEY }, body: form })
  if (!r.ok) {
    lettersToday -= cost
    console.warn('ElevenLabs said', r.status, (await r.text()).slice(0, 300))
    return sendJson(res, 502, { error: 'voice-failed' })
  }
  const audio = Buffer.from(await r.arrayBuffer())
  res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Content-Length': audio.length, 'Cache-Control': 'no-store' })
  res.end(audio)
}

async function readAudio(req, res) {
  const type = String(req.headers['content-type'] ?? '')
  if (!/^(audio|video)\/[\w.+-]+/.test(type)) {
    sendJson(res, 400, { error: 'bad-request' })
    return null
  }
  const parts = []
  let size = 0
  for await (const part of req) {
    size += part.length
    if (size > MAX_RECORDING) {
      sendJson(res, 413, { error: 'too-long' })
      return null
    }
    parts.push(part)
  }
  if (!size) {
    sendJson(res, 400, { error: 'bad-request' })
    return null
  }
  return { blob: new Blob([Buffer.concat(parts)], { type: type.split(';')[0] }), size }
}

async function sendAudio(res, r, cost) {
  if (!r.ok) {
    lettersToday -= cost
    console.warn('ElevenLabs said', r.status, (await r.text()).slice(0, 300))
    return sendJson(res, 502, { error: 'voice-failed' })
  }
  const audio = Buffer.from(await r.arrayBuffer())
  res.writeHead(200, { 'Content-Type': r.headers.get('content-type')?.startsWith('audio/') ? r.headers.get('content-type') : 'audio/mpeg', 'Content-Length': audio.length, 'Cache-Control': 'no-store' })
  res.end(audio)
}

// Only men's and boys' voices: anything asking for women or girls, or mixed groups of people, is
// refused, and every request says men's voices only (the owner's rule).
const PEOPLE = /\b(wom[ae]n|girls?|female|feminine|lad(y|ies)|she|her|hers|mother|mom|grandmother|sister|daughter|bride|aunt|queen|princess|soprano|alto|diva|crowds?|people|kids?|child(ren)?|bab(y|ies)|toddlers?|audience|family|mixed)\b|אישה|נשים|ילדה|ילדות|בחורה|זמרת|אמא|פרוי|מיידל|קינדער/i

async function readPrompt(req, res) {
  let body
  try {
    body = await readBody(req)
  } catch {
    sendJson(res, 400, { error: 'bad-request' })
    return null
  }
  const text = typeof body?.text === 'string' ? body.text.trim() : ''
  const seconds = Number(body?.seconds)
  if (!text || text.length > 450) {
    sendJson(res, 400, { error: 'bad-request' })
    return null
  }
  if (PEOPLE.test(text)) {
    sendJson(res, 400, { error: 'not-allowed' })
    return null
  }
  return { text, seconds: Number.isFinite(seconds) ? seconds : null }
}

// A sound effect from words, like rain on a window (pro: Sound effects, SFX).
async function soundEffect(req, res) {
  const asked = await readPrompt(req, res)
  if (!asked) return
  const seconds = asked.seconds === null ? null : Math.min(22, Math.max(0.5, asked.seconds))
  const cost = 400
  const stop = allowed(req, cost)
  if (stop) return sendJson(res, 429, { error: stop })
  const r = await fetch(`${API}/v1/sound-generation?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: `${asked.text}. If any voice is heard, only men's voices, never a woman's or girl's voice.`, ...(seconds ? { duration_seconds: seconds } : {}), prompt_influence: 0.4 }),
  })
  await sendAudio(res, r, cost)
}

// Words that ask for singing or voices in music. Without them, music is always without singing.
const SINGING = /\b(sing(s|ing)?|singers?|vocals?|voices?|choir|songs?|lyrics|chant(s|ing)?|hum(s|ming)?|acapella|a cappella|men|male|boys?)\b|שיר|ניגון|זמר|מקהלה|ווקאל/i

// Music from words: instrumental, or with men's voices only when singing is asked for (pro: AI music).
async function music(req, res) {
  const asked = await readPrompt(req, res)
  if (!asked) return
  const seconds = Math.min(180, Math.max(10, asked.seconds ?? 30))
  const cost = Math.round(seconds * 40)
  const stop = allowed(req, cost)
  if (stop) return sendJson(res, 429, { error: stop })
  const wanted = SINGING.test(asked.text)
    ? { prompt: `${asked.text}. Only male singers and men's voices, a men's choir at most; never a woman's or girl's voice.`, force_instrumental: false }
    : { prompt: `${asked.text}. Instrumental only, no singing, no voices.`, force_instrumental: true }
  const r = await withModels(MUSIC_MODELS, (model) =>
    fetch(`${API}/v1/music?output_format=mp3_44100_128`, {
      method: 'POST',
      headers: { 'xi-api-key': KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...wanted, music_length_ms: Math.round(seconds * 1000), model_id: model }),
    }),
  )
  await sendAudio(res, r, cost)
}

// The words heard in a voice, with when each is said: more exact than listening on the computer,
// above all for Hebrew and Yiddish (pro: Speech to text, Transcription).
async function words(req, res, url) {
  const language = url.searchParams.get('language') ?? ''
  if (language && !/^[a-z]{2,3}$/.test(language)) return sendJson(res, 400, { error: 'bad-request' })
  const audio = await readAudio(req, res)
  if (!audio) return
  const cost = Math.ceil(audio.size / 1000)
  const stop = allowed(req, cost)
  if (stop) return sendJson(res, 429, { error: stop })
  const form = new FormData()
  form.append('file', audio.blob, 'voice')
  form.append('model_id', WORDS_MODEL)
  form.append('timestamps_granularity', 'word')
  form.append('tag_audio_events', 'false')
  if (language) form.append('language_code', language)
  const r = await fetch(`${API}/v1/speech-to-text`, { method: 'POST', headers: { 'xi-api-key': KEY }, body: form })
  if (!r.ok) {
    lettersToday -= cost
    console.warn('ElevenLabs said', r.status, (await r.text()).slice(0, 300))
    return sendJson(res, 502, { error: 'voice-failed' })
  }
  const data = await r.json()
  const list = (data.words ?? []).filter((w) => w.type === 'word' && typeof w.text === 'string').map((w) => ({ text: w.text.trim(), start: Number(w.start) || 0, end: Number(w.end) || 0 })).filter((w) => w.text)
  sendJson(res, 200, { words: list, language: data.language_code ?? null })
}

// A recording with the noise and echo around the voice taken away (pro: Voice isolation).
async function clean(req, res) {
  const audio = await readAudio(req, res)
  if (!audio) return
  const cost = Math.ceil(audio.size / 1000)
  const stop = allowed(req, cost)
  if (stop) return sendJson(res, 429, { error: stop })
  const form = new FormData()
  form.append('audio', audio.blob, 'voice')
  const r = await fetch(`${API}/v1/audio-isolation`, { method: 'POST', headers: { 'xi-api-key': KEY }, body: form })
  await sendAudio(res, r, cost)
}

const ROUTES = {
  '/api/voices': ['GET', () => null],
  '/api/speak': ['POST', (req, res) => speak(req, res)],
  '/api/change-voice': ['POST', (req, res, url) => changeVoice(req, res, url)],
  '/api/sound-effect': ['POST', (req, res) => soundEffect(req, res)],
  '/api/music': ['POST', (req, res) => music(req, res)],
  '/api/words': ['POST', (req, res, url) => words(req, res, url)],
  '/api/clean': ['POST', (req, res) => clean(req, res)],
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', 'http://site')
    if (url.pathname.startsWith('/api/')) {
      const route = ROUTES[url.pathname]
      if (!route || route[0] !== req.method) return sendJson(res, 404, { error: 'not-found' })
      if (!KEY) return sendJson(res, 503, { error: 'no-key' })
      if (url.pathname === '/api/voices') return sendJson(res, 200, { voices: await voices() })
      return await route[1](req, res, url)
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Not allowed')
    await serveFile(req, res, url.pathname)
  } catch (error) {
    console.error(error)
    if (!res.headersSent) sendJson(res, 500, { error: 'server' })
    else res.end()
  }
})

server.listen(PORT, () => console.log(`Pixel Studio on port ${PORT}${KEY ? ', voices on' : ', voices off (no ELEVENLABS_API_KEY)'}`))
