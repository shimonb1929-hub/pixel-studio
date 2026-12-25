import { describe, expect, it } from 'vitest'
import { headingLook, nextNumber, withHeadings } from './refill.ts'
import { isSample, sampleText } from './sampleWords.ts'
import { DEFAULT_TEXT_STYLE } from './presets.ts'
import { PAGE_IDEAS, placePage, planOf } from './pageIdeas.ts'

describe('the number of the next one', () => {
  it('counts on, in numbers and in Hebrew letters', () => {
    expect(nextNumber('Issue 12')).toBe('Issue 13')
    expect(nextNumber('Weekly News, Issue 9')).toBe('Weekly News, Issue 10')
    expect(nextNumber('#4')).toBe('#5')
    expect(nextNumber('גליון י״ב')).toBe('גליון י״ג')
    expect(nextNumber('גליון י״ד')).toBe('גליון ט״ו')
    expect(nextNumber('נומער 99')).toBe('נומער 100')
  })
  it('leaves other words and numbers alone', () => {
    for (const words of ['Room 12', 'December 24, 2026', 'Call 555 1234', 'גליון מיוחד', '']) expect(nextNumber(words)).toBe(words)
  })
})

describe('headings', () => {
  const text = 'News\nThis is a long line that tells what is new in town this week.\nMore\nAnother long line that says some more about what will be going on.'
  it('gives short lines with words under them the look of a heading', () => {
    const spans = withHeadings(text, undefined, { weight: 700 }, DEFAULT_TEXT_STYLE.weight === 700 ? { ...DEFAULT_TEXT_STYLE, weight: 400 } : DEFAULT_TEXT_STYLE)!
    expect(spans.map((s) => text.slice(s.start, s.end))).toEqual(['News', 'More'])
    expect(headingLook(text, spans)).toEqual({ weight: 700 })
  })
  it('finds no headings in a text that looks the same all through', () => {
    expect(headingLook(text, undefined)).toBeUndefined()
    expect(headingLook(text, [{ start: 0, end: text.length, style: { weight: 700 } }])).toBeUndefined()
  })
})

describe('sample words', () => {
  it('are only the sentence said again, wherever it was cut', () => {
    const text = sampleText('Your words go here.', 9)
    expect(isSample(text, 'Your words go here.')).toBe(true)
    expect(isSample(text.slice(0, 50), 'Your words go here.')).toBe(true)
    expect(isSample('Your words went here.', 'Your words go here.')).toBe(false)
    expect(isSample('', 'Your words go here.')).toBe(false)
    expect(isSample('Hello', undefined)).toBe(false)
  })
})

describe('page ideas', () => {
  const size = { width: 1650, height: 2550, margin: 115, gap: 50 }
  it('keep everything inside the margins, with nothing over something else', () => {
    for (const idea of PAGE_IDEAS)
      for (const rtl of [false, true])
        for (const columns of [1, 2, 3, 4])
          for (const index of [0, 1, 2]) {
            const { columns: text, boxes = [], title, photo, foot, side } = placePage(planOf(idea, index), size, columns, index, { double: true, rtl })
            const all = [...text, ...boxes, title, photo, foot, side].filter((r) => r !== undefined)
            expect(all.length).toBeGreaterThan(0)
            all.forEach((a, i) => {
              expect(a.x).toBeGreaterThanOrEqual(size.margin - 0.01)
              expect(a.y).toBeGreaterThanOrEqual(size.margin - 0.01)
              expect(a.x + a.width).toBeLessThanOrEqual(size.width - size.margin + 0.01)
              expect(a.y + a.height).toBeLessThanOrEqual(size.height - size.margin + 0.01)
              for (const b of all.slice(i + 1)) expect(a.x + a.width <= b.x + 0.01 || b.x + b.width <= a.x + 0.01 || a.y + a.height <= b.y + 0.01 || b.y + b.height <= a.y + 0.01).toBe(true)
            })
          }
  })
  it('puts the first column and the outside of the page on the right side', () => {
    const at = (index: number, rtl: boolean) => placePage({ side: 0.3 }, size, 2, index, { double: true, rtl })
    const left = (index: number, rtl: boolean) => at(index, rtl).side!.x < size.width / 2
    // Page 2 is on the left of an English booklet, and on the right of a Hebrew one.
    expect([left(1, false), left(2, false), left(1, true), left(2, true)]).toEqual([true, false, false, true])
    expect(at(1, false).columns[0].x).toBeLessThan(at(1, false).columns[1].x)
    expect(at(1, true).columns[0].x).toBeGreaterThan(at(1, true).columns[1].x)
  })
})
