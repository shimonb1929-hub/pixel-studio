import type { PathNode, ShapePath } from './path.ts'
import type { Point } from './types.ts'

// Drawing by hand that stays a sharp line: the spots the pointer went through become a few smooth
// curves (with sharp corners where the hand turned sharply), the same kind of points the Curve tool
// makes, so the line stays sharp at any size and every point can be moved afterwards.

export interface HandSpot extends Point {
  // How hard a pen pressed, 0 to 1. Missing for a mouse or a finger.
  pressure?: number
}

export interface FreehandOptions {
  // How far (in design pixels) the curves may stray from the hand's path. More is smoother.
  tolerance: number
  // Ends this close together (in design pixels) join, closing the shape.
  closeDistance: number
  // 0 to 1: how much the hand's small wobbles are smoothed out before fitting.
  steady: number
}

export interface FreehandResult {
  path: ShapePath
  // How thick the line is along the way, when a pen pressed harder in some places (0 to 1, evenly
  // spaced from start to end). Missing when the pressure didn't change.
  widths?: number[]
}

type Vec = Point

const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y })
const add = (a: Vec, b: Vec): Vec => ({ x: a.x + b.x, y: a.y + b.y })
const scale = (a: Vec, s: number): Vec => ({ x: a.x * s, y: a.y * s })
const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y
const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y)
function unit(v: Vec): Vec {
  const l = Math.hypot(v.x, v.y)
  return l > 1e-12 ? { x: v.x / l, y: v.y / l } : { x: 0, y: 0 }
}

type Bezier = [Vec, Vec, Vec, Vec]

function bezierAt(b: Bezier, t: number): Vec {
  const u = 1 - t
  const a = u * u * u
  const c1 = 3 * u * u * t
  const c2 = 3 * u * t * t
  const d = t * t * t
  return { x: a * b[0].x + c1 * b[1].x + c2 * b[2].x + d * b[3].x, y: a * b[0].y + c1 * b[1].y + c2 * b[2].y + d * b[3].y }
}

function bezierDerivative(b: Bezier, t: number): Vec {
  const u = 1 - t
  return add(add(scale(sub(b[1], b[0]), 3 * u * u), scale(sub(b[2], b[1]), 6 * u * t)), scale(sub(b[3], b[2]), 3 * t * t))
}

function bezierSecond(b: Bezier, t: number): Vec {
  return add(scale(add(sub(b[2], scale(b[1], 2)), b[0]), 6 * (1 - t)), scale(add(sub(b[3], scale(b[2], 2)), b[1]), 6 * t))
}

// One curve through the spots first..last, leaving and arriving along the given directions, with its
// handles as long as fits the spots best (least squares, after Schneider's way of fitting curves).
function makeCurve(pts: Vec[], first: number, last: number, u: number[], t1: Vec, t2: Vec): Bezier {
  const p0 = pts[first]
  const p3 = pts[last]
  let c00 = 0
  let c01 = 0
  let c11 = 0
  let x0 = 0
  let x1 = 0
  for (let i = 0; i < u.length; i++) {
    const t = u[i]
    const s = 1 - t
    const b1 = 3 * t * s * s
    const b2 = 3 * t * t * s
    const a1 = scale(t1, b1)
    const a2 = scale(t2, b2)
    c00 += dot(a1, a1)
    c01 += dot(a1, a2)
    c11 += dot(a2, a2)
    const b0 = s * s * s
    const b3 = t * t * t
    const rest = sub(pts[first + i], add(scale(p0, b0 + b1), scale(p3, b2 + b3)))
    x0 += dot(a1, rest)
    x1 += dot(a2, rest)
  }
  const det = c00 * c11 - c01 * c01
  let alpha1 = Math.abs(det) > 1e-12 ? (x0 * c11 - x1 * c01) / det : 0
  let alpha2 = Math.abs(det) > 1e-12 ? (c00 * x1 - c01 * x0) / det : 0
  const span = dist(p0, p3)
  const tiny = 1e-6 * span
  if (alpha1 < tiny || alpha2 < tiny || alpha1 > span * 2 || alpha2 > span * 2) {
    alpha1 = span / 3
    alpha2 = span / 3
  }
  return [p0, add(p0, scale(t1, alpha1)), add(p3, scale(t2, alpha2)), p3]
}

