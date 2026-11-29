import { describe, expect, it } from 'vitest'
import {
  adjustmentReach,
  adjustPixels,
  creativeColors,
  focusStripPixels,
  isNeutral,
  LOOKS,
  matchingLook,
  motionBlurPixels,
  NO_ADJUSTMENTS,
  sameAdjustments,
  tidyAdjustments,
} from './adjust.ts'

function solid(width: number, height: number, rgb: [number, number, number]): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = rgb[0]
    data[i + 1] = rgb[1]
    data[i + 2] = rgb[2]
    data[i + 3] = 255
  }
  return data
}

describe('creative colors', () => {
  it('a two-color photo maps dark to the first color and light to the second', () => {
    const black = solid(1, 1, [0, 0, 0])
    const white = solid(1, 1, [255, 255, 255])
    const a = { ...NO_ADJUSTMENTS, twoColor: 1, twoColors: ['#102030', '#f0e0d0'] as [string, string] }
    creativeColors(black, a)
    creativeColors(white, a)
    expect(Array.from(black.slice(0, 3))).toEqual([0x10, 0x20, 0x30])
    expect(Array.from(white.slice(0, 3))).toEqual([0xf0, 0xe0, 0xd0])
  })

  it('fewer colors leaves only a few shades', () => {
    const data = new Uint8ClampedArray(256 * 4)
    for (let i = 0; i < 256; i++) data.set([i, i, i, 255], i * 4)
    creativeColors(data, { ...NO_ADJUSTMENTS, posterize: 1 })
    const shades = new Set(Array.from({ length: 256 }, (_, i) => data[i * 4]))
    expect([...shades].sort((x, y) => x - y)).toEqual([0, 255])
  })

  it('flip colors turns each color to its opposite', () => {
    const data = solid(1, 1, [10, 100, 250])
    creativeColors(data, { ...NO_ADJUSTMENTS, invert: 1 })
    expect(Array.from(data.slice(0, 4))).toEqual([245, 155, 5, 255])
  })
})

describe('blur looks', () => {
  it('speed blur spreads a dot along its direction only', () => {
    const width = 41
    const data = new Uint8ClampedArray(width * width * 4)
    data.set([255, 255, 255, 255], (20 * width + 20) * 4)
    motionBlurPixels(data, width, width, 16, 0)
    expect(data[(20 * width + 26) * 4 + 3]).toBeGreaterThan(0)
    expect(data[(26 * width + 20) * 4 + 3]).toBe(0)
  })

  it('speed blur keeps a plain color plain', () => {
    const data = solid(16, 16, [40, 80, 120])
    motionBlurPixels(data, 16, 16, 9, 30)
    expect(Array.from(data.slice(8 * 16 * 4, 8 * 16 * 4 + 4))).toEqual([40, 80, 120, 255])
  })

  it('the focus strip keeps its middle sharp and blurs the top and bottom', () => {
    const width = 40
    const height = 100
    const data = new Uint8ClampedArray(width * height * 4)
    // Black and white stripes, one pixel wide.
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set(x % 2 ? [255, 255, 255, 255] : [0, 0, 0, 255], (y * width + x) * 4)
    focusStripPixels(data, width, height, 3, 0.5, { x: 0, y: 0, scale: 1, frame: { x: 0, y: 0, width, height }, size: height })
    const middle = data[(50 * width + 10) * 4]
    const top = data[(2 * width + 10) * 4]
    expect(middle).toBe(0)
    expect(Math.abs(top - 128)).toBeLessThan(20)
  })

  it('reach far enough for the streaks and the blur', () => {
    expect(adjustmentReach({ ...NO_ADJUSTMENTS, motion: 1 }, 1000)).toBeGreaterThanOrEqual(40)
    expect(adjustmentReach({ ...NO_ADJUSTMENTS, focusStrip: 1 }, 1000)).toBeGreaterThan(10)
  })

  it('adjustPixels runs them', () => {
    const data = solid(4, 4, [0, 0, 0])
    adjustPixels(data, 4, 4, { ...NO_ADJUSTMENTS, invert: 1 }, 4)
    expect(data[0]).toBe(255)
  })
})

describe('settings', () => {
  it('extra settings only count while their slider is on', () => {
    expect(isNeutral({ ...NO_ADJUSTMENTS, twoColors: ['#000000', '#ffffff'], motionAngle: 40, focusAt: 0.2 })).toBe(true)
    expect(sameAdjustments({ ...NO_ADJUSTMENTS, motion: 0.5, motionAngle: 40 }, { ...NO_ADJUSTMENTS, motion: 0.5 })).toBe(false)
    expect(tidyAdjustments({ ...NO_ADJUSTMENTS, motionAngle: 40 }).motionAngle).toBeUndefined()
    expect(tidyAdjustments({ ...NO_ADJUSTMENTS, motion: 0.2, motionAngle: 40 }).motionAngle).toBe(40)
  })

  it('new looks are found again from their settings', () => {
    for (const id of ['two-tone', 'poster', 'tiny-world']) {
      const look = LOOKS.find((l) => l.id === id)!
      expect(matchingLook(look.settings)?.id).toBe(id)
    }
  })
})
