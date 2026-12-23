import { describe, expect, it } from 'vitest'
import { firstNumber, pageCounter, pageNumberText, romanNumber } from './pageNumbers.ts'

describe('page numbers', () => {
  it('count from 1 when nothing is chosen', () => {
    expect(pageNumberText(0, 12, undefined)).toBe('1')
    expect(pageNumberText(11, 12, undefined)).toBe('12')
  })

  it('count with letters and Roman numbers, never spelling a holy name', () => {
    expect([0, 1, 9, 14, 15, 119].map((i) => pageCounter(i, { count: 'letters' }))).toEqual(['א', 'ב', 'י', 'טו', 'טז', 'קכ'])
    expect([1, 4, 9, 14, 40, 99, 2026].map(romanNumber)).toEqual(['i', 'iv', 'ix', 'xiv', 'xl', 'xcix', 'mmxxvi'])
  })

  it('leave the first page without a number, and start where asked', () => {
    expect([0, 1, 2].map((i) => pageNumberText(i, 3, { skipFirst: true }))).toEqual(['', '2', '3'])
    expect(firstNumber({ skipFirst: true })).toBe(2)
    expect([0, 1, 2].map((i) => pageNumberText(i, 3, { skipFirst: true, start: 1 }))).toEqual(['', '1', '2'])
    expect([0, 1].map((i) => pageNumberText(i, 2, { start: 17 }))).toEqual(['17', '18'])
  })

  it('show words before the number and the last number', () => {
    expect(pageNumberText(2, 12, { before: 'Page', total: true })).toBe('Page 3 / 12')
    expect(pageNumberText(1, 3, { skipFirst: true, start: 1, total: true })).toBe('1 / 2')
  })
})
