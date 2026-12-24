import { t } from '../i18n/i18n.ts'
import { allFonts, fontInfo, nearestWeight } from '../text/fonts.ts'
import { MOST_NEW_PAGES, boxIn } from '../text/fillPages.ts'
import { DEFAULT_TEXT_STYLE } from '../text/presets.ts'
import { sharedStyle, tidySpans } from '../text/spans.ts'
import { notesHeight, readyNote } from '../text/notes.ts'
import { fitInBox } from '../text/textFlow.ts'
import { hebrewNumber } from '../text/layout.ts'
import { fitText, loadDesignFonts, textName } from '../text/textLayer.ts'
import { settleText } from '../text/wrapAround.ts'
import { createDesignId, createId, layerFromCanvas, MAX_DOCUMENT_SIDE } from './document.ts'
import { mostUsed, readWord, type WordBlock, type WordFile, type WordLook, type WordRun, type WordTable } from './docx.ts'
import type { Rect } from './geometry.ts'
import { fitTable, newTable, TABLE_HEADING, tableShape } from './table.ts'
import type { DesignPage, EditorDocument, Layer, SpanStyle, TableLayer, TextFlow, TextLayer, TextSpan, TextStyle } from './types.ts'
import type { ZipFiles } from './zip.ts'

// Opens a Word document as a design (pro: Place): pages of the same size, with its words running
// from page to page, its tables as tables and its pictures as pictures, all to be moved and changed
// like anything else. Everything keeps its order; what comes after a table or a picture starts below
// it.

const PPI = 300

// Fonts most computers have that don't come with Pixel Studio, and the nearest that does. Hebrew
// ones first, then by how the letters look.
const LIKE: [RegExp, string][] = [
  [/^david/i, 'david-libre'],
  [/frank|narkisim|guttman|vilna|hadassah/i, 'frank-ruhl-libre'],
  [/^miriam/i, 'miriam-libre'],
  [/times|liberation serif|serif$/i, 'tinos'],
  [/cambria|georgia|constantia|book antiqua|palatino/i, 'gelasio'],
  [/garamond/i, 'eb-garamond'],
  [/courier|consolas|mono/i, 'cousine'],
  [/comic/i, 'comic-neue'],
]
const SERIFLESS = 'arimo'

const plainName = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

function fontFor(name: string, rtl: boolean): string {
  const wanted = plainName(name)
  const same = allFonts().find((f) => plainName(f.name) === wanted)
  // A font without the letters is no use for them.
  if (same && (!rtl || same.hebrew)) return same.id
  const like = LIKE.find(([pattern]) => pattern.test(name))?.[1] ?? SERIFLESS
  return fontInfo(like) && (!rtl || fontInfo(like)!.hebrew) ? like : SERIFLESS
}

// A place for the next thing: which column of which page, and how far down.
interface Place {
  page: number
  frame: number
  y: number
}

export async function wordToDocument(file: File, files: ZipFiles, decode: (picture: Blob) => Promise<HTMLCanvasElement>): Promise<{ doc: EditorDocument; note?: string }> {
  const word = await readWord(files)
  const runs = word.blocks.flatMap((b) => (b.kind === 'text' ? b.runs : []))
  const table = word.blocks.find((b): b is WordTable => b.kind === 'table')
  const usual = mostUsed(runs) ?? table?.look
  if (!usual && !word.blocks.some((b) => b.kind === 'picture')) throw new Error(t('This Word document is empty.'))
  const pictures = new Map<string, HTMLCanvasElement>()
  for (const block of word.blocks) {
    if (block.kind !== 'picture' || pictures.has(block.file)) continue
    try {
      pictures.set(block.file, await decode(new Blob([(await files.get(block.file)!()) as BlobPart])))
    } catch {
      word.leftOut++
    }
  }
  const made = new Pages(word, usual ?? null)
  await loadDesignFonts(made.sample())
  for (let i = 0; i < word.blocks.length && !made.full; i++) {
    const block = word.blocks[i]
    if (block.kind === 'text') made.addText(block.runs)
    else if (block.kind === 'table') made.addTable(block)
    else if (block.kind === 'page') made.nextPage()
    else {
      const canvas = pictures.get(block.file)
      if (canvas) made.addPicture(block, canvas)
    }
  }
  const notes = [
    made.full ? t('Only the first {count} pages were opened. The rest was left out.', { count: MOST_NEW_PAGES }) : '',
    word.leftOut > 0 ? t('Some drawings in the Word document couldn’t come along. Everything else is here.') : '',
  ].filter(Boolean)
  const design = made.design(file.name.replace(/\.(docx|docm|dotx)$/i, ''))
  // The words settle around the notes at the bottom of their pages.
  return { doc: word.notes.length ? settleText(design) : design, ...(notes.length ? { note: notes.join(' ') } : {}) }
}

