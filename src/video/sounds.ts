import type { EditorDocument } from '../editor/types.ts'
import { playedLength } from './audio.ts'
import { DEFAULT_CAPTIONS } from './captions.ts'
import { MAX_SOUNDS, MAX_WORD } from './read.ts'
import type { CaptionSettings, Sound } from './types.ts'

// Changing a video's sounds and how its words show. Each returns a new design.

function video(doc: EditorDocument) {
  return doc.video ?? { scenes: {} }
}

// The most sounds one video can hold. Projects with more couldn't be opened again (see read.ts).
export const isFull = (doc: EditorDocument) => (doc.video?.sounds?.length ?? 0) >= MAX_SOUNDS

export function addSound(doc: EditorDocument, sound: Sound): EditorDocument {
  const v = video(doc)
  if (isFull(doc)) return doc
  return { ...doc, video: { ...v, sounds: [...(v.sounds ?? []), sound] } }
}

export function withSound(doc: EditorDocument, id: string, change: Partial<Sound>): EditorDocument {
  const v = video(doc)
  return { ...doc, video: { ...v, sounds: (v.sounds ?? []).map((s) => (s.id === id ? { ...s, ...change } : s)) } }
}

// A sound moved to start at another moment. Music that repeats up to a set moment keeps its length.
export function startAt(sound: Sound, start: number): Partial<Sound> {
  const at = Math.max(0, start)
  return { start: at, ...(sound.until ? { until: sound.until + at - sound.start } : {}) }
}

export function removeSound(doc: EditorDocument, id: string): EditorDocument {
  const v = video(doc)
  const sounds = (v.sounds ?? []).filter((s) => s.id !== id)
  return { ...doc, video: { ...v, sounds } }
}

// Turns the words on the video on (with the usual look, or the look they had) or off.
export function withCaptions(doc: EditorDocument, change: Partial<CaptionSettings> | null): EditorDocument {
  const v = video(doc)
  return { ...doc, video: { ...v, captions: change === null ? null : { ...(v.captions ?? DEFAULT_CAPTIONS), ...change } } }
}

// Changes one word heard in a voice; an empty word is taken out.
export function withWord(doc: EditorDocument, soundId: string, index: number, text: string): EditorDocument {
  const sound = doc.video?.sounds?.find((s) => s.id === soundId)
  if (!sound?.words) return doc
  const said = text.trim().slice(0, MAX_WORD)
  const words = said ? sound.words.map((w, i) => (i === index ? { ...w, text: said } : w)) : sound.words.filter((_, i) => i !== index)
  return withSound(doc, soundId, { words })
}

// The shortest piece of a sound, in seconds.
export const MIN_SOUND_PART = 0.2

// Changes where in its file a sound starts or stops, in seconds. The other end stays put.
export function trimSound(sound: Sound, change: { from?: number; stop?: number }): Partial<Sound> {
  const stopNow = sound.length === null ? sound.duration : Math.min(sound.duration, sound.from + sound.length)
  const stop = change.stop === undefined ? stopNow : Math.min(sound.duration, Math.max(change.stop, sound.from + MIN_SOUND_PART))
  const from = change.from === undefined ? sound.from : Math.max(0, Math.min(change.from, stop - MIN_SOUND_PART))
  return { from, length: stop >= sound.duration - 0.01 ? null : stop - from }
}

// Cuts a sound in two, `at` seconds after it comes in (pro: Split). It sounds the same until one of
// the pieces is changed, moved or taken out.
export function cutSound(doc: EditorDocument, id: string, at: number, newId: string): EditorDocument {
  const v = video(doc)
  const sound = v.sounds?.find((s) => s.id === id)
  if (!sound || at < MIN_SOUND_PART || isFull(doc)) return doc
  const start = sound.start + at
  let first: Sound
  let second: Sound
  if (sound.again) {
    const part = playedLength(sound)
    first = { ...sound, until: start, fadeOut: 0 }
    second = { ...sound, start, skip: ((sound.skip ?? 0) + at) % part, fadeIn: 0 }
  } else {
    if (at > playedLength(sound) - MIN_SOUND_PART) return doc
    first = { ...sound, length: at, fadeOut: 0 }
    second = { ...sound, start, from: sound.from + at, length: sound.length === null ? null : sound.length - at, fadeIn: 0 }
  }
  second = { ...second, id: newId, piece: sound.piece ?? sound.id }
  return { ...doc, video: { ...v, sounds: v.sounds!.flatMap((s) => (s.id === id ? [first, second] : [s])) } }
}

export const MAX_SOUND_FILE = 500 * 1024 * 1024
