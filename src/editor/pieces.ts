import polygonClipping, { type MultiPolygon, type Polygon, type Ring } from 'polygon-clipping'
import { designPaths, shapeArea } from './combine.ts'
import { cleanPaths } from './curveBack.ts'
import { shapeWithPaths } from './cutPaths.ts'
import { createId } from './document.ts'
import { tidyGroups } from './layers.ts'
import type { EditorDocument, Point, ShapeLayer } from './types.ts'

// Building a shape from pieces, as in Illustrator's Shape Builder and Pathfinder Divide, in plain
// words: where the picked shapes cross, they fall into pieces, like a stained glass window. Brush over
// pieces to make them one shape, click one to make it a shape of its own, or take pieces away.
// Shapes nobody touched stay exactly as they were.

// One piece: a single area, and which of the picked shapes cover it (their places in the list, bottom
// first). An empty space closed in between the shapes is a piece too, covered by none.
export interface Piece {
  area: Polygon
  covers: number[]
}

// What was done so far: pieces joined into one shape (with the look of one of the picked shapes),
// and pieces taken away.
export interface Build {
  groups: { pieces: number[]; look: number }[]
  gone: number[]
}

export const NOTHING_BUILT: Build = { groups: [], gone: [] }

// More pieces than this are too small and many to brush over.
export const MOST_PIECES = 400
// Anything thinner than this (in design pixels) is only left over from working things out.
const THIN = 0.01

function ringArea(ring: Ring): number {
  let sum = 0
  for (let i = 0; i < ring.length; i++) {
    const [ax, ay] = ring[i]
    const [bx, by] = ring[(i + 1) % ring.length]
    sum += ax * by - bx * ay
  }
  return Math.abs(sum) / 2
}

function ringLength(ring: Ring): number {
  let sum = 0
  for (let i = 0; i < ring.length; i++) sum += Math.hypot(ring[i][0] - ring[(i + 1) % ring.length][0], ring[i][1] - ring[(i + 1) % ring.length][1])
  return sum
}

const isSliver = (ring: Ring) => ringArea(ring) < (THIN * ringLength(ring)) / 2

// Without the hair-thin leftovers, both pieces and holes.
function tidy(area: MultiPolygon): MultiPolygon {
  return area.filter(([outside]) => !isSliver(outside)).map(([outside, ...holes]) => [outside, ...holes.filter((h) => !isSliver(h))])
}

function together(areas: MultiPolygon): MultiPolygon {
  const [first, ...rest] = areas
  return first ? tidy(rest.length ? polygonClipping.union(first, ...rest) : [first]) : []
}

// All the pieces the shapes fall into, bottom shape first. Null when there would be too many.
export function piecesOf(shapes: ShapeLayer[]): Piece[] | null {
  let cells: { area: MultiPolygon; covers: number[] }[] = []
  const areas = shapes.map(shapeArea)
  for (const [i, area] of areas.entries()) {
    const next: typeof cells = []
    for (const cell of cells) {
      const inside = tidy(polygonClipping.intersection(cell.area, area))
      if (!inside.length) {
        next.push(cell)
        continue
      }
      next.push({ area: inside, covers: [...cell.covers, i] })
      const outside = tidy(polygonClipping.difference(cell.area, area))
      if (outside.length) next.push({ area: outside, covers: cell.covers })
    }
    const alone = tidy(i ? polygonClipping.difference(area, ...areas.slice(0, i)) : area)
    if (alone.length) next.push({ area: alone, covers: [i] })
    if (next.reduce((n, c) => n + c.area.length, 0) > MOST_PIECES) return null
    cells = next
  }
  const pieces = cells.flatMap((c) => c.area.map((area): Piece => ({ area, covers: c.covers })))
  // Empty spaces closed in by the shapes.
  const [first, ...rest] = areas
  const all = first ? tidy(rest.length ? polygonClipping.union(first, ...rest) : first) : []
  const holes = all.flatMap(([, ...inner]) => inner.map((ring): Polygon => [ring]))
  for (const hole of holes) for (const area of tidy(polygonClipping.difference(hole, all))) pieces.push({ area, covers: [] })
  return pieces
}

// The shape a piece shows the look of: the top one there. Null for an empty space.
const topOf = (piece: Piece) => (piece.covers.length ? piece.covers[piece.covers.length - 1] : null)

