import { describe, expect, it } from 'vitest'
import { dehazeLookAround, dehazePixels } from './dehaze.ts'
import { boxAverage, extremeAround, guidedSmooth } from './localFilters.ts'

// A clear scene: a dark green hill in the bottom half, a blue sky on top, with stripes of detail.
function scene(width: number, height: number): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      const stripe = Math.floor((x * 24) / width) % 2 ? 25 : 0
      if (y < height / 2) data.set([90 + stripe, 150 + stripe, 230, 255], i)
      else data.set([20 + stripe, 80 + stripe, 30 + stripe, 255], i)
    }
  }
  return data
}

// The same scene seen through haze: a share of every pixel is the light gray of the haze.
function hazy(data: Uint8ClampedArray, share: number): Uint8ClampedArray {
  const out = data.slice()
  for (let i = 0; i < out.length; i += 4) for (let c = 0; c < 3; c++) out[i + c] = data[i + c] * (1 - share) + 235 * share
  return out
}

function contrast(data: Uint8ClampedArray): number {
  let sum = 0
  let squares = 0
  let n = 0
  for (let i = 0; i < data.length; i += 4) {
    const l = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]
    sum += l
    squares += l * l
    n++
  }
  return Math.sqrt(squares / n - (sum / n) ** 2)
}

function difference(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  let total = 0
  for (let i = 0; i < a.length; i += 4) for (let c = 0; c < 3; c++) total += Math.abs(a[i + c] - b[i + c])
  return total / ((a.length / 4) * 3)
}

describe('local filters', () => {
  it('averages, and finds the lowest and highest around each value', () => {
    const values = new Float32Array([0, 0, 9, 0, 0, 0, 0, 0, 0])
    expect(Array.from(boxAverage(values, 9, 1, 1)).map((v) => Math.round(v))).toEqual([0, 3, 3, 3, 0, 0, 0, 0, 0])
    expect(Array.from(extremeAround(values, 9, 1, 2, true))).toEqual([9, 9, 9, 9, 9, 0, 0, 0, 0])
    const dips = new Float32Array([5, 5, 5, 1, 5, 5, 5, 5, 5, 5, 5])
    expect(Array.from(extremeAround(dips, 11, 1, 3))).toEqual([1, 1, 1, 1, 1, 1, 1, 5, 5, 5, 5])
  })

  it('finds the lowest around in two directions, the same as looking at every neighbor', () => {
    const width = 23
    const height = 17
    const values = new Float32Array(width * height).map((_, i) => ((i * 7919) % 101) / 101)
    const r = 3
    const fast = extremeAround(values, width, height, r)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let low = Infinity
        for (let dy = -r; dy <= r; dy++)
          for (let dx = -r; dx <= r; dx++) {
            const cx = Math.min(width - 1, Math.max(0, x + dx))
            const cy = Math.min(height - 1, Math.max(0, y + dy))
            low = Math.min(low, values[cy * width + cx])
          }
        expect(fast[y * width + x]).toBeCloseTo(low, 6)
      }
    }
  })

  it('keeps a sharp edge of the guide when smoothing', () => {
    const width = 40
    const guide = new Float32Array(width).map((_, x) => (x < 20 ? 0 : 1))
    const values = new Float32Array(width).map((_, x) => (x < 20 ? 0.2 : 0.8))
    const out = guidedSmooth(guide, values, width, 1, 5, 1e-4)
    expect(out[18]).toBeCloseTo(0.2, 1)
    expect(out[21]).toBeCloseTo(0.8, 1)
  })
})

describe('clear haze', () => {
  const width = 96
  const height = 64
  const size = Math.max(width, height)

  it('brings back the depth and color of a hazy photo', () => {
    const clear = scene(width, height)
    const misty = hazy(clear, 0.5)
    const cleared = misty.slice()
    dehazePixels(cleared, width, height, 1, size)
    expect(contrast(cleared)).toBeGreaterThan(contrast(misty) * 1.4)
    // Closer to how the scene looked without the haze.
    expect(difference(cleared, clear)).toBeLessThan(difference(misty, clear) * 0.6)
    // The dark hill gets dark again.
    const hill = ((height - 5) * width + 10) * 4
    expect(cleared[hill + 1]).toBeLessThan(misty[hill + 1] - 30)
  })

  it('changes a clear photo much less than a hazy one', () => {
    const clear = scene(width, height)
    const cleared = clear.slice()
    dehazePixels(cleared, width, height, 1, size)
    const misty = hazy(clear, 0.5)
    const misty2 = misty.slice()
    dehazePixels(misty2, width, height, 1, size)
    expect(difference(cleared, clear)).toBeLessThan(difference(misty2, misty) * 0.5)
  })

  it('adds a soft haze when moved left, and does nothing at zero', () => {
    const clear = scene(width, height)
    const same = clear.slice()
    dehazePixels(same, width, height, 0, size)
    expect(same).toEqual(clear)
    const veiled = clear.slice()
    dehazePixels(veiled, width, height, -1, size)
    expect(contrast(veiled)).toBeLessThan(contrast(clear) * 0.7)
  })

  it('leaves see-through pixels alone and only looks around when clearing', () => {
    const data = hazy(scene(8, 8), 0.4)
    data.set([10, 20, 30, 0], 0)
    dehazePixels(data, 8, 8, 0.8, 8)
    expect(Array.from(data.slice(0, 4))).toEqual([10, 20, 30, 0])
    expect(dehazeLookAround(0, 1000)).toBe(0)
    expect(dehazeLookAround(-0.5, 1000)).toBe(0)
    expect(dehazeLookAround(0.5, 1000)).toBeGreaterThan(0)
  })

  it('looks the same on a small preview as on the full photo', () => {
    // The same scene at half size, cleared with half the size, matches the full one shrunk.
    const w = 640
    const h = 420
    const big = hazy(scene(w, h), 0.5)
    const small = hazy(scene(w / 2, h / 2), 0.5)
    dehazePixels(big, w, h, 1, w)
    dehazePixels(small, w / 2, h / 2, 1, w / 2)
    const at = (data: Uint8ClampedArray, dw: number, x: number, y: number) => data[(y * dw + x) * 4 + 1]
    for (const [x, y] of [[100, 50], [500, 150], [120, 300], [520, 380]]) {
      expect(Math.abs(at(big, w, x, y) - at(small, w / 2, x / 2, y / 2))).toBeLessThan(12)
    }
  })
})
