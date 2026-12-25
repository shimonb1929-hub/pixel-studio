import { describe, expect, it } from 'vitest'
import { shapeArea } from './combine.ts'
import { oneColor } from './oneColor.ts'
import { bendTogether, canGoTogether, sweep, withSide } from './together.ts'
import type { EditorDocument, ShapeLayer } from './types.ts'

function shape(id: string, x: number, y: number, width: number, height: number, color = '#3b5bfd', type: 'rectangle' | 'ellipse' = 'rectangle'): ShapeLayer {
  return { id, kind: 'shape', name: id, visible: true, opacity: 1, locked: false, adjust: null, box: { cx: x + width / 2, cy: y + height / 2, width, height, rotation: 0 }, geometry: { type, corners: 0, sides: 5, arrow: false }, fill: { kind: 'color', color }, outline: null }
}
const design = (layers: ShapeLayer[]) => ({ id: 'd', name: 'x', width: 400, height: 400, layers, activeLayerId: '', selection: null }) as unknown as EditorDocument
const size = (layer: ShapeLayer) =>
  shapeArea(layer).reduce((sum, poly) => sum + poly.reduce((s, ring, i) => s + (i ? -1 : 1) * Math.abs(ring.reduce((a, [x, y], k) => a + x * ring[(k + 1) % ring.length][1] - ring[(k + 1) % ring.length][0] * y, 0) / 2), 0), 0)
const nodes = (layer: ShapeLayer) => [layer.geometry.path!, ...(layer.geometry.parts ?? [])].reduce((n, p) => n + p.nodes.length, 0)

describe('a whole logo together', () => {
  it('bends several shapes as one, in the place they had', () => {
    const doc = design([shape('a', 0, 0, 100, 60), shape('b', 100, 0, 100, 60), shape('c', 200, 0, 100, 60)])
    const bent = bendTogether(doc, ['a', 'b', 'c'], { kind: 'arch', amount: 0.6 }).layers as ShapeLayer[]
    // The middle one is up, the ones beside it slope away from it.
    expect(bent[1].box.cy - bent[1].box.height / 2).toBeCloseTo(0, 1)
    expect(bent[0].box.cy + bent[0].box.height / 2).toBeCloseTo(60, 1)
    expect(bent[0].box.cx - bent[0].box.width / 2).toBeCloseTo(0, 1)
    expect(bent[2].box.cx + bent[2].box.width / 2).toBeCloseTo(300, 1)
    expect(nodes(bent[1])).toBeLessThan(24)
    expect(bendTogether(doc, ['a'], { kind: 'arch', amount: 0 })).toBe(doc)
  })

  it('a square slid sideways covers the square and its way', () => {
    const area = sweep([[[[0, 0], [10, 0], [10, 10], [0, 10]]]], 5, 5)
    expect(area).toHaveLength(1)
    expect(area[0][0].length - 1).toBe(6)
  })

  it('gives a logo a side behind it, with clean curves, kept together with it', () => {
    const doc = design([shape('a', 100, 100, 100, 100, '#3b5bfd', 'ellipse')])
    const { doc: next, ids } = withSide(doc, ['a'], { depth: 40, angle: 0, color: '#112244' }, 'Side', 'Logo')
    const [side, face] = next.layers as ShapeLayer[]
    expect(ids).toHaveLength(2)
    expect(face.id).toBe('a')
    expect(side.group?.id).toBe(face.group?.id)
    expect(size(side)).toBeCloseTo(Math.PI * 2500 + 4000, -2)
    expect(nodes(side)).toBeLessThan(9)
    // A hole wide enough still shows through.
    const ring = { ...shape('r', 0, 0, 100, 100, '#000000', 'ellipse') }
    ring.geometry = { ...ring.geometry, hole: 0.6 }
    const deep = withSide(design([ring]), ['r'], { depth: 20, angle: 90, color: '#112244' }, 'Side', 'Logo').doc.layers[0] as ShapeLayer
    expect(deep.geometry.parts).toHaveLength(1)
  })

  it('only shapes and words can go together', () => {
    expect(canGoTogether([shape('a', 0, 0, 1, 1)])).toBe(true)
    expect(canGoTogether([{ ...shape('a', 0, 0, 1, 1), locked: true }])).toBe(false)
    expect(canGoTogether([])).toBe(false)
  })
})

describe('one color', () => {
  it('cuts what lies on top out of what is below', () => {
    const logo = oneColor([shape('circle', 0, 0, 100, 100, '#3b5bfd', 'ellipse'), shape('white', 30, 30, 40, 40, '#ffffff'), shape('dot', 45, 45, 10, 10, '#d92d20')], '#000000', 'n', 'Logo')!
    expect(logo.fill).toEqual({ kind: 'color', color: '#000000' })
    expect(size(logo)).toBeCloseTo(Math.PI * 2500 - 1600 + 100, -1)
  })

  it('joins what is the same color, and keeps an outline around an inside of another color', () => {
    const two = oneColor([shape('a', 0, 0, 60, 60), shape('b', 30, 0, 60, 60)], '#ffffff', 'n', 'Logo')!
    expect(size(two)).toBeCloseTo(5400, 0)
    const lined = oneColor([{ ...shape('a', 0, 0, 100, 100, '#ffd400'), outline: { color: '#000000', width: 10 } }], '#000000', 'n', 'Logo')!
    expect(size(lined)).toBeCloseTo(110 * 110 - 90 * 90, -2)
  })

  it('white alone on nothing is the logo itself', () => {
    expect(size(oneColor([shape('a', 0, 0, 10, 10, '#ffffff')], '#000000', 'n', 'Logo')!)).toBeCloseTo(100, 1)
  })
})
