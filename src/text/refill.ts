import type { Rect } from '../editor/geometry.ts'
import { layerBounds } from '../editor/objects.ts'
import { allPages, copyPageLayers, emptyPageLike, goToPage, mapPages, pageIndex, replacePages } from '../editor/pages.ts'
import { fitTable, withCell } from '../editor/table.ts'
import type { DesignPage, EditorDocument, Layer, RefillInfo, SpanStyle, TableLayer, TextLayer, TextSpan, TextStyle } from '../editor/types.ts'
import { boxIn, fillPages, MOST_NEW_PAGES, readsRtl, runsOffPage } from './fillPages.ts'
import { hebrewNumber, mainDirection, resolveAlign } from './layout.ts'
import { isSample } from './sampleWords.ts'
import { tidySpans } from './spans.ts'
import { isCurved } from './textCurve.ts'
import { retellStory, roomInBoxes, storyBoxes, storyLooks, turnColumns } from './textFlow.ts'
import { changeText, textName } from './textLayer.ts'
import { settleText } from './wrapAround.ts'

// "Fill in the words": a sheet or booklet designed once and filled in again every week. All the
// words of a design show in one list, in the order they're read, to type or paste new ones over
// the old. The design stays as it is: long words get smaller letters or more pages, short ones the
// other way around, always worked out from how it was designed, so it doesn't drift week by week.

export interface RefillField {
  // The first of the layers that show these words.
  id: string
  // The layers with the same words: one thing on every page, or linked copies.
  ids: string[]
  // The page it's first on, counted from 0.
  page: number
  kind: 'words' | 'story' | 'table'
  // What it's called: the name someone gave it, or its text style's.
  name: string
  keep: boolean
  text: string
  spans?: TextSpan[]
  style: TextStyle
  cells?: string[][]
  // How headings inside it look, when it has any.
  heading?: SpanStyle
  // It still shows only sample words, waiting for the first real ones.
  sample?: true
}

// New words for a field.
export interface RefillWords {
  text: string
  spans?: TextSpan[]
  cells?: string[][]
}

export interface RefillChoices {
  // By the field's id. Fields that aren't here stay as they are.
  words: Map<string, RefillWords>
  // Which fields stay the same every time.
  keep: Map<string, boolean>
  // Long words get more pages, and short ones fewer, instead of other sizes of letters.
  pages: boolean
  // Short lines in new words look like the headings that were there.
  headings: boolean
}

export interface RefillResult {
  doc: EditorDocument
  added: number
  removed: number
  // The smallest and biggest the letters got, as a share of the designed size.
  smallest: number
  biggest: number
}

// How far letters may shrink or grow so the words fit.
const SMALLEST_WORDS = 0.5
const SMALLEST_STORY = 0.7
const BIGGEST_STORY = 1.2

const sizeAs = (size: number) => (size > 60 ? Math.round(size) : Math.round(size * 10) / 10)

// The size a text was designed at, before it was made to fit.
function designedSize(layer: TextLayer | TableLayer): number {
  const { refill, style } = layer
  return refill?.size && refill.fitted === style.size ? refill.size : style.size
}

function remember(info: RefillInfo | undefined, change: Partial<RefillInfo>): { refill?: RefillInfo } {
  const next = Object.fromEntries(Object.entries({ ...info, ...change }).filter(([, value]) => value)) as RefillInfo
  return Object.keys(next).length ? { refill: next } : { refill: undefined }
}

function withSize<T extends TextLayer | TableLayer>(layer: T, designed: number): T {
  const same = layer.style.size === designed
  return tidyRefill({ ...layer, ...remember(layer.refill, { size: same ? undefined : designed, fitted: same ? undefined : layer.style.size }) })
}

function tidyRefill<T extends Layer>(layer: T): T {
  if (!('refill' in layer) || layer.refill) return layer
  const { refill: _, ...rest } = layer
  return rest as T
}

// ---- What can be filled in

export function refillFields(doc: EditorDocument): RefillField[] {
  const fields: RefillField[] = []
  const seen = new Map<string, RefillField>()
  const styles = new Map(doc.textStyles?.map((s) => [s.id, s.name]))
  allPages(doc).forEach((page, index) => {
    const found = page.layers.filter((l): l is TextLayer | TableLayer => l.visible && (l.kind === 'table' || (l.kind === 'text' && !l.pageNumber && !l.contents && !l.noteOf)))
    for (const layer of inReadingOrder(found)) {
      const story = layer.kind === 'text' ? layer.flow?.story : undefined
      const shared = story ?? layer.linked ?? layer.everyPage
      const known = shared && seen.get(shared)
      if (known) {
        if (!story) known.ids.push(layer.id)
        continue
      }
      const field = layer.kind === 'table' ? tableField(layer, index) : textField(doc, layer, index, styles)
      fields.push(field)
      if (shared) seen.set(shared, field)
    }
  })
  return numberNames(fields)
}

