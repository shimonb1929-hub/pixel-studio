import { describe, expect, it } from 'vitest'
import { cleanScan } from './scan.ts'

// A photo of a page: yellowish paper, darker on the left where a shadow falls, with thin black
// lines of writing and a small red stamp. `ink[p]` is 1 for writing, 2 for the stamp.
function page(width: number, height: number) {
  const data = new Uint8ClampedArray(width * height * 4)
  const ink = new Uint8Array(width * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x
      // The shadow: half as light on the left edge as on the right.
      const light = 0.5 + 0.45 * (x / width)
      let rgb = [240 * light, 228 * light, 200 * light]
      const line = y % 16 >= 6 && y % 16 < 8 && x % 23 < 18 && y > 8 && y < height - 8
      const stamp = Math.hypot(x - width * 0.75, y - height * 0.75) < 6
      if (line) {
        rgb = [40 * light + 10, 40 * light + 10, 45 * light + 10]
        ink[p] = 1
      } else if (stamp) {
        rgb = [200 * light, 40 * light, 40 * light]
        ink[p] = 2
      }
      data.set([...rgb, 255], p * 4)
    }
  }
  return { data, ink }
}

describe('clean up a scan', () => {
  const width = 200
  const height = 140

  it('turns the paper white everywhere, shadow and all, and the writing dark', () => {
    const { data, ink } = page(width, height)
    cleanScan(data, width, height, 'color')
    let paperDarkest = 255
    let writingLightest = 0
    for (let p = 0; p < ink.length; p++) {
      const light = 0.2126 * data[p * 4] + 0.7152 * data[p * 4 + 1] + 0.0722 * data[p * 4 + 2]
      if (ink[p] === 0) paperDarkest = Math.min(paperDarkest, light)
      if (ink[p] === 1) writingLightest = Math.max(writingLightest, light)
    }
    expect(paperDarkest).toBeGreaterThan(240)
    expect(writingLightest).toBeLessThan(70)
  })

  it('keeps colored ink in color, and makes everything gray in black and white', () => {
    const { data, ink } = page(width, height)
    const gray = data.slice()
    cleanScan(data, width, height, 'color')
    cleanScan(gray, width, height, 'gray')
    // The middle of the stamp, not only its edge, stays red.
    const stamp = (Math.round(height * 0.75) * width + Math.round(width * 0.75)) * 4
    expect(ink[stamp / 4]).toBe(2)
    expect(data[stamp]).toBeGreaterThan(data[stamp + 1] + 80)
    for (let i = 0; i < gray.length; i += 4) {
      expect(gray[i]).toBe(gray[i + 1])
      expect(gray[i + 1]).toBe(gray[i + 2])
    }
  })

  it('leaves see-through pixels alone', () => {
    const { data } = page(20, 20)
    data.set([1, 2, 3, 0], 0)
    cleanScan(data, 20, 20, 'gray')
    expect(Array.from(data.slice(0, 4))).toEqual([1, 2, 3, 0])
  })
})
