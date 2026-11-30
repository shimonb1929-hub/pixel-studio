import { CHANGE_KINDS, MAX_SCENE_SECONDS, MIN_SCENE_SECONDS, MOVE_KINDS } from './motion.ts'
import type { ChangeKind, LayerMotion, Loop, LoopKind, Move, MoveKind, Scene, SceneChange, Side } from './types.ts'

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
