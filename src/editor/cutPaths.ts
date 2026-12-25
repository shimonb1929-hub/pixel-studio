import polygonClipping, { type Polygon } from 'polygon-clipping'
import { designPaths, keepPhoto, shapeArea } from './combine.ts'
import { cleanPaths } from './curveBack.ts'
import { arrowHeads, arrowsOf, canFill, hasArrow, isLineShape, layerFrame, outlineCap, outlineDash, outlinePlace, refitHide, shapePath, thickThinPath, type PathSink } from './objects.ts'
import { penArea, unionAll, type PenArea } from './offset.ts'
import { MITER_LIMIT } from './outlineStyle.ts'
import { insertNode, isStraight, mapPath, nearestOnPath, pointOnSegment, segmentAt, segmentCount, cornerNode, splitSegment, type PathNode, type Segment, type ShapePath } from './path.ts'
import { shapeFromPaths } from './traceLayers.ts'
import type { Point, ShapeGeometry, ShapeLayer } from './types.ts'

// Cutting and joining lines, as in Illustrator's Scissors, Knife, Join and Outline Stroke, in plain
// words: click a line to cut it there; drag across a shape to cut it in two; join two line ends;
// rub out part of a shape with the Eraser; turn an outline into a shape of its own; and grow or
// shrink a shape all round. Shapes stay sharp: everything here works on their outlines, never
// on pixels.

// Curves are followed this closely (in design pixels) where they have to become straight pieces.
const STEP = 1

type Pair = [number, number]

// A shape with the look of `look` (its fill, outline, effects…) made of outlines in the design. Its box
// is turned and flipped like the look's, so a photo inside and softly hidden parts stay where they were.
export function shapeWithPaths(look: ShapeLayer, paths: ShapePath[], id: string, name: string): ShapeLayer {
  const made = shapeFromPaths(paths, look.box.rotation)
  const flipX = look.box.width < 0 ? -1 : 1
  const flipY = look.box.height < 0 ? -1 : 1
  const box = { ...made.box, width: made.box.width * flipX, height: made.box.height * flipY }
  const [path, ...parts] = [made.path, ...made.parts].map((p) => (flipX < 0 || flipY < 0 ? mapPath(p, (q) => ({ x: q.x * flipX, y: q.y * flipY })) : p))
  const open = !path.closed
  const geometry: ShapeGeometry = { type: 'path', corners: 0, sides: look.geometry.sides, ...(open ? arrowsOf(look.geometry) : { arrow: false }), path, ...(parts.length ? { parts } : {}) }
  const shape: ShapeLayer = { ...look, id, name, box, geometry }
  if (look.fill.kind === 'photo') {
    const cos = Math.cos(box.rotation)
    const sin = Math.sin(box.rotation)
    const dx = box.cx - look.box.cx
    const dy = box.cy - look.box.cy
    const shift = { x: (dx * cos + dy * sin) * flipX, y: (dy * cos - dx * sin) * flipY }
    shape.fill = { ...look.fill, ...keepPhoto(look.fill, Math.abs(look.box.width), Math.abs(look.box.height), made.box.width, made.box.height, shift) }
  }
  if (look.hide) shape.hide = refitHide(look.hide, layerFrame(look), layerFrame(shape))
  return shape
}

// The points along a path, close enough together that straight pieces between them look like the path.
// With `everywhere`, straight pieces get points along them too.
export function pathPoints(path: ShapePath, step = STEP, everywhere = false): Point[] {
  const points: Point[] = []
  const count = segmentCount(path)
  for (let i = 0; i < count; i++) {
    const s = segmentAt(path, i)
    points.push({ x: s.p0.x, y: s.p0.y })
    if (isStraight(s) && !everywhere) continue
    const length = Math.hypot(s.p1.x - s.p0.x, s.p1.y - s.p0.y) + Math.hypot(s.p2.x - s.p1.x, s.p2.y - s.p1.y) + Math.hypot(s.p3.x - s.p2.x, s.p3.y - s.p2.y)
    const steps = Math.max(2, Math.min(600, Math.ceil(length / step)))
    for (let k = 1; k < steps; k++) points.push(pointOnSegment(s, k / steps))
  }
  const last = path.nodes[path.nodes.length - 1]
  if (path.closed) points.push({ x: path.nodes[0].x, y: path.nodes[0].y })
  else if (last) points.push({ x: last.x, y: last.y })
  return points
}

// Turns a path around, so it runs from its last point to its first.
function reversed(path: ShapePath): ShapePath {
  return { ...path, nodes: [...path.nodes].reverse().map((n) => ({ ...n, in: n.out, out: n.in })) }
}