class Pages {
  // Design pixels for each point.
  private readonly k: number
  private readonly width: number
  private readonly height: number
  private readonly frames: Rect[]
  private readonly style: TextStyle
  private readonly rtl: boolean
  private readonly pages: Layer[][] = [[]]
  private readonly fonts = new Map<string, string>()
  private at: Place
  // The notes at the bottom of each page so far, and how much room they take.
  private readonly notes = new Map<string, TextLayer>()
  private readonly pageNotes = new Map<number, TextLayer[]>()
  // No more pages can be made.
  full = false

  private readonly word: WordFile
  private readonly usual: WordLook | null

  constructor(word: WordFile, usual: WordLook | null) {
    this.word = word
    this.usual = usual
    const { page } = word
    this.k = Math.min(PPI / 72, MAX_DOCUMENT_SIDE / Math.max(page.width, page.height))
    this.width = Math.round(page.width * this.k)
    this.height = Math.round(page.height * this.k)
    const words = word.blocks.flatMap((b) => (b.kind === 'text' ? b.runs.map((r) => r.text) : b.kind === 'table' ? b.cells.flat() : [])).join('')
    this.rtl = (words.match(/[\u0590-\u05ff]/g)?.length ?? 0) > (words.match(/[a-z]/gi)?.length ?? 0)
    // Margins that leave no room (a page made for a special printer) are made smaller.
    const across = Math.min(1, (page.width * 0.7) / Math.max(1, page.left + page.right))
    const down = Math.min(1, (page.height * 0.7) / Math.max(1, page.top + page.bottom))
    const left = page.left * across * this.k
    const top = page.top * down * this.k
    const inside = this.width - left - page.right * across * this.k
    const height = this.height - top - page.bottom * down * this.k
    const gap = Math.min(page.gap * this.k, inside / page.columns / 2)
    const column = (inside - gap * (page.columns - 1)) / page.columns
    this.frames = Array.from({ length: page.columns }, (_, i) => ({ x: left + (this.rtl ? page.columns - 1 - i : i) * (column + gap), y: top, width: column, height }))
    this.at = { page: 0, frame: 0, y: top }
    const size = Math.max(1, (usual?.size ?? 11) * this.k)
    const font = this.font(usual)
    this.style = {
      ...DEFAULT_TEXT_STYLE,
      font,
      size,
      weight: nearestWeight(font, usual?.bold ? 700 : 400),
      italic: !!usual?.italic,
      color: usual?.color ?? '#000000',
      align: usual?.align ?? 'auto',
      lineHeight: Math.round(Math.min(3, Math.max(0.9, word.lineHeight)) * 100) / 100,
      paragraphSpace: Math.round(Math.min(3, (word.paragraphSpace * this.k) / size) * 100) / 100,
    }
  }

  // The notes, as wide as the page's words, by which note they are.
  makeNotes() {
    const { notes, noteLetters } = this.word
    if (!notes.length) return
    const usual = mostUsed(notes.flatMap((n) => n.runs)) ?? this.usual!
    const font = this.font(usual)
    const size = Math.max(1, usual.size * this.k)
    const style: TextStyle = { ...this.style, font, size, weight: nearestWeight(font, usual.bold ? 700 : 400), italic: usual.italic, color: usual.color, align: usual.align, direction: this.rtl ? 'rtl' : 'ltr', paragraphSpace: 0 }
    const left = Math.min(...this.frames.map((f) => f.x))
    const width = Math.max(...this.frames.map((f) => f.x + f.width)) - left
    notes.forEach(({ id, runs }, i) => {
      const plain = runs.map((r) => ({ ...r, look: { ...r.look, stepIn: 0, firstLine: 0, list: null, level: 0, countOn: false } }))
      const number = noteLetters ? hebrewNumber(i + 1) : String(i + 1)
      this.notes.set(id, readyNote(this.noteId(id), number, this.words(plain, usual, style), style, width, noteLetters))
    })
  }

  private readonly noteIds = new Map<string, string>()
  private noteId(key: string): string {
    const id = this.noteIds.get(key) ?? createId('note')
    this.noteIds.set(key, id)
    return id
  }

  // The notes of the numbers in part of a text.
  private notesIn(spans: TextSpan[], start: number, end: number): TextLayer[] {
    const ids = new Set(spans.flatMap((s) => (s.style.note && s.start >= start && s.start < end ? [s.style.note] : [])))
    return ids.size ? [...this.notes.values()].filter((n) => ids.has(n.noteOf!.id)) : []
  }

