import { describe, expect, it } from 'vitest'
import { collageLayouts } from './collage.ts'

const AREA = { x: 10, y: 20, width: 900, height: 600 }
const wide = { width: 3000, height: 2000 }
const tall = { width: 2000, height: 3000 }

describe('collage layouts', () => {
  it('fills the area with every photo, with the same space between and nothing overlapping', () => {
    for (const photos of [[wide, tall], [wide, wide, tall], [tall, tall, tall, wide, wide], Array(9).fill(wide), Array(14).fill(tall)]) {
      for (const { kind, cells } of collageLayouts(photos, AREA, 12)) {
        expect(cells, kind).toHaveLength(photos.length)
        const covered = cells.reduce((sum, c) => sum + c.width * c.height, 0)
        expect(covered, kind).toBeGreaterThan(900 * 600 * 0.7)
        for (const c of cells) {
          expect(Math.min(c.width, c.height), kind).toBeGreaterThan(20)
          expect(c.x, kind).toBeGreaterThanOrEqual(AREA.x - 0.01)
          expect(c.y, kind).toBeGreaterThanOrEqual(AREA.y - 0.01)
          expect(c.x + c.width, kind).toBeLessThanOrEqual(AREA.x + AREA.width + 0.01)
          expect(c.y + c.height, kind).toBeLessThanOrEqual(AREA.y + AREA.height + 0.01)
        }
        cells.forEach((a, i) =>
          cells.slice(i + 1).forEach((b) => {
            const apart = Math.max(b.x - a.x - a.width, a.x - b.x - b.width, b.y - a.y - a.height, a.y - b.y - b.height)
            expect(apart, kind).toBeGreaterThanOrEqual(12 - 0.01)
          }),
        )
        // The four edges are all reached.
        expect(Math.min(...cells.map((c) => c.x))).toBeCloseTo(AREA.x)
        expect(Math.max(...cells.map((c) => c.x + c.width))).toBeCloseTo(AREA.x + AREA.width)
        expect(Math.max(...cells.map((c) => c.y + c.height))).toBeCloseTo(AREA.y + AREA.height)
      }
    }
  })

  it('keeps photos close to their own shapes in rows', () => {
    const [rows] = collageLayouts([wide, wide, tall, wide], { x: 0, y: 0, width: 1200, height: 900 }, 0)
    expect(rows.kind).toBe('rows')
    rows.cells.forEach((c, i) => {
      const own = i === 2 ? 2 / 3 : 3 / 2
      expect(Math.abs(Math.log(c.width / c.height / own))).toBeLessThan(0.45)
    })
  })

  it('puts the first photo on the right when reading from the right, and shows no way twice', () => {
    const [rows] = collageLayouts([wide, wide], AREA, 10, true)
    const kinds = collageLayouts([wide, wide], { x: 0, y: 0, width: 600, height: 400 }, 0).map((l) => l.cells)
    expect(new Set(kinds.map((cells) => JSON.stringify(cells.map((c) => [c.x, c.y, c.width, c.height].map(Math.round))))).size).toBe(kinds.length)
    const big = collageLayouts([wide, wide, wide], AREA, 10, true).find((l) => l.kind === 'big-first')!
    expect(big.cells[0].x + big.cells[0].width).toBeCloseTo(AREA.x + AREA.width)
    expect(rows.cells).toHaveLength(2)
  })
})
