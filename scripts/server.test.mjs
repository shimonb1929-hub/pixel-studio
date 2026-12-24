import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

// The site's own server, talking to a stand-in for ElevenLabs that knows only the older voice model.

const asked = []
let elevenLabs
let site
let base

beforeAll(async () => {
  elevenLabs = createServer(async (req, res) => {
    const parts = []
    for await (const part of req) parts.push(part)
    const body = Buffer.concat(parts).toString('latin1')
    asked.push({ path: req.url.split('?')[0], body })
    const json = (status, value) => res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(value))
    if (req.url === '/v1/voices') {
      return json(200, { voices: [{ voice_id: 'ManVoice01', name: 'Dan - calm', labels: { gender: 'male' } }, { voice_id: 'OtherVoice', name: 'Other', labels: { gender: 'female' } }] })
    }
    if (req.url.startsWith('/v1/text-to-speech/')) {
      const { text, model_id } = JSON.parse(body)
      if (model_id === 'eleven_v4') return json(400, { detail: 'unknown model' })
      return json(200, { audio_base64: 'AAAA', alignment: { characters: [...text], character_start_times_seconds: [...text].map((_, i) => i), character_end_times_seconds: [...text].map((_, i) => i + 1) } })
    }
    if (req.url.startsWith('/v1/speech-to-text')) return json(200, { language_code: 'heb', words: [{ type: 'word', text: 'shalom', start: 0.1, end: 0.5 }, { type: 'spacing', text: ' ' }] })
    return json(404, {})
  })
  await new Promise((done) => elevenLabs.listen(0, '127.0.0.1', done))
  site = spawn(process.execPath, ['server.mjs'], {
    env: { PATH: process.env.PATH, PORT: '18431', ELEVENLABS_API_KEY: 'test', ELEVENLABS_API_URL: `http://127.0.0.1:${elevenLabs.address().port}` },
  })
  await new Promise((done, fail) => {
    site.stdout.once('data', done)
    site.once('exit', () => fail(new Error('The server stopped')))
  })
  base = 'http://127.0.0.1:18431'
})

afterAll(() => {
  site?.kill()
  elevenLabs?.close()
})

const speak = (value) => fetch(`${base}/api/speak`, { method: 'POST', body: JSON.stringify(value) })

describe('the site’s own server', () => {
  it('offers only men’s voices', async () => {
    const { voices } = await (await fetch(`${base}/api/voices`)).json()
    expect(voices.map((v) => v.name)).toEqual(['Dan'])
    expect((await speak({ text: 'Hi', voice: 'OtherVoice' })).status).toBe(400)
  })

  it('tries the older voice model when the newest is refused, and passes the feeling on', async () => {
    asked.length = 0
    const r = await speak({ text: 'Good day', voice: 'ManVoice01', feeling: 'happy' })
    expect(r.status).toBe(200)
    expect((await r.json()).letters.chars.join('')).toBe('[happy] Good day')
    expect(asked.map((a) => JSON.parse(a.body).model_id)).toEqual(['eleven_v4', 'eleven_v3'])
    expect((await speak({ text: 'Good day', voice: 'ManVoice01', feeling: 'toString' })).status).toBe(400)
  })

  it('hears words with the model in use today', async () => {
    asked.length = 0
    const r = await fetch(`${base}/api/words?language=heb`, { method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: 'sound' })
    expect(await r.json()).toEqual({ words: [{ text: 'shalom', start: 0.1, end: 0.5 }], language: 'heb' })
    expect(asked[0].body).toContain('scribe_v2')
  })
})
