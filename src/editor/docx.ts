import { countPoint, firstStrongDirection, hebrewNumber, kindAt, MAX_LEVEL, pointMarker, type ListCount, type ListKind, type TextAlign } from '../text/layout.ts'
import { romanNumber } from './pageNumbers.ts'
import type { TableJoin, TextRaise } from './types.ts'
import { nodeIn, nodesIn, nodesUnder, parseXml, textIn, type XmlNode } from './xml.ts'
import type { ZipFiles } from './zip.ts'

// Reads a Word document (.docx): its words with how they look, its tables and its pictures, in the
// order they are read. wordOpen.ts puts them on pages. Sizes are in points, 72 to the inch.

export interface WordLook {
  font: string
  size: number
  bold: boolean
  italic: boolean
  underline: boolean
  strike: boolean
  highlight: string | null
  raise: TextRaise | null
  color: string
  smallCaps: boolean
  align: TextAlign
  stepIn: number
  firstLine: number
  // For a point of a list.
  list: ListKind | null
  level: number
  countOn: boolean
  // For the number of a note at the bottom of the page: which note.
  note?: string
}

export interface WordRun {
  text: string
  look: WordLook
}

export interface WordTable {
  kind: 'table'
  cells: string[][]
  widths: number[]
  joined: TableJoin[]
  colors: (string | null)[][]
  header: boolean
  rtl: boolean
  look: WordLook
}

export type WordBlock = { kind: 'text'; runs: WordRun[] } | WordTable | { kind: 'picture'; file: string; width: number; height: number; align: TextAlign } | { kind: 'page' }

export interface WordFile {
  page: { width: number; height: number; top: number; right: number; bottom: number; left: number; columns: number; gap: number }
  blocks: WordBlock[]
  // From one line to the next, in text sizes, and the room after a paragraph, in points.
  lineHeight: number
  paragraphSpace: number
  pageNumbers: boolean
  // The notes at the bottom of the pages, in order, and whether Hebrew letters count them.
  notes: { id: string; runs: WordRun[] }[]
  noteLetters: boolean
  // Drawings and pictures of kinds that can't be shown.
  leftOut: number
}

// What a style or a run says about letters. Missing: it says nothing about it.
interface Letters {
  font?: string
  rtlFont?: string
  size?: number
  rtlSize?: number
  bold?: boolean
  rtlBold?: boolean
  italic?: boolean
  rtlItalic?: boolean
  underline?: boolean
  strike?: boolean
  highlight?: string | null
  raise?: TextRaise | null
  color?: string
  smallCaps?: boolean
  caps?: boolean
  hidden?: boolean
  rtl?: boolean
}

// How a paragraph lines up and is moved in, in points.
type Place = Pick<WordLook, 'align' | 'stepIn' | 'firstLine' | 'list' | 'level' | 'countOn'>
const PLAIN: Place = { align: 'auto', stepIn: 0, firstLine: 0, list: null, level: 0, countOn: false }

interface Lines {
  align?: string
  stepIn?: number
  firstLine?: number
  bidi?: boolean
  list?: string
  level?: number
  breakBefore?: boolean
  after?: number
  line?: number
}

interface Style {
  basedOn?: string
  letters: Letters
  lines: Lines
}

const TWIPS = 20
const EMU = 12700
const LTR: WordFile['page'] = { width: 612, height: 792, top: 72, right: 72, bottom: 72, left: 72, columns: 1, gap: 36 }
const RTL_LETTER = /[\u0590-\u05ff\ufb1d-\ufb4f]/

function told(node: XmlNode | undefined): boolean | undefined {
  if (!node) return undefined
  return !['0', 'false', 'off', 'none'].includes(node.attrs.val ?? '')
}

function number(value: string | undefined): number | undefined {
  const n = value === undefined ? NaN : parseFloat(value)
  return Number.isFinite(n) ? n : undefined
}

function hexColor(value: string | undefined): string | undefined {
  return value && /^[0-9a-f]{6}$/i.test(value) ? `#${value.toLowerCase()}` : undefined
}

// Word's highlighter pens, by name.
const PENS: Record<string, string> = {
  yellow: '#ffff00',
  green: '#00ff00',
  cyan: '#00ffff',
  magenta: '#ff00ff',
  blue: '#0000ff',
  red: '#ff0000',
  darkblue: '#000080',
  darkcyan: '#008080',
  darkgreen: '#008000',
  darkmagenta: '#800080',
  darkred: '#800000',
  darkyellow: '#808000',
  darkgray: '#808080',
  lightgray: '#c0c0c0',
  black: '#000000',
  white: '#ffffff',
}

