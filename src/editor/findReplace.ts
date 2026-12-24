import { hideNotes, replaceSpans } from '../text/spans.ts'
import { changeStories } from '../text/textFlow.ts'
import { changeText, textName } from '../text/textLayer.ts'
import { allPages, mapPages } from './pages.ts'
import { fitTable } from './table.ts'
import type { EditorDocument, Layer, TextSpan, TextStyle } from './types.ts'

// Find and change (pro: Find/Change): finds words in every text, every box a story runs through and
// every table cell, on every page, and changes them all at once. Hebrew, Yiddish and English words
// are all found the same way; words with their own look keep it.

export interface FindOptions {
  // Only words with the same capital letters ("Apple" but not "apple").
  matchCase: boolean
  // Only whole words: "art" finds "art" but not "party".
  wholeWords: boolean
}

// A letter, a vowel point or a number: what words are made of, in every language.
const WORD = '[\\p{L}\\p{M}\\p{N}]'

const plainly = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Yiddish and pointed Hebrew letters that some keyboards write as one sign and others as a letter
// with its points (פֿ, אַ, שׁ), found whichever way they were typed.
const JOINED = new Map<string, string>()
for (let code = 0xfb1d; code <= 0xfb4e; code++) {
  const sign = String.fromCharCode(code)
  const apart = sign.normalize('NFD')
  if (apart !== sign) JOINED.set(apart, sign)
}

// Points on one letter can come in any order.
const orders = (marks: string[]): string[][] => (marks.length < 2 || marks.length > 3 ? [marks] : marks.flatMap((mark, i) => orders(marks.filter((_, at) => at !== i)).map((rest) => [mark, ...rest])))

// One letter with its points or accents, in every way it can be written.
function anyWriting(letter: string): string {
  const [base, ...marks] = letter
  const ways = new Set([letter.normalize('NFC')])
  for (const order of orders(marks)) {
    for (let n = 0; n <= order.length; n++) {
      const start = base + order.slice(0, n).join('')
      const sign = n ? JOINED.get(start.normalize('NFD')) : base
      if (sign) ways.add(sign + order.slice(n).join(''))
    }
  }
  return ways.size > 1 ? `(?:${[...ways].map(plainly).join('|')})` : plainly(letter)
}

// The pattern that finds the words, or null when there is nothing to find.
export function findPattern(query: string, options: FindOptions): RegExp | null {
  if (!query) return null
  const plain = (query.normalize('NFD').match(/\P{M}\p{M}*|\p{M}+/gu) ?? []).map(anyWriting).join('')
  const source = options.wholeWords ? `(?<!${WORD})${plain}(?!${WORD})` : plain
  return new RegExp(source, options.matchCase ? 'gu' : 'giu')
}

// Where the words are in one text.
export function findIn(text: string, pattern: RegExp): { start: number; end: number }[] {
  return [...text.matchAll(pattern)].map((m) => ({ start: m.index, end: m.index + m[0].length }))
}

// The text with every found word changed, and the looks moved along with the letters.
export function replaceIn(text: string, spans: TextSpan[] | undefined, style: TextStyle, pattern: RegExp, replacement: string): { text: string; spans?: TextSpan[]; count: number } | null {
  // The numbers of notes aren't part of the words they stand after.
  const found = findIn(hideNotes(text, spans), pattern)
  if (found.length === 0) return null
  let next = ''
  let at = 0
  for (const { start, end } of found) {
    next += text.slice(at, start) + replacement
    at = end
  }
  next += text.slice(at)
  const moved = replaceSpans(spans, style, text.length, found.map(({ start, end }) => ({ start, end, length: replacement.length })))
  return { text: next, ...(moved ? { spans: moved } : {}), count: found.length }
}

// How many times the words are on a page: in plain texts, in the part of a story each box shows, and
// in every table cell. Page numbers count themselves, so they're left alone.
function countOn(layers: Layer[], pattern: RegExp): number {
  let count = 0
  for (const layer of layers) {
    if (layer.kind === 'text' && !layer.pageNumber) {
      const { flow } = layer
      // Words that run on from one box into the next count where they start.
      if (flow) count += findIn(hideNotes(flow.full, flow.looks), pattern).filter((f) => f.start >= flow.start && f.start < flow.end).length
      else count += findIn(hideNotes(layer.text, layer.spans), pattern).length
    } else if (layer.kind === 'table') for (const cell of layer.cells.flat()) count += findIn(cell, pattern).length
  }
  return count
}

export interface FindResult {
  count: number
  // Which pages have them (0 is the first page).
  pages: number[]
}

// How many times the words are found, and on which pages.
export function countFound(doc: EditorDocument, query: string, options: FindOptions): FindResult {
  const pattern = findPattern(query, options)
  if (!pattern) return { count: 0, pages: [] }
  let count = 0
  const pages: number[] = []
  allPages(doc).forEach((page, i) => {
    const here = countOn(page.layers, pattern)
    if (here > 0) pages.push(i)
    count += here
  })
  return { count, pages }
}

function changeLayers(layers: Layer[], pattern: RegExp, replacement: string): { layers: Layer[]; count: number } {
  let count = 0
  const changed = layers.map((layer): Layer => {
    if (layer.kind === 'text' && !layer.flow && !layer.pageNumber) {
      const result = replaceIn(layer.text, layer.spans, layer.style, pattern, replacement)
      if (!result) return layer
      count += result.count
      const next = changeText(layer, { text: result.text, spans: result.spans })
      // A text named after its words keeps being named after them.
      return layer.name === textName(layer.text) ? { ...next, name: textName(result.text) } : next
    }
    if (layer.kind === 'table') {
      let here = 0
      const cells = layer.cells.map((row) =>
        row.map((cell) => {
          const found = findIn(cell, pattern).length
          if (found === 0) return cell
          here += found
          return cell.replace(pattern, () => replacement)
        }),
      )
      if (here === 0) return layer
      count += here
      return fitTable({ ...layer, cells })
    }
    return layer
  })
  return { layers: count ? changed : layers, count }
}

// Every found word, on every page, changed to `replacement`, and how many were changed. Returns the
// same design when nothing was found.
export function replaceEverywhere(doc: EditorDocument, query: string, replacement: string, options: FindOptions): { doc: EditorDocument; count: number } {
  const pattern = findPattern(query, options)
  if (!pattern) return { doc, count: 0 }
  let count = 0
  const next = mapPages(doc, (layers) => {
    const result = changeLayers(layers, pattern, replacement)
    count += result.count
    return result.layers
  })
  const flowed = changeStories(next, (text, spans, [box]) => {
    const result = replaceIn(text, spans, box.style, pattern, replacement)
    if (result) count += result.count
    return result
  })
  return { doc: flowed, count }
}
