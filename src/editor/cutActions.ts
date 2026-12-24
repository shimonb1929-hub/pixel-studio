import { designPaths } from './combine.ts'
import { closeLine, cutAt, eraseShape, grownArea, joinLines, knife, nearestLine, outlineArea, shapeWithPaths } from './cutPaths.ts'
import { createId } from './document.ts'
import { canFill, isLineShape } from './objects.ts'
import type { ShapePath } from './path.ts'
import { t } from '../i18n/i18n.ts'
import type { EditorDocument, Layer, ShapeLayer } from './types.ts'

// The design-level side of cutting and joining (cutPaths.ts): which shapes a click or a line
// reaches, and the shapes that take their place. Each returns the changed design, or a plain
// reason when nothing could be done.

export type CutResult = { doc: EditorDocument; picked: string[] } | { problem: string }

function editable(layer: Layer): layer is ShapeLayer {
  return layer.kind === 'shape' && layer.visible && !layer.locked
}

// New shapes made from a shape keep its look, but they're no longer linked copies or on every page.
function piece(look: ShapeLayer, paths: ShapePath[]): ShapeLayer {
  const made = shapeWithPaths(look, paths, createId('layer'), look.name)
  delete made.linked
  delete made.everyPage
  return made
}

// Puts `pieces` where each shape was (shapes left out of `pieces` stay as they are).
function replace(doc: EditorDocument, pieces: Map<string, ShapeLayer[]>): { doc: EditorDocument; picked: string[] } {
  const layers: Layer[] = []
  const picked: string[] = []
  for (const layer of doc.layers) {
    const made = pieces.get(layer.id)
    if (!made) layers.push(layer)
    else {
      layers.push(...made)
      picked.push(...made.map((m) => m.id))
    }
  }
  return { doc: { ...doc, layers, activeLayerId: picked[picked.length - 1] ?? '', selection: null }, picked }
}

// Cut: a click cuts the line under it (the top one), a line dragged across cuts the picked shape,
// or every shape it crosses when no shape is picked or the picked one is somewhere else.
export function cutDesign(doc: EditorDocument, from: { x: number; y: number }, to: { x: number; y: number }, click: boolean, reach: number): CutResult {
  const shapes = doc.layers.filter(editable)
  if (click) {
    for (const layer of [...shapes].reverse()) {
      const where = nearestLine(layer, from, reach + (layer.outline?.width ?? 0) / 2)
      if (!where) continue
      if (!layer.outline || layer.outline.width <= 0) {
        if (canFill(layer.geometry)) return { problem: t('This shape has no outline to cut. Drag a line across it to cut it in two.') }
        continue
      }
      const pieces = cutAt(layer, where)
      if (!pieces) return { problem: isLineShape(layer.geometry) ? t('That is the end of the line, so there is nothing to cut. Click somewhere along it.') : t('Shapes with holes can be cut in two by dragging a line across them.') }
      return replace(doc, new Map([[layer.id, pieces.map((paths) => piece(layer, paths))]]))
    }
    return { problem: t('Click right on the line of a shape to cut it there, or drag a line across a shape to cut it in two.') }
  }
  const pieces = new Map<string, ShapeLayer[]>()
  for (const layer of shapes) {
    const cut = knife(layer, from, to)
    if (cut) pieces.set(layer.id, cut.map((paths) => piece(layer, paths)))
  }
  const picked = pieces.get(doc.activeLayerId)
  if (picked) return replace(doc, new Map([[doc.activeLayerId, picked]]))
  if (!pieces.size) return { problem: t('Drag the line all the way across a shape to cut it in two.') }
  return replace(doc, pieces)
}

// The Eraser on a shape: rubs out what it went over. A shape rubbed out completely is taken away.
export function eraseOnShape(doc: EditorDocument, layerId: string, line: { x: number; y: number }[], radius: number): CutResult {
  const layer = doc.layers.find((l) => l.id === layerId)
  if (!layer || !editable(layer)) return { problem: t('Pick a shape to rub out part of it.') }
  const left = eraseShape(layer, line, radius)
  if (!left) return { problem: t('The eraser didn’t touch the shape. Rub over the part to take away.') }
  return replace(doc, new Map([[layer.id, left.map((paths) => piece(layer, paths))]]))
}

// Which picked things Join ends works on: one or two open lines.
export function joinable(doc: EditorDocument, ids: string[]): ShapeLayer[] | null {
  const things = doc.layers.filter((l) => ids.includes(l.id))
  if (things.length < 1 || things.length > 2) return null
  if (!things.every((l): l is ShapeLayer => l.kind === 'shape' && isLineShape(l.geometry) && !l.locked)) return null
  return things as ShapeLayer[]
}

// Joins two open lines at their nearest ends into one line, or closes one line into a shape.
export function joinEnds(doc: EditorDocument, ids: string[]): CutResult {
  const lines = joinable(doc, ids)
  if (!lines) return { problem: t('Pick one or two lines (not closed shapes) to join their ends.') }
  const [first, second] = lines
  const [a] = designPaths(first)
  const path = second ? joinLines(a, designPaths(second)[0]) : closeLine(a)
  const joined = piece(first, [path])
  // Joined into a closed shape, it gets filled with its outline's color only if it had a fill.
  const layers = doc.layers.filter((l) => !second || l.id !== second.id).map((l) => (l.id === first.id ? joined : l))
  return { doc: { ...doc, layers, activeLayerId: joined.id, selection: null }, picked: [joined.id] }
}

// The outline becomes a filled shape of its own, in the outline's color. A shape with a fill keeps
// its fill (without the outline) under it, and the two are kept together.
export function outlineToShape(doc: EditorDocument, layerId: string): CutResult {
  const layer = doc.layers.find((l) => l.id === layerId)
  if (!layer || !editable(layer) || !layer.outline || layer.outline.width <= 0) return { problem: t('Pick a shape or line with an outline first.') }
  const area = outlineArea(layer)
  if (!area) return { problem: t('The outline is too thin to make into a shape.') }
  const filled = canFill(layer.geometry) && layer.fill.kind !== 'none'
  const group = layer.group ?? (filled ? { id: createId('group'), name: layer.name } : undefined)
  const made: ShapeLayer = { ...piece(layer, area), fill: layer.outline.gradient ? { kind: 'gradient', gradient: layer.outline.gradient } : { kind: 'color', color: layer.outline.color }, outline: null, ...(group ? { group } : {}) }
  {
    const { arrowStart: _s, arrowLook: _l, arrowSize: _z, ...rest } = made.geometry
    made.geometry = { ...rest, arrow: false }
  }
  const pieces = filled ? [{ ...layer, outline: null, ...(group ? { group } : {}) }, made] : [made]
  return replace(doc, new Map([[layer.id, pieces]]))
}

// The shape grown or shrunk all round by `amount` design pixels.
export function growShape(doc: EditorDocument, layerId: string, amount: number): CutResult {
  const layer = doc.layers.find((l) => l.id === layerId)
  if (!layer || !editable(layer) || !canFill(layer.geometry)) return { problem: t('Pick a closed shape to grow or shrink it.') }
  const area = grownArea(layer, amount)
  if (!area) return { problem: t('Shrinking that much leaves nothing of the shape.') }
  // Faded parts grow with the shape, so its edge stays as faded as it was.
  const made = { ...piece(layer, area), hide: layer.hide }
  return replace(doc, new Map([[layer.id, [{ ...made, id: layer.id }]]]))
}
