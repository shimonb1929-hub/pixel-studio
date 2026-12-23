import jsQR from 'jsqr'
import { describe, expect, it } from 'vitest'
import { barPattern, code128Values, eanCheckDigit, gridOutlines, qrGrid } from './codes.ts'
import type { Point } from './types.ts'

// Fills outlines the way shapes with several parts are filled (even-odd), one spot for each square.
function fill(outlines: Point[][], size: number): boolean[][] {
  return Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_, x) => {
      let inside = false
      for (const points of outlines) {
        points.forEach((a, i) => {
          const b = points[(i + 1) % points.length]
          if (a.y > y + 0.5 !== b.y > y + 0.5 && x + 0.5 < a.x) inside = !inside
        })
      }
      return inside
    }),
  )
}

// Reads a code the way a phone does: as a picture, with white around it.
function read(grid: boolean[][]): string | undefined {
  const scale = 4
  const side = (grid.length + 8) * scale
  const pixels = new Uint8ClampedArray(side * side * 4).fill(255)
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      if (!grid[Math.floor(y / scale) - 4]?.[Math.floor(x / scale) - 4]) continue
      const i = (y * side + x) * 4
      pixels[i] = pixels[i + 1] = pixels[i + 2] = 0
    }
  }
  return jsQR(pixels, side, side)?.data
}

describe('QR codes', () => {
  it('says what was typed, Hebrew and long words too, also once drawn as outlines', async () => {
    for (const text of ['https://example.com/menu?table=5', 'שלום עליכם, ברוכים הבאים', 'A long note. '.repeat(40)]) {
      const grid = await qrGrid(text)
      expect(read(grid)).toBe(text)
      const outlines = gridOutlines(grid)
      expect(fill(outlines, grid.length)).toEqual(grid)
    }
  })

  it('goes around touching squares in one outline, with only real corners', () => {
    const grid = [
      [true, true, false],
      [true, true, false],
      [false, false, true],
    ]
    const outlines = gridOutlines(grid)
    expect(outlines).toHaveLength(2)
    expect(outlines.map((o) => o.length)).toEqual([4, 4])
    expect(gridOutlines([[true, true, true], [true, false, true], [true, true, true]]).map((o) => o.length)).toEqual([4, 4])
  })
})

describe('barcodes', () => {
  const bits = (text: string) => barPattern(text)!.bars.map((b) => (b ? 1 : 0)).join('')

  it('makes the shop barcode from a product number, adding the last digit when it is missing', () => {
    expect(eanCheckDigit('590123412345')).toBe(7)
    const known = '10100010110100111011001100100110111101001110101010110011011011001000010101110010011101000100101'
    expect(bits('5901234123457')).toBe(known)
    expect(bits('590123412345')).toBe(known)
    expect(barPattern('5901234123457')!.words).toBe('5 901234 123457')
    // An American UPC, with its own way of writing the number.
    expect(barPattern('036000291452')!.words).toBe('0 36000 29145 2')
    expect(bits('036000291452')).toHaveLength(95)
  })

  it('makes a general barcode from other words, digits two at a time', () => {
    // The well-known example has the sum 54 when it starts with set A; set B starts one higher.
    expect(code128Values('PJJ123C')).toEqual([104, 48, 42, 42, 17, 18, 19, 35, 55, 106])
    expect(code128Values('123456')).toEqual([105, 12, 34, 56, 44, 106])
    // Every sign is 11 wide, and the last one 13.
    expect(bits('PJJ123C')).toHaveLength(9 * 11 + 13)
    expect(barPattern('AB-1234567')!.words).toBe('AB-1234567')
    expect(barPattern('שלום')).toBeNull()
    expect(barPattern('')).toBeNull()
  })
})
