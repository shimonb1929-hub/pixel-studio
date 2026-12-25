import polygonClipping, { type MultiPolygon, type Polygon } from 'polygon-clipping'
import { curveSteps } from './curveBack.ts'
import { isStraight, pointOnSegment, segmentAt, segmentCount, splitSegment, type Segment, type ShapePath } from './path.ts'
import type { OutlineCorners, OutlineEnds, Point } from './types.ts'

// The area a pen covers when it draws along a path: what an outline looks like as a shape (pro: Outline
// Stroke), and how far a shape grows or shrinks (pro: Offset Path). Its edges are real curves running
// beside the path, given back too, so the new shape gets as few points as a drawn one.

export interface PenLook {
  corners: OutlineCorners
  ends: OutlineEnds
  // A pointed corner longer than this many times the pen's width is cut off (or rounded).
  limit: number
  // What a corner too long to come to a point gets.
  tooLong?: 'cut' | 'round'
}

export interface PenArea {
  area: MultiPolygon
  // The curves its edges run along.
  from: ShapePath[]
}

type Pair = [number, number]

// Points sit on a fine grid, which keeps joining many pieces that touch steady.
const grid = (v: number) => Math.round(v * 1024) / 1024
const pair = (p: Point): Pair => [grid(p.x), grid(p.y)]
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

function unit(x: number, y: number): Point | null {
  const l = Math.hypot(x, y)
  return l < 1e-9 ? null : { x: x / l, y: y / l }
}

// Which way a curve goes at its start and its end.
function startWay(s: Segment): Point {
  return unit(s.p1.x - s.p0.x, s.p1.y - s.p0.y) ?? unit(s.p2.x - s.p0.x, s.p2.y - s.p0.y) ?? unit(s.p3.x - s.p0.x, s.p3.y - s.p0.y) ?? { x: 1, y: 0 }
}
function endWay(s: Segment): Point {
  return unit(s.p3.x - s.p2.x, s.p3.y - s.p2.y) ?? unit(s.p3.x - s.p1.x, s.p3.y - s.p1.y) ?? unit(s.p3.x - s.p0.x, s.p3.y - s.p0.y) ?? { x: 1, y: 0 }
}

// The curve `r` to the left of a curve (to the right when below 0).
function beside(s: Segment, r: number): Segment {
  const a = startWay(s)
  const b = endWay(s)
  const p0 = { x: s.p0.x - a.y * r, y: s.p0.y + a.x * r }
  const p3 = { x: s.p3.x - b.y * r, y: s.p3.y + b.x * r }
  if (isStraight(s)) return { p0, p1: p0, p2: p3, p3 }
  // The handles grow with the distance between the ends, which is exact for circles.
  const was = dist(s.p0, s.p3)
  const now = (p3.x - p0.x) * (s.p3.x - s.p0.x) + (p3.y - p0.y) * (s.p3.y - s.p0.y)
  const k = was < 1e-9 ? 1 : now / (was * was)
  return {
    p0,
    p1: { x: p0.x + (s.p1.x - s.p0.x) * k, y: p0.y + (s.p1.y - s.p0.y) * k },
    p2: { x: p3.x + (s.p2.x - s.p3.x) * k, y: p3.y + (s.p2.y - s.p3.y) * k },
    p3,
  }
}

// How far the curve beside strays from being `r` away.
function strays(s: Segment, side: Segment, r: number): boolean {
  const close = Math.max(0.04, (dist(s.p0, s.p3) + Math.abs(r)) * 0.0004)
  for (const t of [0.25, 0.5, 0.75]) {
    const q = pointOnSegment(side, t)
    let least = Infinity
    for (let k = -4; k <= 4; k++) {
      const at = t + k * 0.03
      least = Math.min(least, dist(pointOnSegment(s, at), q))
    }
    if (Math.abs(least - Math.abs(r)) > close) return true
  }
  return false
}

function split(s: Segment, r: number, depth = 0): Segment[] {
  if (isStraight(s)) return [s]
  if (depth < 6 && (strays(s, beside(s, r), r) || strays(s, beside(s, -r), r))) return splitSegment(s, 0.5).flatMap((half) => split(half, r, depth + 1))
  return [s]
}

// A part of a circle as curves of at most a quarter each.
export function arcSegments(c: Point, r: number, from: number, turn: number): Segment[] {
  const count = Math.max(1, Math.ceil(Math.abs(turn) / (Math.PI / 2) - 1e-6))
  const step = turn / count
  const k = (4 / 3) * Math.tan(step / 4) * r
  return Array.from({ length: count }, (_, i) => {
    const a = from + i * step
    const b = a + step
    const p0 = { x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r }
    const p3 = { x: c.x + Math.cos(b) * r, y: c.y + Math.sin(b) * r }
    return { p0, p1: { x: p0.x - Math.sin(a) * k, y: p0.y + Math.cos(a) * k }, p2: { x: p3.x + Math.sin(b) * k, y: p3.y - Math.cos(b) * k }, p3 }
  })
}

function samples(s: Segment, steps: number): Point[] {
  return Array.from({ length: steps + 1 }, (_, k) => (k === 0 ? s.p0 : k === steps ? s.p3 : pointOnSegment(s, k / steps)))
}
const stepsOf = (s: Segment) => (isStraight(s) ? 1 : curveSteps(s))