// Only what is told, so putting one over another keeps the rest.
function known<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T
}

function readLines(node: XmlNode | undefined): Lines {
  if (!node) return {}
  const spacing = nodeIn(node, 'spacing')
  const line = number(spacing?.attrs.line)
  const list = nodeIn(node, 'numPr')
  const twips = (name: string) => {
    const value = number(nodeIn(node, 'ind')?.attrs[name])
    return value === undefined ? undefined : value / TWIPS
  }
  return known<Lines>({
    align: nodeIn(node, 'jc')?.attrs.val,
    bidi: told(nodeIn(node, 'bidi')),
    list: nodeIn(list, 'numId')?.attrs.val,
    level: number(nodeIn(list, 'ilvl')?.attrs.val),
    breakBefore: told(nodeIn(node, 'pageBreakBefore')),
    after: spacing?.attrs.after === undefined ? undefined : (number(spacing.attrs.after) ?? 0) / TWIPS,
    // How far the lines are moved in from the side they start from, and the first line more than that.
    stepIn: twips('start') ?? twips('left'),
    firstLine: twips('hanging') === undefined ? twips('firstLine') : -twips('hanging')!,
    // "auto" lines are counted in 240ths of a line; others are in twips and handled as plain lines.
    line: line && (spacing?.attrs.lineRule ?? 'auto') === 'auto' ? line / 240 : undefined,
  })
}

function listNumber(n: number, kind: string): string {
  if (kind === 'lowerLetter' || kind === 'upperLetter') {
    // After z come aa, bb, cc.
    const letters = String.fromCharCode(97 + ((n - 1) % 26)).repeat(Math.floor((n - 1) / 26) + 1)
    return kind === 'upperLetter' ? letters.toUpperCase() : letters
  }
  if (kind === 'lowerRoman') return romanNumber(n)
  if (kind === 'upperRoman') return romanNumber(n).toUpperCase()
  if (kind === 'hebrew1' || kind === 'hebrew2') return hebrewNumber(n)
  if (kind === 'decimalZero') return String(n).padStart(2, '0')
  return String(n)
}

interface ListLevel {
  kind: string
  text: string
  start: number
}

class Reader {
  private styles = new Map<string, Style>()
  private base: Style = { letters: {}, lines: {} }
  private normal = ''
  private themeFonts: Record<string, string> = {}
  private lists = new Map<string, ListLevel[]>()
  private counts = new Map<string, number[]>()
  private links: Record<string, string> = {}
  private notes = new Map<string, XmlNode>()
  // Notes for the bottom of a page, and those that come after everything else.
  private pageNotes: string[] = []
  private endNotes: string[] = []
  noteLetters = false
  private blocks: WordBlock[] = []
  private runs: WordRun[] = []
  private waiting: WordBlock[] = []
  private lineVotes = new Map<number, number>()
  private spaceVotes = new Map<number, number>()
  leftOut = 0

  readTheme(theme: XmlNode) {
    for (const [name, key] of [['majorFont', 'major'], ['minorFont', 'minor']]) {
      const [font] = nodesUnder(theme, name)
      const latin = nodeIn(font, 'latin')?.attrs.typeface
      const hebrew = nodesIn(font, 'font').find((f) => f.attrs.script === 'Hebr')?.attrs.typeface || nodeIn(font, 'cs')?.attrs.typeface
      if (latin) this.themeFonts[`${key}HAnsi`] = this.themeFonts[`${key}Ascii`] = latin
      if (hebrew) this.themeFonts[`${key}Bidi`] = hebrew
    }
  }

