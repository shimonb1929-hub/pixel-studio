import type { TransformBox } from '../editor/transform.ts'
import type { Layer } from '../editor/types.ts'
import { motionOf, type Look } from './motion.ts'

// The Glide scene change (pro: Morph): things that are in both scenes move, grow and turn from where
// they were to where they are now, and everything else melts in or out. Copy a scene, move its things
// about, and pick Glide: that's a whole animation.

// Things that are the same in two scenes: a copy of a scene keeps the names of its things.
export function sameThings(before: Layer[], now: Layer[]): Map<Layer, Layer> {
  const pairs = new Map<Layer, Layer>()
  const left = before.filter((l) => l.visible)
  for (const layer of now) {
    // Something that only comes in later in the scene isn't there to glide to.
    if (!layer.visible || motionOf(layer).start > 0.05) continue
    const i = left.findIndex((l) => l.kind === layer.kind && l.name === layer.name)
    if (i < 0) continue
    pairs.set(layer, left[i])
    left.splice(i, 1)
  }
  return pairs
}

// Whether the two look the same apart from where they are, so one of them is enough to draw.
export function looksSame(a: Layer, b: Layer): boolean {
  if (a.kind === 'text' && b.kind === 'text') return a.text === b.text && JSON.stringify([a.style, a.spans ?? []]) === JSON.stringify([b.style, b.spans ?? []])
  if (a.kind === 'shape' && b.kind === 'shape') {
    if (JSON.stringify([a.geometry, a.outline]) !== JSON.stringify([b.geometry, b.outline])) return false
    if (a.fill.kind === 'photo' && b.fill.kind === 'photo') return a.fill.canvas === b.fill.canvas
    return JSON.stringify(a.fill) === JSON.stringify(b.fill)
  }
  if (a.kind === 'raster' && b.kind === 'raster') return a.canvas.width === b.canvas.width && a.canvas.height === b.canvas.height && a.clip?.id === b.clip?.id
  return a.kind === 'table' && b.kind === 'table' && JSON.stringify([a.cells, a.style, a.background]) === JSON.stringify([b.cells, b.style, b.background])
}

const mix = (a: number, b: number, p: number) => a + (b - a) * p

// The short way round from one turn to another.
function mixTurn(a: number, b: number, p: number): number {
  const full = Math.PI * 2
  const d = ((((b - a) % full) + full * 1.5) % full) - full / 2
  return a + d * p
}

export function mixBox(a: TransformBox, b: TransformBox, p: number): TransformBox {
  return { cx: mix(a.cx, b.cx, p), cy: mix(a.cy, b.cy, p), width: mix(a.width, b.width, p), height: mix(a.height, b.height, p), rotation: mixTurn(a.rotation, b.rotation, p) }
}

export function mixLook(a: Look, b: Look, p: number): Look {
  return { ...b, alpha: mix(a.alpha, b.alpha, p), dx: mix(a.dx, b.dx, p), dy: mix(a.dy, b.dy, p), scale: mix(a.scale, b.scale, p), turn: mixTurn(a.turn, b.turn, p), blur: mix(a.blur, b.blur, p), wipe: 1, letters: null }
}

// Draws with the thing in `from` landing on `to`.
export function moveTo(ctx: CanvasRenderingContext2D, from: TransformBox, to: TransformBox): void {
  ctx.translate(to.cx, to.cy)
  ctx.rotate(to.rotation)
  ctx.scale(to.width / (from.width || 1) || 1e-4, to.height / (from.height || 1) || 1e-4)
  ctx.rotate(-from.rotation)
  ctx.translate(-from.cx, -from.cy)
}
