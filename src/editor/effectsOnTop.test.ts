import { describe, expect, it } from 'vitest'
import {
  defaultColorOver,
  defaultInnerShadow,
  defaultRaised,
  EFFECT_LOOKS,
  effectColorOf,
  effectsOnTop,
  effectsReach,
  hasEffects,
  hasEffectsOnTop,
  matchingEffectLook,
  NO_EFFECTS,
  sameEffects,
  withEffectColor,
} from './effects.ts'

// A width × height picture: a gray square in the middle of empty space.
function picture(width: number, height: number, inset: number): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = inset; y < height - inset; y++)
    for (let x = inset; x < width - inset; x++) {
      const o = (y * width + x) * 4
      data[o] = data[o + 1] = data[o + 2] = 128
      data[o + 3] = 255
    }
  return data
}

const at = (data: Uint8ClampedArray, width: number, x: number, y: number) => Array.from(data.slice((y * width + x) * 4, (y * width + x) * 4 + 4))
const box = (size: number, inset: number) => ({ x: inset, y: inset, width: size - 2 * inset, height: size - 2 * inset })

describe('effects on top', () => {
  it('count as effects, and nothing else counts as on top', () => {
    expect(hasEffects({ ...NO_EFFECTS, raised: defaultRaised(1) })).toBe(true)
    expect(hasEffectsOnTop({ ...NO_EFFECTS, shadow: { color: '#000000', opacity: 1, blur: 1, distance: 1, angle: 0 } })).toBe(false)
    expect(hasEffectsOnTop({ ...NO_EFFECTS, colorOver: defaultColorOver() })).toBe(true)
  })

  it('color over covers the shape and keeps how see-through it is', () => {
    const data = picture(20, 20, 5)
    effectsOnTop(data, 20, 20, { ...NO_EFFECTS, colorOver: { color: '#ff0000', angle: 90, opacity: 1 } }, box(20, 5))
    expect(at(data, 20, 10, 10)).toEqual([255, 0, 0, 255])
    expect(at(data, 20, 1, 1)).toEqual([0, 0, 0, 0])
  })

  it('two colors run from one side of the object to the other', () => {
    const data = picture(40, 40, 0)
    effectsOnTop(data, 40, 40, { ...NO_EFFECTS, colorOver: { color: '#000000', to: '#ffffff', angle: 90, opacity: 1 } }, box(40, 0))
    expect(at(data, 40, 20, 0)[0]).toBeLessThan(10)
    expect(at(data, 40, 20, 39)[0]).toBeGreaterThan(245)
    expect(Math.abs(at(data, 40, 20, 20)[0] - 128)).toBeLessThan(10)
  })

  it('a shadow inside darkens the edges, not the middle', () => {
    const data = picture(60, 60, 10)
    effectsOnTop(data, 60, 60, { ...NO_EFFECTS, innerShadow: { ...defaultInnerShadow(1), distance: 0, blur: 6, opacity: 1 } }, box(60, 10))
    expect(at(data, 60, 10, 30)[0]).toBeLessThan(80)
    expect(at(data, 60, 30, 30)[0]).toBe(128)
    expect(at(data, 60, 10, 30)[3]).toBe(255)
    expect(at(data, 60, 5, 30)[3]).toBe(0)
  })

  it('raised edges light the side facing the light and shade the other', () => {
    const data = picture(60, 60, 10)
    // Light from above on the left.
    effectsOnTop(data, 60, 60, { ...NO_EFFECTS, raised: { ...defaultRaised(1), size: 8, strength: 1, angle: 225 } }, box(60, 10))
    const lit = at(data, 60, 11, 30)[0]
    const shaded = at(data, 60, 48, 30)[0]
    expect(lit).toBeGreaterThan(160)
    expect(shaded).toBeLessThan(100)
    expect(at(data, 60, 30, 30)[0]).toBe(128)

    const pressed = picture(60, 60, 10)
    effectsOnTop(pressed, 60, 60, { ...NO_EFFECTS, raised: { ...defaultRaised(1), size: 8, strength: 1, angle: 225, inward: true } }, box(60, 10))
    expect(at(pressed, 60, 11, 30)[0]).toBeLessThan(100)
    expect(at(pressed, 60, 48, 30)[0]).toBeGreaterThan(160)
  })

  it('reach far enough to see across the edge', () => {
    expect(effectsReach({ ...NO_EFFECTS, raised: { ...defaultRaised(1), size: 10 } })).toBeGreaterThanOrEqual(20)
  })

  it('missing settings are the same as ones that are off', () => {
    const a = { ...NO_EFFECTS, colorOver: { color: '#ffffff', angle: 90, opacity: 1 } }
    const b = { ...NO_EFFECTS, colorOver: { color: '#ffffff', to: null, angle: 90, opacity: 1 }, raised: null }
    expect(sameEffects(a, b)).toBe(true)
    expect(sameEffects(a, { ...b, colorOver: { ...b.colorOver, to: '#000000' } })).toBe(false)
  })

  it('every ready-made effect is found again from its settings', () => {
    for (const look of EFFECT_LOOKS) expect(matchingEffectLook(look.effects(1.5), 1.5)?.id).toBe(look.id)
  })

  it('the Color panel colors the second color of two colors', () => {
    const effects = { ...NO_EFFECTS, colorOver: { color: '#ffffff', to: '#000000', angle: 90, opacity: 1 } }
    expect(effectColorOf(effects, 'colorOverTo')).toBe('#000000')
    expect(withEffectColor(effects, 'colorOverTo', '#ff0000').colorOver?.to).toBe('#ff0000')
    expect(withEffectColor(effects, 'colorOver', '#ff0000').colorOver?.color).toBe('#ff0000')
    expect(effectColorOf(NO_EFFECTS, 'raised')).toBe(null)
  })
})