export function pieceAt(pieces: Piece[], p: Point): number | null {
  const inside = (ring: Ring) => {
    let odd = false
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i]
      const [xj, yj] = ring[j]
      if (yi > p.y !== yj > p.y && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi) + xi) odd = !odd
    }
    return odd
  }
  const at = pieces.findIndex(({ area: [outside, ...holes] }) => inside(outside) && !holes.some(inside))
  return at < 0 ? null : at
}

// Every piece that goes along with this one: the ones already joined with it.
export function joinedWith(build: Build, piece: number): number[] {
  return build.groups.find((g) => g.pieces.includes(piece))?.pieces ?? [piece]
}

// Makes one shape of the brushed pieces, in the order they were brushed: it looks like the first.
export function joinPieces(pieces: Piece[], build: Build, brushed: number[]): Build {
  if (!brushed.length) return build
  const all = [...new Set(brushed.flatMap((p) => joinedWith(build, p)))]
  const looks = brushed.map((p) => build.groups.find((g) => g.pieces.includes(p))?.look ?? topOf(pieces[p]))
  const look = looks.find((l) => l !== null) ?? 0
  return {
    groups: [...build.groups.filter((g) => !g.pieces.some((p) => all.includes(p))), { pieces: all, look }],
    gone: build.gone.filter((p) => !all.includes(p)),
  }
}

export function takeAway(pieces: Piece[], build: Build, brushed: number[]): Build {
  const all = [...new Set(brushed.flatMap((p) => joinedWith(build, p)))].filter((p) => !build.gone.includes(p))
  // An empty space that was never filled has nothing to take away.
  const real = all.filter((p) => pieces[p].covers.length || build.groups.some((g) => g.pieces.includes(p)))
  if (!real.length) return build
  return {
    groups: build.groups.filter((g) => !g.pieces.some((p) => real.includes(p))),
    gone: [...build.gone, ...real.filter((p) => pieces[p].covers.length)],
  }
}

// Every piece a shape of its own, each looking as it does now.
export function splitAll(pieces: Piece[]): Build {
  return { groups: pieces.flatMap((p, i) => (p.covers.length ? [{ pieces: [i], look: topOf(p)! }] : [])), gone: [] }
}

// The outline of some pieces together.
export function areaOf(pieces: Piece[], which: number[]): MultiPolygon {
  return together(which.map((i) => pieces[i].area))
}

function madeFrom(look: ShapeLayer, area: MultiPolygon, from: ShapeLayer[], id: string, name: string): ShapeLayer | null {
  const paths = cleanPaths(area, from.flatMap(designPaths))
  if (!paths.length) return null
  const made = shapeWithPaths(look, paths, id, name)
  delete made.linked
  delete made.everyPage
  return made
}

// The design with what was built: the new shapes just above the picked ones, which lose the parts that
// went into them or were taken away. `made` are the new shapes, or what is left of the old ones.
export function withBuilt(doc: EditorDocument, ids: string[], pieces: Piece[], build: Build, nameOf: (n: number) => string): { doc: EditorDocument; made: string[] } {
  if (!build.groups.length && !build.gone.length) return { doc, made: ids }
  const shapes = doc.layers.filter((l): l is ShapeLayer => ids.includes(l.id) && l.kind === 'shape')
  const used = [...build.gone, ...build.groups.flatMap((g) => g.pieces)]
  const left = new Map<string, ShapeLayer | null>()
  shapes.forEach((shape, i) => {
    const mine = used.filter((p) => pieces[p].covers.includes(i))
    if (!mine.length) return void left.set(shape.id, shape)
    const rest = areaOf(pieces, pieces.flatMap((p, k) => (p.covers.includes(i) && !used.includes(k) ? [k] : [])))
    left.set(shape.id, rest.length ? madeFrom(shape, rest, shapes, shape.id, shape.name) : null)
  })
  const fresh = build.groups.flatMap((g, i) => {
    const made = madeFrom(shapes[g.look], areaOf(pieces, g.pieces), shapes, createId('layer'), nameOf(i))
    return made ? [made] : []
  })
  const top = shapes[shapes.length - 1]?.id
  const layers = doc.layers.flatMap((l) => {
    const now = left.has(l.id) ? left.get(l.id) : l
    return [...(now ? [now] : []), ...(l.id === top ? fresh : [])]
  })
  const made = fresh.length ? fresh.map((l) => l.id) : shapes.flatMap((s) => (left.get(s.id) ? [s.id] : []))
  return { doc: tidyGroups({ ...doc, layers, activeLayerId: made[made.length - 1] ?? '', selection: null }), made }
}