function tableField(layer: TableLayer, page: number): RefillField {
  return { id: layer.id, ids: [layer.id], page, kind: 'table', name: layer.name, keep: !!layer.refill?.keep, text: '', style: layer.style, cells: layer.cells }
}

function textField(doc: EditorDocument, layer: TextLayer, page: number, styles: Map<string, string>): RefillField {
  const [first] = storyBoxes(doc, layer)
  const text = layer.flow?.full ?? layer.text
  const style = { ...first.style, size: designedSize(first) }
  const spans = tidySpans(storyLooks(doc, layer), style, text.length)
  const heading = first.refill?.heading ?? headingLook(text, spans)
  const sample = isSample(text, first.refill?.sample)
  const own = sample || first.name !== textName(first.text) && first.name !== textName(text)
  return {
    id: first.id,
    ids: [first.id],
    page,
    kind: layer.flow ? 'story' : 'words',
    name: own ? first.name : ((first.styleId && styles.get(first.styleId)) ?? ''),
    keep: !!first.refill?.keep,
    text,
    ...(spans ? { spans } : {}),
    style,
    ...(heading ? { heading } : {}),
    ...(sample ? { sample: true as const } : {}),
  }
}

// Top to bottom, and things beside each other from the side the design reads from.
function inReadingOrder<T extends TextLayer | TableLayer>(layers: T[]): T[] {
  const words = layers.map((l) => (l.kind === 'text' ? l.text : l.cells.flat().join(' '))).join(' ')
  const across = mainDirection(words, 'auto') === 'rtl' ? -1 : 1
  const top = (l: T) => l.box.cy - Math.abs(l.box.height) / 2
  // Things that start within a line of each other are beside each other.
  const rows: T[][] = []
  for (const layer of [...layers].sort((a, b) => top(a) - top(b))) {
    const row = rows.at(-1)
    if (row && top(layer) - top(row[0]) < Math.min(layer.style.size, row[0].style.size) * 0.6) row.push(layer)
    else rows.push([layer])
  }
  return rows.flatMap((row) => row.sort((a, b) => across * (a.box.cx - b.box.cx)))
}

// "Details", "Details 2": two with the same name can be told apart.
function numberNames(fields: RefillField[]): RefillField[] {
  const count = new Map<string, number>()
  return fields.map((field) => {
    const n = (count.get(field.name) ?? 0) + 1
    count.set(field.name, n)
    return n > 1 && field.name ? { ...field, name: `${field.name} ${n}` } : field
  })
}

// ---- Headings

const LONGEST_HEADING = 70

function paragraphs(text: string): { start: number; end: number }[] {
  const found: { start: number; end: number }[] = []
  let at = 0
  for (const line of text.split('\n')) {
    if (line.trim()) found.push({ start: at, end: at + line.length })
    at += line.length + 1
  }
  return found
}

// How the headings in a story look: short lines that all through look different from the rest.
export function headingLook(text: string, spans: TextSpan[] | undefined): SpanStyle | undefined {
  const lines = paragraphs(text)
  if (!spans?.length || lines.length < 2) return undefined
  const looks = lines.map(({ start, end }) => {
    const span = spans.find((s) => s.start <= start && s.end >= end)
    const { weight, scale, color, font, italic, underline } = span?.style ?? {}
    return end - start <= LONGEST_HEADING && (weight || scale || color || font || italic || underline) ? span!.style : undefined
  })
  if (looks.every(Boolean)) return undefined
  return looks.find((look, i) => look && i < looks.length - 1)
}

