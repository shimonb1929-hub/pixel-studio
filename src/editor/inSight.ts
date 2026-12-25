import { arrangeBox } from './arrange.ts'
import { hexToRgb } from './color.ts'
import { createCanvas } from './document.ts'
import { intersectRect, polygonBounds } from './geometry.ts'
import { moveLayersNextTo } from './layers.ts'
import { canFill, drawShape, hitsLayer } from './objects.ts'
import { unitsOf } from './organize.ts'
import { drawLayer } from './compose.ts'
import { paintPage } from './gradient.ts'
import { boxCorners, boxPoint } from './transform.ts'
import type { EditorDocument, Layer, Point, ShapeLayer } from './types.ts'

// Keeping things in sight: what would end up behind a photo comes in front of it, and a shape in the
// color of what's behind it is noticed.

// Points looked at across a thing, along each side.
const GRID = 7
// Something counts as hidden when this much of it is behind other things.
const HIDDEN = 0.6

function pointsOf(layer: Layer): Point[] {
  const box = arrangeBox(layer)
  if (!box) return []
  const at = (i: number) => ((i + 0.5) / GRID) * 2 - 1
  return Array.from({ length: GRID * GRID }, (_, i) => boxPoint(box, at(i % GRID), at(Math.floor(i / GRID)))).filter((p) => hitsLayer(layer, p))
}

// Whether something hides what's behind it: a photo, or a shape filled with color.
function canHide(layer: Layer): boolean {
  if (!layer.visible || layer.opacity < 0.9 || (layer.blend && layer.blend !== 'normal')) return false
  return layer.kind === 'raster' || (layer.kind === 'shape' && canFill(layer.geometry) && layer.fill.kind !== 'none')
}

// The things in front that hide most of these layers, or none when enough of them shows.
function hiders(doc: EditorDocument, ids: string[]): string[] {
  const chosen = new Set(ids)
  const found = new Set<string>()
  let all = 0
  let behind = 0
  doc.layers.forEach((layer, i) => {
    if (!chosen.has(layer.id) || !layer.visible) return
    const above = doc.layers.slice(i + 1).filter((l) => !chosen.has(l.id) && canHide(l))
    for (const point of pointsOf(layer)) {
      all++
      const over = above.filter((l) => hitsLayer(l, point))
      if (over.length === 0) continue
      behind++
      for (const l of over) found.add(l.id)
    }
  })
  return all > 0 && behind / all >= HIDDEN ? [...found] : []
}

// After things were moved to a place by a button (not by hand): whatever would now be hidden behind
// something there, and was in sight before, comes right in front of it.
export function keepInSight(before: EditorDocument, after: EditorDocument, ids: string[]): EditorDocument {
  if (after === before) return after
  let next = after
  for (const unit of unitsOf(after, ids)) {
    const over = hiders(next, unit.ids)
    if (over.length > 0 && hiders(before, unit.ids).length === 0) next = moveLayersNextTo(next, unit.ids, over, 'above')
  }
  return next
}

// Two colors this near (in steps of 255, over red, green and blue together) look the same side by side.
const SAME = 18
// The shape and what's behind it are compared on a small copy, this many pixels along the longer side.
const SIDE = 64

const alike = (a: string, b: string) => {
  const p = hexToRgb(a)
  const q = hexToRgb(b)
  return Math.abs(p.r - q.r) + Math.abs(p.g - q.g) + Math.abs(p.b - q.b) <= SAME
}

// Whether a shape can't be told apart from what's behind it: painting it changes next to nothing.
export function blendsIn(doc: EditorDocument, shape: ShapeLayer): boolean {
  if (!shape.visible || !canFill(shape.geometry) || shape.fill.kind !== 'color' || shape.effects || (shape.blend && shape.blend !== 'normal')) return false
  const index = doc.layers.findIndex((l) => l.id === shape.id)
  const { color } = shape.fill
  // Only the page or another shape can have the very same color all over, so mostly this is answered here.
  const below = index < 0 ? doc.layers : doc.layers.slice(0, index)
  if (!alike(color, doc.background ?? '#ffffff') && !below.some((l) => l.visible && l.kind === 'shape' && l.fill.kind === 'color' && alike(color, l.fill.color))) return false
  const bounds = polygonBounds(boxCorners(shape.box))
  const rect = bounds && intersectRect(bounds, { x: 0, y: 0, width: doc.width, height: doc.height })
  if (!rect || rect.width < 1 || rect.height < 1) return false
  const scale = Math.min(1, SIDE / Math.max(rect.width, rect.height))
  const canvas = createCanvas(Math.max(1, Math.round(rect.width * scale)), Math.max(1, Math.round(rect.height * scale)))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return false
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.setTransform(scale, 0, 0, scale, -rect.x * scale, -rect.y * scale)
  paintPage(ctx, doc, doc.width, doc.height)
  for (const layer of below) {
    if (!layer.visible || layer.opacity <= 0) continue
    ctx.globalAlpha = layer.opacity
    drawLayer(ctx, doc, layer)
  }
  const was = ctx.getImageData(0, 0, canvas.width, canvas.height).data
  ctx.globalAlpha = shape.opacity
  drawShape(ctx, shape)
  const is = ctx.getImageData(0, 0, canvas.width, canvas.height).data
  let seen = 0
  for (let i = 0; i < was.length; i += 4) if (Math.abs(was[i] - is[i]) + Math.abs(was[i + 1] - is[i + 1]) + Math.abs(was[i + 2] - is[i + 2]) > SAME) seen++
  return seen / (was.length / 4) < 0.02
}
