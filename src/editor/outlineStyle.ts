import { isStraight, pointOnSegment, segmentAt, segmentCount, type ShapePath } from './path.ts'
import type { Point, ShapeOutline, ThickThin } from './types.ts'

// How an outline (or a line) is drawn beyond its color and thickness: its ends and corners, where it
// sits on a closed shape, and lines that get thicker and thinner along the way.

// The canvas line cap for an outline. Dots are always round; lines are round unless chosen otherwise.
export function outlineCap(outline: ShapeOutline, line: boolean): CanvasLineCap {
  if (outline.dash === 'dotted') return 'round'
  const ends = outline.ends ?? (line && outline.dash !== 'dashed' ? 'round' : 'flat')
  return ends === 'round' ? 'round' : ends === 'square' ? 'square' : 'butt'
}

export function outlineJoin(outline: ShapeOutline): CanvasLineJoin {
  return outline.corners === 'sharp' ? 'miter' : outline.corners === 'cut' ? 'bevel' : 'round'
}

// Corners sharper than this are cut off instead of coming to a very long point, like in other programs.
export const MITER_LIMIT = 10

// How far the sharpest corner of an outline with sharp corners reaches, counted in half thicknesses:
// 1 along a straight line, about 1.4 at a square corner, more where two sides meet in a narrow point.
// The paths are in a box from -0.5 to 0.5, stretched to w × h.
export function sharpestPoint(paths: ShapePath[], w: number, h: number): number {
  let most = 1
  const way = (from: Point, to: Point) => {
    const x = (to.x - from.x) * w
    const y = (to.y - from.y) * h
    const length = Math.hypot(x, y)
    return length > 1e-6 ? { x: x / length, y: y / length } : null
  }
  for (const { nodes, closed } of paths) {
    nodes.forEach((node, i) => {
      if (!closed && (i === 0 || i === nodes.length - 1)) return
      const before = nodes[(i - 1 + nodes.length) % nodes.length]
      const after = nodes[(i + 1) % nodes.length]
      const back = way(node, node.in) ?? way(node, before.out) ?? way(node, before)
      const on = way(node, node.out) ?? way(node, after.in) ?? way(node, after)
      if (!back || !on) return
      // Half the angle between the two sides decides how long the point is.
      const reach = 1 / Math.sqrt(Math.max(1e-9, (1 - (back.x * on.x + back.y * on.y)) / 2))
      if (reach <= MITER_LIMIT) most = Math.max(most, reach)
    })
  }
  return most
}

// Whether an outline is one plain stroke along the path: one color, one thickness, centered on the
// edge. Its ends and corners can still be chosen (any vector format can say those).
export function outlineIsPlain(outline: ShapeOutline | null | undefined): boolean {
  if (!outline) return true
  return !outline.gradient && !outline.thickThin && (outline.place ?? 'middle') === 'middle'
}

// Lines that get thicker and thinner: the share of the full thickness at `t` (0 at the start, 1 at
// the end of the line).
export function thicknessAt(kind: ThickThin, t: number, widths?: number[]): number {
  const at = Math.max(0, Math.min(1, t))
  if (kind === 'pointed') return Math.max(0.04, Math.pow(Math.sin(Math.PI * at), 0.7))
  if (kind === 'grow') return 0.06 + 0.94 * Math.pow(at, 0.8)
  if (kind === 'shrink') return 0.06 + 0.94 * Math.pow(1 - at, 0.8)
  if (!widths || widths.length === 0) return 1
  if (widths.length === 1) return widths[0]
  const spot = at * (widths.length - 1)
  const i = Math.min(widths.length - 2, Math.floor(spot))
  const f = spot - i
  return widths[i] + (widths[i + 1] - widths[i]) * f
}

type PolySink = Pick<Path2D, 'moveTo' | 'lineTo' | 'closePath'>

interface Sample {
  x: number
  y: number
  // Distance along the line from its start.
  at: number
  // Where the path turns sharply here (a corner point), so a round piece fills the gap.
  corner: boolean
}

// Spots along the path, close enough together that straight lines between them follow its curves.
function samples(path: ShapePath, step: number): Sample[] {
  const count = segmentCount(path)
  if (count === 0) return []
  const out: Sample[] = [{ x: path.nodes[0].x, y: path.nodes[0].y, at: 0, corner: false }]
  for (let i = 0; i < count; i++) {
    const s = segmentAt(path, i)
    const rough = Math.hypot(s.p1.x - s.p0.x, s.p1.y - s.p0.y) + Math.hypot(s.p2.x - s.p1.x, s.p2.y - s.p1.y) + Math.hypot(s.p3.x - s.p2.x, s.p3.y - s.p2.y)
    const pieces = isStraight(s) ? Math.max(1, Math.ceil(Math.hypot(s.p3.x - s.p0.x, s.p3.y - s.p0.y) / (step * 4))) : Math.max(2, Math.min(400, Math.ceil(rough / step)))
    for (let k = 1; k <= pieces; k++) {
      const p = pointOnSegment(s, k / pieces)
      const last = out[out.length - 1]
      const d = Math.hypot(p.x - last.x, p.y - last.y)
      if (d < 1e-6) continue
      out.push({ x: p.x, y: p.y, at: last.at + d, corner: false })
    }
  }
  // A corner is where the line turns more than a little between two pieces.
  for (let i = 1; i < out.length - 1; i++) {
    const a = out[i - 1]
    const b = out[i]
    const c = out[i + 1]
    const ux = b.x - a.x
    const uy = b.y - a.y
    const vx = c.x - b.x
    const vy = c.y - b.y
    const cos = (ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1)
    if (cos < 0.96) b.corner = true
  }
  return out
}