function chordParams(pts: Vec[], first: number, last: number): number[] {
  const u = [0]
  for (let i = first + 1; i <= last; i++) u.push(u[u.length - 1] + dist(pts[i], pts[i - 1]))
  const total = u[u.length - 1] || 1
  return u.map((v) => v / total)
}

// Moves each spot's place on the curve to the nearest spot on it (one Newton step).
function reparam(b: Bezier, pts: Vec[], first: number, u: number[]): number[] {
  return u.map((t, i) => {
    const p = pts[first + i]
    const d = sub(bezierAt(b, t), p)
    const d1 = bezierDerivative(b, t)
    const d2 = bezierSecond(b, t)
    const num = dot(d, d1)
    const den = dot(d1, d1) + dot(d, d2)
    if (Math.abs(den) < 1e-12) return t
    return Math.max(0, Math.min(1, t - num / den))
  })
}

function worstSpot(b: Bezier, pts: Vec[], first: number, last: number, u: number[]): { error: number; at: number } {
  let error = 0
  let at = Math.floor((first + last) / 2)
  for (let i = first + 1; i < last; i++) {
    const d = dist(bezierAt(b, u[i - first]), pts[i])
    if (d > error) {
      error = d
      at = i
    }
  }
  return { error, at }
}

// The way the line goes at spot i, from spots up to `span` away on each side (within first..last),
// so one wobbly spot doesn't turn the curve.
function wayThrough(pts: Vec[], i: number, first: number, last: number, span: number): Vec {
  let a = i
  while (a > first && dist(pts[a - 1], pts[i]) <= span) a--
  let b = i
  while (b < last && dist(pts[b + 1], pts[i]) <= span) b++
  if (a === i) a = Math.max(first, i - 1)
  if (b === i) b = Math.min(last, i + 1)
  return unit(sub(pts[b], pts[a]))
}

// The way the line leaves spot `from` toward `to` (either way), from spots up to `span` away.
function wayFrom(pts: Vec[], from: number, to: number, span: number): Vec {
  const step = to > from ? 1 : -1
  let b = from + step
  while (b !== to && dist(pts[b + step], pts[from]) <= span) b += step
  return unit(sub(pts[b], pts[from]))
}

function fitCurves(pts: Vec[], first: number, last: number, t1: Vec, t2: Vec, tolerance: number, out: Bezier[], depth = 0): void {
  if (last - first === 1) {
    const d = dist(pts[first], pts[last]) / 3
    out.push([pts[first], add(pts[first], scale(t1, d)), add(pts[last], scale(t2, d)), pts[last]])
    return
  }
  let u = chordParams(pts, first, last)
  let curve = makeCurve(pts, first, last, u, t1, t2)
  let worst = worstSpot(curve, pts, first, last, u)
  if (worst.error <= tolerance) {
    out.push(curve)
    return
  }
  if (worst.error <= tolerance * 4) {
    for (let k = 0; k < 6; k++) {
      u = reparam(curve, pts, first, u)
      curve = makeCurve(pts, first, last, u, t1, t2)
      worst = worstSpot(curve, pts, first, last, u)
      if (worst.error <= tolerance) {
        out.push(curve)
        return
      }
    }
  }
  if (depth > 40) {
    out.push(curve)
    return
  }
  // Split at the spot that strays most, with the curve running smoothly through it.
  const split = Math.max(first + 1, Math.min(last - 1, worst.at))
  const ahead = wayThrough(pts, split, first, last, tolerance * 4)
  const through = ahead.x === 0 && ahead.y === 0 ? unit(sub(pts[split - 1], pts[split])) : scale(ahead, -1)
  fitCurves(pts, first, split, t1, through, tolerance, out, depth + 1)
  fitCurves(pts, split, last, scale(through, -1), t2, tolerance, out, depth + 1)
}

