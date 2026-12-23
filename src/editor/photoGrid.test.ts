import { describe, expect, it } from 'vitest'
import { photoGrid } from './photoGrid.ts'

const PAGE = { width: 1000, height: 800 }
const photo = { width: 3000, height: 2000 }

describe('photoGrid', () => {
  it('puts photos side by side inside the page, none over another', () => {
    for (const n of [2, 3, 5, 7, 12]) {
      const boxes = photoGrid(Array.from({ length: n }, () => photo), PAGE)
      expect(boxes).toHaveLength(n)
      for (const [i, a] of boxes.entries()) {
        expect(a.cx - a.width / 2).toBeGreaterThanOrEqual(0)
        expect(a.cy - a.height / 2).toBeGreaterThanOrEqual(0)
        expect(a.cx + a.width / 2).toBeLessThanOrEqual(PAGE.width)
        expect(a.cy + a.height / 2).toBeLessThanOrEqual(PAGE.height)
        expect(a.width / a.height).toBeCloseTo(1.5)
        for (const b of boxes.slice(i + 1)) expect(Math.abs(a.cx - b.cx) >= (a.width + b.width) / 2 || Math.abs(a.cy - b.cy) >= (a.height + b.height) / 2).toBe(true)
      }
    }
  })

  it('starts on the right for Hebrew and Yiddish, and never enlarges a small picture', () => {
    const [first, second] = photoGrid([{ width: 50, height: 50 }, { width: 50, height: 50 }], PAGE, true)
    expect(first.cx).toBeGreaterThan(second.cx)
    expect(first.width).toBe(50)
  })
})
