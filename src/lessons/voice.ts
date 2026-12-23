import { language, type Language } from '../i18n/i18n.ts'
import { plainWords } from './lesson.ts'
import { soundsOn } from './sounds.ts'

// The guide's recorded voice (a man's voice, always). The recordings are packed inside the app's own
// code (not loaded as sound files), so web filters that hold back sound files can't silence the
// lessons, and they work offline. Each one is fetched only when its line comes up.
//
// Every language has its own folder (voice/en, voice/he). A recording is named after the words it
// says, so changed words never play an old recording: they are simply silent until recorded again.
// A test lists the lines that still need one. Languages without a folder show the words only.
const RECORDINGS = import.meta.glob('./voice/*/*.mp3', { query: '?inline', import: 'default' }) as Record<string, () => Promise<string>>

// The name of the recording of a line: a short code made from its words.
export function recordingName(line: string): string {
  let hash = 0x811c9dc5
  for (const letter of plainWords(line)) hash = Math.imul(hash ^ letter.codePointAt(0)!, 0x01000193) >>> 0
  return hash.toString(16).padStart(8, '0')
}

export function hasRecording(line: string, lang: Language = language()): boolean {
  return `./voice/${lang}/${recordingName(line)}.mp3` in RECORDINGS
}

// A tenth of a second of silence, played the moment a lesson is started by a click, so the browser
// lets the voice play afterwards (phones and Safari only allow sound that starts from a tap).
const SILENCE = 'data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjYwLjE2LjEwMAAAAAAAAAAAAAAA//NwwAAAAAAAAAAAAEluZm8AAAAPAAAABgAAAykAWlpaWlpaWlpaWlpaWlpaWnt7e3t7e3t7e3t7e3t7e3t7nJycnJycnJycnJycnJycnL29vb29vb29vb29vb29vb293t7e3t7e3t7e3t7e3t7e3t7/////////////////////AAAAAExhdmM2MC4zMQAAAAAAAAAAAAAAACQCowAAAAAAAAMpso+sIAAAAAAAAAAAAAAAAAD/80DEAAAAA0gAAAAATEFNRTMuMTAwVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsRbAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxKMAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU='

let element: HTMLAudioElement | null = null

// One player for all lessons: once a tap has let it play, every line can use it.
export function voicePlayer(): HTMLAudioElement | null {
  if (typeof Audio === 'undefined') return null
  element ??= new Audio()
  return element
}

// Call straight from the click that starts a lesson.
export function unlockVoice() {
  const player = voicePlayer()
  if (!player) return
  player.src = SILENCE
  void player.play().catch(() => {})
}

let turn = 0

export function stopVoice() {
  turn++
  element?.pause()
}

// Says a line, if it was recorded in the language of the screen. Resolves when it has been said (or
// right away when there is nothing to hear), and stops whatever was being said before.
export async function speak(line: string): Promise<void> {
  stopVoice()
  const mine = turn
  const load = RECORDINGS[`./voice/${language()}/${recordingName(line)}.mp3`] as (() => Promise<string>) | undefined
  const audio = load && soundsOn() ? voicePlayer() : null
  if (!load || !audio) return
  try {
    const url = await load()
    if (mine !== turn) return
    audio.src = url
    const ended = new Promise<void>((resolve) => {
      for (const event of ['ended', 'pause', 'error']) audio.addEventListener(event, () => resolve(), { once: true })
    })
    await audio.play()
    await ended
  } catch {
    // The browser held the sound back, or the recording didn't load: the words are on screen.
  }
}
