import { allPages } from '../editor/pages.ts'
import type { DesignPage, EditorDocument, Layer } from '../editor/types.ts'
import type { Rect } from '../editor/geometry.ts'
import type { ChangeKind, LayerMotion, Loop, Move, MoveKind, Scene, SceneChange, Side, Travel, TravelKind, VideoSettings } from './types.ts'

// Timing of a video: how long each scene is, where each scene starts, and how each thing looks at a
// moment of its scene. Everything here is plain numbers, so it can be tested without a browser.

export const DEFAULT_SCENE_SECONDS = 4
export const MIN_SCENE_SECONDS = 0.5
export const MAX_SCENE_SECONDS = 3 * 3600
export const DEFAULT_MOVE_SECONDS = 0.6
export const DEFAULT_CHANGE_SECONDS = 0.8
export const DEFAULT_FRAME_RATE = 30

export const MOVE_KINDS: MoveKind[] = ['fade', 'rise', 'slide', 'grow', 'pop', 'shrink', 'drop', 'spin', 'wipe', 'blur', 'type', 'words']
// Only words can be typed on.
export const TEXT_MOVES: MoveKind[] = ['type', 'words']
export const CHANGE_KINDS: ChangeKind[] = ['cut', 'fade', 'glide', 'dark', 'light', 'slide', 'push', 'uncover', 'wipe', 'circle', 'zoom', 'blur', 'split', 'blinds', 'clock', 'flip', 'squares']
// Scene changes and moves that come from a side.
export const SIDED_MOVES: MoveKind[] = ['slide', 'wipe']
export const TRAVEL_KINDS: TravelKind[] = ['across', 'wave', 'arc', 'zigzag', 'loop', 'in', 'out']
export const SIDED_CHANGES: ChangeKind[] = ['slide', 'push', 'uncover', 'wipe']

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

// Soft starts and stops (pro: Easing).
export const ease = {
  out: (p: number) => 1 - (1 - p) ** 3,
  inOut: (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2),
  // Goes a little past the end and comes back.
  back: (p: number) => {
    const c = 1.9
    return 1 + (c + 1) * (p - 1) ** 3 + c * (p - 1) ** 2
  },
  bounce: (p: number) => {
    const n = 7.5625
    const d = 2.75
    if (p < 1 / d) return n * p * p
    if (p < 2 / d) return n * (p -= 1.5 / d) * p + 0.75
    if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + 0.9375
    return n * (p -= 2.625 / d) * p + 0.984375
  },
}

// ---- Scenes ----

export function sceneOf(video: VideoSettings | undefined, pageId: string): Scene {
  return video?.scenes[pageId] ?? { seconds: DEFAULT_SCENE_SECONDS, change: null }
}

export interface TimedScene {
  page: DesignPage
  index: number
  scene: Scene
  // When the scene starts and ends in the whole video, in seconds.
  start: number
  end: number
}

// Every scene of the design, in order, with when each starts.
export function timeline(doc: EditorDocument): TimedScene[] {
  let start = 0
  return allPages(doc).map((page, index) => {
    const scene = sceneOf(doc.video, page.id)
    const timed = { page, index, scene, start, end: start + scene.seconds }
    start += scene.seconds
    return timed
  })
}

export function videoLength(doc: EditorDocument): number {
  const scenes = timeline(doc)
  return scenes.length ? scenes[scenes.length - 1].end : 0
}

// The scene playing at a moment of the video, and how far into it.
export function sceneAt(scenes: TimedScene[], time: number): { scene: TimedScene; local: number } | null {
  if (!scenes.length) return null
  const t = clamp(time, 0, scenes[scenes.length - 1].end)
  const scene = scenes.find((s) => t < s.end) ?? scenes[scenes.length - 1]
  return { scene, local: t - scene.start }
}

// The scene change into a scene: its length never takes more than the scene itself.
export function changeInto(scene: TimedScene): SceneChange | null {
  const change = scene.scene.change
  if (!change || change.kind === 'cut' || scene.index === 0) return null
  return { ...change, seconds: Math.min(change.seconds, scene.scene.seconds) }
}

export function withScene(doc: EditorDocument, pageId: string, change: Partial<Scene>): EditorDocument {
  const video = doc.video ?? { scenes: {} }
  const scene = { ...sceneOf(video, pageId), ...change }
  scene.seconds = clamp(Math.round(scene.seconds * 10) / 10, MIN_SCENE_SECONDS, MAX_SCENE_SECONDS)
  return { ...doc, video: { ...video, scenes: { ...video.scenes, [pageId]: scene } } }
}