  private readLetters(node: XmlNode | undefined): Letters {
    if (!node) return {}
    const fonts = nodeIn(node, 'rFonts')?.attrs ?? {}
    const under = nodeIn(node, 'u')
    const pen = nodeIn(node, 'highlight')?.attrs.val
    const shade = nodeIn(node, 'shd')?.attrs.fill
    const place = nodeIn(node, 'vertAlign')?.attrs.val
    const color = nodeIn(node, 'color')?.attrs.val
    const half = (name: string) => {
      const n = number(nodeIn(node, name)?.attrs.val)
      return n ? n / 2 : undefined
    }
    const strike = told(nodeIn(node, 'strike')) ?? told(nodeIn(node, 'dstrike'))
    return known<Letters>({
      font: this.themeFonts[fonts.asciiTheme ?? fonts.hAnsiTheme] ?? fonts.ascii ?? fonts.hAnsi,
      rtlFont: this.themeFonts[fonts.cstheme] ?? fonts.cs,
      size: half('sz'),
      rtlSize: half('szCs'),
      bold: told(nodeIn(node, 'b')),
      rtlBold: told(nodeIn(node, 'bCs')),
      italic: told(nodeIn(node, 'i')),
      rtlItalic: told(nodeIn(node, 'iCs')),
      underline: under ? under.attrs.val !== 'none' : undefined,
      strike,
      highlight: pen ? (PENS[pen.toLowerCase()] ?? null) : shade === 'auto' || shade?.toLowerCase() === 'ffffff' ? null : hexColor(shade),
      raise: place === undefined ? undefined : place === 'superscript' ? 'up' : place === 'subscript' ? 'down' : null,
      color: color === 'auto' ? '#000000' : hexColor(color),
      smallCaps: told(nodeIn(node, 'smallCaps')),
      caps: told(nodeIn(node, 'caps')),
      hidden: told(nodeIn(node, 'vanish')),
      rtl: told(nodeIn(node, 'rtl')) ?? told(nodeIn(node, 'cs')),
    })
  }

  readStyles(root: XmlNode) {
    const styles = nodeIn(root, 'styles')
    const defaults = nodeIn(styles, 'docDefaults')
    this.base = { letters: this.readLetters(nodeIn(defaults, 'rPrDefault', 'rPr')), lines: readLines(nodeIn(defaults, 'pPrDefault', 'pPr')) }
    for (const node of nodesIn(styles, 'style')) {
      const id = node.attrs.styleId
      if (!id) continue
      this.styles.set(id, { basedOn: nodeIn(node, 'basedOn')?.attrs.val, letters: this.readLetters(nodeIn(node, 'rPr')), lines: readLines(nodeIn(node, 'pPr')) })
      if (node.attrs.type === 'paragraph' && told({ ...node, attrs: { val: node.attrs.default ?? '0' } })) this.normal = id
    }
  }

  readLists(root: XmlNode) {
    const numbering = nodeIn(root, 'numbering')
    const kinds = new Map(nodesIn(numbering, 'abstractNum').map((n) => [n.attrs.abstractNumId, n]))
    const level = (node: XmlNode): ListLevel => ({ kind: nodeIn(node, 'numFmt')?.attrs.val ?? 'decimal', text: nodeIn(node, 'lvlText')?.attrs.val ?? '', start: number(nodeIn(node, 'start')?.attrs.val) ?? 1 })
    for (const num of nodesIn(numbering, 'num')) {
      const kind = kinds.get(nodeIn(num, 'abstractNumId')?.attrs.val ?? '')
      const levels: ListLevel[] = []
      for (const node of nodesIn(kind, 'lvl')) levels[number(node.attrs.ilvl) ?? 0] = level(node)
      for (const change of nodesIn(num, 'lvlOverride')) {
        const at = number(change.attrs.ilvl) ?? 0
        const other = nodeIn(change, 'lvl')
        if (other) levels[at] = level(other)
        const start = number(nodeIn(change, 'startOverride')?.attrs.val)
        if (start !== undefined && levels[at]) levels[at] = { ...levels[at], start }
      }
      this.lists.set(num.attrs.numId, levels)
    }
  }

