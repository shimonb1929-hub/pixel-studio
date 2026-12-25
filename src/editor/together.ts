import polygonClipping, { type MultiPolygon, type Pair, type Polygon, type Ring } from 'polygon-clipping'
import { designPaths, shapeArea } from './combine.ts'
import { cleanPaths } from './curveBack.ts'
import { outlineArea, shapeWithPaths } from './cutPaths.ts'
import { createId } from './document.ts'
import { keepTogether, tidyGroups } from './layers.ts'
import { canFill } from './objects.ts'
import { unionAll } from './offset.ts'
import { mapPath, pathBounds, type ShapePath } from './path.ts'
import type { EditorDocument, Layer, Point, ShapeLayer, TextLayer } from './types.ts'
import { bendOutlines, type Warp } from './warp.ts'
import { canBeShapes, placeWordShapes, wordShapes } from './wordShapes.ts'

// Working on a whole logo at once: several shapes and words bent together as if printed on one piece
// of rubber (pro: Envelope Distort), and given a side so they look like solid blocks (pro: 3D
// Extrude). Words become shapes on the way, and stay hidden below in case they need changing.

// Whether all of these can be worked on as one logo.
export function canGoTogether(layers: Layer[]): boolean {
  return layers.length > 0 && layers.every((l) => !l.locked && (l.kind === 'shape' || (l.kind === 'text' && canBeShapes(l))))
}

// The design with the picked words turned into shapes. Null when it was stopped, or a word has no
// letters to turn.
export async function wordsReady(doc: EditorDocument, ids: string[]): Promise<{ doc: EditorDocument; ids: string[] } | null> {
  let next = doc
  let picked = ids
  for (const layer of doc.layers.filter((l): l is TextLayer => ids.includes(l.id) && l.kind === 'text' && l.visible)) {
    const shapes = await wordShapes(layer)
    if (!shapes?.length) return null
    next = placeWordShapes(next, layer.id, shapes)
    picked = picked.flatMap((id) => (id === layer.id ? shapes.map((s) => s.id) : [id]))
  }
  return { doc: tidyGroups(next), ids: picked }
}

const pickedShapes = (doc: EditorDocument, ids: string[]) => doc.layers.filter((l): l is ShapeLayer => ids.includes(l.id) && l.kind === 'shape' && l.visible)

function boundsOf(paths: ShapePath[]) {
  const all = paths.flatMap((p) => pathBounds(p) ?? [])
  return { minX: Math.min(...all.map((b) => b.minX)), minY: Math.min(...all.map((b) => b.minY)), maxX: Math.max(...all.map((b) => b.maxX)), maxY: Math.max(...all.map((b) => b.maxY)) }
}

// All the picked shapes bent as one, filling the same place as before.
export function bendTogether(doc: EditorDocument, ids: string[], warp: Warp): EditorDocument {
  if (Math.abs(warp.amount) < 0.001) return doc
  const shapes = pickedShapes(doc, ids)
  const outlines = shapes.map((s) => designPaths(s))
  if (!outlines.length) return doc
  const from = boundsOf(outlines.flat())
  const w = Math.max(from.maxX - from.minX, 1e-6)
  const h = Math.max(from.maxY - from.minY, 1e-6)
  const inBox = (p: Point) => ({ x: (p.x - from.minX) / w - 0.5, y: (p.y - from.minY) / h - 0.5 })
  const bent = outlines.map((paths) => bendOutlines(paths.map((p) => mapPath(p, inBox)), warp))
  const to = boundsOf(bent.flat())
  const sx = w / Math.max(1e-6, to.maxX - to.minX)
  const sy = h / Math.max(1e-6, to.maxY - to.minY)
  const place = (p: Point) => ({ x: from.minX + (p.x - to.minX) * sx, y: from.minY + (p.y - to.minY) * sy })
  const made = new Map(shapes.map((shape, i) => [shape.id, reshaped(shape, bent[i].map((p) => mapPath(p, place)))]))
  return { ...doc, layers: doc.layers.map((l) => made.get(l.id) ?? l) }
}

function reshaped(shape: ShapeLayer, paths: ShapePath[]): ShapeLayer {
  const next = shapeWithPaths(shape, paths, shape.id, shape.name)
  delete next.linked
  return next
}

