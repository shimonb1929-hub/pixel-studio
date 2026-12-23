import { describe, expect, it } from 'vitest'
import { matchSize } from './matchSize.ts'
import { canPickLike, likeIt } from './similar.ts'
import type { EditorDocument, Layer, ShapeLayer } from './types.ts'

const shape = (id: string, width: number, height: number, patch: Partial<ShapeLayer> = {}): ShapeLayer => ({
  id,
  kind: 'shape',
  name: id,
  visible: true,
  opacity: 1,
  locked: false,
  adjust: null,
  box: { cx: 100, cy: 100, width, height, rotation: 0 },
  geometry: { type: 'rectangle', corners: 0, sides: 5, arrow: false },
  fill: { kind: 'color', color: '#ff0000' },
  outline: null,
  ...patch,
})

const design = (layers: Layer[]): EditorDocument => ({ id: 'd', name: 'D', width: 400, height: 400, background: '#ffffff', layers, activeLayerId: layers[0].id, selection: null }) as unknown as EditorDocument
const sizes = (doc: EditorDocument) => doc.layers.map((l) => [Math.round(Math.abs(l.box!.width)), Math.round(Math.abs(l.box!.height))])

describe('matching sizes', () => {
  it('makes things as wide or as tall as the biggest, keeping their proportions and middles', () => {
    const doc = design([shape('a', 100, 50), shape('b', 40, 40), shape('c', 10, 80)])
    const wide = matchSize(doc, ['a', 'b'], 'width')
    expect(sizes(wide)).toEqual([[100, 50], [100, 100], [10, 80]])
    expect(wide.layers[1].box).toMatchObject({ cx: 100, cy: 100 })
    expect(sizes(matchSize(doc, ['a', 'b', 'c'], 'height'))).toEqual([[160, 80], [80, 80], [10, 80]])
  })

  it('makes shapes exactly the same size, and keeps flips and turns', () => {
    const doc = design([shape('a', 100, 50), shape('b', -40, 80, { box: { cx: 10, cy: 20, width: -40, height: 80, rotation: 0.5 } })])
    const same = matchSize(doc, ['a', 'b'], 'both')
    expect(same.layers.map((l) => l.box)).toEqual([
      { cx: 100, cy: 100, width: 100, height: 80, rotation: 0 },
      { cx: 10, cy: 20, width: -100, height: 80, rotation: 0.5 },
    ])
    expect(matchSize(same, ['a', 'b'], 'both')).toBe(same)
    expect(matchSize(doc, ['a'], 'both')).toBe(doc)
  })

  it('grows things kept together as one, and leaves straight lines out of heights', () => {
    const group = { id: 'g', name: 'G' }
    const doc = design([
      shape('a', 20, 20, { box: { cx: 10, cy: 10, width: 20, height: 20, rotation: 0 }, group }),
      shape('b', 20, 20, { box: { cx: 40, cy: 10, width: 20, height: 20, rotation: 0 }, group }),
      shape('c', 100, 60),
      shape('l', 50, 1, { geometry: { type: 'line', corners: 0, sides: 5, arrow: false }, outline: { color: '#000000', width: 1 } }),
    ])
    const next = matchSize(doc, ['a', 'b', 'c', 'l'], 'height')
    expect(sizes(next)).toEqual([[60, 60], [60, 60], [100, 60], [50, 1]])
    expect(next.layers[1].box!.cx - next.layers[0].box!.cx).toBeCloseTo(90)
  })
})

describe('picking everything like it', () => {
  const doc = design([
    shape('a', 10, 10),
    shape('b', 10, 10, { fill: { kind: 'none' }, outline: { color: '#FF0000', width: 2 } }),
    shape('c', 10, 10, { fill: { kind: 'color', color: '#00ff00' } }),
    shape('locked', 10, 10, { locked: true }),
    shape('hidden', 10, 10, { visible: false }),
    shape('line', 10, 1, { geometry: { type: 'line', corners: 0, sides: 5, arrow: false }, outline: { color: '#ff0000', width: 2 } }),
  ])

  it('goes by color or by kind, and leaves out what is locked or hidden', () => {
    expect(likeIt(doc, doc.layers[0], 'color')).toEqual(['a', 'b', 'line'])
    expect(likeIt(doc, doc.layers[0], 'kind')).toEqual(['a', 'b', 'c'])
    expect(likeIt(doc, doc.layers[5], 'kind')).toEqual(['line'])
  })

  it('knows when there is nothing to go by', () => {
    expect(canPickLike(doc.layers[0], 'font')).toBe(false)
    expect(canPickLike(shape('x', 1, 1, { fill: { kind: 'none' } }), 'color')).toBe(false)
    expect(canPickLike(null, 'kind')).toBe(false)
  })
})
