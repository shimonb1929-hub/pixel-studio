import { describe, expect, it } from 'vitest'
import type { TextStyle } from '../editor/types.ts'
import { editSpans, paragraphLook, sharedStyle, styleAt, styledPieces, styleRange, tidySpans, wholeParagraphs } from './spans.ts'

const base: TextStyle = { font: 'inter', size: 20, weight: 400, italic: false, color: '#111111', align: 'auto', direction: 'auto', letterSpacing: 0, lineHeight: 1.2 }

describe('words with their own look', () => {
  it('styles a range, and merges neighbors that look the same', () => {
    let spans = styleRange(undefined, base, 11, 0, 5, { weight: 700 })
    expect(spans).toEqual([{ start: 0, end: 5, style: { weight: 700 } }])
    spans = styleRange(spans, base, 11, 5, 8, { weight: 700 })
    expect(spans).toEqual([{ start: 0, end: 8, style: { weight: 700 } }])
    spans = styleRange(spans, base, 11, 2, 4, { color: '#ff0000' })
    expect(spans).toEqual([
      { start: 0, end: 2, style: { weight: 700 } },
      { start: 2, end: 4, style: { weight: 700, color: '#ff0000' } },
      { start: 4, end: 8, style: { weight: 700 } },
    ])
  })

  it('drops looks that say the same as the main style', () => {
    expect(styleRange(undefined, base, 5, 0, 5, { weight: 400, color: '#111111' })).toBeUndefined()
    expect(tidySpans([{ start: 0, end: 3, style: { color: '#111111' } }], base, 5)).toBeUndefined()
    expect(tidySpans([{ start: 2, end: 9, style: { italic: true } }], base, 5)).toEqual([{ start: 2, end: 5, style: { italic: true } }])
  })

  it('keeps looks on the same letters while typing', () => {
    // "Hello world", with "world" red.
    const red = [{ start: 6, end: 11, style: { color: '#ff0000' } }]
    // Typing before the red word moves it along.
    expect(editSpans(red, base, 'Hello world', 'Hello big world')).toEqual([{ start: 10, end: 15, style: { color: '#ff0000' } }])
    // Typing inside or at the end of it makes the new letters red too.
    expect(editSpans(red, base, 'Hello world', 'Hello worlds')).toEqual([{ start: 6, end: 12, style: { color: '#ff0000' } }])
    // Taking letters out shrinks it, and taking it all out leaves nothing.
    expect(editSpans(red, base, 'Hello world', 'Hello wd')).toEqual([{ start: 6, end: 8, style: { color: '#ff0000' } }])
    expect(editSpans(red, base, 'Hello world', 'Hello ')).toBeUndefined()
    // At the start of a paragraph, new letters line up like it, and a new line like the one before.
    const lined = [{ start: 3, end: 5, style: { align: 'center' as const, color: '#ff0000' } }]
    expect(editSpans(lined, base, 'ab\ncd\nef', 'ab\nXcd\nef')).toEqual([
      { start: 3, end: 4, style: { align: 'center' } },
      { start: 4, end: 6, style: { align: 'center', color: '#ff0000' } },
    ])
    expect(editSpans(lined, base, 'ab\ncd\nef', 'ab\n\ncd\nef')).toEqual([{ start: 4, end: 6, style: { align: 'center', color: '#ff0000' } }])
    // A look picked with nothing selected goes to what is typed next.
    expect(editSpans(undefined, base, 'Hi', 'Hi!', { weight: 700 })).toEqual([{ start: 2, end: 3, style: { weight: 700 } }])
  })

  it('cuts a stretch where the look changes, and tells what is shared', () => {
    const spans = [{ start: 2, end: 4, style: { italic: true } }]
    expect(styledPieces(spans, base, 0, 6).map((p) => [p.start, p.end, p.style.italic])).toEqual([
      [0, 2, false],
      [2, 4, true],
      [4, 6, false],
    ])
    expect(sharedStyle(spans, base, 0, 6)).toEqual({ font: 'inter', weight: 400, color: '#111111', letterSpacing: 0, scale: 1, align: 'auto' })
    expect(sharedStyle(spans, base, 2, 4).italic).toBe(true)
  })
})

describe('sizes and paragraphs', () => {
  it('a bigger word keeps its share of the text’s size, raised letters too', () => {
    const spans = styleRange(undefined, base, 10, 2, 5, { scale: 2 })
    expect(styleAt(spans, base, 3).size).toBe(base.size * 2)
    expect(styleAt(spans, { ...base, size: 100 }, 3).size).toBe(200)
    expect(sharedStyle(spans, base, 2, 5).scale).toBe(2)
    expect(sharedStyle(spans, base, 0, 5).scale).toBeUndefined()
    // Back to the usual size leaves nothing behind.
    expect(styleRange(spans, base, 10, 0, 10, { scale: 1 })).toBeUndefined()
  })

  it('finds whole paragraphs, and how each lines up', () => {
    const text = 'Title\nfirst line\n'
    expect(wholeParagraphs(text, 2, 4)).toEqual({ start: 0, end: 6 })
    expect(wholeParagraphs(text, 3, 8)).toEqual({ start: 0, end: 17 })
    expect(wholeParagraphs(text, 8, 9)).toEqual({ start: 6, end: 17 })
    const spans = styleRange(undefined, base, text.length, 0, 6, { align: 'center' })
    expect(paragraphLook(spans, base, text, 0).align).toBe('center')
    expect(paragraphLook(spans, base, text, 6).align).toBe(base.align)
  })
})