  private font(look: WordLook | null): string {
    const name = look?.font ?? 'Arial'
    let id = this.fonts.get(name)
    if (!id) {
      id = fontFor(name, this.rtl)
      this.fonts.set(name, id)
    }
    return id
  }

  // A length in points as a multiple of the size most words have.
  private ems(points: number): number {
    return Math.round((points / (this.usual?.size ?? 11)) * 100) / 100
  }

  // How words differ from most of the text.
  private spanStyle(look: WordLook, base: WordLook, whole: TextStyle): SpanStyle {
    const font = this.font(look)
    const style: SpanStyle = {}
    if (font !== whole.font) style.font = font
    if (look.bold !== base.bold || font !== whole.font) style.weight = nearestWeight(font, look.bold ? 700 : 400)
    if (look.italic !== base.italic) style.italic = look.italic
    if (look.color !== base.color) style.color = look.color
    if (look.underline) style.underline = true
    if (look.strike) style.strike = true
    if (look.highlight) style.highlight = look.highlight
    if (look.raise) style.raise = look.raise
    if (look.smallCaps) style.smallCaps = true
    if (look.size !== base.size) style.scale = Math.round((look.size / base.size) * 1000) / 1000
    if (look.align !== base.align) style.align = look.align
    if (look.stepIn) style.stepIn = this.ems(look.stepIn)
    if (look.firstLine) style.firstLine = this.ems(look.firstLine)
    if (look.list) style.list = look.list
    if (look.level) style.level = look.level
    if (look.countOn) style.countOn = true
    if (look.note) style.note = this.noteId(look.note)
    return style
  }

  private words(runs: WordRun[], base = this.usual!, whole = this.style): { text: string; spans: TextSpan[] } {
    let text = ''
    const spans: TextSpan[] = []
    for (const run of runs) {
      const start = text.length
      text += run.text
      const style = this.spanStyle(run.look, base, whole)
      if (Object.keys(style).length) spans.push({ start, end: text.length, style })
    }
    return { text, spans: tidySpans(spans, whole, text.length) ?? [] }
  }

  private textLayer(text: string, spans: TextSpan[]): TextLayer {
    const box = { cx: 0, cy: 0, width: this.frames[0].width, height: this.style.size, rotation: 0 }
    return { id: createId('layer'), kind: 'text', name: textName(text), visible: true, opacity: 1, locked: false, adjust: null, box, text, style: this.style, wrap: true, ...(spans.length ? { spans } : {}) }
  }

  // Everything's words in one design, to get every font ready before the lines are laid out.
  sample(): EditorDocument {
    const layers: Layer[] = this.word.blocks.flatMap((b): Layer[] => {
      if (b.kind === 'text') {
        const { text, spans } = this.words(b.runs)
        return [this.textLayer(text, spans)]
      }
      return b.kind === 'table' ? [this.tableLayer(b)] : []
    })
    this.makeNotes()
    return this.base('', [...layers, ...this.notes.values()])
  }

  private base(name: string, layers: Layer[]): EditorDocument {
    return { id: createDesignId(), name, width: this.width, height: this.height, background: '#ffffff', layers, activeLayerId: '', selection: null }
  }

  private get frame(): Rect {
    return this.frames[this.at.frame]
  }

  private get atTop(): boolean {
    return this.at.y <= this.frame.y + 0.5
  }

  private get room(): number {
    return this.frame.y + this.frame.height - this.at.y - this.kept()
  }

  // How much of the bottom of the page its notes take, with these ones too.
  private kept(more: TextLayer[] = []): number {
    return notesHeight([...(this.pageNotes.get(this.at.page) ?? []), ...more])
  }

  private nextFrame() {
    if (this.at.frame + 1 < this.frames.length) this.at = { ...this.at, frame: this.at.frame + 1, y: this.frame.y }
    else this.newPage()
  }

  private newPage() {
    if (this.pages.length >= MOST_NEW_PAGES) {
      this.full = true
      return
    }
    this.pages.push([])
    this.at = { page: this.pages.length - 1, frame: 0, y: this.frames[0].y }
  }

  nextPage() {
    if (this.pages[this.at.page].length || !this.atTop) this.newPage()
  }

  private put(layer: Layer, height: number) {
    this.pages[this.at.page].push(layer)
    // A little air before the next thing.
    this.at.y += height + this.style.size * Math.max(0.6, this.style.paragraphSpace ?? 0)
  }