export interface Side {
  // How far back it goes, in design pixels, and which way, in degrees: 0 is right, 90 is down.
  depth: number
  angle: number
  color: string
}

// Everywhere the area passes over while it slides from where it is by (dx, dy).
export function sweep(area: MultiPolygon, dx: number, dy: number): MultiPolygon {
  const move = ([x, y]: Pair): Pair => [x + dx, y + dy]
  const pieces: (Polygon | MultiPolygon)[] = [area, area.map((polygon) => polygon.map((ring) => ring.map(move)))]
  for (const polygon of area) for (const ring of polygon) pieces.push(...strips(ring, dx, dy, move))
  return unionAll(pieces)
}

// Runs of a ring's edges that face the same way, each making one band between the two ends.
function strips(closed: Ring, dx: number, dy: number, move: (p: Pair) => Pair): Polygon[] {
  const ring = closed.length > 1 && closed[0][0] === closed[closed.length - 1][0] && closed[0][1] === closed[closed.length - 1][1] ? closed.slice(0, -1) : closed
  const n = ring.length
  const facing = ring.map(([x, y], i) => Math.sign((ring[(i + 1) % n][0] - x) * dy - (ring[(i + 1) % n][1] - y) * dx))
  const start = facing.findIndex((f, i) => f !== facing[(i + n - 1) % n])
  if (start < 0) return []
  const bands: Polygon[] = []
  let run: Pair[] = []
  for (let k = 0; k <= n; k++) {
    const i = (start + k) % n
    const turned = k === n || (k > 0 && facing[i] !== facing[(i + n - 1) % n])
    if (turned) {
      if (facing[(i + n - 1) % n] !== 0) {
        const line = [...run, ring[i]]
        bands.push([[...line, ...line.map(move).reverse()]])
      }
      run = []
    }
    run.push(ring[i])
  }
  return bands
}

// What a shape covers, with its outline.
export function coverOf(shape: ShapeLayer): { area: MultiPolygon; from: ShapePath[] } {
  const from = designPaths(shape)
  const filled = canFill(shape.geometry) && shape.fill.kind !== 'none' ? shapeArea(shape) : []
  const line = shape.outline && shape.outline.width > 0 ? outlineArea(shape) : null
  if (!line) return { area: filled, from }
  const lineShape = shapeArea(shapeWithPaths({ ...shape, fill: { kind: 'none' }, outline: null }, line, shape.id, shape.name))
  return { area: filled.length ? polygonClipping.union(filled, lineShape) : lineShape, from: [...from, ...line] }
}

// The picked shapes with a solid side behind them, all kept together.
export function withSide(doc: EditorDocument, ids: string[], side: Side, name: string, groupName: string): { doc: EditorDocument; ids: string[] } {
  const shapes = pickedShapes(doc, ids)
  if (!shapes.length || side.depth < 0.5) return { doc, ids }
  const dx = Math.cos((side.angle * Math.PI) / 180) * side.depth
  const dy = Math.sin((side.angle * Math.PI) / 180) * side.depth
  const covers = shapes.map(coverOf).filter((c) => c.area.length)
  if (!covers.length) return { doc, ids }
  const area = covers.length > 1 ? polygonClipping.union(covers[0].area, ...covers.slice(1).map((c) => c.area)) : covers[0].area
  const from = covers.flatMap((c) => c.from)
  const slid = from.map((path) => mapPath(path, (p) => ({ x: p.x + dx, y: p.y + dy })))
  const paths = cleanPaths(sweep(area, dx, dy), [...from, ...slid])
  if (!paths.length) return { doc, ids }
  const { effects: _e, blend: _b, linked: _l, everyPage: _p, hide: _h, link: _k, motion: _m, textWrap: _t, ...look } = shapes[0]
  const block = shapeWithPaths({ ...look, opacity: 1, adjust: null, fill: { kind: 'color', color: side.color }, outline: null }, paths, createId('layer'), name)
  const at = doc.layers.findIndex((l) => l.id === shapes[0].id)
  const layers = [...doc.layers.slice(0, at), block, ...doc.layers.slice(at)]
  const all = [block.id, ...ids]
  return { doc: keepTogether({ ...doc, layers }, all, shapes[0].group ?? { id: createId('group'), name: groupName }), ids: all }
}