  readLinks(root: XmlNode) {
    for (const link of nodesIn(nodeIn(root, 'Relationships'), 'Relationship')) if (link.attrs.TargetMode !== 'External') this.links[link.attrs.Id] = link.attrs.Target.replace(/^\//, '').replace(/^(?!word\/)/, 'word/')
  }

  readNotes(root: XmlNode, kind: 'footnote' | 'endnote') {
    for (const note of nodesUnder(root, kind)) if (!note.attrs.type || note.attrs.type === 'normal') this.notes.set(`${kind}:${note.attrs.id}`, note)
  }

  // A style with everything it is based on, the furthest first.
  private styled(id: string | undefined): Style {
    const chain: Style[] = []
    for (let at = id; at && chain.length < 20; at = this.styles.get(at)?.basedOn) {
      const style = this.styles.get(at)
      if (!style) break
      chain.unshift(style)
    }
    return { letters: Object.assign({}, ...chain.map((s) => s.letters)), lines: Object.assign({}, ...chain.map((s) => s.lines)) }
  }

  // What stands before a paragraph in a list: a dot, or the next number.
  private marker({ list, level = 0 }: Lines): string {
    const levels = list && list !== '0' ? this.lists.get(list) : undefined
    const here = levels?.[level]
    if (!levels || !here || here.kind === 'none') return ''
    // The levels of a list step in a little.
    const step = '\u2003'.repeat(Math.min(level, 6))
    if (here.kind === 'bullet') return `${step}• `
    const counts = this.counts.get(list!) ?? []
    counts[level] = (counts[level] ?? here.start - 1) + 1
    counts.length = level + 1
    this.counts.set(list!, counts)
    const said = here.text.replace(/%(\d)/g, (_, digit: string) => {
      const at = Number(digit) - 1
      return listNumber(counts[at] ?? levels[at]?.start ?? 1, levels[at]?.kind ?? 'decimal')
    })
    return said ? `${step}${said} ` : ''
  }

  // The point of a list that shows as Word's marker does, counted together with the points before it
  // in this text. Null for plain words, and for markers our lists don't make: those stay words.
  private points: ListCount = { points: [], ended: false }
  private pointLike(marker: string, { list, level = 0, bidi }: Lines, node: XmlNode): Pick<Place, 'list' | 'level' | 'countOn'> | null {
    const words = textIn(node)
    if (!words.trim()) return null
    const format = marker && level <= MAX_LEVEL ? this.lists.get(list!)?.[level]?.kind : undefined
    const shown: ListKind | null = format === 'bullet' ? 'bullet' : format === 'decimal' ? 'number' : format === 'lowerLetter' || format === 'hebrew1' ? 'letter' : null
    // A line break inside a point would start another one.
    const broken = nodesUnder(node, 'br').length + nodesUnder(node, 'cr').length > 0
    if (shown && !broken) {
      const kind = kindAt(shown, level)
      for (const countOn of [false, true]) {
        const count = structuredClone(this.points)
        const number = countPoint(count, { list: kind, level, countOn })!
        if (shown !== 'bullet' && pointMarker(kind, level, number, firstStrongDirection(words) ?? (bidi ? 'rtl' : 'ltr')) !== marker.trim().replace(/\)$/, '.')) continue
        this.points = count
        return { list: kind, level, countOn }
      }
    }
    countPoint(this.points, {})
    return null
  }

  private put(text: string, letters: Letters, place: Place, note?: string) {
    const before = this.runs[this.runs.length - 1]
    // The end of a line looks like the words before it.
    if (text === '\n' && before && !before.text.endsWith('\n')) {
      if (!before.look.note) {
        before.text += text
        return
      }
      // After the number of a note it isn't part of the number, which is only ever its digits.
      const { note: _, ...look } = before.look
      this.runs.push({ text, look: { ...look, raise: null } })
      return
    }
    if (!text || letters.hidden) return
    const said = letters.caps ? text.toUpperCase() : text
    // Hebrew letters have a font, size and boldness of their own in Word.
    const rtl = RTL_LETTER.test(said) || (!!letters.rtl && !/[a-z]/i.test(said))
    const look: WordLook = {
      font: (rtl ? (letters.rtlFont ?? letters.font) : letters.font) ?? 'Times New Roman',
      size: (rtl ? (letters.rtlSize ?? letters.size) : letters.size) ?? 10,
      bold: !!(rtl ? (letters.rtlBold ?? false) : letters.bold),
      italic: !!(rtl ? (letters.rtlItalic ?? false) : letters.italic),
      underline: !!letters.underline,
      strike: !!letters.strike,
      highlight: letters.highlight ?? null,
      raise: letters.raise ?? null,
      color: letters.color ?? '#000000',
      smallCaps: !!letters.smallCaps,
      ...place,
      ...(note ? { note } : {}),
    }
    const last = this.runs[this.runs.length - 1]
    if (last && JSON.stringify(last.look) === JSON.stringify(look)) last.text += said
    else this.runs.push({ text: said, look })
  }

  // The words so far become a block, and what waited for the end of the paragraph comes after.
  private finish(keepLastLine = false) {
    const last = this.runs[this.runs.length - 1]
    if (last && !keepLastLine) {
      last.text = last.text.replace(/\n$/, '')
      if (!last.text) this.runs.pop()
    }
    if (this.runs.some((run) => run.text.trim())) this.blocks.push({ kind: 'text', runs: this.runs })
    this.runs = []
    // Words after a table, a picture or a new page are a text of their own, whose lists count afresh.
    this.points = { points: [], ended: false }
  }