// Short lines with more words under them get the look of a heading. Lines that came with looks of
// their own keep them.
export function withHeadings(text: string, spans: TextSpan[] | undefined, look: SpanStyle, base: TextStyle): TextSpan[] | undefined {
  const lines = paragraphs(text)
  const added: TextSpan[] = []
  lines.forEach(({ start, end }, i) => {
    const words = text.slice(start, end).trim()
    const next = lines[i + 1]
    if (!next || added.at(-1)?.end === lines[i - 1]?.end && i > 0) return
    if (words.length > LONGEST_HEADING || words.split(/\s+/).length > 10 || /[.,;…،]["”״']?$/.test(words)) return
    if (next.end - next.start < Math.max(40, words.length * 1.3)) return
    if (spans?.some((s) => s.start < end && s.end > start)) return
    added.push({ start, end, style: look })
  })
  if (!added.length) return spans
  return tidySpans([...(spans ?? []), ...added].sort((a, b) => a.start - b.start), base, text.length)
}

// ---- The number of this week's

const ISSUE = /((?:issue|number|vol(?:ume)?|edition|numéro|número|edición|edition|édition|גיליון|גליון|נומער|מספר|עלון|חוברת|אויסגאבע)\s*(?:no\.?|nr\.?|n°|nº|#|מס['׳])?\s*)(\d{1,4}|[א-ת]{0,3}["״׳'][א-ת]?|[א-ת]{1,2})(?![\p{L}\p{N}])/iu
const PLAIN_NUMBER = /^(\s*(?:no\.?|nr\.?|n°|nº|#)\s*)(\d{1,4})(?=\s*$)/i

const LETTER_VALUES: Record<string, number> = Object.fromEntries([...'אבגדהוזחטיכלמנסעפצקרשת'].map((letter, i) => [letter, i < 9 ? i + 1 : i < 18 ? (i - 8) * 10 : (i - 17) * 100]))

// "Issue 12" becomes "Issue 13", and "גליון י״ב" becomes "גליון י״ג". Anything else stays the same.
export function nextNumber(text: string): string {
  if (text.length > 80 || text.includes('\n')) return text
  const match = PLAIN_NUMBER.exec(text) ?? ISSUE.exec(text)
  if (!match) return text
  const [whole, before, number] = match
  const put = (next: string) => text.slice(0, match.index) + before + next + text.slice(match.index + whole.length)
  if (/^\d+$/.test(number)) return put(String(Number(number) + 1))
  const letters = number.replace(/["״׳']/g, '')
  const value = [...letters].reduce((sum, letter) => sum + (LETTER_VALUES[letter] ?? NaN), 0)
  if (!value || hebrewNumber(value) !== letters) return text
  const next = hebrewNumber(value + 1)
  const [one, two] = number.includes('"') || number.includes("'") ? ["'", '"'] : ['׳', '״']
  if (next.length === 1) return put(/["״׳']/.test(number) ? next + one : next)
  return put(/["״׳']/.test(number) ? next.slice(0, -1) + two + next.slice(-1) : next)
}

// ---- Filling it in

export function refill(doc: EditorDocument, { words, keep, pages, headings }: RefillChoices): RefillResult {
  const report = { added: 0, removed: 0, smallest: 1, biggest: 1 }
  const open = allPages(doc)[pageIndex(doc)].id
  let next: EditorDocument = doc
  for (const field of refillFields(doc)) {
    const kept = keep.get(field.id)
    if (kept !== undefined && kept !== field.keep) next = changeLayers(next, field.ids, (l) => tidyRefill({ ...l, ...remember((l as TextLayer).refill, { keep: kept || undefined }) } as Layer))
    const now = words.get(field.id)
    if (!now) continue
    if (field.kind === 'table') {
      if (now.cells) next = fillTable(next, field, now.cells, report)
      continue
    }
    const text = now.text.replace(/\r\n?/g, '\n').replace(/\s+$/, '')
    let spans = tidySpans(now.spans, field.style, text.length)
    if (text === field.text && JSON.stringify(spans) === JSON.stringify(field.spans)) continue
    if (field.heading) {
      if (headings) spans = withHeadings(text, spans, field.heading, field.style)
      const { heading } = field
      next = changeLayers(next, field.ids.slice(0, 1), (l) => ({ ...l, ...remember((l as TextLayer).refill, { heading }) }) as Layer)
    }
    next = field.kind === 'story' ? fillStory(next, field, text, spans ?? [], pages, report) : fillWords(next, field, text, spans, pages, report)
  }
  next = { ...next, refill: { ...(pages ? { pages: true as const } : {}), filled: true as const } }
  // The page that was open stays open, if it's still there.
  const back = allPages(next).findIndex((p) => p.id === open)
  return { doc: settleText(back >= 0 ? goToPage(next, back) : next), ...report }
}

type Report = Omit<RefillResult, 'doc'>

function changeLayers(doc: EditorDocument, ids: string[], change: (layer: Layer) => Layer): EditorDocument {
  return mapPages(doc, (layers) => (layers.some((l) => ids.includes(l.id)) ? layers.map((l) => (ids.includes(l.id) ? change(l) : l)) : layers))
}

function sized(report: Report, share: number) {
  report.smallest = Math.min(report.smallest, share)
  report.biggest = Math.max(report.biggest, share)
}

// The biggest size between two that fits, given that the smaller one does.
function biggestSize(low: number, high: number, fits: (size: number) => boolean): number {
  let [fit, no] = [low, high]
  for (let i = 0; i < 7; i++) {
    const middle = sizeAs((fit + no) / 2)
    if (middle <= fit || middle >= no) break
    if (fits(middle)) fit = middle
    else no = middle
  }
  return fit
}

function fillWords(doc: EditorDocument, field: RefillField, text: string, spans: TextSpan[] | undefined, more: boolean, report: Report): EditorDocument {
  let next = doc
  for (const id of field.ids) {
    const all = allPages(next)
    const at = all.findIndex((p) => p.layers.some((l) => l.id === id))
    const layer = all[at]?.layers.find((l) => l.id === id)
    if (layer?.kind !== 'text') continue
    const designed = designedSize(layer)
    const room = roomFor(layer, all[at], next.layout?.margin)
    const told = (size: number): TextLayer => {
      const filled = changeText({ ...layer, spans: undefined, style: { ...layer.style, size } }, { text, ...(spans ? { spans } : {}) })
      return { ...filled, name: layer.name === textName(layer.text) ? textName(text) : layer.name }
    }
    const fits = (l: TextLayer) => (l.wrap || Math.abs(l.box.width) <= room.width + 0.5) && Math.abs(l.box.height) <= room.height + 0.5
    let filled = told(designed)
    const put = (l: TextLayer) => changeLayers(next, [id], () => withSize(l, designed))
    const smallest = sizeAs(designed * SMALLEST_WORDS)
    if (text && !fits(filled)) {
      // A long text in one box can go on over more pages, like a story.
      const grown = goToPage(put(filled), at)
      const long = filled.wrap && !filled.everyPage && runsOffPage(grown, filled)
      const small = told(smallest)
      const runsOn = long && (more || !fits(small)) ? fillPages(grown, id) : null
      if (runsOn) {
        report.added += runsOn.added
        next = runsOn.doc
        continue
      }
      filled = fits(small) ? told(biggestSize(smallest, designed, (size) => fits(told(size)))) : small
      sized(report, filled.style.size / designed)
    }
    next = put(filled)
  }
  return next
}

// How big a text can get where it is: up to whatever is under and beside it, the edges of the shape
// it sits in, or the page's margins.
export function roomFor(layer: TextLayer | TableLayer, page: DesignPage, margin = 0): { width: number; height: number } {
  const { box, style } = layer
  const [width, height] = [Math.abs(box.width), Math.abs(box.height)]
  if (box.rotation !== 0 || (layer.kind === 'text' && (isCurved(layer) || layer.along))) return { width, height }
  const own: Rect = { x: box.cx - width / 2, y: box.cy - height / 2, width, height }
  const edge = Math.min(margin || Infinity, Math.min(page.width, page.height) * 0.04)
  const limit = { left: edge, top: edge, right: page.width - edge, bottom: page.height - edge }
  const gap = style.size * 0.3
  for (const other of page.layers) {
    if (other.id === layer.id || !other.visible) continue
    const b = layerBounds(other)
    const right = b.x + b.width
    const bottom = b.y + b.height
    const slack = style.size * 0.25
    const around = b.x <= own.x + slack && right >= own.x + width - slack && b.y <= own.y + slack && bottom >= own.y + height - slack
    if (around) {
      if (other.kind !== 'shape') continue
      limit.left = Math.max(limit.left, b.x + gap)
      limit.right = Math.min(limit.right, right - gap)
      limit.top = Math.max(limit.top, b.y + gap)
      limit.bottom = Math.min(limit.bottom, bottom - gap)
    } else if (b.x < own.x + width && right > own.x) {
      if (b.y >= own.y + height - slack) limit.bottom = Math.min(limit.bottom, b.y - gap)
      else if (bottom <= own.y + slack) limit.top = Math.max(limit.top, bottom + gap)
    } else if (b.y < own.y + height && bottom > own.y) {
      if (b.x >= own.x + width) limit.right = Math.min(limit.right, b.x - gap)
      else limit.left = Math.max(limit.left, right + gap)
    }
  }
  const align = layer.kind === 'text' ? resolveAlign(style.align, mainDirection(layer.text, style.direction)) : 'center'
  const across = align === 'center' ? 2 * Math.min(box.cx - limit.left, limit.right - box.cx) : align === 'right' ? own.x + width - limit.left : limit.right - own.x
  const down = layer.kind === 'text' && layer.middle ? 2 * Math.min(box.cy - limit.top, limit.bottom - box.cy) : limit.bottom - own.y
  return { width: Math.max(width, across), height: Math.max(style.size * style.lineHeight, down) }
}

function fillTable(doc: EditorDocument, field: RefillField, cells: string[][], report: Report): EditorDocument {
  const page = allPages(doc)[field.page]
  const old = page?.layers.find((l): l is TableLayer => l.id === field.id && l.kind === 'table')
  if (!old || JSON.stringify(old.cells) === JSON.stringify(cells)) return doc
  const designed = designedSize(old)
  const grow = designed / old.style.size
  const top = old.box.cy - Math.abs(old.box.height) / 2
  let table: TableLayer = { ...old, style: { ...old.style, size: designed }, padding: old.padding * grow }
  cells.forEach((row, r) => row.forEach((words, c) => (table = withCell(table, r, c, words))))
  const at = (size: number): TableLayer => {
    const share = size / designed
    const made = fitTable({ ...table, style: { ...table.style, size }, padding: table.padding * share, ...(table.rowHeight ? { rowHeight: table.rowHeight * share } : {}) })
    return old.box.rotation ? made : { ...made, box: { ...made.box, cx: old.box.cx, cy: top + Math.abs(made.box.height) / 2 } }
  }
  const room = roomFor(old, page, doc.layout?.margin).height
  const fits = (size: number) => Math.abs(at(size).box.height) <= room + 0.5
  const smallest = sizeAs(designed * SMALLEST_WORDS)
  const size = fits(designed) ? designed : fits(smallest) ? biggestSize(smallest, designed, fits) : smallest
  sized(report, size / designed)
  return changeLayers(doc, [field.id], () => withSize(at(size), designed))
}

function fillStory(doc: EditorDocument, field: RefillField, text: string, spans: TextSpan[], more: boolean, report: Report): EditorDocument {
  const first = findText(doc, field.id)
  if (!first?.flow) return doc
  const { story } = first.flow
  const before = mainDirection(field.text, first.style.direction)
  const now = text.trim() ? mainDirection(text, first.style.direction) : before
  if (now !== before) doc = turnColumns(doc, story, now === 'rtl')
  const boxes = storyBoxes(doc, findText(doc, field.id)!)
  const designed = designedSize(first)
  const style = { ...first.style, size: designed }
  const fits = (size: number) => roomInBoxes(boxes, text, spans, { ...style, size }) >= text.length
  let size = designed
  let pages = more
  if (!more) {
    const [least, most] = [sizeAs(designed * SMALLEST_STORY), sizeAs(designed * BIGGEST_STORY)]
    if (fits(designed)) size = !text ? designed : fits(most) ? most : biggestSize(designed, most, fits)
    else if (fits(least)) size = biggestSize(least, designed, fits)
    // Far too much for these pages: more pages are easier to read than tiny letters.
    else pages = true
  }
  sized(report, size / designed)
  const told = { ...style, size }
  let next = retellStory(doc, story, text, spans, told)
  next = changeLayers(next, [field.id], (l) => withSize(l as TextLayer, designed))
  if (!pages) return next
  return fits(designed) ? withoutEmptyPages(next, field.id, report) : withMorePages(next, field.id, text, spans, told, report)
}

function findText(doc: EditorDocument, id: string): TextLayer | undefined {
  return allPages(doc).flatMap((p) => p.layers).find((l): l is TextLayer => l.id === id && l.kind === 'text')
}

// Whether a layer is part of how the inside pages look (a line at the top, the name of the booklet):
// another page has the same thing in the same place.
function isRepeated(layer: Layer, page: DesignPage, pages: DesignPage[]): boolean {
  if (layer.everyPage) return true
  if (!layer.box || layer.kind === 'raster') return false
  const near = (a: number, b: number) => Math.abs(a - b) < 1
  return pages.some(
    (other) =>
      other.id !== page.id &&
      other.width === page.width &&
      other.height === page.height &&
      other.layers.some(
        (l) => l.kind === layer.kind && !!l.box && near(l.box.cx, layer.box!.cx) && near(l.box.cy, layer.box!.cy) && near(l.box.width, layer.box!.width) && near(l.box.height, layer.box!.height) && (l.kind !== 'text' || (!l.flow && l.text === (layer as TextLayer).text)),
      ),
  )
}

// New pages after the last one the story is on, looking like the page it has the most room on.
function withMorePages(doc: EditorDocument, id: string, text: string, spans: TextSpan[], style: TextStyle, report: Report): EditorDocument {
  const first = findText(doc, id)!
  const { story } = first.flow!
  const boxes = storyBoxes(doc, first)
  let end = roomInBoxes(boxes, text, spans, style)
  if (end >= text.length) return doc
  const pages = allPages(doc)
  const onPage = pages.map((page) => page.layers.filter((l): l is TextLayer => l.kind === 'text' && l.flow?.story === story).sort((a, b) => a.flow!.index - b.flow!.index))
  const area = (list: TextLayer[]) => list.reduce((sum, b) => sum + Math.abs(b.box.width) * b.flow!.height, 0)
  const like = onPage.reduce((best, list, i) => (area(list) >= area(onPage[best]) ? i : best), 0)
  const template = pages[like]
  const last = onPage.findLastIndex((list) => list.length > 0)
  const topOf = (b: TextLayer) => b.box.cy - Math.abs(b.box.height) / 2
  const all = onPage.flat()
  const top = Math.min(...all.map(topOf))
  const bottom = Math.max(...onPage[like].map((b) => topOf(b) + b.flow!.height), ...all.map((b) => topOf(b) + b.flow!.height))
  const columns = onPage[like].filter((b, i, list) => list.findIndex((o) => Math.abs(o.box.cx - b.box.cx) < Math.abs(b.box.width) / 2) === i)
  if (columns.length > 1 && readsRtl(text, style.direction) !== columns[0].box.cx > columns[1].box.cx) columns.reverse()
  const frames = columns.map((b): Rect => ({ x: b.box.cx - Math.abs(b.box.width) / 2, y: top, width: Math.abs(b.box.width), height: bottom - top }))
  const { refill: _, spans: __, ...plain } = first
  let index = boxes.at(-1)!.flow!.index
  const made: DesignPage[] = []
  while (end < text.length && made.length < MOST_NEW_PAGES) {
    const page = emptyPageLike(template)
    page.layers = copyPageLayers(template.layers.filter((l) => isRepeated(l, template, pages)))
    for (const frame of frames) {
      if (end >= text.length) break
      index++
      const box = boxIn({ ...plain, name: textName(''), text: '', style, locked: false }, frame, { story, index, full: text, start: text.length, end: text.length, height: frame.height })
      const more = roomInBoxesFrom(box, text, spans, style, end)
      if (more <= end) break
      end = more
      page.layers.push(box)
    }
    if (!page.layers.some((l) => l.kind === 'text' && l.flow)) break
    made.push(page)
  }
  if (!made.length) return doc
  report.added += made.length
  const open = pageIndex(doc)
  const wider = replacePages(doc, [...pages.slice(0, last + 1), ...made, ...pages.slice(last + 1)], open > last ? open + made.length : open)
  return retellStory(wider, story, text, spans, style)
}

function roomInBoxesFrom(box: TextLayer, text: string, spans: TextSpan[], style: TextStyle, start: number): number {
  const rest = spans.flatMap((s) => (s.end > start ? [{ ...s, start: Math.max(0, s.start - start), end: s.end - start }] : []))
  return start + roomInBoxes([box], text.slice(start), rest, style)
}

// Takes out the pages a shorter story doesn't get to anymore, when nothing else is on them.
function withoutEmptyPages(doc: EditorDocument, id: string, report: Report): EditorDocument {
  const story = findText(doc, id)?.flow?.story
  if (!story) return doc
  let pages = allPages(doc)
  const open = pages[pageIndex(doc)].id
  for (const page of [...pages].reverse()) {
    const mine = (l: Layer): l is TextLayer => l.kind === 'text' && l.flow?.story === story
    const boxes = page.layers.filter(mine)
    if (!boxes.length || boxes.some((b) => b.text || b.flow!.index === 0)) continue
    if (!page.layers.every((l) => mine(l) || isRepeated(l, page, pages))) continue
    pages = pages.filter((p) => p.id !== page.id)
    report.removed++
  }
  if (pages.length === allPages(doc).length) return doc
  const at = pages.findIndex((p) => p.id === open)
  return settleText(replacePages(doc, pages, at >= 0 ? at : pages.length - 1))
}
