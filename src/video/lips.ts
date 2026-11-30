import type { CharacterLook, CharacterMoment, MouthShape } from './character.ts'
import type { Sound } from './types.ts'

// Lip sync: the mouth shape for every moment of a voice, worked out from the sound itself in the
// browser (how loud it is, and how hissy or deep), so a character's mouth follows the voice.
// Nothing is sent anywhere.

// Mouth shapes are kept 30 times a second, one letter each.
export const LIP_RATE = 30

const LETTERS: Record<MouthShape, string> = { rest: 'r', closed: 'c', small: 's', open: 'o', wide: 'w', round: 'u', teeth: 't' }
const SHAPES: Record<string, MouthShape> = Object.fromEntries(Object.entries(LETTERS).map(([shape, letter]) => [letter, shape as MouthShape]))
export const LIP_LETTERS = /^[rcsowut]*$/

// What a talking character says and how he looks while saying it.
export interface CharacterSettings {
  look: CharacterLook
  // The voice he speaks with, by the id of a voice sound, or null to stay quiet.
  voice: string | null
}

// The mouth shapes for a voice, from its samples (one channel, `rate` a second).
export function lipTrack(samples: Float32Array, rate: number): string {
  const step = rate / LIP_RATE
  const count = Math.floor((samples.length * LIP_RATE) / rate + 1e-9)
  const loud = new Float32Array(count)
  const hiss = new Float32Array(count)
  // How bright the sound is: deep vowels like o and u are dull, ee and a are brighter.
  const bright = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    const from = Math.floor(i * step)
    const to = Math.min(samples.length, Math.floor((i + 1) * step))
    let sum = 0
    let change = 0
    let crossings = 0
    let last = samples[from] ?? 0
    for (let j = from; j < to; j++) {
      const v = samples[j]
      sum += v * v
      change += (v - last) * (v - last)
      if ((v >= 0) !== (last >= 0)) crossings++
      last = v
    }
    const n = Math.max(1, to - from)
    loud[i] = Math.sqrt(sum / n)
    bright[i] = sum > 0 ? Math.sqrt(change / sum) : 0
    // Crossings each millisecond: about 1 to 2 for vowels, many more for s, sh and f.
    hiss[i] = crossings / (n / rate) / 1000
  }
  // Loudness is measured against the voice's own loud parts, so quiet and loud recordings both work.
  const sorted = Array.from(loud).sort((a, b) => a - b)
  const top = sorted[Math.floor(sorted.length * 0.95)] || 0
  if (top < 1e-4) return 'r'.repeat(count)
  // Which vowels are dull or bright is measured against the voice's own vowels.
  const voiced = Array.from(bright).filter((_, i) => loud[i] / top > 0.45 && hiss[i] <= 5).sort((a, b) => a - b)
  const dull = voiced[Math.floor(voiced.length * 0.25)] ?? 0
  const sharp = voiced[Math.floor(voiced.length * 0.75)] ?? Infinity
  const shapes: MouthShape[] = []
  for (let i = 0; i < count; i++) {
    const level = Math.min(1, loud[i] / top)
    const before = i > 0 ? Math.min(1, loud[i - 1] / top) : 0
    // A dip between two louder moments is the mouth closing between syllables.
    const after = i + 1 < count ? Math.min(1, loud[i + 1] / top) : 0
    const dip = level < before * 0.7 && level < after * 0.7
    let shape: MouthShape
    if (level < 0.07) shape = 'rest'
    else if (level < 0.18 || dip) shape = before > 0.3 ? 'closed' : 'small'
    else if (hiss[i] > 5) shape = 'teeth'
    else if (level < 0.45) shape = 'small'
    else if (bright[i] < dull) shape = 'round'
    else if (bright[i] > sharp) shape = 'wide'
    else shape = 'open'
    shapes.push(shape)
  }
  // A shape held for only one moment flickers: it takes the shape around it instead.
  for (let i = 1; i < shapes.length - 1; i++) {
    if (shapes[i] !== shapes[i - 1] && shapes[i] !== shapes[i + 1] && shapes[i - 1] === shapes[i + 1]) shapes[i] = shapes[i - 1]
  }
  return shapes.map((s) => LETTERS[s]).join('')
}

export function lipShapeAt(lips: string, seconds: number): MouthShape {
  const i = Math.floor(seconds * LIP_RATE)
  return i >= 0 && i < lips.length ? SHAPES[lips[i]] : 'rest'
}

// How much of the time around a moment a voice is speaking, 0 to 1.
function talkingAround(lips: string, seconds: number, reach = 0.6): number {
  const from = Math.max(0, Math.floor((seconds - reach) * LIP_RATE))
  const to = Math.min(lips.length, Math.ceil((seconds + reach) * LIP_RATE))
  if (to <= from) return 0
  let talking = 0
  for (let i = from; i < to; i++) if (lips[i] !== 'r') talking++
  return talking / (to - from)
}

// A number from a word, so each character blinks at his own times.
function seedOf(text: string): number {
  let h = 7
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 10007
  return h / 10007
}

// How far the eyes are shut at `time`: a quick blink every few seconds.
export function blinkAt(time: number, seed: number): number {
  const every = 3.2 + seed * 1.6
  const at = (time + seed * every) % every
  const length = 0.16
  if (at > length) return 0
  return Math.sin((at / length) * Math.PI)
}

// What the character is doing `time` seconds into the video.
export function characterMomentAt(settings: CharacterSettings, sounds: Sound[] | undefined, time: number, id: string): CharacterMoment {
  const seed = seedOf(id)
  const blink = blinkAt(time, seed)
  const voice = settings.voice ? sounds?.find((s) => s.id === settings.voice && s.kind === 'voice') : undefined
  if (!voice?.lips) return { mouth: 'rest', blink, nod: 0, gesture: 0 }
  const into = time - voice.start
  const rest = Math.max(0, voice.duration - voice.from)
  const played = voice.length === null ? rest : Math.min(rest, voice.length)
  if (into < 0 || into > played) return { mouth: 'rest', blink, nod: 0, gesture: 0 }
  const at = into + voice.from
  const talking = talkingAround(voice.lips, at)
  return {
    mouth: lipShapeAt(voice.lips, at),
    blink,
    nod: Math.sin(time * 2.3 + seed * 6) * 0.035 * talking,
    gesture: talking,
  }
}
