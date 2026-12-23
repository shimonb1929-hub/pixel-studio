import { describe, expect, it } from 'vitest'
import { closeLine, cutAt, designPaths, eraseShape, grownArea, joinLines, knife, nearestLine, outlineArea, shapeWithPaths, simplify } from './cutPaths.ts'
import { cornerNode, pathBounds, type ShapePath } from './path.ts'
import type { ShapeGeometry, ShapeLayer } from './types.ts'

function shape(geometry: Partial<ShapeGeometry>, box = { cx: 50, cy: 50, width: 100, height: 60, rotation: 0 }, outline: ShapeLayer['outline'] = null): ShapeLayer {
  return {
    id: 's',
    kind: 'shape',
    name: 'Shape',
    visible: true,
    opacity: 1,
    locked: false,
    adjust: null,
    box,
    geometry: { type: 'rectangle', corners: 0, sides: 5, arrow: false, ...geometry },
    fill: { kind: 'color', color: '#3b5bfd' },
    outline,
  }
}

const line = (points: [number, number][]): ShapePath => ({ closed: false, nodes: points.map(([x, y]) => cornerNode({ x, y })) })
const bounds = (paths: ShapePath[]) => {
  const all = paths.map((p) => pathBounds(p)!)
  return { minX: Math.min(...all.map((b) => b.minX)), maxX: Math.max(...all.map((b) => b.maxX)), minY: Math.min(...all.map((b) => b.minY)), maxY: Math.max(...all.map((b) => b.maxY)) }
}