// Spots closer together than `gap` are dropped, so a slow hand doesn't make a jumble.
function thinOut(spots: HandSpot[], gap: number): HandSpot[] {
  const out: HandSpot[] = []
  for (const s of spots) {
    if (!Number.isFinite(s.x) || !Number.isFinite(s.y)) continue
    if (out.length && dist(out[out.length - 1], s) < gap) continue
    out.push(s)
  }
  const last = spots[spots.length - 1]
  if (last && out.length > 1 && out[out.length - 1] !== last && dist(out[out.length - 1], last) > 1e-6) out[out.length - 1] = last
  return out
}

// Smooths out the hand's wobble: each spot moves toward the middle of its neighbors. The ends stay.
function steadied(spots: HandSpot[], steady: number, closed: boolean, pinned: number[]): HandSpot[] {
  const reach = Math.round(steady * 4)
  if (reach < 1 || spots.length < 5) return spots
  const n = spots.length
  const keep = new Set(pinned)
  return spots.map((s, i) => {
    if ((!closed && (i === 0 || i === n - 1)) || keep.has(i)) return s
    let x = 0
    let y = 0
    let count = 0
    for (let k = -reach; k <= reach; k++) {
      const j = closed ? (i + k + n) % n : Math.max(0, Math.min(n - 1, i + k))
      const weight = reach + 1 - Math.abs(k)
      x += spots[j].x * weight
      y += spots[j].y * weight
      count += weight
    }
    return { ...s, x: x / count, y: y / count }
  })
}

// Where the hand turned sharply: spots where the way in and the way out differ a lot, looking a
// little way back and ahead so a small wobble isn't taken for a corner.
function cornersOf(pts: Vec[], look: number): number[] {
  const n = pts.length
  const along = [0]
  for (let i = 1; i < n; i++) along.push(along[i - 1] + dist(pts[i], pts[i - 1]))
  const sharp: { i: number; turn: number }[] = []
  for (let i = 1; i < n - 1; i++) {
    let a = i
    while (a > 0 && along[i] - along[a] < look) a--
    let b = i
    while (b < n - 1 && along[b] - along[i] < look) b++
    if (along[i] - along[a] < look * 0.5 || along[b] - along[i] < look * 0.5) continue
    const inWay = unit(sub(pts[i], pts[a]))
    const outWay = unit(sub(pts[b], pts[i]))
    const turn = Math.acos(Math.max(-1, Math.min(1, dot(inWay, outWay))))
    if (turn > (55 * Math.PI) / 180) sharp.push({ i, turn })
  }
  // Only the sharpest spot of each bend.
  const picked: number[] = []
  for (const s of sharp) {
    const near = sharp.filter((o) => Math.abs(along[o.i] - along[s.i]) < look)
    if (near.every((o) => o.turn <= s.turn) && !picked.some((p) => Math.abs(along[p] - along[s.i]) < look)) picked.push(s.i)
  }
  return picked
}

function toNodes(curves: Bezier[], cornerAt: Set<number>, closed: boolean): PathNode[] {
  const nodes: PathNode[] = []
  curves.forEach((c, k) => {
    if (k === 0) nodes.push({ x: c[0].x, y: c[0].y, in: { ...c[0] }, out: { ...c[1] }, smooth: false })
    else nodes[nodes.length - 1].out = { ...c[1] }
    nodes.push({ x: c[3].x, y: c[3].y, in: { ...c[2] }, out: { ...c[3] }, smooth: !cornerAt.has(k + 1) })
  })
  if (nodes.length) nodes[nodes.length - 1].smooth = false
  if (closed && nodes.length > 2) {
    // The last point is the first one again: it gives its handle to the first point.
    const end = nodes.pop()!
    nodes[0].in = end.in
    nodes[0].smooth = !cornerAt.has(0)
  }
  return nodes
}

