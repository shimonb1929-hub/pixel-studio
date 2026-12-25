import { describe, expect, it } from 'vitest'
import { shapeArea } from './combine.ts'
import { areaOf, joinPieces, NOTHING_BUILT, pieceAt, piecesOf, splitAll, takeAway, withBuilt } from './pieces.ts'
import type { EditorDocument, ShapeLayer } from './types.ts'

function square(id: string, x: number, y: number, size: number, type: 'rectangle' | 'ellipse' = 'rectangle'): ShapeLayer {
  return {
    id,
    kind: 'shape',
    name: id,
    visible: true,
    opacity: 1,
    locked: false,
    adjust: null,
    box: { cx: x + size / 2, cy: y + size / 2, width: size, height: size, rotation: 0 },
    geometry: { type, corners: 0, sides: 6, arrow: false },
    fill: { kind: 'color', color: '#ff0000' },
    outline: null,
  }
}

const size = (shape: ShapeLayer) =>
  shapeArea(shape).reduce((sum, poly) => sum + poly.reduce((s, ring, i) => s + (i ? -1 : 1) * Math.abs(ring.reduce((a, [x, y], k) => a + x * ring[(k + 1) % ring.length][1] - ring[(k + 1) % ring.length][0] * y, 0) / 2), 0), 0)
const design = (layers: ShapeLayer[]): EditorDocument => ({ id: 'd', name: 'x', width: 400, height: 400, layers, activeLayerId: '', selection: null }) as unknown as EditorDocument
const name = (n: number) => `Shape ${n + 1}`
const a = square('a', 0, 0, 100)
const b = square('b', 50, 50, 100)

describe('building from pieces', () => {
  it('two overlapping squares are three pieces', () => {
    const pieces = piecesOf([a, b])!
    expect(pieces.map((p) => p.covers).sort()).toEqual([[0], [0, 1], [1]])
    expect(pieces[pieceAt(pieces, { x: 75, y: 75 })!].covers).toEqual([0, 1])
    expect(pieceAt(pieces, { x: 140, y: 10 })).toBeNull()
  })

  it('joins brushed pieces with the look of the first, and leaves the rest', () => {
    const pieces = piecesOf([a, b])!
    const at = (x: number, y: number) => pieceAt(pieces, { x, y })!
    const { doc, made } = withBuilt(design([a, b]), ['a', 'b'], pieces, joinPieces(pieces, NOTHING_BUILT, [at(10, 10), at(75, 75)]), name)
    expect(doc.layers).toHaveLength(2)
    const [rest, joined] = doc.layers as ShapeLayer[]
    expect(rest.id).toBe('b')
    expect(size(rest)).toBeCloseTo(7500, 1)
    expect(made).toEqual([joined.id])
    expect(joined.geometry.path!.nodes).toHaveLength(4)
    expect(size(joined)).toBeCloseTo(10000, 1)
  })

  it('takes pieces away, and shapes nobody touched stay as they were', () => {
    const c = square('c', 300, 300, 40)
    const pieces = piecesOf([a, b, c])!
    const build = takeAway(pieces, NOTHING_BUILT, [pieceAt(pieces, { x: 75, y: 75 })!])
    const { doc } = withBuilt(design([a, b, c]), ['a', 'b', 'c'], pieces, build, name)
    expect(doc.layers.map((l) => l.id)).toEqual(['a', 'b', 'c'])
    expect(doc.layers[2]).toBe(c)
    expect(size(doc.layers[0] as ShapeLayer)).toBeCloseTo(7500, 1)
    // Brushed again, the empty place can be filled back in.
    expect(joinPieces(pieces, build, [build.gone[0]]).gone).toEqual([])
  })

  it('fills an empty space closed in by shapes', () => {
    const wide = { width: 120, height: 20 }
    const tall = { width: 20, height: 120 }
    const bar = (id: string, cx: number, cy: number, box: typeof wide) => ({ ...a, id, box: { cx, cy, ...box, rotation: 0 } })
    const frame = [bar('t', 100, 50, wide), bar('d', 100, 150, wide), bar('l', 50, 100, tall), bar('r', 150, 100, tall)]
    const pieces = piecesOf(frame)!
    const middle = pieceAt(pieces, { x: 100, y: 100 })!
    expect(pieces[middle].covers).toEqual([])
    expect(takeAway(pieces, NOTHING_BUILT, [middle])).toBe(NOTHING_BUILT)
    const { doc } = withBuilt(design(frame), frame.map((l) => l.id), pieces, joinPieces(pieces, NOTHING_BUILT, [middle]), name)
    expect(doc.layers).toHaveLength(5)
    expect(size(doc.layers[4] as ShapeLayer)).toBeCloseTo(6400, 0)
  })

  it('any mix of pieces of five circles comes out whole, with clean curves', () => {
    const circles = [0, 1, 2, 3, 4].map((i) => square(`c${i}`, 100 + 47.3 * Math.cos(i * 1.2566 + 0.1), 100 + 47.3 * Math.sin(i * 1.2566 + 0.1), 120, 'ellipse'))
    const pieces = piecesOf(circles)!
    expect(pieces.length).toBeGreaterThan(15)
    for (let round = 1; round <= 24; round++) {
      const some = pieces.flatMap((_, i) => (((i * 7 + round * 13) % 5) < 1 + (round % 4) ? [i] : []))
      const { doc } = withBuilt(design(circles), circles.map((c) => c.id), pieces, joinPieces(pieces, NOTHING_BUILT, some), name)
      const joined = doc.layers[doc.layers.length - 1] as ShapeLayer
      const wanted = some.reduce((sum, i) => sum + areaOf(pieces, [i]).reduce((s, [ring]) => s + Math.abs(ring.reduce((t, [x, y], k) => t + x * ring[(k + 1) % ring.length][1] - ring[(k + 1) % ring.length][0] * y, 0) / 2), 0), 0)
      expect(Math.abs(size(joined) - wanted)).toBeLessThan(3)
      const nodes = [joined.geometry.path!, ...(joined.geometry.parts ?? [])].reduce((n, p) => n + p.nodes.length, 0)
      expect(nodes).toBeLessThan(120)
    }
  })

  it('splits everything where it crosses', () => {
    const pieces = piecesOf([a, b])!
    const { doc, made } = withBuilt(design([a, b]), ['a', 'b'], pieces, splitAll(pieces), name)
    expect(made).toHaveLength(3)
    expect(doc.layers).toHaveLength(3)
  })
})
