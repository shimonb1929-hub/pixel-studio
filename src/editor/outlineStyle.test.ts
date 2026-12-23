import { describe, expect, it } from 'vitest'
import { layerBounds } from './objects.ts'
import type { ShapeGeometry, ShapeLayer, ShapeOutline } from './types.ts'

function shape(geometry: Partial<ShapeGeometry>, outline: Partial<ShapeOutline>, box = { width: 100, height: 100 }): ShapeLayer {
  return {
    id: 'shape',
    name: 'Shape',
    visible: true,
    opacity: 1,
    locked: false,
    adjust: null,
    kind: 'shape',
    box: { cx: 200, cy: 200, rotation: 0, ...box },
    geometry: { type: 'star', corners: 0, sides: 5, arrow: false, ...geometry },
    fill: { kind: 'color', color: '#3b5bfd' },
    outline: { color: '#1b1d23', width: 20, ...outline },
  }
}

describe('the area a shape covers', () => {
  it('reaches to the tips of sharp corners, so shadows and downloads never cut them off', () => {
    const round = layerBounds(shape({}, {}))
    const sharp = layerBounds(shape({}, { corners: 'sharp' }))
    // Half the outline is outside the star; at a narrow tip, a sharp corner goes much further.
    expect(round.y).toBeLessThanOrEqual(140)
    expect(round.y).toBeGreaterThan(135)
    expect(sharp.y).toBeLessThan(130)
  })

  it('goes only a little further for the corners of a rectangle', () => {
    const { x, width } = layerBounds(shape({ type: 'rectangle' }, { corners: 'sharp' }))
    expect(x).toBeLessThanOrEqual(150 - 10 * Math.SQRT2)
    expect(width).toBeLessThan(134)
  })

  it('leaves room for the arrow head of a thin line, which has a smallest size', () => {
    const { y, height } = layerBounds(shape({ type: 'line', arrow: true }, { width: 1 }, { width: 100, height: 1 }))
    expect(y).toBeLessThanOrEqual(200 - 7.2)
    expect(y + height).toBeGreaterThanOrEqual(200 + 7.2)
  })
})
