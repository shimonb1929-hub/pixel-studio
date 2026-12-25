import { describe, expect, it } from 'vitest'
import { shapeArea } from './combine.ts'
import { mainColor, oneColor } from './oneColor.ts'
import { shading } from './pdfDrawing.ts'
import type { ShapeLayer } from './types.ts'

const oval = (id: string, size: number, color: string, more: Partial<ShapeLayer> = {}): ShapeLayer => ({
  id,
  kind: 'shape',
  name: id,
  visible: true,
  opacity: 1,
  locked: false,
  adjust: null,
  box: { cx: 100, cy: 100, width: size, height: size, rotation: 0 },
  geometry: { type: 'rectangle', corners: 0, sides: 5, arrow: false },
  fill: { kind: 'color', color },
  outline: null,
  ...more,
})

const inkOf = (shape: ShapeLayer | null) => {
  let sum = 0
  for (const polygon of shape ? shapeArea(shape) : [])
    polygon.forEach((ring, i) => {
      let a = 0
      for (let k = 0; k < ring.length; k++) a += ring[k][0] * ring[(k + 1) % ring.length][1] - ring[(k + 1) % ring.length][0] * ring[k][1]
      sum += ((i ? -1 : 1) * Math.abs(a)) / 2
    })
  return Math.round(sum)
}

describe('a logo in one color', () => {
  it('cuts what lies on top out of what is below it', () => {
    const made = oneColor([oval('a', 100, '#1040c0'), oval('b', 40, '#ffffff')], '#000000', 'x', 'Logo')
    expect(inkOf(made)).toBe(100 * 100 - 40 * 40)
    expect(made?.fill).toEqual({ kind: 'color', color: '#000000' })
  })

  it('fills in again what lies on that', () => {
    const made = oneColor([oval('a', 100, '#1040c0'), oval('b', 40, '#ffffff'), oval('c', 20, '#c02020')], '#000000', 'x', 'Logo')
    expect(inkOf(made)).toBe(100 * 100 - 40 * 40 + 20 * 20)
  })

  it('keeps parts of the same color together, and a light logo whole', () => {
    expect(inkOf(oneColor([oval('a', 100, '#1040c0'), oval('b', 40, '#1040c0')], '#000000', 'x', 'Logo'))).toBe(100 * 100)
    expect(inkOf(oneColor([oval('a', 100, '#ffffff')], '#ffffff', 'x', 'Logo'))).toBe(100 * 100)
  })

  it('sees a white card below as paper, but white words beside the logo as part of it', () => {
    const card = oneColor([oval('a', 100, '#ffffff'), oval('b', 40, '#1040c0')], '#000000', 'x', 'Logo')
    expect(inkOf(card)).toBe(40 * 40)
    const beside = oval('b', 40, '#ffffff', { box: { cx: 300, cy: 100, width: 40, height: 40, rotation: 0 } })
    expect(inkOf(oneColor([oval('a', 100, '#1040c0'), beside], '#000000', 'x', 'Logo'))).toBe(100 * 100 + 40 * 40)
  })

  it('knows what color a fill mostly is', () => {
    expect(mainColor({ kind: 'none' })).toBeNull()
    expect(mainColor({ kind: 'color', color: '#123456' })).toBe('#123456')
  })
})

describe('a color fade in a print PDF', () => {
  it('goes through every color in print inks, from edge to edge', () => {
    const made = shading({ type: 'linear', angle: 0, stops: [{ at: 0, color: '#ff0000', opacity: 1 }, { at: 1, color: '#000000', opacity: 1 }] }, 100, 50)
    expect(made).toContain('/ShadingType 2 /Coords [-50 0 50 0]')
    expect(made).toContain('/C0 [0 1 1 0]')
    expect(made).toContain('/C1 [0 0 0 1]')
    // One less place between the parts than there are parts.
    const parts = made.split('/FunctionType 2').length - 1
    expect(made.match(/\/Bounds \[([^\]]*)\]/)![1].split(' ')).toHaveLength(parts - 1)
  })
})
