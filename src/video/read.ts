import { AGE_KINDS, ARM_POSES, BEARD_KINDS, COAT_KINDS, HAT_KINDS, type CharacterLook } from './character.ts'
import { FACE_LETTERS, FACE_RATE, HABITS, LIP_LETTERS, LIP_RATE, MOODS, type CharacterSettings, type Habit, type Mood } from './lips.ts'
import { CHANGE_KINDS, MAX_SCENE_SECONDS, MIN_SCENE_SECONDS, MOVE_KINDS, TRAVEL_KINDS } from './motion.ts'
import type { CaptionLook, CaptionPlace, CaptionSettings, ChangeKind, LayerMotion, Loop, LoopKind, Move, MoveKind, Scene, SceneChange, Side, Sound, SpokenWord, Travel, TravelKind, VideoClip } from './types.ts'

// Checking the video parts of a saved project, so a damaged file can't break the app. Each returns
// null when the value is not right.

const FILE_TYPE = /^(audio|video)\/[\w.+-]+(;.*)?$/
const SIDES: Side[] = ['left', 'right', 'top', 'bottom']
const LOOPS: LoopKind[] = ['float', 'pulse', 'wiggle', 'turn', 'swing', 'blink', 'zoom', 'zoomout', 'panleft', 'panright']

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

function readTravel(value: unknown): Travel | null | undefined {
  if (value === null || value === undefined) return null
  const v = record(value)
  if (!v || !TRAVEL_KINDS.includes(v.kind as TravelKind) || !SIDES.includes(v.side as Side)) return undefined
  return { kind: v.kind as TravelKind, side: v.side as Side, ...(v.face === true ? { face: true } : {}) }
}

export function readMotion(value: unknown): LayerMotion | null {
  const v = record(value)
  if (!v || !seconds(v.start) || !(v.end === null || seconds(v.end))) return null
  const enter = readMove(v.enter)
  const exit = readMove(v.exit)
  const loop = readLoop(v.loop)
  const travel = readTravel(v.travel)
  if (enter === undefined || exit === undefined || loop === undefined || travel === undefined) return null
  const cut = v.cut === undefined || v.cut === null ? null : record(v.cut)
  if (cut === null ? v.cut : !seconds(cut.before) || !seconds(cut.after)) return null
  return { start: v.start, end: v.end as number | null, enter, exit, loop, ...(travel ? { travel } : {}), ...(cut ? { cut: { before: cut.before as number, after: cut.after as number, ...(cut.enterOver === true ? { enterOver: true as const } : {}), ...(cut.exitOver === true ? { exitOver: true as const } : {}) } } : {}) }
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
export type SavedSound = Omit<Sound, 'data'> & { bytes: number; type: string; sameAs?: number }

export const MAX_SOUNDS = 1000
// The most letters in one heard word.
export const MAX_WORD = 200
export const MAX_SOUND_BYTES = 500 * 1024 * 1024
const MAX_SOUND_SECONDS = 100 * 3600
const MAX_WORDS = 50_000

function readWords(value: unknown): SpokenWord[] | null {
  if (!Array.isArray(value) || value.length > MAX_WORDS) return null
  const words: SpokenWord[] = []
  for (const w of value) {
    const r = record(w)
    if (!r || typeof r.text !== 'string' || r.text.length > MAX_WORD || !seconds(r.start, MAX_SOUND_SECONDS) || !seconds(r.end, MAX_SOUND_SECONDS)) return null
    words.push({ text: r.text, start: r.start, end: Math.max(r.start, r.end) })
  }
  return words
}

// What kind of file a sound or clip is, for saving. Some computers call sound files by other names
// (like application/ogg), and none is needed to play them.
export function savedType(type: string): string {
  return FILE_TYPE.test(type) && type.length <= 100 ? type : ''
}

export function readSound(value: unknown): SavedSound | null {
  const v = record(value)
  if (!v || typeof v.id !== 'string' || v.id.length > 100 || typeof v.name !== 'string' || (v.kind !== 'music' && v.kind !== 'voice')) return null
  if (!seconds(v.duration, MAX_SOUND_SECONDS) || !seconds(v.start, MAX_SOUND_SECONDS) || !seconds(v.from, MAX_SOUND_SECONDS)) return null
  if (!(v.length === null || seconds(v.length, MAX_SOUND_SECONDS)) || !seconds(v.volume, 2) || !seconds(v.fadeIn, 60) || !seconds(v.fadeOut, 60)) return null
  if (typeof v.bytes !== 'number' || !Number.isInteger(v.bytes) || v.bytes < 1 || v.bytes > MAX_SOUND_BYTES) return null
  if (typeof v.type !== 'string' || v.type.length > 100 || (v.type && !FILE_TYPE.test(v.type))) return null
  const words = v.words === undefined ? undefined : readWords(v.words)
  if (words === null) return null
  if (v.lips !== undefined && (typeof v.lips !== 'string' || v.lips.length > MAX_SOUND_SECONDS * LIP_RATE || !LIP_LETTERS.test(v.lips))) return null
  if (v.face !== undefined && (typeof v.face !== 'string' || v.face.length > MAX_SOUND_SECONDS * FACE_RATE * 2 || !FACE_LETTERS.test(v.face))) return null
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
    ...(v.again === true ? { again: true } : {}),
    ...(v.again === true && seconds(v.until, MAX_SOUND_SECONDS) ? { until: v.until as number } : {}),
    ...(v.again === true && seconds(v.skip, MAX_SOUND_SECONDS) ? { skip: v.skip as number } : {}),
    ...(typeof v.piece === 'string' && v.piece.length <= 100 ? { piece: v.piece } : {}),
    ...(words ? { words } : {}),
    ...(typeof v.lips === 'string' && v.lips ? { lips: v.lips } : {}),
    ...(typeof v.face === 'string' && v.face ? { face: v.face } : {}),
    bytes: v.bytes,
    type: v.type,
    ...(typeof v.sameAs === 'number' && Number.isInteger(v.sameAs) && v.sameAs >= 0 && v.sameAs < MAX_SOUNDS ? { sameAs: v.sameAs } : {}),
  }
}

