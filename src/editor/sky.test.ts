import { describe, expect, it } from 'vitest'
import { findSky } from './sky.ts'

// A steady stream of numbers that look random, the same every run.
function randomness(seed: number) {
  let s = seed
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) | 0
    return ((s >>> 8) & 0xffff) / 0xffff
  }
}

// A landscape: a blue sky, lighter toward the hills, with a white cloud and a dark bird in it, over
// rough green hills whose top edge goes up and down. `isSky` says which pixels really are sky.
function landscape(width: number, height: number, sky: (y: number) => [number, number, number] = (y) => [70 + y * 0.5, 130 + y * 0.4, 225]) {
  const random = randomness(3)
  const data = new Uint8ClampedArray(width * height * 4)
  const isSky = new Uint8Array(width * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x
      const i = p * 4
      const hill = height * 0.55 + Math.sin(x / 9) * height * 0.08 + Math.sin(x / 3.1) * 2
      if (y < hill) {
        isSky[p] = 1
        let [r, g, b] = sky(y)
        // A soft round cloud.
        const cloud = Math.hypot((x - width * 0.3) / 1.8, y - height * 0.2)
        if (cloud < height * 0.08) [r, g, b] = [245, 246, 250]
        // A small dark bird.
        if (Math.abs(x - width * 0.7) < 2 && Math.abs(y - height * 0.15) < 1.5) [r, g, b] = [30, 30, 35]
        data.set([r + random() * 3, g + random() * 3, b + random() * 3, 255], i)
      } else {
        const leaf = random() * 90
        data.set([30 + leaf * 0.5, 90 + leaf, 40 + leaf * 0.4, 255], i)
      }
    }
  }
  return { data, isSky }
}

function score(found: Float32Array, isSky: Uint8Array) {
  let skyKept = 0
  let skyTotal = 0
  let groundTaken = 0
  let groundTotal = 0
  for (let p = 0; p < isSky.length; p++) {
    if (isSky[p]) {
      skyTotal++
      skyKept += found[p] >= 0.5 ? 1 : 0
    } else {
      groundTotal++
      groundTaken += found[p] >= 0.5 ? 1 : 0
    }
  }
  return { sky: skyKept / skyTotal, ground: groundTaken / groundTotal }
}

describe('select the sky', () => {
  it('finds a blue sky with its cloud and bird, and none of the hills', () => {
    const { data, isSky } = landscape(200, 140)
    const found = findSky(data, 200, 140)
    expect(found).not.toBeNull()
    const { sky, ground } = score(found!.sky, isSky)
    expect(sky).toBeGreaterThan(0.95)
    expect(ground).toBeLessThan(0.01)
    // The cloud and the bird are part of the sky.
    expect(found!.sky[Math.round(140 * 0.2) * 200 + 60]).toBe(1)
    expect(found!.sky[Math.round(140 * 0.15) * 200 + 140]).toBe(1)
  })

  it('finds a gray sky and a sunset sky too', () => {
    for (const color of [(): [number, number, number] => [200, 202, 206], (y: number): [number, number, number] => [250, 170 + y * 0.3, 90 + y * 0.4]]) {
      const { data, isSky } = landscape(160, 120, color)
      const found = findSky(data, 160, 120)
      expect(found).not.toBeNull()
      const { sky, ground } = score(found!.sky, isSky)
      expect(sky).toBeGreaterThan(0.9)
      expect(ground).toBeLessThan(0.02)
    }
  })

  it('finds no sky in a photo of leaves, or in a dark photo', () => {
    const random = randomness(9)
    const leaves = new Uint8ClampedArray(120 * 90 * 4)
    for (let i = 0; i < leaves.length; i += 4) {
      const leaf = random() * 120
      leaves.set([20 + leaf * 0.4, 70 + leaf, 30, 255], i)
    }
    expect(findSky(leaves, 120, 90)).toBeNull()
    const night = new Uint8ClampedArray(120 * 90 * 4)
    for (let i = 0; i < night.length; i += 4) night.set([10, 12, 20, 255], i)
    expect(findSky(night, 120, 90)).toBeNull()
    // A plain white page is not a sky.
    expect(findSky(new Uint8ClampedArray(120 * 90 * 4).fill(255), 120, 90)).toBeNull()
  })
})
