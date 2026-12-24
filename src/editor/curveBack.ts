import type { MultiPolygon, Polygon, Ring } from 'polygon-clipping'
import { cornerNode, isStraight, pathBounds, pointOnSegment, segmentAt, segmentCount, splitSegment, type PathNode, type Segment, type ShapePath } from './path.ts'
import { fitCubic } from './trace.ts'
import type { Point } from './types.ts'

// Joining and cutting shapes works on outlines followed point by point, hundreds of them around a
// circle. This turns the result back into the few points and smooth curves it was made from, the way
// a careful designer would have drawn it, so it can be reshaped and saved as a clean logo. Parts that
// come from a shape's own curve get exactly that piece of the curve; new round edges (from the
// Eraser, or growing a shape) get the fewest curves that follow them.

// The shorter the pieces a curve is followed in, the closer it is; this many design pixels each.
const CURVE_STEP = 2
// A point this close (in design pixels) to a shape's curve lies on it.
const ON_CURVE = 0.03
// New round edges are followed this closely.
const FIT = 0.12
// Where a new edge turns more than this between two short steps, it has a corner.
const CORNER_TURN = (36 * Math.PI) / 180

// How many straight pieces a curve is followed in, so that no one can see them.
export function curveSteps(s: Segment): number {
  const length = Math.hypot(s.p1.x - s.p0.x, s.p1.y - s.p0.y) + Math.hypot(s.p2.x - s.p1.x, s.p2.y - s.p1.y) + Math.hypot(s.p3.x - s.p2.x, s.p3.y - s.p2.y)
  return Math.max(4, Math.min(400, Math.ceil(length / CURVE_STEP)))
}

