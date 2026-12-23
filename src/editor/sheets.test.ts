import { describe, expect, it } from 'vitest'
import { fitsPicture, scaledSize, scaleForSide } from './pictureSize.ts'
import { bookletSheets, manySheets, sheetGrid } from './sheets.ts'

const inch = 72

describe('many on a sheet', () => {
  it('fits twelve business cards on a letter sheet lying down', () => {
    expect(sheetGrid('letter', 3.5 * inch, 2 * inch, false)).toMatchObject({ across: 3, down: 4, width: 11 * inch })
  })

  it('lays the paper down when more fit that way', () => {
    expect(sheetGrid('letter', 5 * inch, 7 * inch, false)).toMatchObject({ across: 2, down: 1, width: 11 * inch })
    expect(sheetGrid('letter', 12 * inch, 12 * inch, false)).toBeNull()
  })

  it('leaves room around each one for the extra edge', () => {
    expect(sheetGrid('letter', 3.5 * inch, 2 * inch, true)).toMatchObject({ gap: 18, across: 2, down: 4, width: 8.5 * inch })
  })

  it('fills a sheet with one design, and puts several one after another', () => {
    const [sheet, ...more] = manySheets(1, 3.5 * inch, 2 * inch, 'letter', { bleed: false, cropMarks: true })
    expect(more).toEqual([])
    expect(sheet.places).toHaveLength(12)
    // In the middle of the paper, touching each other.
    expect(sheet.places[0]).toMatchObject({ page: 0, x: 0.25 * inch, y: 0.25 * inch })
    expect(sheet.places[1].x).toBe(3.75 * inch)
    // Four cuts across the top and bottom, five down each side.
    expect(sheet.marks).toHaveLength(2 * 4 + 2 * 5)
    const many = manySheets(14, 3.5 * inch, 2 * inch, 'letter', { bleed: false, cropMarks: false })
    expect(many.map((s) => s.places.map((p) => p.page))).toEqual([[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], [12, 13]])
    const filled = manySheets(2, 3.5 * inch, 2 * inch, 'letter', { bleed: false, cropMarks: false, repeat: true })
    expect(filled.map((s) => new Set(s.places.map((p) => p.page)))).toEqual([new Set([0]), new Set([1])])
  })
})

describe('booklet', () => {
  const pages = (count: number) => Array.from({ length: count }, () => ({ width: 100, height: 150 }))
  const order = (count: number, rtl: boolean) => bookletSheets(pages(count), 'letter', rtl).map((s) => s.places.map((p) => p.page + 1))

  it('puts the pages where folding makes them follow each other', () => {
    expect(order(8, false)).toEqual([[8, 1], [2, 7], [6, 3], [4, 5]])
    // A Hebrew book opens from the other side.
    expect(order(8, true)).toEqual([[1, 8], [7, 2], [3, 6], [5, 4]])
  })

  it('leaves the end empty when the pages do not come out even', () => {
    expect(order(6, false)).toEqual([[1], [2], [6, 3], [4, 5]])
    expect(order(1, false)).toEqual([[1], []])
  })

  it('keeps every page its shape, against the fold', () => {
    const [sheet] = bookletSheets(pages(4), 'letter', false)
    const [left, right] = sheet.places
    expect(sheet.width).toBe(11 * inch)
    expect(left.x + left.width).toBeCloseTo(5.5 * inch)
    expect(right.x).toBeCloseTo(5.5 * inch)
    expect(right.width / right.height).toBeCloseTo(100 / 150)
  })
})

describe('picture size', () => {
  it('knows how big a picture gets and what is too big', () => {
    expect(scaledSize(1080, 1350, 0.5)).toEqual({ width: 540, height: 675 })
    expect(scaledSize(1080, 1350, scaleForSide(1080, 333))).toEqual({ width: 333, height: 416 })
    expect(fitsPicture(1080, 1350, 3)).toBe(true)
    expect(fitsPicture(5000, 5000, 3)).toBe(false)
    expect(fitsPicture(1080, 1350, 0)).toBe(false)
  })
})
