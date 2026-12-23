import { hebrewNumber } from '../text/layout.ts'
import { allPages } from './pages.ts'
import type { EditorDocument, PageNumbering, TextLayer } from './types.ts'

// How page numbers count: 1 2 3, א ב ג or i ii iii, where they start, and whether the first page
// (often a cover) shows one.

export function romanNumber(n: number): string {
  if (n <= 0) return String(n)
  const steps: [number, string][] = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]
  let rest = n
  let out = ''
  for (const [value, letters] of steps) {
    while (rest >= value) {
      out += letters
      rest -= value
    }
  }
  return out
}

function said(n: number, count: PageNumbering['count']): string {
  if (count === 'letters') return hebrewNumber(n)
  if (count === 'roman') return romanNumber(n)
  return String(n)
}

// The first number shown: the page's own place, unless another start was chosen.
export function firstNumber(numbering: PageNumbering | undefined): number {
  return numbering?.start ?? (numbering?.skipFirst ? 2 : 1)
}

// Just the number of a page (its place counts from 0), or null on a first page without one.
export function pageCounter(index: number, numbering: PageNumbering | undefined): string | null {
  const first = numbering?.skipFirst ? 1 : 0
  if (index < first) return null
  return said(firstNumber(numbering) + index - first, numbering?.count)
}

// What a page number says on a page: the number, with the words before it and the total if wanted.
export function pageNumberText(index: number, pages: number, numbering: PageNumbering | undefined): string {
  const number = pageCounter(index, numbering)
  if (number === null) return ''
  const last = numbering?.total && pages > 0 ? pageCounter(pages - 1, numbering) : null
  return `${numbering?.before ? `${numbering.before} ` : ''}${number}${last ? ` / ${last}` : ''}`
}

// How the design's page numbers count, if it has any.
export function numberingOf(doc: EditorDocument): PageNumbering | undefined {
  for (const page of allPages(doc)) {
    const found = page.layers.find((l): l is TextLayer => l.kind === 'text' && !!l.pageNumber)
    if (found) return found.numbering
  }
  return undefined
}
