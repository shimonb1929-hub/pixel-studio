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
export type VoiceProblem = 'no-key' | 'no-server' | 'offline' | 'busy' | 'used-up' | 'too-long' | 'failed'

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
  if (error === 'busy' || error === 'used-up' || error === 'too-long') throw new VoiceError(error)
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

// Words from the time each letter is said.
export function wordsFromLetters(letters: { chars: string[]; starts: number[]; ends: number[] } | null): SpokenWord[] {
  if (!letters) return []
  const words: SpokenWord[] = []
  let text = ''
  let start = 0
  let end = 0
  letters.chars.forEach((c, i) => {
    if (/\s/.test(c)) {
      if (text) words.push({ text, start, end })
      text = ''
      return
    }
    if (!text) start = letters.starts[i] ?? 0
    text += c
    end = letters.ends[i] ?? start
  })
  if (text) words.push({ text, start, end })
  return words
}

// Typed words said in a man's voice: the sound, and each word with when it is said.
export async function speakWords(text: string, voice: string): Promise<{ audio: Blob; words: SpokenWord[] }> {
  const r = await ask('/api/speak', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, voice }) })
  const data = (await r.json()) as { audio: string; letters: { chars: string[]; starts: number[]; ends: number[] } | null }
  const bytes = Uint8Array.from(atob(data.audio), (c) => c.charCodeAt(0))
  return { audio: new Blob([bytes], { type: 'audio/mpeg' }), words: wordsFromLetters(data.letters) }
}

// A recorded voice said again in another man's voice, keeping how it was said.
export async function changeVoice(recording: Blob, voice: string): Promise<Blob> {
  const r = await ask(`/api/change-voice?voice=${encodeURIComponent(voice)}`, { method: 'POST', headers: { 'Content-Type': recording.type || 'audio/webm' }, body: recording })
  return new Blob([await r.arrayBuffer()], { type: 'audio/mpeg' })
}