// Where a click lands on a shape's line: which outline, and where along it. Null when it's farther
// than `reach` from every line.
export function nearestLine(layer: ShapeLayer, point: Point, reach: number): { path: number; segment: number; t: number } | null {
  let best: { path: number; segment: number; t: number; distance: number } | null = null
  designPaths(layer).forEach((path, index) => {
    const found = nearestOnPath(path, point)
    if (found && found.distance <= reach && (!best || found.distance < best.distance)) best = { path: index, ...found }
  })
  return best
}

// Cuts a line at a spot (pro: Scissors). A closed outline opens there into one line; an open line
// becomes two. Returns the new outlines in the design: one list of outlines for each new shape.
// Null when the shape has holes or pieces, which can't be opened.
export function cutAt(layer: ShapeLayer, where: { path: number; segment: number; t: number }): ShapePath[][] | null {
  const paths = designPaths(layer)
  if (paths.length > 1 || !paths[where.path]) return null
  const pieces = cutPath(paths[where.path], where)
  return pieces && pieces.map((piece) => [piece])
}

// Cuts one path at a spot: a closed one opens there, an open one becomes two. Null when the spot is
// an end of an open line (nothing to cut).
export function cutPath(path: ShapePath, where: { segment: number; t: number }): ShapePath[] | null {
  const n = path.nodes.length
  // A cut right on a point uses that point; otherwise a point is added there.
  let split: ShapePath
  let index: number
  if (where.t < 1e-3) {
    split = path
    index = where.segment
  } else if (where.t > 1 - 1e-3) {
    split = path
    index = (where.segment + 1) % n
  } else {
    split = insertNode(path, where.segment, where.t)
    index = where.segment + 1
  }
  const nodes = split.nodes
  const copy = (node: PathNode): PathNode => ({ ...node, in: { ...node.in }, out: { ...node.out } })
  if (split.closed) {
    // Starts and ends at the cut: the point there becomes two ends, each with one handle.
    const start = copy(nodes[index])
    const end = copy(nodes[index])
    start.in = { x: start.x, y: start.y }
    end.out = { x: end.x, y: end.y }
    const middle = [...nodes.slice(index + 1), ...nodes.slice(0, index)].map(copy)
    return [{ closed: false, nodes: [start, ...middle, end] }]
  }
  if (index <= 0 || index >= nodes.length - 1) return null
  const first = nodes.slice(0, index + 1).map(copy)
  const second = nodes.slice(index).map(copy)
  first[first.length - 1].out = { x: first[first.length - 1].x, y: first[first.length - 1].y }
  second[0].in = { x: second[0].x, y: second[0].y }
  return [
    { closed: false, nodes: first },
    { closed: false, nodes: second },
  ]
}

// Where the straight line from a to b crosses an open line: each crossing's segment and how far along.
function crossings(path: ShapePath, a: Point, b: Point): { segment: number; t: number }[] {
  const found: { segment: number; t: number }[] = []
  const dx = b.x - a.x
  const dy = b.y - a.y
  for (let i = 0; i < segmentCount(path); i++) {
    const s = segmentAt(path, i)
    const steps = isStraight(s) ? 1 : 64
    let last = pointOnSegment(s, 0)
    for (let k = 1; k <= steps; k++) {
      const t = k / steps
      const p = pointOnSegment(s, t)
      const ex = p.x - last.x
      const ey = p.y - last.y
      const denominator = dx * ey - dy * ex
      if (Math.abs(denominator) > 1e-12) {
        const u = ((last.x - a.x) * ey - (last.y - a.y) * ex) / denominator
        const v = ((last.x - a.x) * dy - (last.y - a.y) * dx) / denominator
        if (u >= 0 && u <= 1 && v >= 0 && v < 1) found.push({ segment: i, t: (k - 1 + v) / steps })
      }
      last = p
    }
  }
  return found
}