  // Whether the paragraph a letter is in is a heading: short, and bigger or bolder than the rest.
  private isHeading(text: string, spans: TextSpan[], index: number): boolean {
    const start = text.lastIndexOf('\n', index - 1) + 1
    const next = text.indexOf('\n', index)
    const end = next < 0 ? text.length : next
    if (end - start > 120 || !text.slice(start, end).trim()) return false
    const look = sharedStyle(spans, this.style, start, end)
    return (look.scale ?? 1) >= 1.1 || (look.weight ?? 0) > this.style.weight
  }

  addText(runs: WordRun[]) {
    const { text: full, spans } = this.words(runs)
    const line = this.style.size * this.style.lineHeight
    if (this.room < 2 * line && !this.atTop) this.nextFrame()
    const story = createId('story')
    const boxes: { layer: TextLayer; page: number }[] = []
    let start = 0
    while (!this.full) {
      // The room above the notes the page has; numbers in these words bring more.
      const whole = this.room + this.kept()
      let room = this.room
      const flow: TextFlow = { story, index: boxes.length, full, start, end: full.length, height: whole }
      const layer = this.textLayer('', [])
      const box = boxIn({ ...layer, spans: undefined }, { x: this.frame.x, y: this.at.y, width: this.frame.width, height: whole }, flow)
      let part = fitInBox(box, full, spans, start, room)
      for (let more = this.notesIn(spans, start, part.end); more.length && whole - this.kept(more) < room - 0.5; more = this.notesIn(spans, start, part.end)) {
        room = whole - this.kept(more)
        part = fitInBox(box, full, spans, start, room)
      }
      let { end } = part
      let { height } = part
      let cut = false
      if (end < full.length) {
        let next = part.lines.findIndex((l) => start + l.start >= end)
        if (next < 0) next = part.lines.length
        const all = next
        // A heading goes to the next page with the words under it.
        while (next > 1 && this.isHeading(full, spans, start + part.lines[next - 1].start)) next--
        cut = next < all
        if (cut) end = start + part.lines[next].start
        height = cut ? part.lines[next].top : room
      }
      const shown = full.slice(start, end).replace(/\n$/, '')
      const own = tidySpans(spans.flatMap((s) => (s.start < end && s.end > start ? [{ ...s, start: Math.max(s.start, start) - start, end: Math.min(s.end, end) - start }] : [])), this.style, shown.length)
      const { spans: _, ...plain } = box
      const placed: TextLayer = {
        ...plain,
        name: textName(shown),
        text: shown,
        ...(own ? { spans: own } : {}),
        box: { ...box.box, height, cy: this.at.y + height / 2 },
        flow: { ...flow, end, height },
      }
      const notes = this.notesIn(spans, start, end)
      if (notes.length) this.pageNotes.set(this.at.page, [...(this.pageNotes.get(this.at.page) ?? []), ...notes])
      // A box that ends for its page's notes goes down to where they end.
      if (end < full.length) placed.flow = { ...placed.flow!, height: cut ? height + this.kept() : whole }
      boxes.push({ layer: placed, page: this.at.page })
      this.put(placed, height)
      this.pages[this.at.page].push(...notes)
      start = end
      if (start >= full.length) break
      this.nextFrame()
    }
    // Words that fit in one box are ordinary text.
    if (boxes.length === 1 && start >= full.length) {
      const { flow: _, ...alone } = boxes[0].layer
      const page = this.pages[boxes[0].page]
      page[page.indexOf(boxes[0].layer)] = alone
    }
  }

  private tableLayer(table: WordTable): TableLayer {
    const { look } = table
    const font = this.font(look)
    const size = Math.max(1, look.size * this.k)
    const style: TextStyle = { ...this.style, font, size, weight: nearestWeight(font, 400), italic: false, color: look.color, align: 'auto', paragraphSpace: 0 }
    const width = Math.min(this.frames[0].width, table.widths.reduce((sum, w) => sum + w, 0) * this.k)
    const all = table.widths.reduce((sum, w) => sum + w, 0)
    const made = newTable(table.cells.length, table.widths.length, { x: 0, y: 0 }, width, style, table.rtl, t('Table'))
    const colored = table.colors.some((row) => row.some(Boolean))
    return fitTable({
      ...made,
      cells: table.cells,
      columnWidths: table.widths.map((w) => (w / all) * width),
      padding: Math.round(size * 0.3 * 10) / 10,
      header: table.header ? TABLE_HEADING : null,
      ...(colored ? { cellColors: table.colors } : {}),
      ...(table.joined.length ? { joined: table.joined } : {}),
    })
  }

