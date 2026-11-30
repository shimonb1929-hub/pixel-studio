import { changeText, textName } from '../text/textLayer.ts'
import { createDesignId, createId } from './document.ts'
import { allPages, copyPageLayers, pageIndex } from './pages.ts'
import type { DesignPage, EditorDocument, Layer, TextLayer } from './types.ts'

// Making many designs from a list (what other programs call data merge): name tags, certificates,
// place cards, invitations. Each line of the list becomes a page, with the words of that line
// put into the texts that change.

export interface ListTable {
  rows: string[][]
  // How many columns the widest line has.
  columns: number
}

// Splits one line of a list made in a spreadsheet: by tabs (copied straight from a spreadsheet),
// or by commas, where "quoted parts" may hold commas of their own.
function splitLine(line: string, separator: string): string[] {
  const cells: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cell += '"'
        i++
      } else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"' && cell.trim() === '') {
      quoted = true
      cell = ''
    } else if (c === separator) {
      cells.push(cell.trim())
      cell = ''
    } else cell += c
  }
  cells.push(cell.trim())
  return cells
}

// The lines of a spreadsheet's list. A "quoted cell" can hold line breaks of its own (an address
// on two lines), so only line breaks outside quotes start a new line.
function splitRecords(text: string): string[] {
  const records: string[] = []
  let current = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === '"') quoted = !quoted
    if (!quoted && (c === '\n' || c === '\r')) {
      if (c === '\r' && text[i + 1] === '\n') i++
      records.push(current)
      current = ''
    } else current += c
  }
  records.push(current)
  return records
}

// Reads a list typed or pasted in, or from a spreadsheet's CSV file. One design for each line.
// With only one column, commas stay part of the words ("Cohen, Moshe"), unless the list is a CSV
// file, where they always separate.
export function readList(text: string, csv = false): ListTable {
  const clean = text.replace(/^﻿/, '')
  const quoted = csv || clean.includes('\t')
  const lines = (quoted ? splitRecords(clean) : clean.split(/\r\n|\n|\r/)).filter((line) => line.trim() !== '')
  const tabs = lines.some((line) => line.includes('\t'))
  const separator = tabs ? '\t' : csv ? (lines.some((line) => line.includes(',')) ? ',' : lines.some((line) => line.includes(';')) ? ';' : ',') : ''
  const rows = lines.map((line) => (separator ? splitLine(line, separator) : [line.trim()]))
  return { rows, columns: rows.reduce((n, row) => Math.max(n, row.length), 0) }
}

// Texts that can take words from the list: plain texts on the page (not page numbers, contents
// lists or text running on from box to box), in reading order, top to bottom.
export function listTexts(doc: EditorDocument): TextLayer[] {
  return doc.layers
    .filter((l): l is TextLayer => l.kind === 'text' && !l.pageNumber && !l.contents && !l.flow)
    .sort((a, b) => a.box.cy - Math.abs(a.box.height) / 2 - (b.box.cy - Math.abs(b.box.height) / 2) || a.box.cx - b.box.cx)
}

function same(a: string, b: string): boolean {
  return a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase()
}

// Words like {Name} inside a text are filled from the column of that title.
const MARK = /\{([^{}\n]+)\}/g
const HAS_MARK = /\{[^{}\n]+\}/

// Whether the first line names the columns instead of being a design of its own: it does when
// its words are the words of texts in the design, or titles written as {Title} in them.
export function firstLineIsTitles(table: ListTable, texts: TextLayer[]): boolean {
  if (table.rows.length < 2) return false
  const first = table.rows[0].filter((cell) => cell !== '')
  if (first.length === 0) return false
  const marks = texts.flatMap((l) => [...l.text.matchAll(MARK)].map((m) => m[1]))
  return first.every((cell) => texts.some((l) => same(l.text, cell)) || marks.some((m) => same(m, cell)))
}