// ---- Things on a scene ----

export function motionOf(layer: Layer): LayerMotion {
  return layer.motion ?? { start: 0, end: null, enter: null, exit: null, loop: null }
}

// Something set to come in after its scene is over (as the scene was made shorter) comes in this long
// before the end, so nothing is ever lost.
const LATE_SECONDS = 1

// When a thing shows in its scene: from `start` to `end`, both inside the scene.
export function shownSpan(motion: LayerMotion, sceneSeconds: number): { start: number; end: number } {
  const start = motion.start >= sceneSeconds ? Math.max(0, sceneSeconds - LATE_SECONDS) : Math.max(0, motion.start)
  const end = clamp(motion.end ?? sceneSeconds, start, sceneSeconds)
  return { start, end }
}

// How a thing looks at one moment, compared with how it sits on the page.
export interface Look {
  // 0 hidden, 1 as it is.
  alpha: number
  dx: number
  dy: number
  scale: number
  // Radians.
  turn: number
  // Pixels of blur.
  blur: number
  // How much of it shows, 0 to 1, from `wipeFrom`.
  wipe: number
  wipeFrom: Side
  // Words: how many letters (or words) show; null shows them all.
  letters: number | null
  wordsOnly: boolean
}

export const STILL: Look = { alpha: 1, dx: 0, dy: 0, scale: 1, turn: 0, blur: 0, wipe: 1, wipeFrom: 'left', letters: null, wordsOnly: false }

// How far a slide has to travel for a thing to start just outside the page.
function slideDistance(side: Side, bounds: Rect, page: { width: number; height: number }): { dx: number; dy: number } {
  switch (side) {
    case 'left':
      return { dx: -(bounds.x + bounds.width), dy: 0 }
    case 'right':
      return { dx: page.width - bounds.x, dy: 0 }
    case 'top':
      return { dx: 0, dy: -(bounds.y + bounds.height) }
    case 'bottom':
      return { dx: 0, dy: page.height - bounds.y }
  }
}

// The look of a move `p` of the way through (0 just starting, 1 done). `count` is how many letters
// or words the text has.
export function moveLook(move: Move, p: number, bounds: Rect, page: { width: number; height: number }, count: { letters: number; words: number }): Look {
  const look: Look = { ...STILL }
  const e = ease.out(p)
  switch (move.kind) {
    case 'fade':
      look.alpha = ease.inOut(p)
      break
    case 'rise':
      look.alpha = clamp(p * 2.2, 0, 1)
      look.dy = (1 - e) * Math.max(24, Math.min(page.height * 0.06, bounds.height * 0.5))
      break
    case 'slide': {
      const d = slideDistance(move.side ?? 'left', bounds, page)
      look.dx = d.dx * (1 - e)
      look.dy = d.dy * (1 - e)
      break
    }
    case 'grow':
      look.scale = e
      look.alpha = clamp(p * 4, 0, 1)
      break
    case 'pop':
      look.scale = ease.back(p)
      look.alpha = clamp(p * 4, 0, 1)
      break
    case 'shrink':
      look.scale = 1 + 1.5 * (1 - e)
      look.alpha = ease.out(clamp(p * 1.5, 0, 1))
      break
    case 'drop':
      look.dy = -(bounds.y + bounds.height) * (1 - ease.bounce(p))
      break
    case 'spin':
      look.scale = e
      look.turn = -(1 - e) * Math.PI * 2
      look.alpha = clamp(p * 3, 0, 1)
      break
    case 'wipe':
      look.wipe = ease.inOut(p)
      look.wipeFrom = move.side ?? 'left'
      break
    case 'blur':
      look.blur = (1 - e) * 24
      look.alpha = ease.out(p)
      break
    case 'type':
      look.letters = Math.round(count.letters * p)
      break
    case 'words':
      look.letters = Math.ceil(count.words * p - 1e-9)
      look.wordsOnly = true
      break
  }
  return look
}