  addTable(word: WordTable) {
    const table = this.tableLayer(word)
    const { rows } = tableShape(table)
    const heading = word.header && rows.length > 1 && !word.joined.some((j) => j.row === 0 && j.rows > 1) ? 1 : 0
    let from = 0
    while (from < rows.length && !this.full) {
      // A long table goes on over the next pages, each part under the heading row again.
      const again = from > 0 ? heading : 0
      let height = again ? rows[0].height : 0
      let to = from
      while (to < rows.length && height + rows[to].height <= this.room + 0.5) height += rows[to++].height
      const split = to < rows.length ? word.joined.find((j) => j.row < to && j.row + j.rows > to) : undefined
      if (split && split.row > from) to = split.row
      if (to <= from + (from === 0 && to < rows.length ? heading : 0)) {
        if (!this.atTop) {
          this.nextFrame()
          continue
        }
        // Rows taller than a page stay as they are.
        to = Math.max(from + 1, to)
      }
      const part = from === 0 && to === rows.length ? table : tableRows(table, from, to, again)
      const width = Math.abs(part.box.width)
      const tall = Math.abs(part.box.height)
      const left = word.rtl ? this.frame.x + this.frame.width - width : this.frame.x
      this.put({ ...part, box: { ...part.box, cx: left + width / 2, cy: this.at.y + tall / 2 } }, tall)
      from = to
      if (from < rows.length) this.nextFrame()
    }
  }

  addPicture(picture: Extract<WordBlock, { kind: 'picture' }>, canvas: HTMLCanvasElement) {
    const { frame } = this
    const scale = Math.min(this.k, frame.width / picture.width, frame.height / picture.height)
    const width = picture.width * scale
    const height = picture.height * scale
    if (height > this.room + 1 && !this.atTop) this.nextFrame()
    if (this.full) return
    const { x, width: across } = this.frame
    const side = picture.align === 'center' || picture.align === 'justify' ? 0.5 : (picture.align === 'auto' ? this.rtl : picture.align === 'right') ? 1 : 0
    const layer = layerFromCanvas(t('Picture'), canvas)
    this.put({ ...layer, box: { cx: x + (across - width) * side + width / 2, cy: this.at.y + height / 2, width, height, rotation: 0 } }, height)
  }

  design(name: string): EditorDocument {
    const pages = this.pages.filter((layers, i) => layers.length || i === 0)
    if (this.word.pageNumbers) {
      const size = Math.max(1, 10 * this.k)
      const words = this.textLayer('1', [])
      const number = fitText({ ...words, wrap: false, name: t('Page number'), style: { ...this.style, size, weight: nearestWeight(this.style.font, 400), italic: false, align: 'center', paragraphSpace: 0 } })
      const { frames } = this
      const bottom = frames[0].y + frames[0].height
      pages[0].push({ ...number, pageNumber: true, everyPage: createId('every'), box: { ...number.box, cx: this.width / 2, cy: bottom + (this.height - bottom) / 2 } })
    }
    const active = (layers: Layer[]) => layers[0]?.id ?? ''
    const doc: EditorDocument = { ...this.base(name, pages[0]), activeLayerId: active(pages[0]), ppi: Math.round(this.k * 72) }
    // Margins the same all around show as the page's margins, with its columns.
    const { top, right, bottom, left, columns, gap } = this.word.page
    const even = Math.max(top, right, bottom, left) - Math.min(top, right, bottom, left) < 2
    if (even) doc.layout = { margin: Math.round(left * this.k), columns, gap: Math.round(gap * this.k) }
    if (pages.length === 1) return doc
    return {
      ...doc,
      pages: pages.map((layers): DesignPage => ({ id: createId('page'), width: this.width, height: this.height, background: '#ffffff', layers, activeLayerId: active(layers) })),
      pageIndex: 0,
    }
  }
}

// Some rows of a table as a table of their own, under its heading row if `heading` is 1.
export function tableRows(table: TableLayer, from: number, to: number, heading: number): TableLayer {
  const pick = <T,>(rows: T[]) => [...rows.slice(0, heading), ...rows.slice(from, to)]
  const move = heading - from
  const joined = [
    ...(heading ? (table.joined ?? []).filter((j) => j.row === 0 && j.rows === 1) : []),
    ...(table.joined ?? []).flatMap((j) => {
      const start = Math.max(j.row, from)
      const end = Math.min(j.row + j.rows, to)
      return start < end && (end - start > 1 || j.columns > 1) ? [{ ...j, row: start + move, rows: end - start }] : []
    }),
  ]
  const { cellColors, joined: _, ...rest } = table
  return fitTable({ ...rest, id: createId('layer'), header: heading || from === 0 ? table.header : null, cells: pick(table.cells), ...(cellColors ? { cellColors: pick(cellColors) } : {}), ...(joined.length ? { joined } : {}) })
}
