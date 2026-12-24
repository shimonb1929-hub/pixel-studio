import { RESTING, type CharacterLook, type CharacterMoment, type MouthShape } from './character.ts'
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

// Letters whose mouth shape is always the same, in English and in Hebrew letters. Other letters keep
// the shape heard in the sound, which knows the vowels Hebrew leaves out.
const LETTER_SHAPES: [RegExp, MouthShape][] = [
  [/[mbpמםבפ]/i, 'closed'],
  [/[fvף]/i, 'teeth'],
  [/[ouwqוױ]/i, 'round'],
  [/[eiyיײ]/i, 'wide'],
  [/a/i, 'open'],
]
// Lips have to be seen touching for at least this many moments.
const CLOSED_FRAMES = 2

// The mouth shapes of typed words, where it is known exactly when each letter is said: the shapes
// heard in the sound, made right by the letters (pro: Forced alignment).
export function lipsWithLetters(lips: string, letters: { chars: string[]; starts: number[]; ends: number[] }): string {
  const shapes = [...lips]
  const closed: number[] = []
  letters.chars.forEach((c, i) => {
    const shape = LETTER_SHAPES.find(([which]) => which.test(c))?.[1]
    if (!shape) return
    const from = Math.max(0, Math.round(letters.starts[i] * LIP_RATE))
    if (shape === 'closed') {
      closed.push(from)
      return
    }
    const to = Math.min(shapes.length, Math.round(letters.ends[i] * LIP_RATE))
    // A quiet moment stays quiet, so a silent letter doesn't open the mouth.
    for (let f = from; f < to; f++) if (shapes[f] !== LETTERS.rest) shapes[f] = LETTERS[shape]
  })
  for (const from of closed) for (let f = from; f < Math.min(shapes.length, from + CLOSED_FRAMES); f++) shapes[f] = LETTERS.closed
  return shapes.join('')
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
// The face moving with the voice: eyebrows up when the voice goes high or loud, down for a deep,
// strong voice, and a smile when it sings along with ups and downs. Kept 10 times a second as two
// letters each, a (-1) to u (1): eyebrows, then smile.
export const FACE_RATE = 10
export const FACE_LETTERS = /^(?:[a-u]{2})*$/

const level = (v: number) => String.fromCharCode(97 + Math.round((Math.max(-1, Math.min(1, v)) + 1) * 10))
const unlevel = (c: string | undefined) => (c ? (c.charCodeAt(0) - 97) / 10 - 1 : 0)

// How high a moment of voice is, in notes a second, or 0 when it isn't a voiced sound.
function pitchOf(samples: Float32Array, from: number, length: number, rate: number): number {
  const shortest = Math.floor(rate / 400)
  const longest = Math.floor(rate / 70)
  if (from + length + longest > samples.length) return 0
  let energy = 0
  for (let i = from; i < from + length; i++) energy += samples[i] * samples[i]
  if (energy < 1e-6) return 0
  let best = 0
  let bestLag = 0
  for (let lag = shortest; lag <= longest; lag += 1) {
    let sum = 0
    for (let i = from; i < from + length; i += 2) sum += samples[i] * samples[i + lag]
    if (sum > best) {
      best = sum
      bestLag = lag
    }
  }
  // Only a clear repeat is a voiced sound.
  return bestLag && best / (energy / 2) > 0.45 ? rate / bestLag : 0
}

export function faceTrack(samples: Float32Array, rate: number): string {
  const step = rate / FACE_RATE
  const count = Math.floor((samples.length * FACE_RATE) / rate + 1e-9)
  const window = Math.floor(rate * 0.04)
  const loud: number[] = []
  const pitch: number[] = []
  for (let i = 0; i < count; i++) {
    const from = Math.floor(i * step)
    let sum = 0
    const to = Math.min(samples.length, Math.floor((i + 1) * step))
    for (let j = from; j < to; j++) sum += samples[j] * samples[j]
    loud.push(Math.sqrt(sum / Math.max(1, to - from)))
    pitch.push(pitchOf(samples, from + Math.floor((step - window) / 2), window, rate))
  }
  const sortedLoud = [...loud].sort((a, b) => a - b)
  const top = sortedLoud[Math.floor(sortedLoud.length * 0.95)] || 0
  const voiced = pitch.filter((p) => p > 0).sort((a, b) => a - b)
  const middle = voiced[Math.floor(voiced.length / 2)] || 0
  if (top < 1e-4 || !middle) return level(0).repeat(count * 2)
  let out = ''
  let brows = 0
  let smile = 0
  for (let i = 0; i < count; i++) {
    const strength = Math.min(1, loud[i] / top)
    // Pitch around this moment, against the voice's own middle.
    const near: number[] = []
    for (let j = Math.max(0, i - 5); j <= Math.min(count - 1, i + 5); j++) if (pitch[j] > 0) near.push(pitch[j] / middle)
    const height = near.length ? near.reduce((a, b) => a + b, 0) / near.length : 1
    const spread = near.length > 2 ? Math.sqrt(near.reduce((a, b) => a + (b - height) ** 2, 0) / near.length) : 0
    const speaking = strength > 0.1
    const wantBrows = speaking ? (height - 1) * 3 + (strength - 0.6) * 0.8 : 0
    const wantSmile = speaking ? spread * 5 - 0.15 : 0
    // The face eases into each look instead of jumping.
    brows += (wantBrows - brows) * 0.35
    smile += (wantSmile - smile) * 0.25
    out += level(brows) + level(smile)
  }
  return out
}

export type Mood = 'calm' | 'happy' | 'serious' | 'surprised'
export const MOODS: Mood[] = ['calm', 'happy', 'serious', 'surprised']
const MOOD_FACE: Record<Mood, { brows: number; smile: number }> = {
  calm: { brows: 0, smile: 0.3 },
  happy: { brows: 0.25, smile: 0.85 },
  serious: { brows: -0.55, smile: -0.2 },
  surprised: { brows: 0.9, smile: 0.1 },
}

// How he looks standing quietly, for his picture on the page.
export function restingMoment(look: CharacterLook): CharacterMoment {
  return { ...RESTING, ...MOOD_FACE[look.mood ?? 'calm'] }
}

function faceAt(face: string | undefined, seconds: number): { brows: number; smile: number } {
  if (!face) return { brows: 0, smile: 0 }
  const frames = face.length / 2
  const f = seconds * FACE_RATE
  const i = Math.floor(f)
  if (i < 0 || i >= frames) return { brows: 0, smile: 0 }
  const j = Math.min(frames - 1, i + 1)
  const k = f - i
  return {
    brows: unlevel(face[i * 2]) * (1 - k) + unlevel(face[j * 2]) * k,
    smile: unlevel(face[i * 2 + 1]) * (1 - k) + unlevel(face[j * 2 + 1]) * k,
  }
}

// What he does with his head while he stands there, every few seconds.
export type Habit = 'nod' | 'shake' | 'around'
export const HABITS: Habit[] = ['nod', 'shake', 'around']

// How far his head is turned (-1 to his right, 1 to his left) and lowered (0 to 1) by a habit.
export function habitAt(habit: Habit | undefined, time: number, seed: number): { turn: number; dip: number } {
  if (!habit) return { turn: 0, dip: 0 }
  const every = habit === 'around' ? 4.8 : 3.4
  const lasts = habit === 'around' ? 3.6 : 1.4
  const at = (time + seed * 0.8) % every
  if (at >= lasts) return { turn: 0, dip: 0 }
  const p = at / lasts
  // Starts and ends softly.
  const soft = Math.sin(p * Math.PI)
  if (habit === 'nod') return { turn: 0, dip: Math.sin(p * Math.PI * 2) ** 2 * soft }
  if (habit === 'shake') return { turn: Math.sin(p * Math.PI * 5) * soft, dip: 0 }
  // Looks to one side, stays a moment, then to the other.
  const side = Math.sin(p * Math.PI * 2)
  return { turn: Math.sign(side) * Math.min(1, Math.abs(side) * 1.8), dip: 0 }
}

const clampFace = (v: number) => Math.max(-1, Math.min(1, v))

export function characterMomentAt(settings: CharacterSettings, sounds: Sound[] | undefined, time: number, id: string): CharacterMoment {
  const seed = seedOf(id)
  const blink = blinkAt(time, seed)
  const mood = MOOD_FACE[settings.look.mood ?? 'calm']
  const { turn, dip } = habitAt(settings.look.habit, time, seed)
  const still: CharacterMoment = { mouth: 'rest', blink, nod: 0, gesture: 0, turn, dip, brows: mood.brows, smile: mood.smile }
  // A voice cut in pieces goes on with whichever piece is playing.
  const pieces = settings.voice ? (sounds ?? []).filter((s) => s.kind === 'voice' && (s.id === settings.voice || s.piece === settings.voice)) : []
  const voice = pieces.find((s) => time >= s.start && time <= s.start + (s.length ?? s.duration - s.from)) ?? pieces[0]
  if (!voice?.lips) return still
  const into = time - voice.start
  const rest = Math.max(0, voice.duration - voice.from)
  const played = voice.length === null ? rest : Math.min(rest, voice.length)
  if (into < 0 || into > played) return still
  const at = into + voice.from
  const talking = talkingAround(voice.lips, at)
  const face = faceAt(voice.face, at)
  return {
    mouth: lipShapeAt(voice.lips, at),
    blink,
    nod: Math.sin(time * 2.3 + seed * 6) * 0.035 * talking,
    gesture: talking,
    turn,
    dip,
    brows: clampFace(mood.brows + face.brows),
    smile: clampFace(mood.smile + face.smile),
  }
}