  private picture(drawing: XmlNode, align: TextAlign) {
    const boxed = nodesUnder(drawing, 'txbxContent')[0]
    if (boxed) {
      this.waitingBoxes.push(boxed)
      return
    }
    const [blip] = nodesUnder(drawing, 'blip')
    const [old] = nodesUnder(drawing, 'imagedata')
    const file = this.links[blip?.attrs['r:embed'] ?? blip?.attrs.embed ?? old?.attrs['r:id'] ?? '']
    const [extent] = nodesUnder(drawing, 'extent')
    let width = (number(extent?.attrs.cx) ?? 0) / EMU
    let height = (number(extent?.attrs.cy) ?? 0) / EMU
    if (!extent) {
      const [shape] = nodesUnder(drawing, 'shape')
      width = number(/(?:^|;)\s*width:\s*([\d.]+)pt/.exec(shape?.attrs.style ?? '')?.[1]) ?? 0
      height = number(/(?:^|;)\s*height:\s*([\d.]+)pt/.exec(shape?.attrs.style ?? '')?.[1]) ?? 0
    }
    if (file && /\.(png|jpe?g|gif|webp|bmp)$/i.test(file) && width > 0 && height > 0) this.waiting.push({ kind: 'picture', file, width, height, align })
    else this.leftOut++
  }

  private waitingBoxes: XmlNode[] = []
  private inCell = false
  private fields: ('code' | 'result')[] = []

  // The words of a run, or of anything with runs inside it.
  private readRuns(node: XmlNode, paragraph: Letters, place: Place, letters: Letters = paragraph) {
    for (const child of nodesIn(node)) {
      switch (child.name) {
        case 'r': {
          const own = nodeIn(child, 'rPr')
          const style = nodeIn(own, 'rStyle')?.attrs.val
          this.readRuns(child, paragraph, place, { ...paragraph, ...(style ? this.styled(style).letters : {}), ...this.readLetters(own) })
          break
        }
        case 't':
          if (this.fields.at(-1) !== 'code') this.put(textIn(child), letters, place)
          break
        case 'tab':
        case 'ptab':
          this.put('\t', letters, place)
          break
        case 'cr':
          this.put('\n', letters, place)
          break
        case 'noBreakHyphen':
          this.put('\u2011', letters, place)
          break
        case 'softHyphen':
          this.put('\u00ad', letters, place)
          break
        case 'br':
          if (!this.inCell && (child.attrs.type === 'page' || child.attrs.type === 'column')) {
            this.finish(true)
            this.blocks.push({ kind: 'page' })
          } else this.put('\n', letters, place)
          break
        case 'fldChar':
          if (child.attrs.fldCharType === 'begin') this.fields.push('code')
          else if (child.attrs.fldCharType === 'separate') this.fields[this.fields.length - 1] = 'result'
          else this.fields.pop()
          break
        case 'footnoteReference':
        case 'endnoteReference': {
          const key = `${child.name.slice(0, -9)}:${child.attrs.id}`
          if (!this.notes.has(key)) break
          // A number in a table's cell can't have its note at the bottom of the page.
          if (child.name === 'footnoteReference' && !this.inCell && !this.pageNotes.includes(key)) {
            this.pageNotes.push(key)
            const n = this.pageNotes.length
            this.put(this.noteLetters ? hebrewNumber(n) : String(n), { ...letters, raise: 'up' }, place, key)
          } else {
            this.endNotes.push(key)
            this.put(this.endNumber(this.endNotes.length), { ...letters, raise: 'up' }, place)
          }
          break
        }
        case 'drawing':
        case 'pict':
        case 'object':
          this.picture(child, place.align)
          break
        case 'AlternateContent':
          // The same thing told in a new way and an old way: only one of them is needed.
          this.readRuns(nodeIn(child, 'Choice') ?? nodeIn(child, 'Fallback') ?? child, paragraph, place, letters)
          break
        // Changes that were taken out, settings, and instructions aren't words to read.
        case 'del':
        case 'moveFrom':
        case 'rPr':
        case 'pPr':
        case 'instrText':
        case 'delText':
          break
        default:
          this.readRuns(child, paragraph, place, letters)
      }
    }
  }