// Where a traveling thing is, `p` (0 to 1) of the way along its path, as a shift from its place.
// Paths across the page start and end just outside it.
export function travelOffset(travel: Travel, p: number, bounds: Rect, page: { width: number; height: number }): { x: number; y: number } {
  const across = travel.side === 'left' || travel.side === 'right'
  const sign = travel.side === 'right' || travel.side === 'bottom' ? 1 : -1
  // From just outside the page on one side to just outside it on the other, along the way it goes.
  const before = across ? (sign > 0 ? -(bounds.x + bounds.width) : page.width - bounds.x) : sign > 0 ? -(bounds.y + bounds.height) : page.height - bounds.y
  const after = across ? (sign > 0 ? page.width - bounds.x : -(bounds.x + bounds.width)) : sign > 0 ? page.height - bounds.y : -(bounds.y + bounds.height)
  const reach = across ? page.height : page.width
  let along = 0
  let side = 0
  switch (travel.kind) {
    case 'across':
      along = before + (after - before) * p
      break
    case 'wave':
      along = before + (after - before) * p
      side = Math.sin(p * Math.PI * 4) * Math.max(bounds.height, reach * 0.08)
      break
    case 'arc':
      along = before + (after - before) * p
      side = -Math.sin(p * Math.PI) * reach * 0.3
      break
    case 'zigzag': {
      along = before + (after - before) * p
      const z = (p * 5) % 1
      side = (z < 0.5 ? z * 4 - 1 : 3 - z * 4) * Math.max(bounds.height * 0.6, reach * 0.06)
      break
    }
    case 'loop': {
      // Goes forward, around a circle and on back to where it started.
      const r = Math.min(page.width, page.height) * 0.18
      const a = ease.inOut(p) * Math.PI * 2
      along = Math.sin(a) * r * sign
      side = -(1 - Math.cos(a)) * r
      return across ? { x: along, y: side } : { x: side, y: along }
    }
    case 'in':
      along = before * (1 - ease.out(p))
      break
    case 'out':
      along = after * ease.inOut(p) ** 1.2
      break
  }
  return across ? { x: along, y: side } : { x: side, y: along }
}

export function travelLook(travel: Travel, p: number, bounds: Rect, page: { width: number; height: number }): Look {
  const at = travelOffset(travel, clamp(p, 0, 1), bounds, page)
  const look: Look = { ...STILL, dx: at.x, dy: at.y }
  if (travel.face) {
    // Faces the way it goes: where it will be a moment later.
    const step = 0.01
    const a = travelOffset(travel, clamp(p - step, 0, 1), bounds, page)
    const b = travelOffset(travel, clamp(p + step, 0, 1), bounds, page)
    const dx = b.x - a.x
    const dy = b.y - a.y
    if (Math.hypot(dx, dy) > 1e-6) {
      // Things are drawn facing right; up and left are turned from there.
      look.turn = Math.atan2(dy, dx)
      if (travel.side === 'left') look.turn -= Math.PI
    }
  }
  return look
}

// A move that keeps going, at `seconds` after the thing came in.
export function loopLook(loop: Loop, seconds: number, bounds: Rect): Look {
  const look: Look = { ...STILL }
  const phase = (seconds / Math.max(0.1, loop.seconds)) * Math.PI * 2
  switch (loop.kind) {
    case 'float':
      look.dy = Math.sin(phase) * Math.max(4, bounds.height * 0.04)
      break
    case 'pulse':
      look.scale = 1 + 0.05 * (1 - Math.cos(phase)) / 2
      break
    case 'wiggle':
      look.turn = Math.sin(phase * 2) * 0.06 * Math.max(0, Math.sin(phase / 2)) ** 2
      break
    case 'turn':
      look.turn = (seconds / Math.max(0.1, loop.seconds)) * Math.PI * 2
      break
    case 'swing':
      look.turn = Math.sin(phase) * 0.12
      break
    case 'blink':
      look.alpha = 0.55 + 0.45 * (1 + Math.cos(phase)) / 2
      break
    case 'zoom':
      // A slow push in, for photos (pro: Ken Burns).
      look.scale = 1 + 0.12 * clamp(seconds / Math.max(0.1, loop.seconds), 0, 1)
      break
    case 'zoomout':
      look.scale = 1.12 - 0.12 * clamp(seconds / Math.max(0.1, loop.seconds), 0, 1)
      break
    case 'panleft':
    case 'panright': {
      // A little bigger than its place, so its edges stay out of the picture as it slides.
      look.scale = 1.12
      const p = clamp(seconds / Math.max(0.1, loop.seconds), 0, 1) - 0.5
      look.dx = bounds.width * 0.11 * (loop.kind === 'panleft' ? -p : p)
      break
    }
  }
  return look
}

