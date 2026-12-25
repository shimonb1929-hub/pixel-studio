import { isStraight, mapPath, segmentAt, segmentCount, splitSegment, type PathNode, type Segment, type ShapePath } from './path.ts'
import type { Point, ShapeGeometry } from './types.ts'

// Round corners for any shape (pro: Live Corners), slices and holes of a circle. The shape keeps its
// own points; they are worked out each time it is drawn, so they can be changed or taken off any time.

// Whether something is worked out on top of the shape's own outline.
export function isRounded(geometry: ShapeGeometry): boolean {
  if (geometry.type === 'rectangle' || geometry.type === 'line') return false
  if (geometry.type === 'ellipse') return isSliced(geometry)
  return !!geometry.round || (geometry.type === 'path' && [geometry.path, ...(geometry.parts ?? [])].some((p) => p?.nodes.some((n) => n.round)))
}

export function isSliced(geometry: ShapeGeometry): boolean {
  return geometry.type === 'ellipse' && ((geometry.slice ?? 1) < 1 || (geometry.hole ?? 0) > 0)
}

const LENGTH_STEPS = 16

function pointAt(s: Segment, t: number): Point {
  const u = 1 - t
  const [a, b, c, d] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]
  return { x: a * s.p0.x + b * s.p1.x + c * s.p2.x + d * s.p3.x, y: a * s.p0.y + b * s.p1.y + c * s.p2.y + d * s.p3.y }
}

// How far along the segment `length` design pixels are, from its start; and how long all of it is.
function measure(s: Segment, length: number): { t: number; total: number } {
  let total = 0
  let t = 1
  let last = s.p0
  for (let i = 1; i <= LENGTH_STEPS; i++) {
    const p = pointAt(s, i / LENGTH_STEPS)
    const piece = Math.hypot(p.x - last.x, p.y - last.y)
    if (t === 1 && total + piece >= length && piece > 0) t = (i - 1 + (length - total) / piece) / LENGTH_STEPS
    total += piece
    last = p
  }
  return { t, total }
}

const back = (s: Segment): Segment => ({ p0: s.p3, p1: s.p2, p2: s.p1, p3: s.p0 })

// Which way the segment sets off from its start.
function direction(s: Segment): Point {
  for (const p of [s.p1, s.p2, s.p3]) {
    const dx = p.x - s.p0.x
    const dy = p.y - s.p0.y
    const length = Math.hypot(dx, dy)
    if (length > 1e-6) return { x: dx / length, y: dy / length }
  }
  return { x: 1, y: 0 }
}

// Every corner of the path rounded: `radiusOf` says how much, in the path's own pixels. A corner never
// takes more than half of the side next to it, so two round corners always fit.
export function roundPath(path: ShapePath, radiusOf: (node: PathNode) => number): ShapePath {
  const n = path.nodes.length
  const count = segmentCount(path)
  if (n < 2 || count < 2) return path
  const segments = Array.from({ length: count }, (_, i) => segmentAt(path, i))
  const lengths = segments.map((s) => measure(s, Infinity).total)
  // How much each corner takes off the sides before and after it.
  const cuts = path.nodes.map((node, i) => {
    if (!path.closed && (i === 0 || i === n - 1)) return 0
    const radius = radiusOf(node)
    if (radius <= 0) return 0
    const before = (i - 1 + count) % count
    const u = direction(back(segments[before]))
    const v = direction(segments[i])
    // The angle between the two sides: nothing to round where they go straight on.
    const angle = Math.acos(Math.max(-1, Math.min(1, u.x * v.x + u.y * v.y)))
    if (angle > Math.PI - 0.05) return 0
    const wanted = radius / Math.tan(Math.max(angle, 0.02) / 2)
    return Math.min(wanted, lengths[before] * 0.4999, lengths[i] * 0.4999)
  })
  if (!cuts.some((c) => c > 1e-4)) return path
  // Each side, shorter where its corners were cut.
  const trimmed = segments.map((s, i) => {
    const end = cuts[(i + 1) % n]
    if (isStraight(s) && lengths[i] > 0) {
      const along = (d: number) => ({ x: s.p0.x + ((s.p3.x - s.p0.x) * d) / lengths[i], y: s.p0.y + ((s.p3.y - s.p0.y) * d) / lengths[i] })
      const [a, b] = [along(cuts[i]), along(lengths[i] - end)]
      return { p0: a, p1: a, p2: b, p3: b }
    }
    let rest = s
    if (end > 1e-4) rest = back(splitSegment(back(rest), measure(back(rest), end).t)[1])
    if (cuts[i] > 1e-4) rest = splitSegment(rest, measure(rest, cuts[i]).t)[1]
    return rest
  })
  const nodes: PathNode[] = []
  path.nodes.forEach((node, i) => {
    const into = i > 0 || path.closed ? trimmed[(i - 1 + count) % count] : null
    const out = i < count ? trimmed[i] : null
    if (cuts[i] <= 1e-4 || !into || !out) {
      nodes.push({ x: node.x, y: node.y, in: into ? into.p2 : node.in, out: out ? out.p1 : node.out, smooth: node.smooth })
      return
    }
    const a = into.p3
    const b = out.p0
    const da = direction(back(into))
    const db = direction(out)
    const turn = Math.acos(Math.max(-1, Math.min(1, -(da.x * db.x + da.y * db.y))))
    const chord = Math.hypot(b.x - a.x, b.y - a.y)
    // The handles that make a round arc that turns this much between these two points.
    const handle = turn > 0.01 ? ((4 / 3) * Math.tan(turn / 4) * chord) / (2 * Math.sin(turn / 2)) : chord / 3
    nodes.push({ x: a.x, y: a.y, in: into.p2, out: { x: a.x - da.x * handle, y: a.y - da.y * handle }, smooth: false })
    nodes.push({ x: b.x, y: b.y, in: { x: b.x - db.x * handle, y: b.y - db.y * handle }, out: out.p1, smooth: false })
  })
  return { closed: path.closed, nodes }
}