// Cuts a shape in two along a straight line dragged across it (pro: Knife). Filled shapes become
// one shape for each piece; open lines are cut where the line crosses them. Returns the outlines of
// each new shape, or null when the line doesn't cut it.
export function knife(layer: ShapeLayer, a: Point, b: Point): ShapePath[][] | null {
  const length = Math.hypot(b.x - a.x, b.y - a.y)
  if (length < 1e-6) return null
  if (!canFill(layer.geometry)) {
    const [path] = designPaths(layer)
    if (!path || path.closed) return null
    // From the last crossing to the first, so earlier places stay where they are.
    const cuts = crossings(path, a, b).sort((p, q) => q.segment - p.segment || q.t - p.t)
    if (!cuts.length) return null
    let pieces: ShapePath[] = [path]
    for (const cut of cuts) {
      const [head, ...rest] = pieces
      const made = cutPath(head, cut)
      if (made) pieces = [...made, ...rest]
    }
    return pieces.length > 1 ? pieces.map((p) => [p]) : null
  }
  // The line, made long enough to cross the whole shape, splits the page in two halves.
  const d = { x: (b.x - a.x) / length, y: (b.y - a.y) / length }
  const far = 1e6
  const start = { x: a.x - d.x * far, y: a.y - d.y * far }
  const end = { x: b.x + d.x * far, y: b.y + d.y * far }
  const side = (sign: number): Polygon => [
    [
      [start.x, start.y],
      [end.x, end.y],
      [end.x - d.y * far * sign, end.y + d.x * far * sign],
      [start.x - d.y * far * sign, start.y + d.x * far * sign],
    ],
  ]
  const area = shapeArea(layer)
  // Only where the line really crosses the shape: a line beside it cuts nothing.
  const cut = polygonClipping.intersection(area, rubbedOut([a, b], 0.5).area)
  if (!cut.length) return null
  const pieces = [...polygonClipping.intersection(area, side(1)), ...polygonClipping.intersection(area, side(-1))]
  if (pieces.length < 2) return null
  const from = designPaths(layer)
  return pieces.map((piece) => cleanPaths([piece], from)).filter((paths) => paths.length)
}

// Joins two open lines into one at their nearest ends (pro: Join). Ends that meet become one point.
export function joinLines(a: ShapePath, b: ShapePath): ShapePath {
  const ends = [
    { first: reversed(a), second: b, gap: dist(a.nodes[0], b.nodes[0]) },
    { first: reversed(a), second: reversed(b), gap: dist(a.nodes[0], b.nodes[b.nodes.length - 1]) },
    { first: a, second: b, gap: dist(a.nodes[a.nodes.length - 1], b.nodes[0]) },
    { first: a, second: reversed(b), gap: dist(a.nodes[a.nodes.length - 1], b.nodes[b.nodes.length - 1]) },
  ]
  const best = ends.reduce((p, q) => (q.gap < p.gap ? q : p))
  const first = best.first.nodes.map((n) => ({ ...n }))
  const second = best.second.nodes.map((n) => ({ ...n }))
  if (best.gap < 0.5) {
    // The two ends are one point now, with the handle of each side.
    const joint = first[first.length - 1]
    joint.out = { ...second[0].out }
    second.shift()
  }
  return { closed: false, nodes: [...first, ...second] }
}

// Closes an open line into a shape by joining its two ends.
export function closeLine(path: ShapePath): ShapePath {
  const nodes = path.nodes.map((n) => ({ ...n }))
  if (nodes.length > 2 && dist(nodes[0], nodes[nodes.length - 1]) < 0.5) {
    const last = nodes.pop()!
    nodes[0].in = { x: nodes[0].x + (last.in.x - last.x), y: nodes[0].y + (last.in.y - last.y) }
  }
  return { closed: true, nodes }
}

function dist(p: Point, q: Point): number {
  return Math.hypot(p.x - q.x, p.y - q.y)
}

// The area a round pen of `radius` covers when drawn along a line of points, as the Eraser does.
function rubbedOut(line: Point[], radius: number): PenArea {
  const kept = simplify(line, Math.max(0.03, radius / 20)).filter((p, i, all) => i === 0 || dist(all[i - 1], p) > 1e-3)
  return penArea([{ closed: false, nodes: kept.map(cornerNode) }], radius, { corners: 'round', ends: 'round', limit: 1 })
}

// Rubs out part of a shape where the Eraser went (a line of points, `radius` wide on each side).
// A filled shape keeps one shape with what's left; a line breaks into the pieces left. Returns the
// outlines of each shape left (none when it's all rubbed out), or null when the eraser missed it.
export function eraseShape(layer: ShapeLayer, line: Point[], radius: number): ShapePath[][] | null {
  const { area: rubbed, from } = rubbedOut(line, radius)
  if (!rubbed.length) return null
  if (canFill(layer.geometry)) {
    const area = shapeArea(layer)
    if (!polygonClipping.intersection(area, rubbed).length) return null
    const left = cleanPaths(polygonClipping.difference(area, rubbed), [...designPaths(layer), ...from])
    return left.length ? [left] : []
  }
  // A line: the parts of it the eraser didn't touch.
  const inRing = (ring: Pair[], p: Point) => {
    let crossing = false
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i]
      const [xj, yj] = ring[j]
      if (yi > p.y !== yj > p.y && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi) + xi) crossing = !crossing
    }
    return crossing
  }
  const inside = (p: Point) => rubbed.some(([outer, ...holes]) => inRing(outer as Pair[], p) && !holes.some((hole) => inRing(hole as Pair[], p)))
  const runs: Point[][] = []
  let touched = false
  for (const path of designPaths(layer)) {
    let run: Point[] = []
    for (const p of pathPoints(path, 0.5, true)) {
      if (inside(p)) {
        touched = true
        if (run.length > 1) runs.push(run)
        run = []
      } else run.push(p)
    }
    if (run.length > 1) runs.push(run)
  }
  if (!touched) return null
  return runs
    .map((run) => simplify(run, 0.15))
    .filter((run) => run.length > 1 && dist(run[0], run[run.length - 1]) + run.length > 2)
    .map((run) => [{ closed: false, nodes: run.map(cornerNode) }])
}

