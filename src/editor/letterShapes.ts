import polygonClipping, { type MultiPolygon, type Polygon, type Ring } from 'polygon-clipping'
import { flatten } from './combine.ts'
import { cleanPaths } from './curveBack.ts'
import { cornerNode, mapPath, type PathNode, type ShapePath } from './path.ts'
import { letterOutline } from './pdfLetters.ts'
import type { TextLayer } from './types.ts'
import { placeLetters } from '../text/letterPlaces.ts'

// The letters of a text as the outlines the font's designer drew, exactly where they show: perfect
// curves with few points, best for logos.

// The outlines of a letter from its drawing commands ("x y m", "x y l", "a b c d x y c", "h").
export function readOutline(drawing: string): ShapePath[] {
  const paths: ShapePath[] = []
  let nodes: PathNode[] = []
  const numbers: number[] = []
  const close = () => {
    // The last point often comes back to the first: one point is enough.
    const first = nodes[0]
    const last = nodes[nodes.length - 1]
    if (nodes.length > 1 && Math.hypot(first.x - last.x, first.y - last.y) < 1e-3) {
      first.in = last.in
      nodes.pop()
    }
    if (nodes.length > 1) paths.push({ closed: true, nodes })
    nodes = []
  }
  for (const word of drawing.split(/\s+/)) {
    if (!word) continue
    if (/^[-\d.]/.test(word)) {
      numbers.push(Number(word))
      continue
    }
    const v = numbers.splice(0)
    if (word === 'm') {
      close()
      nodes = [cornerNode({ x: v[0], y: v[1] })]
    } else if (word === 'l') nodes.push(cornerNode({ x: v[0], y: v[1] }))
    else if (word === 'c') {
      const last = nodes[nodes.length - 1]
      if (last) last.out = { x: v[0], y: v[1] }
      nodes.push({ x: v[4], y: v[5], in: { x: v[2], y: v[3] }, out: { x: v[4], y: v[5] }, smooth: false })
    } else if (word === 'h') close()
  }
  close()
  return paths.map((path) => ({ ...path, nodes: path.nodes.map((n) => ({ ...n, smooth: flows(n) })) }))
}

// Whether the curve goes straight through a point without a corner.
function flows(n: PathNode): boolean {
  const [ax, ay, bx, by] = [n.x - n.in.x, n.y - n.in.y, n.out.x - n.x, n.out.y - n.y]
  const [a, b] = [Math.hypot(ax, ay), Math.hypot(bx, by)]
  return a > 1e-6 && b > 1e-6 && (ax * bx + ay * by) / (a * b) > 0.9995
}

const turning = (ring: Ring) => ring.reduce((sum, [x, y], i) => sum + x * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * y, 0)

// A letter is often drawn from parts that lie over each other, all filled. Those become one outline;
// a letter without them stays exactly as it is.
export function filledLetter(paths: ShapePath[]): ShapePath[] {
  if (paths.length < 2) return paths
  const parts = paths.map((path) => {
    const ring = flatten(path)
    return { ring, way: Math.sign(turning(ring)), box: boxOf([ring]) }
  })
  const over = parts.some((a, i) => parts.some((b, k) => k > i && a.way === b.way && boxesTouch(a.box, b.box) && polygonClipping.intersection([a.ring], [b.ring]).length > 0))
  if (!over) return paths
  // Every place, with how many outlines go around it one way less the other way: it is filled where
  // that isn't nothing.
  let cells: { area: MultiPolygon; around: number }[] = []
  let covered: MultiPolygon = []
  for (const { ring, way } of parts) {
    const next: typeof cells = []
    for (const cell of cells) {
      const inside = polygonClipping.intersection(cell.area, [ring])
      const outside = polygonClipping.difference(cell.area, [ring])
      if (inside.length) next.push({ area: inside, around: cell.around + way })
      if (outside.length) next.push({ area: outside, around: cell.around })
    }
    const alone = covered.length ? polygonClipping.difference([ring], covered) : [[ring]]
    if (alone.length) next.push({ area: alone, around: way })
    covered = covered.length ? polygonClipping.union(covered, [ring]) : [[ring]]
    cells = next
  }
  const filled = cells.filter((c) => c.around !== 0).map((c) => c.area)
  return filled.length ? cleanPaths(polygonClipping.union(filled[0], ...filled.slice(1)), paths) : paths
}

