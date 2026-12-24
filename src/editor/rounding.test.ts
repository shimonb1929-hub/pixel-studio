import { describe, expect, it } from 'vitest'
import { cornerNode, geometryToPath, segmentAt, segmentCount, pointOnSegment, type ShapePath } from './path.ts'
import { designPaths, shapeArea } from './combine.ts'
import { fillRule, hasCorners } from './objects.ts'
import { isRounded, roundPath, slicedEllipse } from './rounding.ts'
import { isWarped, warpedPaths } from './warp.ts'
import type { ShapeGeometry, ShapeLayer } from './types.ts'

const box = (points: [number, number][], closed = true): ShapePath => ({ closed, nodes: points.map(([x, y]) => cornerNode({ x, y })) })
const square = box([[0, 0], [100, 0], [100, 100], [0, 100]])
const shape = (geometry: Partial<ShapeGeometry>, width = 100, height = 100) =>
  ({ id: 's', kind: 'shape', box: { cx: 50, cy: 50, width, height, rotation: 0 }, geometry: { type: 'star', corners: 0, sides: 5, arrow: false, ...geometry }, fill: { kind: 'color', color: '#000000' }, outline: null }) as unknown as ShapeLayer
const area = (layer: ShapeLayer) =>
  shapeArea(layer).reduce((sum, poly) => sum + poly.reduce((s, ring, i) => s + (i ? -1 : 1) * Math.abs(ring.reduce((a, [x, y], k) => a + x * ring[(k + 1) % ring.length][1] - ring[(k + 1) % ring.length][0] * y, 0) / 2), 0), 0)

describe('round corners', () => {
  it('rounds a square exactly as a rectangle rounds itself', () => {
    const round = roundPath(square, () => 20)
    expect(round.nodes).toHaveLength(8)
    const own = geometryToPath({ type: 'rectangle', corners: 0.4, sides: 4, arrow: false }, 100, 100, [])
    const mine = round.nodes.map((n) => [n.x - 50, n.y - 50].map((v) => Math.round(v * 10) / 10).join())
    for (const n of own.nodes) expect(mine).toContain([n.x * 100, n.y * 100].map((v) => Math.round(v * 10) / 10).join())
    // The middle of a round corner is a real arc.
    const s = segmentAt(round, 0)
    const m = pointOnSegment(s, 0.5)
    expect(Math.hypot(m.x - 20, m.y - 20)).toBeCloseTo(20, 1)
  })

  it('never takes more than the sides have, and leaves line ends alone', () => {
    const all = roundPath(square, () => 500)
    for (const n of all.nodes) expect(Math.min(Math.abs(n.x - 50), Math.abs(n.y - 50))).toBeLessThan(0.1)
    const zigzag = roundPath(box([[0, 0], [50, 50], [100, 0]], false), () => 10)
    expect(zigzag.nodes).toHaveLength(4)
    expect(zigzag.nodes[0]).toMatchObject({ x: 0, y: 0 })
    expect(zigzag.nodes[3]).toMatchObject({ x: 100, y: 0 })
  })

  it('rounds only corners, also where a curve meets a side', () => {
    const half: ShapePath = { closed: true, nodes: [cornerNode({ x: 0, y: 50 }), { x: 50, y: 0, in: { x: 20, y: 0 }, out: { x: 80, y: 0 }, smooth: true }, cornerNode({ x: 100, y: 50 })] }
    const round = roundPath(half, (n) => (n.smooth ? 0 : 8))
    expect(round.nodes).toHaveLength(5)
    for (let i = 0; i < segmentCount(round); i++) expect(Object.values(segmentAt(round, i)).every((p) => Number.isFinite(p.x + p.y))).toBe(true)
  })

  it('a star gets round, spikier and stays itself; one corner can have its own roundness', () => {
    const star = shape({})
    expect(isWarped(star.geometry)).toBe(false)
    const round = shape({ round: 0.3 })
    expect(isWarped(round.geometry)).toBe(true)
    expect(designPaths(round)[0].nodes).toHaveLength(20)
    expect(area(shape({ inner: 0.2 }))).toBeLessThan(area(star))
    const one: ShapePath = { closed: true, nodes: [{ ...cornerNode({ x: -0.5, y: -0.5 }), round: 0.5 }, cornerNode({ x: 0.5, y: -0.5 }), cornerNode({ x: 0, y: 0.5 })] }
    const path = shape({ type: 'path', path: one })
    expect(isRounded(path.geometry)).toBe(true)
    expect(designPaths(path)[0].nodes).toHaveLength(4)
    expect(hasCorners(path.geometry)).toBe(true)
  })
})

describe('slices and holes', () => {
  it('a quarter, a half and a ring have the area they should', () => {
    const whole = Math.PI * 2500
    expect(area(shape({ type: 'ellipse', slice: 0.25 }))).toBeGreaterThan(0)
    expect(slicedEllipse({ type: 'ellipse', corners: 0, sides: 5, arrow: false, slice: 0.5 })).toHaveLength(1)
    expect(area(shape({ type: 'ellipse', hole: 0.5 })) / whole).toBeCloseTo(0.75, 2)
    expect(area(shape({ type: 'ellipse', hole: 0.5, slice: 0.5 })) / whole).toBeCloseTo(0.375, 2)
    expect(fillRule({ type: 'ellipse', corners: 0, sides: 5, arrow: false, hole: 0.5 })).toBe('evenodd')
  })
})

describe('slanted and narrower', () => {
  it('keeps the few points and fills the same box', () => {
    for (const kind of ['slant', 'narrow'] as const) {
      const [path] = warpedPaths({ type: 'rectangle', corners: 0, sides: 4, arrow: false, warp: { kind, amount: 0.5 } }, 100, 100, [])
      expect(path.nodes).toHaveLength(4)
      expect(Math.min(...path.nodes.map((n) => n.x))).toBeCloseTo(-0.5)
      expect(Math.max(...path.nodes.map((n) => n.x))).toBeCloseTo(0.5)
    }
  })
})
