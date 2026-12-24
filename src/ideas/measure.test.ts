import { describe, expect, it } from 'vitest'
import { grainFix, grainIn, hazeIn, isPageIn, photoFeel } from './measure.ts'

const W = 200
const H = 150

// A picture drawn pixel by pixel: only plain colors and shapes.
function drawn(color: (x: number, y: number) => [number, number, number]) {
  const data = new Uint8ClampedArray(W * H * 4)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) data.set([...color(x, y), 255], (y * W + x) * 4)
  return { data, width: W, height: H }
}
let seed = 5
const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 8) / 0xffffff
const hills = (x: number, y: number): [number, number, number] => (y < 60 ? [70, 130, 220] : (x + y) % 9 < 3 ? [15, 50, 10] : [50, 120, 40])

describe('what a photo needs', () => {
  it('finds haze only where a veil covers everything', () => {
    expect(hazeIn(drawn(hills))).toBe(0)
    const veiled = drawn((x, y) => hills(x, y).map((c) => c * 0.4 + 225 * 0.6) as [number, number, number])
    expect(hazeIn(veiled)).toBeGreaterThan(0.3)
    // A plain light picture is not hazy.
    expect(hazeIn(drawn(() => [220, 225, 230]))).toBe(0)
  })

  it('finds grain in quiet parts, not in edges or slopes', () => {
    const slope = (x: number, y: number): [number, number, number] => [60 + x / 2, 60 + y / 2, 120]
    expect(grainIn(drawn(slope))).toBeLessThan(1)
    expect(grainIn(drawn((x, y) => (x > 90 && x < 110 ? [20, 20, 20] : slope(x, y))))).toBeLessThan(1)
    const speckled = drawn((x, y) => {
      const k = (random() + random() - 1) * 30
      return slope(x, y).map((c) => c + k) as [number, number, number]
    })
    expect(grainIn(speckled)).toBeGreaterThan(6)
    expect(grainFix(1)).toEqual({})
    expect(grainFix(10).denoise).toBeGreaterThan(0.2)
  })

  it('knows a photo of a page, even in a shadow', () => {
    const page = drawn((x, y) => {
      const paper = 140 + x / 2
      return y % 14 < 3 && x % 11 < 7 && x > 15 && x < 185 ? [30, 30, 40] : [paper, paper - 6, paper - 25]
    })
    expect(isPageIn(page)).toBe(true)
    expect(isPageIn(drawn(hills))).toBe(false)
    expect(isPageIn(drawn(() => [240, 240, 240]))).toBe(false)
  })

  it('feels how colorful, light and warm it is', () => {
    const gray = photoFeel(drawn((x) => [x, x, x]).data)
    expect(gray.color).toBe(0)
    expect(photoFeel(drawn(() => [220, 160, 80]).data).warmth).toBeGreaterThan(0.3)
    expect(photoFeel(drawn(hills).data).color).toBeGreaterThan(0.25)
  })
})
