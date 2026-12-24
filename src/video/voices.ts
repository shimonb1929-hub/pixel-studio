import { t } from '../i18n/i18n.ts'
import type { SpokenWord } from './types.ts'

// Men's voices from ElevenLabs, always through Pixel Studio's own site (server.mjs keeps the key),
// so nothing in the browser talks to an outside site.

export interface ManVoice {
  id: string
  name: string
  age: string
  accent: string
}

// Why a voice couldn't be made, in a word the panel turns into a plain sentence.
export type VoiceProblem = 'no-key' | 'no-server' | 'offline' | 'busy' | 'used-up' | 'too-long' | 'not-allowed' | 'failed'

export class VoiceError extends Error {
  readonly problem: VoiceProblem
  constructor(problem: VoiceProblem) {
    super(problem)
    this.problem = problem
  }
}

async function ask(path: string, init?: RequestInit): Promise<Response> {
  let r: Response
  try {
    r = await fetch(path, init)
  } catch {
    throw new VoiceError('offline')
  }
  if (r.ok) return r
  const said = await r.json().catch(() => null) as { error?: string } | null
  const error = said?.error
  if (error === 'no-key') throw new VoiceError('no-key')
  if (error === 'busy' || error === 'used-up' || error === 'too-long' || error === 'not-allowed') throw new VoiceError(error)
  // The app without its server (while building it, or a copy on another host).
  if (r.status === 404 || r.status === 405 || !said) throw new VoiceError('no-server')
  throw new VoiceError('failed')
}

let kept: Promise<ManVoice[]> | null = null

export function menVoices(): Promise<ManVoice[]> {
  kept ??= ask('/api/voices').then(async (r) => ((await r.json()) as { voices: ManVoice[] }).voices)
  kept.catch(() => (kept = null))
  return kept
}

// When each letter of typed words is said, in seconds.
export interface LetterTimes {
  chars: string[]
  starts: number[]
  ends: number[]
}

// The letters without the notes to the voice in square brackets, like [happy], which aren't said.
export function saidLetters(letters: LetterTimes): LetterTimes {
  const said: LetterTimes = { chars: [], starts: [], ends: [] }
  let note = false
  letters.chars.forEach((c, i) => {
    // A bracket that is never closed is just a bracket.
    if (c === '[' && letters.chars.indexOf(']', i) > 0) note = true
    if (!note) {
      said.chars.push(c)
      said.starts.push(letters.starts[i] ?? 0)
      said.ends.push(letters.ends[i] ?? letters.starts[i] ?? 0)
    }
    if (c === ']') note = false
  })
  return said
}

// Words from the time each letter is said.
export function wordsFromLetters(letters: LetterTimes | null): SpokenWord[] {
  if (!letters) return []
  const { chars, starts, ends } = saidLetters(letters)
  const words: SpokenWord[] = []
  let text = ''
  let start = 0
  let end = 0
  chars.forEach((c, i) => {
    if (/\s/.test(c)) {
      if (text) words.push({ text, start, end })
      text = ''
      return
    }
    if (!text) start = starts[i]
    text += c
    end = ends[i]
  })
  if (text) words.push({ text, start, end })
  return words
}

// How a line is said (pro: Emotion, Delivery).
export type Feeling = 'happy' | 'excited' | 'softly' | 'serious' | 'sad' | 'surprised'
export const FEELINGS: Feeling[] = ['happy', 'excited', 'softly', 'serious', 'sad', 'surprised']

// Typed words said in a man's voice: the sound, and each word and letter with when it is said.
export async function speakWords(text: string, voice: string, feeling: Feeling | null = null): Promise<{ audio: Blob; words: SpokenWord[]; letters: LetterTimes | null }> {
  const r = await ask('/api/speak', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, voice, ...(feeling ? { feeling } : {}) }) })
  const data = (await r.json()) as { audio: string; letters: LetterTimes | null }
  const bytes = Uint8Array.from(atob(data.audio), (c) => c.charCodeAt(0))
  return { audio: new Blob([bytes], { type: 'audio/mpeg' }), words: wordsFromLetters(data.letters), letters: data.letters && saidLetters(data.letters) }
}

// A recorded voice said again in another man's voice, keeping how it was said.
export async function changeVoice(recording: Blob, voice: string): Promise<Blob> {
  const r = await ask(`/api/change-voice?voice=${encodeURIComponent(voice)}`, { method: 'POST', headers: { 'Content-Type': recording.type || 'audio/webm' }, body: recording })
  return new Blob([await r.arrayBuffer()], { type: 'audio/mpeg' })
}

// Women's and girls' voices are never made, nor mixed groups of people: the same check as the
// site's server, so the answer comes at once.
const PEOPLE = /\b(wom[ae]n|girls?|female|feminine|lad(y|ies)|she|her|hers|mother|mom|grandmother|sister|daughter|bride|aunt|queen|princess|soprano|alto|diva|crowds?|people|kids?|child(ren)?|bab(y|ies)|toddlers?|audience|family|mixed)\b|אישה|נשים|ילדה|ילדות|בחורה|זמרת|אמא|פרוי|מיידל|קינדער/i

export function asksForPeople(text: string): boolean {
  return PEOPLE.test(text)
}

async function audioOf(r: Response): Promise<Blob> {
  return new Blob([await r.arrayBuffer()], { type: r.headers.get('content-type')?.split(';')[0] || 'audio/mpeg' })
}

// A sound effect made from words, like rain on a window.
export async function soundEffect(text: string, seconds: number | null): Promise<Blob> {
  if (asksForPeople(text)) throw new VoiceError('not-allowed')
  return audioOf(await ask('/api/sound-effect', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, seconds }) }))
}

// Music made from words: instrumental, or with men's voices only when singing is asked for.
export async function musicFrom(text: string, seconds: number): Promise<Blob> {
  if (asksForPeople(text)) throw new VoiceError('not-allowed')
  return audioOf(await ask('/api/music', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, seconds }) }))
}

// The words heard in a voice with their times, listened to by ElevenLabs through our site.
export async function exactWords(voice: Blob, language: string | null): Promise<SpokenWord[]> {
  const r = await ask(`/api/words${language ? `?language=${language}` : ''}`, { method: 'POST', headers: { 'Content-Type': voice.type || 'audio/webm' }, body: voice })
  return ((await r.json()) as { words: SpokenWord[] }).words
}

// The voice with noise and echo around it taken away.
export async function cleanVoice(voice: Blob): Promise<Blob> {
  return audioOf(await ask('/api/clean', { method: 'POST', headers: { 'Content-Type': voice.type || 'audio/webm' }, body: voice }))
}

// The problem in a plain sentence.
export function voiceProblemText(error: unknown): string {
  const problem = error instanceof VoiceError ? error.problem : 'failed'
  switch (problem) {
    case 'no-key': return t('This needs the voice key on the site. Everything that works on this computer still works.')
    case 'no-server': return t('This works on the live site. Everything that works on this computer works here too.')
    case 'offline': return t('The site can’t be reached. Check the internet connection, then try again.')
    case 'busy': return t('Many were asked for just now. Wait a minute, then try again.')
    case 'used-up': return t('Today’s sounds and voices for the site are used up. Try again tomorrow.')
    case 'too-long': return t('This recording is too long. Try one of a few minutes.')
    case 'not-allowed': return t('Only men’s and boys’ voices are made here, never women’s or girls’, and no mixed groups. Try other words.')
    case 'failed': return t('It couldn’t be made. Try again in a moment.')
  }
}
