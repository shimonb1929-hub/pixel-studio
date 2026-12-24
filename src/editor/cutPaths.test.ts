import { describe, expect, it } from 'vitest'
import { designPaths } from './combine.ts'
import { closeLine, cutAt, eraseShape, grownArea, joinLines, knife, nearestLine, outlineArea, shapeWithPaths, simplify } from './cutPaths.ts'
import { cornerNode, pathBounds, type ShapePath } from './path.ts'
import { photoPlacement } from './objects.ts'
import { applyAffine, boxMatrix } from './transform.ts'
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

describe('pieces of a shape with a photo inside', () => {
  const photo = { kind: 'photo' as const, canvas: { width: 200, height: 100 } as HTMLCanvasElement, zoom: 1.4, x: 0.3, y: -0.5 }

  // Where the top left and bottom right of the photo itself are in the design.
  function photoSpots(layer: ShapeLayer) {
    const { box, fill } = layer
    if (fill.kind !== 'photo') throw new Error('no photo')
    const at = photoPlacement(fill, Math.abs(box.width), Math.abs(box.height))
    const m = boxMatrix(box, 1, 1)
    return [[at.x, at.y], [at.x + at.width, at.y + at.height]].map(([x, y]) => applyAffine(m, { x: x / Math.abs(box.width) + 0.5, y: y / Math.abs(box.height) + 0.5 }))
  }

  it.each([
    { cx: 50, cy: 50, width: 100, height: 60, rotation: 0 },
    { cx: 50, cy: 50, width: -100, height: 60, rotation: 0.6 },
    { cx: 50, cy: 50, width: 100, height: -60, rotation: -1.1 },
  ])('keeps the photo where it was, turned and mirrored the same (%o)', (box) => {
    const whole = { ...shape({}, box), fill: photo }
    const pieces = knife(whole, { x: 45, y: -200 }, { x: 60, y: 300 })!
    expect(pieces).toHaveLength(2)
    for (const piece of pieces) {
      const made = shapeWithPaths(whole, piece, 'n', 'Piece')
      expect(Math.sign(made.box.width)).toBe(Math.sign(box.width))
      expect(Math.sign(made.box.height)).toBe(Math.sign(box.height))
      photoSpots(made).forEach((spot, i) => {
        expect(spot.x).toBeCloseTo(photoSpots(whole)[i].x, 3)
        expect(spot.y).toBeCloseTo(photoSpots(whole)[i].y, 3)
      })
      const [was, now] = [pathBounds(piece[0])!, bounds(designPaths(made))]
      expect(now.minX).toBeCloseTo(was.minX, 3)
      expect(now.maxY).toBeCloseTo(was.maxY, 3)
    }
  })
})