describe('cutting and joining lines', () => {
  const rect = shape({}, { cx: 50, cy: 50, width: 100, height: 60, rotation: 0 }, { color: '#000000', width: 4 })

  it('finds where a click lands on a line', () => {
    expect(nearestLine(rect, { x: 50, y: 21 }, 3)).toMatchObject({ path: 0 })
    expect(nearestLine(rect, { x: 50, y: 50 }, 3)).toBeNull()
  })

  it('opens a closed shape where it is cut, into one line that starts and ends there', () => {
    const where = nearestLine(rect, { x: 50, y: 20 }, 3)!
    const [[opened]] = cutAt(rect, where)!
    expect(opened.closed).toBe(false)
    expect(opened.nodes[0].x).toBeCloseTo(50)
    expect(opened.nodes[opened.nodes.length - 1].x).toBeCloseTo(50)
    expect(opened.nodes).toHaveLength(6)
  })

  it('cuts an open line into two', () => {
    const open = shapeWithPaths(rect, [line([[0, 0], [100, 0]])], 'l', 'Line')
    const pieces = cutAt(open, nearestLine(open, { x: 30, y: 1 }, 3)!)!
    expect(pieces).toHaveLength(2)
    expect(bounds(pieces[0]).maxX).toBeCloseTo(30)
    expect(bounds(pieces[1]).minX).toBeCloseTo(30)
  })

  it('cuts a filled shape in two along a dragged line, and nothing when the line misses it', () => {
    const pieces = knife(rect, { x: 50, y: 0 }, { x: 50, y: 100 })!
    expect(pieces).toHaveLength(2)
    const sides = pieces.map(bounds).sort((a, b) => a.minX - b.minX)
    expect(sides[0].minX).toBeCloseTo(0)
    expect(sides[0].maxX).toBeCloseTo(50)
    expect(sides[1].maxX).toBeCloseTo(100)
    expect(knife(rect, { x: 200, y: 0 }, { x: 200, y: 100 })).toBeNull()
  })

  it('cuts an open line wherever a dragged line crosses it', () => {
    const open = shapeWithPaths(rect, [line([[0, 0], [100, 0], [100, 100]])], 'l', 'Line')
    expect(knife(open, { x: 50, y: -10 }, { x: 50, y: 10 })).toHaveLength(2)
    expect(knife(open, { x: 50, y: -10 }, { x: 120, y: 60 })).toHaveLength(3)
  })

  it('joins two lines at their nearest ends, and closes a line into a shape', () => {
    const joined = joinLines(line([[0, 0], [10, 0]]), line([[20, 5], [10, 0]]))
    expect(joined.nodes.map((n) => [n.x, n.y])).toEqual([
      [0, 0],
      [10, 0],
      [20, 5],
    ])
    const closed = closeLine(line([[0, 0], [10, 0], [10, 10], [0, 0]]))
    expect(closed.closed).toBe(true)
    expect(closed.nodes).toHaveLength(3)
  })

  it('rubs out part of a filled shape, and splits a line where it is rubbed out', () => {
    const left = eraseShape(rect, [{ x: 50, y: 0 }, { x: 50, y: 100 }], 10)!
    expect(left).toHaveLength(1)
    // One shape with two pieces, with a gap of 20 in the middle.
    expect(left[0]).toHaveLength(2)
    const open = shapeWithPaths(rect, [line([[0, 0], [100, 0]])], 'l', 'Line')
    const pieces = eraseShape(open, [{ x: 50, y: -20 }, { x: 50, y: 20 }], 5)!
    expect(pieces).toHaveLength(2)
    expect(bounds(pieces[0]).maxX).toBeLessThan(46)
    expect(eraseShape(rect, [{ x: 300, y: 300 }], 5)).toBeNull()
    expect(eraseShape(rect, [{ x: -50, y: 50 }, { x: 150, y: 50 }], 60)).toEqual([])
  })

  it('turns an outline into a shape as wide as it, and grows or shrinks a shape all round', () => {
    const ring = outlineArea(rect)!
    const b = bounds(ring)
    expect(b.minX).toBeCloseTo(-2, 0)
    expect(b.maxX).toBeCloseTo(102, 0)
    // A ring: the outside and the hole.
    expect(ring).toHaveLength(2)
    const grown = bounds(grownArea(rect, 10)!)
    expect(grown.minX).toBeCloseTo(-10, 0)
    expect(grown.maxY).toBeCloseTo(90, 0)
    const shrunk = bounds(grownArea(rect, -10)!)
    expect(shrunk.minX).toBeCloseTo(10, 0)
    expect(grownArea(rect, -40)).toBeNull()
  })

  it('keeps the arrow heads when a line turns into a shape', () => {
    // A line 100 long and 4 thick at y = 50: each head is 14 long and 16.8 across.
    for (const arrowLook of [undefined, 'open', 'dot', 'bar'] as const) {
      const arrow = shape({ type: 'line', arrow: true, arrowStart: true, ...(arrowLook ? { arrowLook } : {}) }, { cx: 50, cy: 50, width: 100, height: 4, rotation: 0 }, { color: '#000000', width: 4 })
      const area = outlineArea(arrow)!
      expect(area).toHaveLength(1)
      const b = bounds(area)
      expect(b.minX).toBeCloseTo(0, 0)
      expect(b.maxX).toBeCloseTo(100, 0)
      expect(b.maxY - b.minY).toBeCloseTo(arrowLook === 'dot' ? 10.1 : 16.8, 0)
    }
  })

  it('keeps a turned shape in place when made from outlines in the design', () => {
    const turned = shape({}, { cx: 200, cy: 100, width: 80, height: 40, rotation: 0.5 })
    const again = shapeWithPaths(turned, designPaths(turned), 'x', 'X')
    expect(again.box.cx).toBeCloseTo(200)
    expect(again.box.cy).toBeCloseTo(100)
    expect(Math.abs(again.box.width)).toBeCloseTo(80)
    expect(again.box.rotation).toBeCloseTo(0.5)
  })

  it('keeps only the points a line needs', () => {
    const points = Array.from({ length: 50 }, (_, i) => ({ x: i, y: 0 }))
    expect(simplify(points, 0.1)).toHaveLength(2)
  })
})
