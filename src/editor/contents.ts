import { allPages, pageIndex } from './pages.ts'
import { pageCounter } from './pageNumbers.ts'
import { hideNotes, NOTE_SIGN, scaleOf, styledPieces } from '../text/spans.ts'
import type { DesignPage, EditorDocument, PageNumbering, TextLayer } from './types.ts'

// Contents (pro: Table of Contents): a list of the headings in a design with several pages, each
// with the number of its page. Headings are the words clearly bigger than most of the text. Making
// the list again brings it up to date.

export interface Heading {
  text: string
  page: number
}

// Headings are at least this much bigger than most of the words.
const BIGGER = 1.3
const LONGEST = 80

const isText = (l: unknown): l is TextLayer => !!l && (l as TextLayer).kind === 'text'

function texts(page: DesignPage): TextLayer[] {
  return page.layers.filter((l): l is TextLayer => isText(l) && l.visible && !l.pageNumber && !l.contents && !l.noteOf && l.text.trim().length > 0)
}

interface Part {
  text: string
  size: number
}

// A text's paragraphs with their size (the size of a paragraph's smallest words, so one big word
// inside a sentence isn't a heading). A text all in one size is one part.
function partsOf(layer: TextLayer): Part[] {
  const { style, spans } = layer
  // The number of a note is no part of a heading.
  const text = hideNotes(layer.text, spans)
  const words = (part: string) => part.replaceAll(NOTE_SIGN, '')
  if (!spans?.some((s) => s.style.scale)) return [{ text: words(text), size: style.size }]
  const parts: Part[] = []
  let start = 0
  for (const line of text.split('\n')) {
    const end = start + line.length
    if (line.trim()) {
      const pieces = styledPieces(spans, style, start, end).filter((p) => words(text.slice(p.start, p.end)).trim())
      if (pieces.length) parts.push({ text: words(line), size: style.size * Math.min(...pieces.map((p) => scaleOf(p.style, style))) })
    }
    start = end + 1
  }
  return parts
}

// The size most of the words have: the size of the middle letter, all letters in a row.
function usualSize(all: TextLayer[]): number {
  const sizes = all.flatMap(partsOf).map((l) => ({ size: l.size, count: l.text.length })).sort((a, b) => a.size - b.size)
  const total = sizes.reduce((sum, s) => sum + s.count, 0)
  let seen = 0
  for (const s of sizes) {
    seen += s.count
    if (seen * 2 >= total) return s.size
  }
  return sizes[sizes.length - 1]?.size ?? 0
}

export function headingsOf(doc: EditorDocument): Heading[] {
  const pages = allPages(doc)
  const all = pages.flatMap(texts)
  if (all.length === 0) return []
  const usual = usualSize(all)
  const headings: Heading[] = []
  pages.forEach((page, i) => {
    const big = texts(page)
      // Top to bottom, as they're read.
      .sort((a, b) => a.box.cy - Math.abs(a.box.height) / 2 - (b.box.cy - Math.abs(b.box.height) / 2))
      .flatMap(partsOf)
      .filter((l) => l.size >= usual * BIGGER && l.text.trim().length <= LONGEST)
    for (const l of big) headings.push({ text: l.text.trim().replace(/\s+/g, ' '), page: i + 1 })
  })
  return headings
}

// One line for each heading: its words, then its page, counted like the design's page numbers.
export function contentsText(headings: Heading[], numbering?: PageNumbering): string {
  return headings.map((h) => `${h.text} … ${pageCounter(h.page - 1, numbering) ?? h.page}`).join('\n')
}

// Where the contents list already is: its page and id.
export function findContents(doc: EditorDocument): { page: number; id: string } | null {
  const pages = allPages(doc)
  for (let i = 0; i < pages.length; i++) {
    const found = pages[i].layers.find((l) => isText(l) && l.contents)
    if (found) return { page: i, id: found.id }
  }
  return null
}

// The design with the list's text changed on whichever page it is on.
export function updateContents(doc: EditorDocument, change: (layer: TextLayer) => TextLayer): EditorDocument {
  const at = findContents(doc)
  if (!at) return doc
  const swap = (layers: DesignPage['layers']) => layers.map((l) => (l.id === at.id && isText(l) ? change(l) : l))
  if (at.page === pageIndex(doc) || !doc.pages) return { ...doc, layers: swap(doc.layers) }
  return { ...doc, pages: doc.pages.map((page, i) => (i === at.page ? { ...page, layers: swap(page.layers) } : page)) }
}