// Keeps only the points needed to follow a line within `tolerance` (Douglas–Peucker).
export function simplify(points: Point[], tolerance: number): Point[] {
  if (points.length < 3) return points
  const keep = new Array<boolean>(points.length).fill(false)
  keep[0] = keep[points.length - 1] = true
  const stack: [number, number][] = [[0, points.length - 1]]
  while (stack.length) {
    const [first, last] = stack.pop()!
    const a = points[first]
    const b = points[last]
    const length = dist(a, b)
    let worst = -1
    let far = tolerance
    for (let i = first + 1; i < last; i++) {
      const p = points[i]
      const d = length < 1e-9 ? dist(p, a) : Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / length
      if (d > far) {
        far = d
        worst = i
      }
    }
    if (worst > 0) {
      keep[worst] = true
      stack.push([first, worst], [worst, last])
    }
  }
  return points.filter((_, i) => keep[i])
}

// A line cut into its dashes or dots, as they are drawn: `pattern` is how long each dash and each gap is.
export function dashPieces(path: ShapePath, pattern: number[]): ShapePath[] {
  const [dash, gap] = pattern
  if (!(dash + gap > 0.05)) return [path]
  const pieces: ShapePath[] = []
  let current: PathNode[] | null = null
  // How much of the dash (or the gap) being drawn is left.
  let on = true
  let left = dash
  const start = (p: Point) => (current = [cornerNode(p)])
  const stop = () => {
    if (current) pieces.push({ closed: false, nodes: current })
    current = null
  }
  if (path.nodes.length) start(path.nodes[0])
  for (let i = 0; i < segmentCount(path); i++) {
    let rest = segmentAt(path, i)
    for (;;) {
      const { long, at } = lengthAt(rest, left)
      if (long <= left) {
        if (current) extend(current, rest)
        left -= long
        break
      }
      const [head, tail] = splitSegment(rest, at)
      if (current) extend(current, head)
      rest = tail
      on = !on
      left = on ? dash : gap
      if (on) start(tail.p0)
      else stop()
      // A dot: a dash with no length.
      if (on && dash === 0) {
        stop()
        on = false
        left = gap
      }
    }
  }
  stop()
  return pieces
}

function extend(nodes: PathNode[], s: Segment): void {
  nodes[nodes.length - 1].out = { ...s.p1 }
  nodes.push({ x: s.p3.x, y: s.p3.y, in: { ...s.p2 }, out: { x: s.p3.x, y: s.p3.y }, smooth: false })
}

// How long a curve is, and where along it `distance` from its start is.
function lengthAt(s: Segment, distance: number): { long: number; at: number } {
  const steps = isStraight(s) ? 1 : 64
  let long = 0
  let at = 1
  let last: Point = s.p0
  for (let k = 1; k <= steps; k++) {
    const p = pointOnSegment(s, k / steps)
    const d = dist(last, p)
    if (long <= distance && long + d > distance && d > 0) {
      const share = (distance - long) / d
      // A straight side made with handles on its ends runs slowly at them; its length goes evenly.
      at = steps === 1 ? evenly(share) : (k - 1 + share) / steps
    }
    long += d
    last = p
  }
  return { long, at }
}

// On a straight curve with its handles on its ends, where along it a share of its length is.
function evenly(share: number): number {
  let lo = 0
  let hi = 1
  for (let k = 0; k < 40; k++) {
    const t = (lo + hi) / 2
    if (t * t * (3 - 2 * t) < share) lo = t
    else hi = t
  }
  return (lo + hi) / 2
}

