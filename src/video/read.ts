import { CHANGE_KINDS, MAX_SCENE_SECONDS, MIN_SCENE_SECONDS, MOVE_KINDS } from './motion.ts'
import type { CaptionLook, CaptionPlace, CaptionSettings, ChangeKind, LayerMotion, Loop, LoopKind, Move, MoveKind, Scene, SceneChange, Side, Sound, SpokenWord } from './types.ts'

// Checking the video parts of a saved project, so a damaged file can't break the app. Each returns
// null when the value is not right.

const SIDES: Side[] = ['left', 'right', 'top', 'bottom']
const LOOPS: LoopKind[] = ['float', 'pulse', 'wiggle', 'turn', 'swing', 'blink', 'zoom']

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null
}

function seconds(value: unknown, max = MAX_SCENE_SECONDS): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max
}

function readSide(value: unknown): { side?: Side } | null {
  if (value === undefined) return {}
  return SIDES.includes(value as Side) ? { side: value as Side } : null
}

function readMove(value: unknown): Move | null | undefined {
  if (value === null || value === undefined) return null
  const v = record(value)
  if (!v || !MOVE_KINDS.includes(v.kind as MoveKind) || !seconds(v.seconds, 60)) return undefined
  const side = readSide(v.side)
  if (!side) return undefined
  return { kind: v.kind as MoveKind, seconds: v.seconds, ...side }
}

function readLoop(value: unknown): Loop | null | undefined {
  if (value === null || value === undefined) return null
  const v = record(value)
  if (!v || !LOOPS.includes(v.kind as LoopKind) || !seconds(v.seconds, 600)) return undefined
  return { kind: v.kind as LoopKind, seconds: v.seconds }
}

export function readMotion(value: unknown): LayerMotion | null {
  const v = record(value)
  if (!v || !seconds(v.start) || !(v.end === null || seconds(v.end))) return null
  const enter = readMove(v.enter)
  const exit = readMove(v.exit)
  const loop = readLoop(v.loop)
  if (enter === undefined || exit === undefined || loop === undefined) return null
  return { start: v.start, end: v.end as number | null, enter, exit, loop }
}

export function readScene(value: unknown): Scene | null {
  const v = record(value)
  if (!v || !seconds(v.seconds) || v.seconds < MIN_SCENE_SECONDS) return null
  let change: SceneChange | null = null
  if (v.change !== undefined && v.change !== null) {
    const c = record(v.change)
    if (!c || !CHANGE_KINDS.includes(c.kind as ChangeKind) || !seconds(c.seconds, 60)) return null
    const side = readSide(c.side)
    if (!side) return null
    change = { kind: c.kind as ChangeKind, seconds: c.seconds, ...side }
  }
  return { seconds: v.seconds, change }
}

// A sound as saved in a project: everything but the file itself, which comes after the pictures.
export type SavedSound = Omit<Sound, 'data'> & { bytes: number; type: string }

export const MAX_SOUNDS = 50
export const MAX_SOUND_BYTES = 500 * 1024 * 1024
const MAX_SOUND_SECONDS = 6 * 3600
const MAX_WORDS = 50_000

function readWords(value: unknown): SpokenWord[] | null {
  if (!Array.isArray(value) || value.length > MAX_WORDS) return null
  const words: SpokenWord[] = []
  for (const w of value) {
    const r = record(w)
    if (!r || typeof r.text !== 'string' || r.text.length > 200 || !seconds(r.start, MAX_SOUND_SECONDS) || !seconds(r.end, MAX_SOUND_SECONDS)) return null
    words.push({ text: r.text, start: r.start, end: Math.max(r.start, r.end) })
  }
  return words
}

export function readSound(value: unknown): SavedSound | null {
  const v = record(value)
  if (!v || typeof v.id !== 'string' || v.id.length > 100 || typeof v.name !== 'string' || (v.kind !== 'music' && v.kind !== 'voice')) return null
  if (!seconds(v.duration, MAX_SOUND_SECONDS) || !seconds(v.start, MAX_SOUND_SECONDS) || !seconds(v.from, MAX_SOUND_SECONDS)) return null
  if (!(v.length === null || seconds(v.length, MAX_SOUND_SECONDS)) || !seconds(v.volume, 2) || !seconds(v.fadeIn, 60) || !seconds(v.fadeOut, 60)) return null
  if (typeof v.bytes !== 'number' || !Number.isInteger(v.bytes) || v.bytes < 1 || v.bytes > MAX_SOUND_BYTES) return null
  if (typeof v.type !== 'string' || v.type.length > 100 || (v.type && !/^(audio|video)\/[\w.+-]+(;.*)?$/.test(v.type))) return null
  const words = v.words === undefined ? undefined : readWords(v.words)
  if (words === null) return null
  return {
    id: v.id,
    name: v.name.slice(0, 200),
    kind: v.kind,
    duration: v.duration,
    start: v.start,
    from: v.from,
    length: v.length as number | null,
    volume: v.volume,
    fadeIn: v.fadeIn,
    fadeOut: v.fadeOut,
    ...(v.quieter === true ? { quieter: true } : {}),
    ...(words ? { words } : {}),
    bytes: v.bytes,
    type: v.type,
  }
}

const CAPTION_LOOK_LIST: CaptionLook[] = ['clean', 'box', 'lights', 'pop', 'karaoke']
const CAPTION_PLACES: CaptionPlace[] = ['bottom', 'middle', 'top']
const COLOR = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i

export function readCaptions(value: unknown): CaptionSettings | null {
  const v = record(value)
  if (!v || !CAPTION_LOOK_LIST.includes(v.look as CaptionLook) || !CAPTION_PLACES.includes(v.place as CaptionPlace)) return null
  if (typeof v.size !== 'number' || !(v.size >= 0.02 && v.size <= 0.2)) return null
  if (typeof v.color !== 'string' || !COLOR.test(v.color) || typeof v.highlight !== 'string' || !COLOR.test(v.highlight)) return null
  if (typeof v.font !== 'string' || !v.font || v.font.length > 100) return null
  return { look: v.look as CaptionLook, place: v.place as CaptionPlace, size: v.size, color: v.color, highlight: v.highlight, font: v.font }
}