  // How a paragraph looks, with everything its styles say.
  private paragraphStyle(node: XmlNode, inTable = false): { letters: Letters; lines: Lines; place: Place } {
    const own = nodeIn(node, 'pPr')
    const style = this.styled(nodeIn(own, 'pStyle')?.attrs.val ?? this.normal)
    const direct = readLines(own)
    const lines = { ...this.base.lines, ...style.lines, ...direct }
    const letters = { ...this.base.letters, ...style.letters }
    const said = lines.align
    // In a right-to-left paragraph Word's "left" is the side the lines start from.
    const align: TextAlign = said === 'center' ? 'center' : said === 'both' || said === 'distribute' ? 'justify' : said === 'right' || said === 'end' ? (lines.bidi ? 'left' : 'right') : 'auto'
    if (!inTable) {
      const length = textIn(node).length
      const line = lines.line ?? 1
      this.lineVotes.set(line, (this.lineVotes.get(line) ?? 0) + length)
      this.spaceVotes.set(lines.after ?? 0, (this.spaceVotes.get(lines.after ?? 0) ?? 0) + length)
    }
    // Points of lists already have room for their numbers, and cells are too narrow to move words in.
    const hanging = Math.max(0, -(lines.firstLine ?? 0))
    const listed = !!lines.list && lines.list !== '0'
    const place: Place = inTable || listed ? { ...PLAIN, align } : { ...PLAIN, align, stepIn: Math.max(0, (lines.stepIn ?? 0) - hanging), firstLine: lines.firstLine ?? 0 }
    return { letters, lines, place }
  }

  private readParagraph(node: XmlNode) {
    const { letters, lines, place } = this.paragraphStyle(node)
    if (lines.breakBefore && (this.blocks.length || this.runs.length)) {
      this.finish()
      this.blocks.push({ kind: 'page' })
    }
    const before = this.blocks.length
    const length = this.runs.reduce((sum, run) => sum + run.text.length, 0)
    const marker = this.marker(lines)
    const point = this.pointLike(marker, lines, node)
    Object.assign(place, point)
    if (!point) this.put(marker, letters, place)
    this.readRuns(node, letters, place)
    const nothing = before === this.blocks.length && length === this.runs.reduce((sum, run) => sum + run.text.length, 0)
    // A paragraph holding only a picture leaves no empty line behind.
    if (!(nothing && (this.waiting.length || this.waitingBoxes.length))) this.put('\n', letters, place)
    if (this.waiting.length) {
      this.finish()
      this.blocks.push(...this.waiting)
      this.waiting = []
    }
    for (const box of this.waitingBoxes.splice(0)) this.readBody(box)
    const section = nodeIn(node, 'pPr', 'sectPr')
    if (section && nodeIn(section, 'type')?.attrs.val !== 'continuous') {
      this.finish()
      this.blocks.push({ kind: 'page' })
    }
  }

  // The words of a cell, one line for each paragraph.
  private cellRuns(cell: XmlNode): { runs: WordRun[]; text: string } {
    const before = this.runs
    const waiting = this.waiting
    this.runs = []
    this.waiting = []
    this.inCell = true
    for (const node of nodesUnder(cell, 'p')) {
      const { letters, lines, place } = this.paragraphStyle(node, true)
      this.put(this.marker(lines), letters, place)
      this.readRuns(node, letters, place)
      this.put('\n', letters, place)
    }
    this.inCell = false
    const runs = this.runs
    this.leftOut += this.waiting.length
    this.runs = before
    this.waiting = waiting
    return { runs, text: runs.map((r) => r.text).join('').replace(/\n+$/, '') }
  }