interface Source extends Segment {
  straight: boolean
  box: { x0: number; y0: number; x1: number; y1: number }
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

function sourcesOf(paths: ShapePath[]): Source[] {
  return paths.flatMap((path) =>
    Array.from({ length: segmentCount(path) }, (_, i): Source => {
      const s = segmentAt(path, i)
      const xs = [s.p0.x, s.p1.x, s.p2.x, s.p3.x]
      const ys = [s.p0.y, s.p1.y, s.p2.y, s.p3.y]
      return { ...s, straight: isStraight(s), box: { x0: Math.min(...xs) - ON_CURVE, y0: Math.min(...ys) - ON_CURVE, x1: Math.max(...xs) + ON_CURVE, y1: Math.max(...ys) + ON_CURVE } }
    }),
  )
}

// How far along a curve is closest to a point, and how far away that is.
function nearest(s: Source, p: Point): { t: number; away: number } {
  if (s.straight) {
    const dx = s.p3.x - s.p0.x
    const dy = s.p3.y - s.p0.y
    const long = dx * dx + dy * dy
    const t = long < 1e-12 ? 0 : Math.max(0, Math.min(1, ((p.x - s.p0.x) * dx + (p.y - s.p0.y) * dy) / long))
    return { t, away: Math.hypot(s.p0.x + dx * t - p.x, s.p0.y + dy * t - p.y) }
  }
  const steps = 24
  let best = 0
  let away = Infinity
  for (let k = 0; k <= steps; k++) {
    const d = dist(pointOnSegment(s, k / steps), p)
    if (d < away) {
      away = d
      best = k / steps
    }
  }
  let lo = Math.max(0, best - 1 / steps)
  let hi = Math.min(1, best + 1 / steps)
  for (let k = 0; k < 32; k++) {
    const a = lo + (hi - lo) / 3
    const b = hi - (hi - lo) / 3
    if (dist(pointOnSegment(s, a), p) < dist(pointOnSegment(s, b), p)) hi = b
    else lo = a
  }
  const t = (lo + hi) / 2
  return { t, away: dist(pointOnSegment(s, t), p) }
}

// Joining moves points a hair, so they are looked up on a grid finer than anyone can see.
const spotKey = (p: Point) => `${Math.round(p.x * 200)},${Math.round(p.y * 200)}`

const inside = (s: Source, p: Point) => p.x >= s.box.x0 && p.x <= s.box.x1 && p.y >= s.box.y0 && p.y <= s.box.y1

// Part of an outline: a piece of a shape's own curve from t0 to t1, or new points in between.
type Piece = { source: Source; t0: number; t1: number; from: Point; to: Point } | { points: Point[] }

// A curve between two points, with straight ones having their handles on their ends.
type Curve = Segment

function pieceOf(source: Source, t0: number, t1: number, from: Point, to: Point): Curve {
  if (source.straight) return { p0: from, p1: from, p2: to, p3: to }
  const [lo, hi] = t0 < t1 ? [t0, t1] : [t1, t0]
  const tail = lo <= 1e-9 ? source : splitSegment(source, lo)[1]
  const part = hi >= 1 - 1e-9 ? tail : splitSegment(tail, (hi - lo) / (1 - lo))[0]
  const [a, b, c, d] = t0 < t1 ? [part.p0, part.p1, part.p2, part.p3] : [part.p3, part.p2, part.p1, part.p0]
  // Both ends sit exactly where the outline has them; the handles come along.
  return { p0: from, p1: { x: b.x + from.x - a.x, y: b.y + from.y - a.y }, p2: { x: c.x + to.x - d.x, y: c.y + to.y - d.y }, p3: to }
}

// Which way a run of points sets off, judged from how it bends over its first points.
function settingOff(a: Point, b: Point, c: Point): Point {
  const h1 = dist(a, b) || 1
  const h2 = dist(b, c) || 1
  const share = h1 / (h1 + h2)
  const x = ((b.x - a.x) / h1) * (1 + share) - ((c.x - b.x) / h2) * share
  const y = ((b.y - a.y) / h1) * (1 + share) - ((c.y - b.y) / h2) * share
  const l = Math.hypot(x, y) || 1
  return { x: x / l, y: y / l }
}

// A run of points without corners as one straight line or a few curves.
function fitSmooth(run: Point[], out: Curve[]): void {
  const end = run[run.length - 1]
  // Points almost on top of each other say nothing about which way the edge goes.
  const points = run.filter((p, i) => i === 0 || i === run.length - 1 || (dist(p, end) > 0.3 && dist(p, run[i - 1]) > 0.02))
  const n = points.length
  const start = points[0]
  const long = dist(start, end)
  const strays = points.some((p) => long < 1e-6 || Math.abs((end.x - start.x) * (p.y - start.y) - (end.y - start.y) * (p.x - start.x)) / long > FIT / 3)
  if (n < 3 || (!strays && long > 0)) {
    out.push({ p0: start, p1: start, p2: end, p3: end })
    return
  }
  fitCubic(points, 0, n - 1, settingOff(points[0], points[1], points[2]), settingOff(points[n - 1], points[n - 2], points[n - 3]), FIT, out, 0, 2)
}

// A run of new points as few curves, sharp where it turns sharply.
function fitted(points: Point[]): Curve[] {
  const out: Curve[] = []
  let start = 0
  for (let i = 1; i < points.length; i++) {
    const last = i === points.length - 1
    if (!last) {
      const into = Math.atan2(points[i].y - points[i - 1].y, points[i].x - points[i - 1].x)
      const outOf = Math.atan2(points[i + 1].y - points[i].y, points[i + 1].x - points[i].x)
      let turn = Math.abs(outOf - into)
      if (turn > Math.PI) turn = Math.PI * 2 - turn
      // A long straight side ends where a curve starts, however gently.
      const before = dist(points[i - 1], points[i])
      const after = dist(points[i], points[i + 1])
      const sideEnds = Math.max(before, after) > 12 && Math.max(before, after) > 5 * Math.min(before, after)
      if (turn < CORNER_TURN && !sideEnds) continue
    }
    fitSmooth(points.slice(start, i + 1), out)
    start = i
  }
  return out
}

function lineUp(a: Point, at: Point, b: Point): boolean {
  const ax = at.x - a.x
  const ay = at.y - a.y
  const bx = b.x - at.x
  const by = b.y - at.y
  const la = Math.hypot(ax, ay)
  const lb = Math.hypot(bx, by)
  return la > 1e-6 && lb > 1e-6 && (ax * bx + ay * by) / (la * lb) > 0.9995
}

function ringPath(ring: Ring, sources: Source[], known: Map<string, { source: Source; t: number }[]>): ShapePath | null {
  const points: Point[] = []
  for (const [x, y] of ring) if (!points.length || dist(points[points.length - 1], { x, y }) > 1e-4) points.push({ x, y })
  while (points.length > 1 && dist(points[0], points[points.length - 1]) <= 1e-4) points.pop()
  const n = points.length
  if (n < 3) return null
  const spots = points.map((p) => known.get(spotKey(p)) ?? [])
  // Which curve each side of the outline came from.
  const sides = points.map((a, i) => {
    const j = (i + 1) % n
    const b = points[j]
    const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    const near = [...spots[i], ...spots[j]].map((k) => k.source)
    // A straight piece of a curve strays from it a little in its middle.
    const slack = ON_CURVE + dist(a, b) * 0.02
    let best: { source: Source; t0: number; t1: number } | null = null
    let bestAway = Infinity
    const check = (source: Source) => {
      if (!inside(source, a) || !inside(source, b)) return
      const at = (k: { source: Source; t: number }[], p: Point) => {
        const exact = k.find((q) => q.source === source)
        return exact ? { t: exact.t, away: 0 } : nearest(source, p)
      }
      const s = at(spots[i], a)
      const e = at(spots[j], b)
      if (s.away > ON_CURVE || e.away > ON_CURVE || Math.abs(s.t - e.t) < 1e-9) return
      const m = nearest(source, middle)
      if (m.away > slack) return
      const away = s.away + e.away + m.away
      if (away < bestAway - 1e-6) {
        bestAway = away
        best = { source, t0: s.t, t1: e.t }
      }
    }
    new Set(near).forEach(check)
    if (!best) sources.forEach(check)
    return best as { source: Source; t0: number; t1: number } | null
  })
  // Sides that go on along the same curve are one piece.
  const goesOn = (i: number) => {
    const a = sides[(i - 1 + n) % n]
    const b = sides[i]
    if (!a || !b) return !a && !b
    return a.source === b.source && Math.abs(a.t1 - b.t0) < 1e-3 && Math.sign(a.t1 - a.t0) === Math.sign(b.t1 - b.t0)
  }
  let first = points.findIndex((_, i) => !goesOn(i))
  if (first < 0) {
    // All of it is new: start at its sharpest corner, so that stays sharp.
    let sharpest = -1
    first = 0
    points.forEach((p, i) => {
      const a = points[(i - 1 + n) % n]
      const b = points[(i + 1) % n]
      const turn = Math.abs(Math.atan2((p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x), (p.x - a.x) * (b.x - p.x) + (p.y - a.y) * (b.y - p.y)))
      if (turn > sharpest) {
        sharpest = turn
        first = i
      }
    })
  }
  const pieces: Piece[] = []
  for (let k = 0; k < n; k++) {
    const i = (first + k) % n
    const to = points[(i + 1) % n]
    const side = sides[i]
    const last = pieces[pieces.length - 1]
    if (k > 0 && goesOn(i) && last) {
      if ('points' in last) last.points.push(to)
      else {
        last.t1 = side!.t1
        last.to = to
      }
    } else if (side) pieces.push({ ...side, from: points[i], to })
    else pieces.push({ points: [points[i], to] })
  }
  let curves = pieces.flatMap((piece) => ('points' in piece ? fitted(piece.points) : [pieceOf(piece.source, piece.t0, piece.t1, piece.from, piece.to)]))
  // Specks left where outlines cross are too small to see, and only get in the way.
  const real = curves.filter((c) => dist(c.p0, c.p3) > 0.05 || !isStraight(c))
  if (real.length >= 2 && real.length < curves.length) {
    curves = real.map((c, i) => {
      const from = real[(i - 1 + real.length) % real.length].p3
      const move = { x: from.x - c.p0.x, y: from.y - c.p0.y }
      return { ...c, p0: from, p1: { x: c.p1.x + move.x, y: c.p1.y + move.y } }
    })
  }
  const m = curves.length
  const nodes = curves.map((c, i): PathNode => {
    const before = curves[(i - 1 + m) % m]
    return { x: c.p0.x, y: c.p0.y, in: { ...before.p2 }, out: { ...c.p1 }, smooth: lineUp(before.p2, c.p0, c.p1) }
  })
  if (m < 2) return null
  return withoutExtra({ closed: true, nodes })
}

// Points in the middle of a straight side do nothing.
function withoutExtra(path: ShapePath): ShapePath {
  let nodes = path.nodes
  for (let i = 0; i < nodes.length && nodes.length > 3; ) {
    const n = nodes.length
    const a = nodes[(i - 1 + n) % n]
    const p = nodes[i]
    const b = nodes[(i + 1) % n]
    const plain = (q: Point, r: Point) => dist(q, r) < 1e-6
    if (plain(p, p.in) && plain(p, p.out) && plain(a, a.out) && plain(b, b.in) && Math.abs((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) / (dist(a, b) || 1) < 0.01 && dist(a, b) > dist(a, p)) {
      nodes = nodes.filter((_, k) => k !== i)
    } else i++
  }
  return { ...path, nodes }
}

function ringArea(points: Point[]): number {
  let sum = 0
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length]
    sum += p.x * q.y - q.x * p.y
  })
  return sum / 2
}