// A video clip as saved in a project: its file comes at the end, once for every clip that shows it.
export type SavedClip = Omit<VideoClip, 'data'>
export interface SavedClipFile {
  id: string
  bytes: number
  type: string
  // The file is kept beside the project instead of inside it.
  apart?: boolean
}

export function readClip(value: unknown): SavedClip | null {
  const v = record(value)
  if (!v || typeof v.id !== 'string' || !v.id || v.id.length > 100 || typeof v.sound !== 'boolean') return null
  if (!seconds(v.duration, MAX_SOUND_SECONDS) || !seconds(v.from, MAX_SOUND_SECONDS) || !(v.length === null || seconds(v.length, MAX_SOUND_SECONDS))) return null
  if (!seconds(v.speed, 10) || v.speed < 0.1 || !seconds(v.volume, 2)) return null
  return { id: v.id, duration: v.duration, sound: v.sound, from: v.from, length: v.length as number | null, speed: v.speed, volume: v.volume, ...(v.again === true ? { again: true } : {}) }
}

export function readClipFile(value: unknown): SavedClipFile | null {
  const v = record(value)
  if (!v || typeof v.id !== 'string' || !v.id || v.id.length > 100) return null
  if (typeof v.bytes !== 'number' || !Number.isInteger(v.bytes) || v.bytes < 1 || v.bytes > 4 * 1024 ** 3) return null
  if (typeof v.type !== 'string' || v.type.length > 100 || (v.type && !FILE_TYPE.test(v.type))) return null
  return { id: v.id, bytes: v.bytes, type: v.type, ...(v.apart === true ? { apart: true } : {}) }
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

// A talking character's settings.
export function readCharacter(value: unknown): CharacterSettings | null {
  const v = record(value)
  const l = record(v?.look)
  if (!v || !l) return null
  if (!(v.voice === null || (typeof v.voice === 'string' && v.voice.length <= 100))) return null
  if (!AGE_KINDS.includes(l.age as never) || !HAT_KINDS.includes(l.hat as never) || !BEARD_KINDS.includes(l.beard as never) || !COAT_KINDS.includes(l.coat as never) || !ARM_POSES.includes(l.pose as never)) return null
  if (l.mood !== undefined && !MOODS.includes(l.mood as Mood)) return null
  if (l.habit !== undefined && !HABITS.includes(l.habit as Habit)) return null
  if (typeof l.peyos !== 'boolean' || typeof l.glasses !== 'boolean') return null
  for (const key of ['skin', 'hair', 'coatColor', 'hatColor'] as const) if (typeof l[key] !== 'string' || !COLOR.test(l[key] as string)) return null
  const look: CharacterLook = {
    age: l.age as CharacterLook['age'],
    hat: l.hat as CharacterLook['hat'],
    beard: l.beard as CharacterLook['beard'],
    peyos: l.peyos,
    glasses: l.glasses,
    coat: l.coat as CharacterLook['coat'],
    skin: l.skin as string,
    hair: l.hair as string,
    coatColor: l.coatColor as string,
    hatColor: l.hatColor as string,
    pose: l.pose as CharacterLook['pose'],
    ...(l.mood ? { mood: l.mood as Mood } : {}),
    ...(l.habit ? { habit: l.habit as Habit } : {}),
  }
  return { look, voice: v.voice as string | null }
}