type Box = [number, number, number, number]

function boxOf(rings: Ring[]): Box {
  const box: Box = [Infinity, Infinity, -Infinity, -Infinity]
  for (const ring of rings)
    for (const [x, y] of ring) {
      box[0] = Math.min(box[0], x)
      box[1] = Math.min(box[1], y)
      box[2] = Math.max(box[2], x)
      box[3] = Math.max(box[3], y)
    }
  return box
}

const boxesTouch = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]

interface Solid {
  paths: ShapePath[]
  area: MultiPolygon
  box: Box
}

function solidOf(paths: ShapePath[]): Solid {
  const rings = paths.map((p): Polygon => [flatten(p)])
  const [first, ...rest] = rings
  return {
    paths,
    area: rest.length ? polygonClipping.xor(first, ...rest) : [first],
    box: boxOf(rings.map(([ring]) => ring)),
  }
}

const touch = (a: Solid, b: Solid) => boxesTouch(a.box, b.box) && polygonClipping.intersection(a.area, b.area).length > 0

// Outlines that lie over each other become one, so they don't cut holes into each other. The rest stay
// exactly as they are.
export function mergeSolids(groups: ShapePath[][]): ShapePath[] {
  let solids = groups.filter((g) => g.length).map(solidOf)
  const done: Solid[] = []
  while (solids.length) {
    const [first, ...others] = solids
    const over = others.filter((o) => touch(first, o))
    if (!over.length) {
      done.push(first)
      solids = others
      continue
    }
    const all = [first, ...over]
    const paths = cleanPaths(polygonClipping.union(first.area, ...over.map((o) => o.area)), all.flatMap((s) => s.paths))
    solids = [solidOf(paths), ...others.filter((o) => !over.includes(o))]
  }
  return done.flatMap((s) => s.paths)
}

const bar = ({ x, y, width, height }: { x: number; y: number; width: number; height: number }): ShapePath => ({
  closed: true,
  nodes: [cornerNode({ x, y }), cornerNode({ x: x + width, y }), cornerNode({ x: x + width, y: y + height }), cornerNode({ x, y: y + height })],
})

// The browser stands straight letters on a whole pixel, which keeps them crisp. So do the shapes.
function onPixel(matrix: DOMMatrix): DOMMatrix {
  if (Math.abs(matrix.b) < 1e-9 && Math.abs(matrix.c) < 1e-9) matrix.f = Math.round(matrix.f)
  return matrix
}

// The outlines of the text's letters and lines, in the design, sorted by color. Null when some letter
// isn't in a font file (an emoji), or is made bolder than its font.
export async function letterShapes(layer: TextLayer, crisp = true): Promise<{ color: string; paths: ShapePath[] }[] | null> {
  const placed = placeLetters(layer)
  const colors = new Map<string, ShapePath[][]>()
  const add = (color: string, group: ShapePath[], matrix: DOMMatrix) => {
    const all = colors.get(color) ?? []
    colors.set(color, all)
    all.push(group.map((path) => mapPath(path, (p) => matrix.transformPoint(p))))
  }
  for (const letter of placed.letters) {
    const outline = await letterOutline(letter.text, letter.style)
    if (!outline || outline.bolder) return null
    const paths = readOutline(outline.path)
    if (paths.length) add(letter.style.color, filledLetter(paths), crisp ? onPixel(placed.matrix.multiply(letter.matrix)) : placed.matrix.multiply(letter.matrix))
  }
  for (const line of placed.bars) add(line.color, [bar(line)], placed.matrix)
  return [...colors].map(([color, groups]) => ({ color, paths: mergeSolids(groups) }))
}