// Which column each text takes its words from (-1: it stays the same), as first guessed: by the
// titles when the first line has them, otherwise the picked text takes the first column.
export function guessColumns(table: ListTable, texts: TextLayer[], titles: boolean, pickedId: string): number[] {
  if (titles) {
    return texts.map((l) => table.rows[0].findIndex((cell) => cell !== '' && same(cell, l.text)))
  }
  const picked = texts.findIndex((l) => l.id === pickedId)
  const columns = texts.map(() => -1)
  // Texts with {Title} marks fill in themselves, so only a picked plain text takes a column.
  if (texts.some((l) => HAS_MARK.test(l.text))) {
    if (picked >= 0 && !HAS_MARK.test(texts[picked].text)) columns[picked] = 0
    return columns
  }
  // With several columns and no titles, texts take them in reading order, starting from the
  // picked one (or the first).
  const start = picked >= 0 ? picked : 0
  for (let c = 0; c < table.columns && start + c < texts.length; c++) columns[start + c] = c
  return columns
}

export interface ListChoices {
  // For each of listTexts(doc): the column it takes its words from, or -1.
  columns: number[]
  titles: boolean
  // Long words get smaller so they fit where the old words were.
  shrink: boolean
}

// The lines that become designs.
export function listLines(table: ListTable, titles: boolean): string[][] {
  return (titles ? table.rows.slice(1) : table.rows).filter((row) => row.some((cell) => cell !== ''))
}

// A text with new words, keeping its look. With `shrink`, words that come out wider than the old
// ones get smaller (down to half the size) so they stay in the same room.
function withWords(layer: TextLayer, words: string, shrink: boolean): TextLayer {
  if (words === layer.text) return layer
  // Words that looked different (a bold word) belonged to the old words, so they go.
  let next = changeText({ ...layer, spans: undefined }, { text: words })
  const room = Math.abs(layer.box.width)
  const wide = Math.abs(next.box.width)
  if (shrink && !layer.wrap && wide > room * 1.001 && room > 0) {
    const size = Math.max(layer.style.size / 2, (layer.style.size * room) / wide)
    next = changeText(next, { style: { size } })
  }
  // A layer named after its words keeps being named after them.
  return layer.name === textName(layer.text) ? { ...next, name: textName(words) } : next
}

// One page for a line of the list: a copy of the page with that line's words in it.
export function pageForLine(page: DesignPage, texts: TextLayer[], choices: ListChoices, titleRow: string[] | null, line: string[]): DesignPage {
  const layers = copyPageLayers(page.layers)
  const ids = new Map(page.layers.map((l, i) => [l.id, i]))
  for (let t = 0; t < texts.length; t++) {
    const index = ids.get(texts[t].id)
    if (index === undefined) continue
    const layer = layers[index] as TextLayer
    const column = choices.columns[t]
    let words = column >= 0 ? (line[column] ?? '') : layer.text
    if (titleRow && column < 0) {
      words = words.replace(MARK, (whole, title: string) => {
        const at = titleRow.findIndex((cell) => same(cell, title))
        return at >= 0 ? (line[at] ?? '') : whole
      })
    }
    const changed = withWords(layer, words, choices.shrink)
    // Words of their own on each page can't stay the same on every page.
    if (changed !== layer && changed.everyPage) delete (changed as Partial<TextLayer>).everyPage
    layers[index] = changed as Layer
  }
  const active = page.layers.findIndex((l) => l.id === page.activeLayerId)
  return { ...page, id: createId('page'), layers, activeLayerId: layers[active]?.id ?? '' }
}

// A new design with one page for each line of the list, made from the page being worked on.
export function designFromList(doc: EditorDocument, table: ListTable, choices: ListChoices, name: string): EditorDocument {
  const page = allPages(doc)[pageIndex(doc)]
  const texts = listTexts(doc)
  const titleRow = choices.titles ? table.rows[0] : null
  const pages = listLines(table, choices.titles).map((line) => pageForLine(page, texts, choices, titleRow, line))
  const first = pages[0]
  const next: EditorDocument = {
    ...doc,
    id: createDesignId(),
    name,
    width: first.width,
    height: first.height,
    background: first.background,
    pageGradient: first.pageGradient ?? null,
    layers: first.layers,
    activeLayerId: first.activeLayerId,
    selection: null,
  }
  if (pages.length > 1) return { ...next, pages, pageIndex: 0 }
  delete next.pages
  delete next.pageIndex
  return next
}