  private readTable(node: XmlNode) {
    this.finish()
    const rows = nodesIn(node).flatMap((n) => (n.name === 'tr' ? [n] : nodesUnder(n, 'tr')))
    const grid = nodesIn(nodeIn(node, 'tblGrid'), 'gridCol').map((c) => (number(c.attrs.w) ?? 0) / TWIPS)
    const looks: WordRun[] = []
    const placed = rows.map((row) => {
      let column = number(nodeIn(row, 'trPr', 'gridBefore')?.attrs.val) ?? 0
      return nodesIn(row).flatMap((n) => (n.name === 'tc' ? [n] : nodesUnder(n, 'tc'))).map((cell) => {
        const about = nodeIn(cell, 'tcPr')
        const across = Math.max(1, number(nodeIn(about, 'gridSpan')?.attrs.val) ?? 1)
        const merge = nodeIn(about, 'vMerge')
        const { runs, text } = this.cellRuns(cell)
        looks.push(...runs)
        const at = column
        column += across
        return { at, across, text, goesOn: !!merge && merge.attrs.val !== 'restart', color: hexColor(nodeIn(about, 'shd')?.attrs.fill) ?? null, bold: runs.length > 0 && runs.every((r) => !r.text.trim() || r.look.bold) }
      })
    })
    const columns = Math.max(grid.length, ...placed.flat().map((c) => c.at + c.across))
    if (!rows.length || !Number.isFinite(columns) || columns < 1) return
    const cells = rows.map(() => Array.from({ length: columns }, () => ''))
    const colors = rows.map(() => Array.from({ length: columns }, (): string | null => null))
    const joined: TableJoin[] = []
    placed.forEach((row, r) => {
      for (const cell of row) {
        const above = cell.goesOn ? joined.find((j) => j.column === cell.at && j.row + j.rows === r) : undefined
        if (above) {
          above.rows++
          if (cell.text) cells[above.row][above.column] += `\n${cell.text}`
          continue
        }
        cells[r][cell.at] = cell.text
        for (let c = cell.at; c < cell.at + cell.across; c++) colors[r][c] = cell.color === '#ffffff' ? null : cell.color
        joined.push({ row: r, column: cell.at, rows: 1, columns: cell.across })
      }
    })
    const first = nodeIn(rows[0], 'trPr', 'tblHeader')
    const header = !!told(first) || (rows.length > 1 && placed[0].some((c) => c.text) && placed[0].every((c) => c.bold || !c.text))
    const widths = Array.from({ length: columns }, (_, c) => grid[c] || 0)
    const known = widths.filter(Boolean)
    const usual = known.length ? known.reduce((sum, w) => sum + w, 0) / known.length : 1
    this.blocks.push({
      kind: 'table',
      cells,
      widths: widths.map((w) => w || usual),
      joined: joined.filter((j) => j.rows > 1 || j.columns > 1),
      colors,
      header,
      rtl: !!told(nodeIn(node, 'tblPr', 'bidiVisual')),
      look: mostUsed(looks) ?? this.plainLook(),
    })
  }

  private plainLook(): WordLook {
    const { letters } = this.styled(this.normal)
    const all = { ...this.base.letters, ...letters }
    return { font: all.font ?? 'Times New Roman', size: all.size ?? 10, bold: false, italic: false, underline: false, strike: false, highlight: null, raise: null, color: all.color ?? '#000000', smallCaps: false, ...PLAIN }
  }

  readBody(body: XmlNode) {
    for (const child of nodesIn(body)) {
      if (child.name === 'p') this.readParagraph(child)
      else if (child.name === 'tbl') this.readTable(child)
      else if (child.name === 'AlternateContent') this.readBody(nodeIn(child, 'Choice') ?? nodeIn(child, 'Fallback') ?? child)
      else if (!['sectPr', 'del', 'moveFrom', 'sdtPr', 'sdtEndPr'].includes(child.name)) this.readBody(child)
    }
  }

  // Next to notes at the bottom of the pages, those at the end count their own way, as in Word.
  private endNumber(n: number): string {
    return this.notes.size && [...this.notes.keys()].some((key) => key.startsWith('footnote')) ? romanNumber(n) : String(n)
  }

  private readNote(key: string) {
    for (const node of nodesUnder(this.notes.get(key)!, 'p')) {
      const { letters, place } = this.paragraphStyle(node, true)
      const from = this.runs.length
      this.readRuns(node, letters, place)
      // Word puts a space after the note's own number, which is already there.
      if (this.runs[from]) this.runs[from].text = this.runs[from].text.trimStart()
      this.put('\n', letters, place)
    }
  }

  // The notes that come after everything else, each with its number.
  readNotesAtEnd() {
    if (!this.endNotes.length) return
    const plain = this.plainLook()
    this.put('\n', plain, PLAIN)
    for (let i = 0; i < this.endNotes.length; i++) {
      this.put(`${this.endNumber(i + 1)} `, { ...plain, raise: 'up' }, PLAIN)
      this.readNote(this.endNotes[i])
    }
  }