function pathArea(path: ShapePath): number {
  const points: Point[] = []
  for (let i = 0; i < segmentCount(path); i++) {
    const s = segmentAt(path, i)
    const steps = isStraight(s) ? 1 : curveSteps(s)
    for (let k = 0; k < steps; k++) points.push(pointOnSegment(s, k / steps))
  }
  return ringArea(points)
}

// The outlines of an area as clean paths. `from` are the outlines (in the design) it was made of.
export function cleanPaths(area: MultiPolygon, from: ShapePath[]): ShapePath[] {
  const sources = sourcesOf(from)
  // Points of the outlines that were followed, and where on their curve they are.
  const known = new Map<string, { source: Source; t: number }[]>()
  for (const source of sources) {
    const steps = source.straight ? 1 : curveSteps(source)
    for (let k = 0; k <= steps; k++) {
      const p = k === 0 ? source.p0 : k === steps ? source.p3 : pointOnSegment(source, k / steps)
      const key = spotKey(p)
      const spot = { source, t: k / steps }
      const there = known.get(key)
      if (there) there.push(spot)
      else known.set(key, [spot])
    }
  }
  return area.flatMap((polygon: Polygon) =>
    polygon.flatMap((ring): ShapePath[] => {
      const points = ring.map(([x, y]) => ({ x, y }))
      const size = ringArea(points)
      const around = points.reduce((sum, p, i) => sum + dist(p, points[(i + 1) % points.length]), 0)
      // Slivers thinner than anyone can see are left out.
      if (points.length < 3 || Math.abs(size) < around * 0.01) return []
      const path = ringPath(ring, sources, known)
      const box = path && pathBounds(path)
      // Should a curve ever go astray, the outline stays as it was followed, point by point.
      if (path && box && Math.abs(pathArea(path) - size) <= around * 0.2 && boxFits(box, points)) return [path]
      const open = points.length > 1 && dist(points[0], points[points.length - 1]) < 1e-9 ? points.slice(0, -1) : points
      return [{ closed: true, nodes: open.map(cornerNode) }]
    }),
  )
}

function boxFits(box: { minX: number; minY: number; maxX: number; maxY: number }, points: Point[]): boolean {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const p of points) {
    x0 = Math.min(x0, p.x)
    y0 = Math.min(y0, p.y)
    x1 = Math.max(x1, p.x)
    y1 = Math.max(y1, p.y)
  }
  return Math.max(Math.abs(box.minX - x0), Math.abs(box.minY - y0), Math.abs(box.maxX - x1), Math.abs(box.maxY - y1)) < 0.75
}