// The line a hand drew, as smooth curves. Null when it's too short to be a line.
export function freehandPath(spots: HandSpot[], options: FreehandOptions): FreehandResult | null {
  const gap = Math.max(0.2, options.tolerance / 4)
  let list = thinOut(spots, gap)
  if (list.length < 2) return null
  let length = 0
  for (let i = 1; i < list.length; i++) length += dist(list[i], list[i - 1])
  if (length < Math.max(1, gap * 2)) return null

  const closed = list.length > 4 && dist(list[0], list[list.length - 1]) <= options.closeDistance && length > options.closeDistance * 4
  if (closed) list = list.slice(0, -1).concat([{ ...list[0] }])
  // Sharp corners are found before smoothing (which would round them off), and stay where they are.
  const corners = cornersOf(list, Math.max(options.tolerance * 5, 8))
  list = steadied(list, options.steady, false, corners)
  if (closed) list[list.length - 1] = { ...list[0] }
  const pts: Vec[] = list.map((s) => ({ x: s.x, y: s.y }))

  // Fit each stretch between sharp corners on its own, so corners stay sharp.
  const breaks = [0, ...corners, pts.length - 1]
  const curves: Bezier[] = []
  const cornerCurves = new Set<number>()
  for (let k = 0; k < breaks.length - 1; k++) {
    const first = breaks[k]
    const last = breaks[k + 1]
    if (last <= first) continue
    if (k > 0) cornerCurves.add(curves.length)
    const span = options.tolerance * 4
    const seam = closed && corners.length === 0
    // A closed line with no corners runs smoothly through where it started.
    const seamWay = seam ? unit(add(wayFrom(pts, 0, pts.length - 1, span), scale(wayFrom(pts, pts.length - 1, 0, span), -1))) : null
    const startWay = seamWay && k === 0 ? seamWay : wayFrom(pts, first, last, span)
    const endWay = seamWay && k === breaks.length - 2 ? scale(seamWay, -1) : wayFrom(pts, last, first, span)
    fitCurves(pts, first, last, startWay, endWay, options.tolerance, curves)
  }
  if (closed && corners.length > 0) cornerCurves.add(0)
  if (curves.length === 0) return null
  const path: ShapePath = { closed, nodes: toNodes(curves, cornerCurves, closed) }

  const result: FreehandResult = { path }
  const widths = pressureWidths(list)
  if (widths && !closed) result.widths = widths
  return result
}

// How hard a pen pressed along the way, as thicknesses at evenly spaced spots: the hardest press is
// the full thickness. Null when nothing pressed, or the pressure stayed the same.
export function pressureWidths(spots: HandSpot[], count = 24): number[] | null {
  const pressed = spots.filter((s) => typeof s.pressure === 'number' && s.pressure > 0)
  if (pressed.length < 3 || pressed.length < spots.length * 0.8) return null
  const along = [0]
  for (let i = 1; i < spots.length; i++) along.push(along[i - 1] + dist(spots[i], spots[i - 1]))
  const total = along[along.length - 1]
  if (total <= 0) return null
  const values: number[] = []
  let j = 0
  for (let k = 0; k < count; k++) {
    const at = (k / (count - 1)) * total
    while (j < spots.length - 2 && along[j + 1] < at) j++
    const f = along[j + 1] > along[j] ? (at - along[j]) / (along[j + 1] - along[j]) : 0
    const a = spots[j].pressure ?? 0.5
    const b = spots[j + 1].pressure ?? 0.5
    values.push(a + (b - a) * f)
  }
  const max = Math.max(...values)
  const min = Math.min(...values)
  if (max <= 0 || max - min < 0.08) return null
  // Never thinner than a tenth, so the line doesn't vanish where the pen barely touched.
  return values.map((v) => Math.round(Math.max(0.1, v / max) * 1000) / 1000)
}