function polygon(sink: PolySink, points: Point[]): void {
  // Every piece goes the same way round, so where pieces overlap they add up instead of cutting holes.
  let area = 0
  for (let i = 0; i < points.length; i++) {
    const a = points[i]
    const b = points[(i + 1) % points.length]
    area += a.x * b.y - b.x * a.y
  }
  const list = area < 0 ? [...points].reverse() : points
  list.forEach((p, i) => (i === 0 ? sink.moveTo(p.x, p.y) : sink.lineTo(p.x, p.y)))
  sink.closePath()
}

function circle(sink: PolySink, c: Point, r: number): void {
  const n = Math.max(8, Math.min(48, Math.ceil(r * 1.5)))
  polygon(
    sink,
    Array.from({ length: n }, (_, i) => ({ x: c.x + Math.cos((i / n) * Math.PI * 2) * r, y: c.y + Math.sin((i / n) * Math.PI * 2) * r })),
  )
}

// A line that gets thicker and thinner along the way, as a filled shape: pieces between spots along
// the path, each as wide as the line is there, with round pieces filling the corners. `stopShort`
// ends it that far before the end, for an arrow head. Dashes and dots follow the line too.
export function thickThinOutline<T extends PolySink>(path: ShapePath, outline: ShapeOutline, sink: T, stopShort = 0, startShort = 0): T {
  const kind = outline.thickThin
  if (!kind) return sink
  const width = outline.width
  const spots = samples(path, Math.max(0.75, Math.min(3, width / 6)))
  if (spots.length < 2) return sink
  const total = spots[spots.length - 1].at
  const end = Math.max(0, total - stopShort)
  const start = Math.min(startShort, end)
  const radius = (at: number) => Math.max(0.25, (width / 2) * thicknessAt(kind, total > 0 ? at / total : 0, outline.widths))
  // Dashes: three widths on, two off. Dots: a round dot every two widths.
  if (outline.dash === 'dotted') {
    const gap = Math.max(width * 2, 1)
    let j = 0
    for (let d = start; d <= end; d += gap) {
      while (j < spots.length - 2 && spots[j + 1].at < d) j++
      const a = spots[j]
      const b = spots[j + 1]
      const f = b.at > a.at ? (d - a.at) / (b.at - a.at) : 0
      circle(sink, { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }, radius(d))
    }
    return sink
  }
  const on = (at: number) => outline.dash !== 'dashed' || at % (width * 5) < width * 3
  const normals = spots.map((_, i) => {
    const a = spots[Math.max(0, i - 1)]
    const b = spots[Math.min(spots.length - 1, i + 1)]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const len = Math.hypot(dx, dy) || 1
    return { x: -dy / len, y: dx / len }
  })
  for (let i = 0; i < spots.length - 1; i++) {
    const a = spots[i]
    const b = spots[i + 1]
    if (a.at >= end) break
    if (b.at <= start) continue
    if (!on((a.at + b.at) / 2)) continue
    // At a corner, each piece uses its own direction, and a round piece covers the gap.
    const dx = b.x - a.x
    const dy = b.y - a.y
    const len = Math.hypot(dx, dy) || 1
    const own = { x: -dy / len, y: dx / len }
    const na = a.corner ? own : normals[i]
    const nb = b.corner ? own : normals[i + 1]
    const stop = b.at > end
    const f = stop ? (end - a.at) / (b.at - a.at || 1) : 1
    const bx = a.x + dx * f
    const by = a.y + dy * f
    const g = a.at < start ? (start - a.at) / (b.at - a.at || 1) : 0
    const ax = a.x + dx * g
    const ay = a.y + dy * g
    const ra = radius(Math.max(a.at, start))
    const rb = radius(stop ? end : b.at)
    polygon(sink, [
      { x: ax + na.x * ra, y: ay + na.y * ra },
      { x: bx + nb.x * rb, y: by + nb.y * rb },
      { x: bx - nb.x * rb, y: by - nb.y * rb },
      { x: ax - na.x * ra, y: ay - na.y * ra },
    ])
    if (b.corner && !stop) circle(sink, b, rb)
  }
  // Round ends, for a line that is still thick at an end.
  if ((outline.ends ?? 'round') === 'round') {
    for (const at of [start, end]) {
      const r = radius(at)
      if (r < width * 0.2) continue
      const s = spots[Math.max(0, spots.findIndex((spot) => spot.at >= at))]
      circle(sink, { x: s.x, y: s.y }, r)
    }
  }
  return sink
}