// An arc of an ellipse around 0, 0 with a radius of `r` halves of the box, as points with handles.
function arc(r: number, from: number, to: number): PathNode[] {
  const pieces = Math.max(1, Math.ceil(Math.abs(to - from) / (Math.PI / 2) - 1e-9))
  const step = (to - from) / pieces
  const k = (4 / 3) * Math.tan(step / 4) * r
  return Array.from({ length: pieces + 1 }, (_, i) => {
    const a = from + step * i
    const [cos, sin] = [Math.cos(a), Math.sin(a)]
    const p = { x: cos * r, y: sin * r }
    return {
      ...p,
      in: i ? { x: p.x + sin * k, y: p.y - cos * k } : { ...p },
      out: i < pieces ? { x: p.x - sin * k, y: p.y + cos * k } : { ...p },
      smooth: i > 0 && i < pieces,
    }
  })
}

// A circle with a piece cut out (like a pie) or a hole in its middle (like a ring), or both, in its box
// (-0.5 to 0.5). The slice starts at the top and goes round like a clock.
export function slicedEllipse(geometry: ShapeGeometry): ShapePath[] {
  const slice = Math.max(0.01, Math.min(1, geometry.slice ?? 1))
  const hole = Math.max(0, Math.min(0.98, geometry.hole ?? 0))
  const from = -Math.PI / 2
  const to = from + slice * Math.PI * 2
  if (slice > 0.999) {
    const ring = (r: number, way: 1 | -1): ShapePath => {
      const nodes = arc(r, from, from + way * Math.PI * 2)
      const last = nodes.pop()!
      nodes[0] = { ...nodes[0], in: last.in, smooth: true }
      return { closed: true, nodes }
    }
    return hole ? [ring(0.5, 1), ring(0.5 * hole, -1)] : [ring(0.5, 1)]
  }
  const inside: PathNode[] = hole ? arc(0.5 * hole, to, from) : [{ x: 0, y: 0, in: { x: 0, y: 0 }, out: { x: 0, y: 0 }, smooth: false }]
  return [{ closed: true, nodes: [...arc(0.5, from, to), ...inside] }]
}

// The shape's outlines with their round corners, in its box. `paths` are its own ones.
export function roundedPaths(geometry: ShapeGeometry, w: number, h: number, paths: ShapePath[]): ShapePath[] {
  if (!isRounded(geometry)) return paths
  if (geometry.type === 'ellipse') return slicedEllipse(geometry)
  const most = Math.min(w, h) / 2
  return paths.map((path) =>
    mapPath(
      roundPath(
        mapPath(path, (p) => ({ x: p.x * w, y: p.y * h })),
        (node) => (node.smooth ? 0 : (node.round ?? geometry.round ?? 0) * most),
      ),
      (p) => ({ x: p.x / w, y: p.y / h }),
    ),
  )
}
