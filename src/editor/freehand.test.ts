import { describe, expect, it } from 'vitest'
import { freehandPath, pressureWidths, type HandSpot } from './freehand.ts'
import { outlineCap, outlineIsPlain, outlineJoin, thickThinOutline, thicknessAt } from './outlineStyle.ts'
import { pointOnSegment, segmentAt, segmentCount, type ShapePath } from './path.ts'

const options = { tolerance: 1.5, closeDistance: 10, steady: 0.3 }

// How far the drawn spots are from the curves they became, at most.
function worstMiss(spots: HandSpot[], path: ShapePath): number {
  const along = Array.from({ length: segmentCount(path) }, (_, i) => Array.from({ length: 401 }, (_, k) => pointOnSegment(segmentAt(path, i), k / 400))).flat()
  return Math.max(...spots.map((s) => Math.min(...along.map((p) => Math.hypot(p.x - s.x, p.y - s.y)))))
}

describe('drawing by hand', () => {
  it('turns a wobbly circle into a few smooth curves that close', () => {
    const spots: HandSpot[] = Array.from({ length: 200 }, (_, i) => {
      const a = (i / 199) * Math.PI * 2
      const r = 100 + Math.sin(i * 1.7) * 0.6
      return { x: 200 + Math.cos(a) * r, y: 200 + Math.sin(a) * r }
    })
    const drawn = freehandPath(spots, options)!
    expect(drawn.path.closed).toBe(true)
    expect(drawn.path.nodes.length).toBeLessThan(14)
    expect(drawn.path.nodes.length).toBeGreaterThan(2)
    expect(worstMiss(spots, drawn.path)).toBeLessThan(3)
  })

  it('makes a straight stroke into one straight curve', () => {
    const spots = Array.from({ length: 50 }, (_, i) => ({ x: i * 4, y: 10 }))
    const drawn = freehandPath(spots, options)!
    expect(drawn.path.closed).toBe(false)
    expect(segmentCount(drawn.path)).toBe(1)
    expect(drawn.path.nodes[0]).toMatchObject({ x: 0, y: 10 })
    expect(drawn.path.nodes[1]).toMatchObject({ x: 196, y: 10 })
  })

  it('keeps a sharp turn sharp', () => {
    const spots = [...Array.from({ length: 40 }, (_, i) => ({ x: i * 5, y: 0 })), ...Array.from({ length: 40 }, (_, i) => ({ x: 200, y: (i + 1) * 5 }))]
    const drawn = freehandPath(spots, options)!
    const corner = drawn.path.nodes.find((n) => Math.hypot(n.x - 200, n.y) < 6)
    expect(corner).toBeDefined()
    expect(corner!.smooth).toBe(false)
    expect(worstMiss(spots, drawn.path)).toBeLessThan(3)
  })

  it('ignores a tap that is too short to be a line', () => {
    expect(freehandPath([{ x: 5, y: 5 }], options)).toBeNull()
    expect(freehandPath([{ x: 5, y: 5 }, { x: 5.1, y: 5 }], options)).toBeNull()
  })

  it('remembers where a pen pressed harder', () => {
    const spots = Array.from({ length: 30 }, (_, i) => ({ x: i * 10, y: 0, pressure: 0.2 + (i / 29) * 0.6 }))
    const widths = pressureWidths(spots)!
    expect(widths[0]).toBeLessThan(0.4)
    expect(widths[widths.length - 1]).toBe(1)
    expect(freehandPath(spots, options)!.widths).toEqual(widths)
    // A mouse, or a pen pressing evenly, makes an even line.
    expect(pressureWidths(spots.map((s) => ({ x: s.x, y: s.y })))).toBeNull()
    expect(pressureWidths(spots.map((s) => ({ ...s, pressure: 0.5 })))).toBeNull()
  })
})

describe('outline looks', () => {
  it('chooses ends and corners', () => {
    expect(outlineCap({ color: '#000', width: 4 }, true)).toBe('round')
    expect(outlineCap({ color: '#000', width: 4 }, false)).toBe('butt')
    expect(outlineCap({ color: '#000', width: 4, ends: 'square' }, true)).toBe('square')
    expect(outlineCap({ color: '#000', width: 4, ends: 'round', dash: 'dotted' }, true)).toBe('round')
    expect(outlineJoin({ color: '#000', width: 4 })).toBe('round')
    expect(outlineJoin({ color: '#000', width: 4, corners: 'sharp' })).toBe('miter')
    expect(outlineJoin({ color: '#000', width: 4, corners: 'cut' })).toBe('bevel')
  })

  it('tells plain outlines from ones that need more than one stroke', () => {
    expect(outlineIsPlain({ color: '#000', width: 4, ends: 'flat', corners: 'sharp', dash: 'dashed' })).toBe(true)
    expect(outlineIsPlain({ color: '#000', width: 4, place: 'inside' })).toBe(false)
    expect(outlineIsPlain({ color: '#000', width: 4, thickThin: 'pointed' })).toBe(false)
    expect(outlineIsPlain({ color: '#000', width: 4, gradient: { type: 'linear', angle: 0, stops: [{ at: 0, color: '#000', opacity: 1 }, { at: 1, color: '#fff', opacity: 1 }] } })).toBe(false)
  })

  it('makes lines thin at the right ends', () => {
    expect(thicknessAt('pointed', 0)).toBeLessThan(0.1)
    expect(thicknessAt('pointed', 0.5)).toBeCloseTo(1)
    expect(thicknessAt('grow', 0)).toBeLessThan(0.1)
    expect(thicknessAt('grow', 1)).toBeCloseTo(1)
    expect(thicknessAt('shrink', 1)).toBeLessThan(0.1)
    expect(thicknessAt('hand', 0.5, [0.2, 1, 0.4])).toBeCloseTo(1)
    expect(thicknessAt('hand', 0.75, [0.2, 1, 0.4])).toBeCloseTo(0.7)
  })

  it('draws a thick and thin line as a filled shape no wider than the line', () => {
    const points: { x: number; y: number }[] = []
    const sink = { moveTo: (x: number, y: number) => points.push({ x, y }), lineTo: (x: number, y: number) => points.push({ x, y }), closePath: () => {} }
    const line: ShapePath = { closed: false, nodes: [{ x: 0, y: 0, in: { x: 0, y: 0 }, out: { x: 0, y: 0 }, smooth: false }, { x: 300, y: 0, in: { x: 300, y: 0 }, out: { x: 300, y: 0 }, smooth: false }] }
    thickThinOutline(line, { color: '#000', width: 20, thickThin: 'pointed' }, sink)
    expect(points.length).toBeGreaterThan(20)
    const ys = points.map((p) => Math.abs(p.y))
    expect(Math.max(...ys)).toBeLessThanOrEqual(10.01)
    expect(Math.max(...ys)).toBeGreaterThan(9.5)
    // Thin near the ends.
    expect(Math.max(...points.filter((p) => p.x < 3).map((p) => Math.abs(p.y)))).toBeLessThan(2)
  })
})