function combine(a: Look, b: Look): Look {
  return {
    alpha: a.alpha * b.alpha,
    dx: a.dx + b.dx,
    dy: a.dy + b.dy,
    scale: a.scale * b.scale,
    turn: a.turn + b.turn,
    blur: a.blur + b.blur,
    wipe: Math.min(a.wipe, b.wipe),
    wipeFrom: a.wipe < 1 ? a.wipeFrom : b.wipeFrom,
    letters: a.letters ?? b.letters,
    wordsOnly: a.letters !== null ? a.wordsOnly : b.wordsOnly,
  }
}

// A slide this long or longer is slow enough for a character to walk it.
export const WALK_SECONDS = 1

// Whether a move is a character walking in or out from a side.
export function isWalk(layer: Layer, move: Move | null | undefined): boolean {
  return layer.kind === 'raster' && !!layer.character && move?.kind === 'slide' && move.side !== 'top' && move.side !== 'bottom' && move.seconds >= WALK_SECONDS
}

// People walk at an even pace: they don't rush in and then slow down as sliding things do.
const pace = (walks: boolean, p: number) => (walks ? 1 - Math.sqrt(1 - clamp(p, 0, 1)) : p)

// How a thing looks `local` seconds into its scene, or null while it isn't showing.
export function lookAt(layer: Layer, local: number, sceneSeconds: number, bounds: Rect, page: { width: number; height: number }, count = { letters: 0, words: 0 }): Look | null {
  if (!layer.motion) return STILL
  const motion = layer.motion
  const { start, end } = shownSpan(motion, sceneSeconds)
  // Something shown to the very end of the scene stays on its last frame, unless it goes out then.
  const last = end >= sceneSeconds
  if (local < start || (local >= end && !last) || end <= start) return null
  let look = STILL
  const room = end - start
  const before = motion.cut?.before ?? 0
  const after = motion.cut?.after ?? 0
  const whole = before + room + after
  if (motion.enter) {
    const over = motion.cut?.enterOver
    const seconds = Math.min(motion.enter.seconds, over ? whole : room)
    const into = local - start + (over ? before : 0)
    if (seconds > 0 && into < seconds) look = combine(look, moveLook(motion.enter, pace(isWalk(layer, motion.enter), into / seconds), bounds, page, count))
  }
  if (motion.exit) {
    const over = motion.cut?.exitOver
    const seconds = Math.min(motion.exit.seconds, over ? whole : room)
    const left = end - local + (over ? after : 0)
    if (seconds > 0 && left < seconds) look = combine(look, moveLook(motion.exit, pace(isWalk(layer, motion.exit), left / seconds), bounds, page, count))
  }
  if (motion.loop) look = combine(look, loopLook(motion.loop, before + local - start, bounds))
  if (motion.travel) look = combine(look, travelLook(motion.travel, whole > 0 ? (before + local - start) / whole : 1, bounds, page))
  return look
}

export function withMotion(layer: Layer, change: Partial<LayerMotion>): Layer {
  const motion = { ...motionOf(layer), ...change }
  // Another way of coming in or going out plays whole, on this side of a cut.
  if (motion.cut && !change.cut) {
    const { enterOver, exitOver, ...cut } = motion.cut
    motion.cut = { ...cut, ...(enterOver && !('enter' in change) ? { enterOver } : {}), ...(exitOver && !('exit' in change) ? { exitOver } : {}) }
  }
  const still = !motion.enter && !motion.exit && !motion.loop && !motion.travel && !motion.cut && motion.start <= 0 && motion.end === null
  if (still) {
    const { motion: _, ...rest } = layer
    return rest as Layer
  }
  return { ...layer, motion }
}

// Everything in a scene that moves, for knowing how long the scene needs to be.
export function busyUntil(layers: Layer[]): number {
  let until = 0
  for (const layer of layers) {
    const m = layer.motion
    if (!m) continue
    until = Math.max(until, m.end ?? 0, m.start + (m.enter?.seconds ?? 0))
  }
  return until
}

// "0:04" or "1:02:05"; tenths with `tenths`.
export function formatTime(seconds: number, tenths = false): string {
  // A hair is added, as 2.3 is kept as 2.2999….
  const s = Math.max(0, seconds) + 1e-6
  const whole = Math.floor(s)
  const m = Math.floor(whole / 60)
  const h = Math.floor(m / 60)
  const ss = String(whole % 60).padStart(2, '0')
  const rest = tenths ? `.${Math.floor((s - whole) * 10)}` : ''
  return h ? `${h}:${String(m % 60).padStart(2, '0')}:${ss}${rest}` : `${m}:${ss}${rest}`
}