  // The words of the notes at the bottom of the pages.
  private readPageNotes(): WordFile['notes'] {
    return this.pageNotes.map((id) => {
      this.runs = []
      this.readNote(id)
      const { runs } = this
      const last = runs.at(-1)
      if (last) last.text = last.text.replace(/\n+$/, '')
      return { id, runs: runs.filter((r) => r.text) }
    })
  }

  result(page: WordFile['page'], pageNumbers: boolean): WordFile {
    this.finish()
    const notes = this.readPageNotes()
    // A page break at the very end, or the end of the last section, makes no empty page.
    while (this.blocks.at(-1)?.kind === 'page') this.blocks.pop()
    const top = (votes: Map<number, number>, otherwise: number) => [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? otherwise
    return { page, blocks: this.blocks, lineHeight: 1.2 * top(this.lineVotes, 1), paragraphSpace: top(this.spaceVotes, 0), pageNumbers, notes, noteLetters: this.noteLetters, leftOut: this.leftOut }
  }
}

// The look most of the letters have.
export function mostUsed(runs: WordRun[]): WordLook | null {
  const votes = new Map<string, { look: WordLook; count: number }>()
  for (const { text, look } of runs) {
    // Where a paragraph starts and which list it is in say nothing about its letters.
    const key = JSON.stringify({ ...look, stepIn: 0, firstLine: 0, list: null, level: 0, countOn: false, note: undefined })
    const vote = votes.get(key) ?? { look, count: 0 }
    vote.count += text.replace(/\s/g, '').length
    votes.set(key, vote)
  }
  return [...votes.values()].sort((a, b) => b.count - a.count)[0]?.look ?? null
}

function readPage(section: XmlNode | undefined): WordFile['page'] {
  const size = nodeIn(section, 'pgSz')?.attrs
  const margin = nodeIn(section, 'pgMar')?.attrs
  const columns = nodeIn(section, 'cols')?.attrs
  const points = (value: string | undefined, otherwise: number) => {
    const n = number(value)
    return n === undefined ? otherwise : Math.abs(n) / TWIPS
  }
  return {
    width: points(size?.w, LTR.width) || LTR.width,
    height: points(size?.h, LTR.height) || LTR.height,
    top: points(margin?.top, LTR.top),
    right: points(margin?.right, LTR.right),
    bottom: points(margin?.bottom, LTR.bottom),
    left: points(margin?.left, LTR.left),
    columns: Math.max(1, Math.min(12, Math.round(number(columns?.num) ?? 1))),
    gap: points(columns?.space, LTR.gap),
  }
}

export function isWordFile(files: ZipFiles): boolean {
  return files.has('word/document.xml')
}

export async function readWord(files: ZipFiles): Promise<WordFile> {
  const read = async (name: string) => {
    const file = files.get(name)
    return file ? parseXml(new TextDecoder().decode(await file())) : null
  }
  const [main, theme, styles, lists, links, footnotes, endnotes, settings] = await Promise.all(
    ['document.xml', 'theme/theme1.xml', 'styles.xml', 'numbering.xml', '_rels/document.xml.rels', 'footnotes.xml', 'endnotes.xml', 'settings.xml'].map((name) => read(`word/${name}`)),
  )
  const body = nodeIn(main ?? undefined, 'document', 'body')
  if (!body) throw new Error('This Word document has no words in it.')
  const reader = new Reader()
  if (theme) reader.readTheme(theme)
  if (styles) reader.readStyles(styles)
  if (lists) reader.readLists(lists)
  if (links) reader.readLinks(links)
  if (footnotes) reader.readNotes(footnotes, 'footnote')
  if (endnotes) reader.readNotes(endnotes, 'endnote')
  const counted = [...nodesUnder(body, 'footnotePr'), ...(settings ? nodesUnder(settings, 'footnotePr') : [])].map((n) => nodeIn(n, 'numFmt')?.attrs.val).find(Boolean)
  reader.noteLetters = counted === 'hebrew1' || counted === 'hebrew2'
  reader.readBody(body)
  reader.readNotesAtEnd()
  const edges = await Promise.all([...files.keys()].filter((name) => /^word\/(header|footer)\d*\.xml$/.test(name)).map(read))
  const pageNumbers = edges.some((edge) => edge && (nodesUnder(edge, 'instrText').some((n) => /^\s*PAGE\b/.test(textIn(n))) || nodesUnder(edge, 'fldSimple').some((n) => /^\s*PAGE\b/.test(n.attrs.instr ?? ''))))
  return reader.result(readPage(nodesUnder(body, 'sectPr')[0]), pageNumbers)
}