// Joins many areas into one, a few at a time, the way that keeps it quick and steady.
export function unionAll(pieces: (Polygon | MultiPolygon)[]): MultiPolygon {
  if (!pieces.length) return []
  let level = pieces
  while (level.length > 1) {
    const next: (Polygon | MultiPolygon)[] = []
    for (let i = 0; i < level.length; i += 8) {
      const [first, ...rest] = level.slice(i, i + 8)
      next.push(rest.length ? safeUnion(first, rest) : first)
    }
    level = next
  }
  const only = level[0]
  if (!only.length) return []
  return typeof only[0][0][0] === 'number' ? polygonClipping.union(only) : (only as MultiPolygon)
}

function safeUnion(first: Polygon | MultiPolygon, rest: (Polygon | MultiPolygon)[]): MultiPolygon {
  try {
    return polygonClipping.union(first, ...rest)
  } catch {
    // Rarely, edges that line up exactly trip it up; joining one at a time gets round that.
    let result: MultiPolygon = polygonClipping.union(first)
    for (const piece of rest) {
      try {
        result = polygonClipping.union(result, piece)
      } catch {
        // A piece that still can't be joined is left out; it's a sliver of a pen's width.
      }
    }
    return result
  }
}

export function penArea(paths: ShapePath[], radius: number, look: PenLook): PenArea {
  const pieces: Polygon[] = []
  const from: ShapePath[] = []
  const alone = (segments: Segment[]) => {
    for (const s of segments) from.push({ closed: false, nodes: [{ ...s.p0, in: s.p0, out: s.p1, smooth: false }, { ...s.p3, in: s.p2, out: s.p3, smooth: false }] })
  }
  const add = (ring: Point[]) => {
    if (ring.length > 2) pieces.push([ring.map(pair)])
  }
  // A slice of a circle, like a piece of pie.
  const slice = (c: Point, angle: number, turn: number) => {
    const arc = arcSegments(c, radius, angle, turn)
    alone(arc)
    const ring = arc.flatMap((s) => samples(s, stepsOf(s)))
    add(Math.abs(turn) > Math.PI * 1.99 ? ring.slice(0, -1) : [c, ...ring])
  }

  for (const path of paths) {
    const all = Array.from({ length: segmentCount(path) }, (_, i) => segmentAt(path, i)).filter((s) => dist(s.p0, s.p3) > 1e-6 || dist(s.p0, s.p1) > 1e-6 || dist(s.p3, s.p2) > 1e-6)
    if (!all.length) {
      if (path.nodes.length && look.ends !== 'flat') slice(path.nodes[0], 0, Math.PI * 2)
      continue
    }
    const parts = all.map((s) => split(s, radius))
    for (const s of parts.flat()) {
      const [left, right] = [beside(s, radius), beside(s, -radius)]
      const middle = samples(s, Math.max(stepsOf(s), stepsOf(left), stepsOf(right)))
      // Inside a tight bend the curve beside turns back on itself; there the pen itself is followed.
      const edges = [left, right].map((side) => {
        const back = !isStraight(s) && (side.p3.x - side.p0.x) * (s.p3.x - s.p0.x) + (side.p3.y - side.p0.y) * (s.p3.y - s.p0.y) <= 1e-6
        if (back) return null
        alone([side])
        return samples(side, stepsOf(side))
      })
      const [one, other] = edges
      // The middle is on the ring too, so pieces at a corner meet it exactly.
      if (one && other) add([...one, s.p3, ...other.reverse(), s.p0])
      else {
        const edge = one ?? other
        if (edge) add([...middle, ...edge.reverse()])
        for (let k = 0; k < middle.length; k += Math.max(1, Math.round(middle.length / 7))) slice(middle[k], 0, Math.PI * 2)
      }
    }
    const corner = (before: Segment, after: Segment) => {
      const c = after.p0
      const a = endWay(before)
      const b = startWay(after)
      const turn = Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y)
      if (Math.abs(turn) < 1e-4) return
      // The outside of the turn is on the right when it turns left.
      const out = turn > 0 ? -1 : 1
      const p = { x: c.x - a.y * radius * out, y: c.y + a.x * radius * out }
      const q = { x: c.x - b.y * radius * out, y: c.y + b.x * radius * out }
      const longer = 1 / Math.max(1e-6, Math.cos(turn / 2))
      const pointed = look.corners === 'sharp' && longer <= look.limit
      if (pointed) {
        const m = unit(p.x + q.x - 2 * c.x, p.y + q.y - 2 * c.y)!
        add([c, p, { x: c.x + m.x * radius * longer, y: c.y + m.y * radius * longer }, q])
      } else if (Math.abs(turn) < 0.02 || look.corners === 'cut' || (look.corners === 'sharp' && look.tooLong !== 'round')) add([c, p, q])
      else slice(c, Math.atan2(p.y - c.y, p.x - c.x), turn)
    }
    for (let i = 1; i < all.length; i++) corner(all[i - 1], all[i])
    if (path.closed) {
      corner(all[all.length - 1], all[0])
      continue
    }
    if (look.ends === 'flat') continue
    for (const [c, way] of [
      [all[0].p0, startWay(all[0])],
      [all[all.length - 1].p3, endWay(all[all.length - 1])],
    ] as const) {
      const first = c === all[0].p0
      const d = first ? { x: -way.x, y: -way.y } : way
      if (look.ends === 'round') slice(c, Math.atan2(d.y, d.x) - Math.PI / 2, Math.PI)
      else {
        const s = { x: -d.y * radius, y: d.x * radius }
        const e = { x: d.x * radius, y: d.y * radius }
        add([{ x: c.x + s.x, y: c.y + s.y }, { x: c.x + s.x + e.x, y: c.y + s.y + e.y }, { x: c.x - s.x + e.x, y: c.y - s.y + e.y }, { x: c.x - s.x, y: c.y - s.y }])
      }
    }
  }
  return { area: unionAll(pieces), from }
}
