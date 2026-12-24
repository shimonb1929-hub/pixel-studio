import type { EditorDocument } from '../editor/types.ts'
import { playedLength, soundEnd } from './audio.ts'
import { DEFAULT_CAPTIONS } from './captions.ts'
import { withCharacter } from './characters.ts'
import { timeline, withScene } from './motion.ts'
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

// ---- What a character says ----

// All the lines a character says, first to last: the voice he was given, its pieces, and the lines
// added after it.
export function linesOf(sounds: Sound[] | undefined, voice: string | null): Sound[] {
  if (!voice) return []
  return (sounds ?? []).filter((s) => s.kind === 'voice' && (s.id === voice || s.piece === voice)).sort((a, b) => a.start - b.start)
}

// The quiet between one line and the next, in seconds.
const BREATH = 0.35

// Makes a scene long enough to hold everything said until `until`, a moment of the whole video.
// What sounds in the scenes after it moves along with them.
function roomInScene(doc: EditorDocument, pageId: string, until: number): EditorDocument {
  const scene = timeline(doc).find((s) => s.page.id === pageId)
  if (!scene || until <= scene.end + 0.001) return doc
  const longer = withScene(doc, pageId, { seconds: Math.ceil((until - scene.start) * 10) / 10 })
  const extra = timeline(longer).find((s) => s.page.id === pageId)!.end - scene.end
  const video = longer.video!
  return {
    ...longer,
    video: {
      ...video,
      sounds: video.sounds?.map((s) => (s.start >= scene.end - 0.001 ? { ...s, start: s.start + extra, ...(typeof s.until === 'number' ? { until: s.until + extra } : {}) } : s)),
    },
  }
}

// Gives the character on the scene being worked on a new line to say. It waits its turn, after
// everything said in the scene, or takes the place of the line `instead`. The scene grows to fit.
export function withLine(doc: EditorDocument, layerId: string, sound: Sound, pageId: string, instead: string | null = null): EditorDocument {
  const layer = doc.layers.find((l) => l.id === layerId)
  const scene = timeline(doc).find((s) => s.page.id === pageId)
  if (layer?.kind !== 'raster' || !layer.character || !scene || (!instead && isFull(doc))) return doc
  // Someone else on the page saying the same voice keeps it for himself.
  const voice = layer.character.voice
  const shared = !!voice && doc.layers.some((l) => l.id !== layerId && l.kind === 'raster' && l.character?.voice === voice)
  const inScene = (s: Sound) => s.kind === 'voice' && soundEnd(s) > scene.start + 0.01 && s.start < scene.end - 0.01
  const old = instead ? linesOf(doc.video?.sounds, voice).find((s) => s.id === instead) : undefined
  let sounds = doc.video?.sounds ?? []
  let start: number
  if (old && !shared) {
    start = old.start
    // Lines after it wait until the new one is done.
    const later = Math.max(0, playedLength(sound) - playedLength(old))
    sounds = sounds.filter((s) => s !== old).map((s) => (inScene(s) && s.start >= soundEnd(old) - 0.05 ? { ...s, start: s.start + later } : s))
  } else {
    // It doesn't wait for a voice telling a story over many scenes, only for what is said here.
    const mine = new Set(linesOf(sounds, voice))
    const waits = sounds.filter((s) => inScene(s) && (mine.has(s) || soundEnd(s) <= scene.end + 0.01))
    start = Math.max(scene.start, ...waits.map((s) => soundEnd(s) + BREATH))
  }
  const group = voice && !shared ? voice : null
  const line: Sound = { ...sound, start, ...(group ? { piece: group } : {}) }
  const video = doc.video ?? { scenes: {} }
  const next: EditorDocument = {
    ...doc,
    layers: doc.layers.map((l) => (l === layer ? withCharacter(layer, { voice: group ?? sound.id }) : l)),
    video: { ...video, sounds: [...sounds, line] },
  }
  // Only what is said here makes the scene longer, not a voice that was already going on past it.
  const said = [line, ...linesOf(next.video?.sounds, group).filter((s) => s.start >= start && s.start < scene.end)]
  return roomInScene(next, pageId, Math.max(...said.map(soundEnd)) + BREATH)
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
