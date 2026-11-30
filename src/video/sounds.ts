import type { EditorDocument } from '../editor/types.ts'
import { DEFAULT_CAPTIONS } from './captions.ts'
import type { CaptionSettings, Sound } from './types.ts'

// Changing a video's sounds and how its words show. Each returns a new design.

function video(doc: EditorDocument) {
  return doc.video ?? { scenes: {} }
}

export function addSound(doc: EditorDocument, sound: Sound): EditorDocument {
  const v = video(doc)
  return { ...doc, video: { ...v, sounds: [...(v.sounds ?? []), sound] } }
}

export function withSound(doc: EditorDocument, id: string, change: Partial<Sound>): EditorDocument {
  const v = video(doc)
  return { ...doc, video: { ...v, sounds: (v.sounds ?? []).map((s) => (s.id === id ? { ...s, ...change } : s)) } }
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
  const words = text.trim() ? sound.words.map((w, i) => (i === index ? { ...w, text: text.trim() } : w)) : sound.words.filter((_, i) => i !== index)
  return withSound(doc, soundId, { words })
}

export const MAX_SOUND_FILE = 500 * 1024 * 1024