// The outline of a shape turned into a filled shape of its own, just as it is drawn: its thickness,
// dashes, ends and corners (pro: Outline Stroke). Null when it has no outline.
export function outlineArea(layer: ShapeLayer): ShapePath[] | null {
  const { outline, geometry } = layer
  if (!outline || outline.width <= 0) return null
  const w = Math.abs(layer.box.width)
  const h = Math.abs(layer.box.height)
  const inDesign = (points: Point[]) => points.map((p) => placeInDesign(p, layer.box))
  const polygonOf = (points: Point[]): Polygon => [inDesign(points).map((p): Pair => [p.x, p.y])]
  const arrows = hasArrow(geometry)
  const extra: Polygon[] = []
  // The line stops short of its arrow heads, and the heads join it as part of the shape.
  if (arrows) for (const l of arrowHeads(geometry, outline, w, h, new PointLines()).lines) if (l.length > 2) extra.push(polygonOf(l))

  const thin = thickThinPath(geometry, outline, w, h, new PointLines())
  if (thin) {
    const paths = cleanPaths(unionAll([...thin.lines.filter((l) => l.length > 2).map(polygonOf), ...extra]), [])
    return paths.length ? paths : null
  }

  const line = isLineShape(geometry)
  let own = designPaths(layer)
  if (arrows) own = shapePath(geometry, w, h, outline.width, new PointLines()).lines.map((l) => ({ closed: false, nodes: inDesign(l).map(cornerNode) }))
  const dash = outlineDash(outline)
  const drawn = dash ? own.flatMap((path) => dashPieces(path, dash.pattern)) : own
  const place = outlinePlace(geometry, outline)
  const cap = outlineCap(outline, line)
  const pen = penArea(drawn, place === 'middle' ? outline.width / 2 : outline.width, {
    corners: outline.corners ?? 'round',
    ends: cap === 'butt' ? 'flat' : cap,
    limit: MITER_LIMIT,
  })
  let area = extra.length ? polygonClipping.union(pen.area, ...extra) : pen.area
  if (place === 'inside') area = polygonClipping.intersection(area, shapeArea(layer))
  else if (place === 'outside') area = polygonClipping.difference(area, shapeArea(layer))
  const paths = cleanPaths(area, [...pen.from, ...own])
  return paths.length ? paths : null
}

function placeInDesign(p: Point, box: ShapeLayer['box']): Point {
  const x = p.x * (box.width < 0 ? -1 : 1)
  const y = p.y * (box.height < 0 ? -1 : 1)
  const cos = Math.cos(box.rotation)
  const sin = Math.sin(box.rotation)
  return { x: box.cx + x * cos - y * sin, y: box.cy + x * sin + y * cos }
}

// Collects what a shape traces as rows of points, with curves followed closely.
class PointLines implements PathSink {
  lines: Point[][] = []
  private add(x: number, y: number) {
    this.lines[this.lines.length - 1].push({ x, y })
  }
  moveTo(x: number, y: number) {
    this.lines.push([{ x, y }])
  }
  lineTo(x: number, y: number) {
    this.add(x, y)
  }
  bezierCurveTo(x1: number, y1: number, x2: number, y2: number, x: number, y: number) {
    const line = this.lines[this.lines.length - 1]
    const curve = { p0: line[line.length - 1], p1: { x: x1, y: y1 }, p2: { x: x2, y: y2 }, p3: { x, y } }
    const length = dist(curve.p0, curve.p1) + dist(curve.p1, curve.p2) + dist(curve.p2, curve.p3)
    const steps = Math.max(2, Math.min(600, Math.ceil(length / STEP)))
    for (let k = 1; k <= steps; k++) line.push(pointOnSegment(curve, k / steps))
  }
  closePath() {}
  // Lines have no round corners of this kind.
  roundRect() {}
  ellipse(cx: number, cy: number, rx: number, ry: number) {
    this.lines.push(Array.from({ length: 48 }, (_, i) => ({ x: cx + Math.cos((i / 48) * Math.PI * 2) * rx, y: cy + Math.sin((i / 48) * Math.PI * 2) * ry })))
  }
}

// The shape grown (or shrunk, when `amount` is below 0) by `amount` all round (pro: Offset Path): round
// parts stay round and corners stay corners. Null for lines, or when shrinking leaves nothing.
export function grownArea(layer: ShapeLayer, amount: number): ShapePath[] | null {
  if (!canFill(layer.geometry) || Math.abs(amount) < 1e-6) return null
  const area = shapeArea(layer)
  const own = designPaths(layer)
  const edge = penArea(own, Math.abs(amount), { corners: 'sharp', ends: 'round', limit: 4, tooLong: 'round' })
  const result = amount > 0 ? polygonClipping.union(area, edge.area) : polygonClipping.difference(area, edge.area)
  const paths = cleanPaths(result, [...edge.from, ...own])
  return paths.length ? paths : null
}
