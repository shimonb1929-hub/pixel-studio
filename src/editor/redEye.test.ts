import { describe, expect, it } from 'vitest'
import { fixRedEye } from './redEye.ts'

const SKIN = [214, 160, 135, 255]
const RED = [205, 40, 48, 255]
const GLINT = [250, 245, 245, 255]

// A round red spot of `radius` in the middle of skin, with a glint in it.
function eye(side: number, radius: number) {
  const data = new Uint8ClampedArray(side * side * 4)
  const middle = (side - 1) / 2
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const near = Math.hypot(x - middle, y - middle)
      data.set(Math.hypot(x - middle - 3, y - middle + 3) < 1.5 ? GLINT : near < radius ? RED : SKIN, (y * side + x) * 4)
    }
  }
  return data
}

function marks(side: number, radius: number) {
  const middle = (side - 1) / 2
  return Uint8ClampedArray.from({ length: side * side }, (_, i) => (Math.hypot((i % side) - middle, Math.floor(i / side) - middle) < radius ? 255 : 0))
}

describe('red eyes', () => {
  it('turn dark, also past marks that were too small, and the skin and glint stay', () => {
    const data = eye(41, 10)
    expect(fixRedEye(data, 41, 41, marks(41, 4))).toBe(true)
    const at = (x: number, y: number) => [...data.slice((y * 41 + x) * 4, (y * 41 + x) * 4 + 3)]
    for (const [x, y] of [[20, 20], [12, 20], [20, 28]]) {
      const [r, g, b] = at(x, y)
      expect(r).toBeLessThan(60)
      expect(Math.abs(r - g)).toBeLessThan(3)
      expect(Math.abs(r - b)).toBeLessThan(3)
    }
    expect(at(23, 17)).toEqual(GLINT.slice(0, 3))
    expect(at(5, 5)).toEqual(SKIN.slice(0, 3))
  })

  it('change nothing where nothing is red', () => {
    const data = eye(41, 0)
    const before = [...data]
    expect(fixRedEye(data, 41, 41, marks(41, 15))).toBe(false)
    expect([...data]).toEqual(before)
  })

  it('stay inside the marks when the red goes on and on', () => {
    const data = eye(41, 100)
    expect(fixRedEye(data, 41, 41, marks(41, 6))).toBe(true)
    expect(data[(20 * 41 + 20) * 4]).toBeLessThan(60)
    expect(data[(20 * 41 + 2) * 4]).toBe(RED[0])
  })
})
