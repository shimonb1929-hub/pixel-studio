import bidiFactory from 'bidi-js'
import { hyphenPoints } from './hyphenate.ts'

// Laying text out in lines: which way each paragraph reads, where lines wrap, and where each line
// sits. Measuring is passed in, so this works the same for the screen, downloads and tests.
//
// Text is kept in the order it was typed. Which way each letter reads is worked out for the whole
// paragraph with the Unicode rules for mixing directions (the same rules browsers follow while
// typing), and only then is the paragraph cut into lines. Each line is drawn as pieces that each
// read one way, placed in reading order. So Hebrew and Yiddish read right to left, numbers and
// English words inside them read left to right, and punctuation stays with the words it belongs
// to, even at the end of a wrapped line.

export type Direction = 'ltr' | 'rtl'
export type TextAlign = 'auto' | 'left' | 'center' | 'right' | 'justify'
export type TextDirection = 'auto' | Direction
// A list: each paragraph starts with a dot, a number or a letter (א ב ג for right-to-left text).
export type ListKind = 'bullet' | 'number' | 'letter'
// What fills the gap a Tab makes (pro: Tab Leader).
export type TabLeader = 'dots' | 'line'

export interface TextMeasure {
  // How wide a piece of text is, in design pixels, read in the given direction.
  width: (text: string, direction: Direction) => number
  // The font's height above and below the baseline, in design pixels.
  ascent: number
  descent: number
  // Where the baseline sits in a line of the given height, if it can be measured exactly (the
  // browser rounds the font's heights its own way); otherwise it's worked out from the heights.
  baseline?: (lineHeight: number) => number
  // How wide one letter is at a font size, and how far its ink reaches above the baseline, for a
  // big first letter. Without it, the letter's height is guessed from the size.
  letter?: (text: string, size: number) => { width: number; ascent: number }
  // Where a line may wrap inside a word (letters and signs with no space between them), asked from
  // the browser itself: browsers differ, and the typing box wraps the browser's way.
  wordBreaks?: (word: string) => number[]
}

export interface LayoutSettings {
  size: number
  // Line spacing as a multiple of the size.
  lineHeight: number
  align: TextAlign
  direction: TextDirection
  // Each paragraph is a point in a list. Missing or null: plain paragraphs.
  list?: ListKind | null
  // How deep under other points it is, and whether it goes on counting from the list before it.
  level?: number
  countOn?: boolean
  // Extra room after each paragraph, as a multiple of the size. Missing: none.
  paragraphSpace?: number
  // How far each paragraph's first line starts further in (below 0: how far the others do), and how
  // far whole paragraphs are moved in, as multiples of the size. Only for text wrapped in a box.
  firstLine?: number
  stepIn?: number
  // A big first letter (pro: Drop Cap) as tall as this many lines, with the first lines wrapping
  // beside it. Missing or below 2: none. Only for text wrapped in a box.
  dropCap?: number
  // What fills the gap before the words after the last Tab of a line, which go to the far edge.
  tabLeader?: TabLeader | null
  // Long English words may break at the end of a line with a hyphen. Only for text wrapped in a box.
  hyphenate?: boolean
  // How tall every row is for text that flows around things, when some words are bigger than the
  // rest. Missing: one line of the text's own size.
  rowHeight?: number
  // For part of a longer text: which way its first paragraph reads when it began before this part,
  // and whether its last paragraph goes on after it.
  lead?: Direction
  goesOn?: boolean
  // Which way the longer text reads as a whole, for paragraphs with no letters.
  whole?: Direction
  // Whether its first paragraph began before this part, so its first line isn't the paragraph's.
  continued?: boolean
}

// What each paragraph can have of its own.
export type ParagraphSettings = Pick<LayoutSettings, 'list' | 'level' | 'countOn' | 'firstLine' | 'stepIn'>

// What words with a look of their own do to the lines and paragraphs they're in.
export interface LineLooks {
  // How far the bigger words between two places reach above and below the baseline, with their own
  // line spacing. Null when none is bigger than the rest.
  tall: (start: number, end: number) => { above: number; below: number } | null
  // How the paragraph starting here lines up.
  align: (start: number) => TextAlign
  // Whether the paragraph starting here is a point of a list, and how far it is moved in.
  paragraph?: (start: number) => ParagraphSettings
}

// The big first letter of a text and where it sits, from the top-left of the text.
export interface DropCap {
  // The letter (with its vowel points), which is text[0, end).
  text: string
  end: number
  // Its left edge and baseline, its font size, and how wide and tall the room beside it is.
  x: number
  baseline: number
  size: number
  width: number
  // The room it keeps free beside the lines: its width plus a gap, and how tall.
  room: number
  height: number
  direction: Direction
}

// The dot, number or letter before a point of a list, and where it's drawn.
export interface ListMarker {
  text: string
  // Left edge and baseline, from the top-left of the text, and which line it's on.
  x: number
  baseline: number
  line: number
  width: number
  direction: Direction
}

// A piece of a line that reads one way, from `start` to `end` in the text.
export interface TextRun {
  start: number
  end: number
  rtl: boolean
  width: number
  // Set for a Tab: one letter wide in the text, `width` wide on the line, with nothing drawn but
  // what fills it.
  tab?: TabGap
}

// What fills the gap a Tab makes, from its left edge: dots (the `dots`, drawn from `from` in the
// text's look) or a line from `from` to `to`. Null: nothing.
export interface TabGap {
  leader: TabLeader | null
  from: number
  to: number
  dots: string
}

export interface LayoutLine {
  // Where the line is in the text (end leaves out spaces the line ends with).
  start: number
  end: number
  // What's drawn: the line without the spaces it ends with.
  text: string
  width: number
  // Which row of the box it's in: the lines' rows go up one by one, except where the text flows
  // around something and skips rows with no room.
  row: number
  // The top of the line, from the top of the text: its row, plus the room after the paragraphs
  // before it.
  top: number
  // How tall the line is: more than the others when some of its words are bigger.
  height: number
  // Left edge of the line and its baseline, from the top-left of the text.
  x: number
  baseline: number
  direction: Direction
  // Extra space added to each space between words, for justified lines.
  wordSpacing: number
  // The line's pieces from left to right as they appear.
  runs: TextRun[]
  // Set when the line ends with part of a word, drawn with a hyphen after it (its width is part of
  // the line's width).
  hyphen?: boolean
  // Set when the line ends inside a word too long for a whole line, between two letters.
  split?: boolean
  // For each Tab on the line, in the order they're typed: how far from where the line starts it
  // ends (for the typing box, whose tab stops count from there).
  tabStops?: number[]
}

export interface TextLayout {
  width: number
  height: number
  // How tall a line of the text's own size is, and how far below its top the baseline sits.
  lineHeight: number
  baseline: number
  lines: LayoutLine[]
  // The direction of the text as a whole: the first paragraph with letters decides.
  direction: Direction
  // The dots, numbers and letters of lists.
  markers?: ListMarker[]
  // The room after each paragraph, in design pixels, when there is any.
  paragraphGap?: number
  // The big first letter, when there is one.
  dropCap?: DropCap
  // How far each paragraph is moved in, in design pixels, when any is: all its lines, from the side
  // given (with room for the markers of a list), and its first line on top of that (below 0 when the
  // first line sticks out).
  steps?: ParagraphSteps[]
}

export interface ParagraphSteps {
  direction: Direction
  side: Direction
  all: number
  first: number
}

// Letters of scripts written right to left.
const RTL_LETTER = /[\p{Script=Hebrew}\p{Script=Arabic}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}\p{Script=Samaritan}\p{Script=Mandaic}]/u
const LETTER = /\p{L}/u
const RLM = '‏'
const LRM = '‎'

// The way a piece of text reads, from its first letter (numbers and punctuation don't count).
// Null when it has no letters.
export function firstStrongDirection(text: string): Direction | null {
  for (const char of text) {
    if (char === RLM) return 'rtl'
    if (char === LRM) return 'ltr'
    if (LETTER.test(char)) return RTL_LETTER.test(char) ? 'rtl' : 'ltr'
  }
  return null
}

export function hasRtlLetters(text: string): boolean {
  return RTL_LETTER.test(text)
}

// The direction of the whole text: the one chosen, or the first letter's.
export function mainDirection(text: string, direction: TextDirection): Direction {
  if (direction !== 'auto') return direction
  return firstStrongDirection(text) ?? 'ltr'
}

// Where a line with no other alignment lines up: right for right-to-left text, left otherwise.
export function resolveAlign(align: TextAlign, direction: Direction): 'left' | 'center' | 'right' {
  if (align === 'center' || align === 'left' || align === 'right') return align
  return direction === 'rtl' ? 'right' : 'left'
}

// Spaces a line can wrap after. No-break spaces keep words together.
const SPACE = /[ \t  -  -  　]/
// A line can also wrap after a hyphen, a Hebrew maqaf (־) or a dash.
const BREAK_AFTER = /[-־‐‒–—]/
// A Hebrew letter, maybe with its vowel points, right before a hyphen.
const HEBREW_BEFORE = /[\u05d0-\u05ea\u05f0-\u05f2][\u0591-\u05c7]*$/
// After a Hebrew letter and a plain hyphen, browsers still wrap before an English word or an
// opening bracket or quote, but keep a number, a currency sign or more Hebrew with the word
// ("ב-12", "ו-₪3", "בית-ספר"); after a maqaf or dash they keep anything with it.
const BREAKS_AFTER_HEBREW_HYPHEN = /[A-Za-z([{'"]/

// Splits a paragraph into pieces that each end where a line may wrap. `wordBreaks` tells where that is
// inside a word; without it, after hyphens and dashes.
export function wrapPieces(paragraph: string, wordBreaks?: TextMeasure['wordBreaks']): string[] {
  if (wordBreaks) return wrapWords(paragraph, wordBreaks)
  const pieces: string[] = []
  let start = 0
  for (let i = 0; i < paragraph.length; i++) {
    const char = paragraph[i]
    if (SPACE.test(char)) {
      let end = i + 1
      while (end < paragraph.length && SPACE.test(paragraph[end])) end++
      pieces.push(paragraph.slice(start, end))
      start = end
      i = end - 1
      continue
    }
    const next = paragraph[i + 1]
    // Not after a hyphen that starts a word, like a minus sign ("-5"), as browsers do.
    if (BREAK_AFTER.test(char) && i > start && next !== undefined && !SPACE.test(next) && !keepsHebrewTogether(paragraph.slice(start, i), char, next)) {
      pieces.push(paragraph.slice(start, i + 1))
      start = i + 1
    }
  }
  if (start < paragraph.length) pieces.push(paragraph.slice(start))
  return pieces
}

function wrapWords(paragraph: string, wordBreaks: (word: string) => number[]): string[] {
  const pieces: string[] = []
  let at = 0
  while (at < paragraph.length) {
    let end = at
    while (end < paragraph.length && !SPACE.test(paragraph[end])) end++
    const word = paragraph.slice(at, end)
    let from = 0
    for (const cut of word ? wordBreaks(word) : []) {
      pieces.push(word.slice(from, cut))
      from = cut
    }
    // The spaces after a word stay with its last piece.
    while (end < paragraph.length && SPACE.test(paragraph[end])) end++
    pieces.push(paragraph.slice(at + from, end))
    at = end
  }
  return pieces
}

// Whether a hyphen after a Hebrew letter keeps what follows on its line, the way browsers wrap.
function keepsHebrewTogether(before: string, hyphen: string, next: string): boolean {
  if (!HEBREW_BEFORE.test(before)) return false
  if (hyphen === '—') return false
  return hyphen !== '-' || !BREAKS_AFTER_HEBREW_HYPHEN.test(next)
}

const graphemeSegmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

// Letters with their vowel points and marks, which never come apart.
export function graphemes(text: string): string[] {
  return Array.from(graphemeSegmenter.segment(text), (s) => s.segment)
}

function trimEnd(text: string): string {
  let end = text.length
  while (end > 0 && SPACE.test(text[end - 1])) end--
  return text.slice(0, end)
}

// A tiny allowance, so a line that fits exactly doesn't wrap because of rounding.
const FIT_SLACK = 0.01

// Where a line can go in one row of a paragraph box: from `x`, `width` wide. A row is `narrowed`
// when something the text flows around takes part of it; there, a word that doesn't fit moves down
// to the next row instead of being split between letters, as browsers do beside floating things.
export interface LineSlot {
  x: number
  width: number
  narrowed: boolean
}

// The room in each row of a box (row 0 at the top), or null where no text can go at all. Past the
// things text flows around, every row has the whole width.
export type RowSlots = (row: number) => LineSlot | null

export interface WrappedLine {
  // The line with the spaces it ends with.
  text: string
  row: number
  slot: LineSlot
  // The line ends inside a word, which goes on in the next line after a hyphen.
  hyphen?: boolean
  // The line ends inside a word too long for a whole line, between two letters.
  split?: boolean
}

// Breaking long words at the end of lines: where a piece of a paragraph (a word with what follows
// it) may break, and how wide the hyphen drawn there is.
export interface WordBreaks {
  points: (piece: string) => number[]
  hyphenWidth: number
}

// Rows are looked at no further than this below where a paragraph starts, in case nothing fits.
const MAX_SKIPPED_ROWS = 10000

// Breaks a paragraph into lines, each as wide as the room in its row, starting at `firstRow`. Each
// line keeps the spaces it ends with, so the lines put together give back the paragraph exactly.
// `onLine` is told of each line as it ends, before the room for the next one is looked up (the last
// line isn't told). `width` is told where in the paragraph the piece it measures starts, for text whose words look
// different from each other.
export function wrapInRows(paragraph: string, firstRow: number, slots: RowSlots, width: (text: string, start: number) => number, breaks?: WordBreaks, wordBreaks?: TextMeasure['wordBreaks'], onLine?: (start: number, end: number) => void): WrappedLine[] {
  let row = firstRow
  let slot = openSlot()
  function openSlot(): LineSlot {
    for (let i = 0; i < MAX_SKIPPED_ROWS; i++, row++) {
      const found = slots(row)
      if (found) return found
    }
    return slots(Number.MAX_SAFE_INTEGER) ?? { x: 0, width: 1, narrowed: false }
  }
  let lineStart = 0
  const fits = (text: string) => width(trimEnd(text), lineStart) <= slot.width + FIT_SLACK
  const lines: WrappedLine[] = []
  let line = ''
  const push = (next: string, split = false) => {
    lines.push({ text: line, row, slot, ...(split ? { split } : {}) })
    onLine?.(lineStart, lineStart + line.length)
    lineStart += line.length
    line = next
    row++
    slot = openSlot()
  }
  for (const whole of wrapPieces(paragraph, wordBreaks)) {
    let piece = whole
    if (fits(line + piece)) {
      line += piece
      continue
    }
    // A long word breaks with a hyphen at the last place it may that still fits on the line, the
    // way browsers break at a soft hyphen.
    if (breaks) {
      const points = breaks.points(whole)
      let cut = 0
      for (;;) {
        const fitting = points.filter((p) => p > cut && width(line + whole.slice(cut, p), lineStart) + breaks.hyphenWidth <= slot.width + FIT_SLACK)
        if (!fitting.length) break
        const at = fitting[fitting.length - 1]
        line += whole.slice(cut, at)
        lines.push({ text: line, row, slot, hyphen: true })
        onLine?.(lineStart, lineStart + line.length)
        lineStart += line.length
        line = ''
        row++
        slot = openSlot()
        cut = at
        if (fits(whole.slice(cut))) break
      }
      piece = whole.slice(cut)
      if (fits(line + piece)) {
        line += piece
        continue
      }
    }
    if (line) push('')
    // Beside something the text flows around, a word that doesn't fit goes on down.
    while (slot.narrowed && !fits(piece)) {
      row++
      slot = openSlot()
    }
    if (fits(piece)) {
      line = piece
      continue
    }
    // A word longer than a whole line wraps between letters.
    for (const letter of graphemes(piece)) {
      // The space after it hangs at the end of the line, even when a letter alone is too wide.
      if (line && !SPACE.test(letter) && !fits(line + letter)) push(letter, true)
      else line += letter
    }
  }
  lines.push({ text: line, row, slot })
  return lines
}

// Breaks a paragraph into lines no wider than `maxWidth` (see wrapInRows).
export function wrapParagraph(paragraph: string, maxWidth: number, width: (text: string, start: number) => number): string[] {
  const slot = { x: 0, width: maxWidth, narrowed: false }
  return wrapInRows(paragraph, 0, () => slot, width).map((line) => line.text)
}

// Emoji and other signs past the first 65,536 characters, which are two places long in the text.
const LONG_SIGN = /(?![\p{L}\p{N}])[\u{10000}-\u{10ffff}]/gu

let bidi: ReturnType<typeof bidiFactory> | null = null

// How deep each letter of a paragraph sits in right-to-left and left-to-right reading (odd reads
// right to left), by the Unicode rules.
export function readingLevels(paragraph: string, direction: Direction): Uint8Array {
  bidi ??= bidiFactory()
  // The rules' table takes each half of an emoji for an English letter, which would turn the words
  // around it, so a sign of the same length stands in for it.
  return bidi.getEmbeddingLevels(paragraph.replace(LONG_SIGN, '☺☺'), direction).levels
}

// The pieces of part of a paragraph, ordered left to right as they appear (Unicode rule L2: from
// the deepest level up, each stretch at that level or deeper is turned around).
export function visualRuns(levels: Uint8Array, from: number, to: number): { start: number; end: number; level: number }[] {
  const runs: { start: number; end: number; level: number }[] = []
  for (let i = from; i < to; i++) {
    const last = runs[runs.length - 1]
    if (last && last.level === levels[i]) last.end = i + 1
    else runs.push({ start: i, end: i + 1, level: levels[i] })
  }
  if (runs.length === 0) return runs
  const highest = Math.max(...runs.map((r) => r.level))
  const odd = runs.map((r) => r.level).filter((l) => l % 2 === 1)
  const lowestOdd = odd.length ? Math.min(...odd) : highest + 1
  for (let level = highest; level >= lowestOdd; level--) {
    for (let i = 0; i < runs.length; ) {
      if (runs[i].level < level) {
        i++
        continue
      }
      let j = i
      while (j < runs.length && runs[j].level >= level) j++
      runs.splice(i, j - i, ...runs.slice(i, j).reverse())
      i = j
    }
  }
  return runs
}

function countSpaces(text: string): number {
  let count = 0
  for (const char of text) if (char === ' ' || char === ' ') count++
  return count
}

// How wide the text from `start` to `end` is, read in the given direction. Text whose words look
// different measures each look on its own; plain text just asks the font.
export type RangeWidth = (start: number, end: number, direction: Direction) => number

export function plainWidth(text: string, measure: TextMeasure): RangeWidth {
  return (start, end, direction) => measure.width(text.slice(start, end), direction)
}

// The Hebrew way of counting with letters, as in lists and chapters: א ב ... י יא ... טו טז ... כ.
export function hebrewNumber(n: number): string {
  if (n <= 0) return String(n)
  const ones = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט']
  const tens = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ']
  const hundreds = ['', 'ק', 'ר', 'ש', 'ת']
  let rest = n % 1000
  let out = ''
  const thousands = Math.floor(n / 1000)
  if (thousands) out += hebrewNumber(thousands) + "'"
  while (rest >= 400) {
    out += 'ת'
    rest -= 400
  }
  out += hundreds[Math.floor(rest / 100)]
  rest %= 100
  // 15 and 16 are written ט״ו and ט״ז, so they don't spell a name of Hashem.
  if (rest === 15 || rest === 16) return out + 'ט' + ones[rest - 9]
  return out + tens[Math.floor(rest / 10)] + ones[rest % 10]
}

// a, b, ... z, aa, ab ... like a spreadsheet's columns.
function latinLetters(n: number): string {
  let out = ''
  for (let rest = n; rest > 0; rest = Math.floor((rest - 1) / 26)) out = String.fromCharCode(97 + ((rest - 1) % 26)) + out
  return out
}

// The marker before the `n`th point of a list. Right to left, letters are Hebrew.
export function listMarker(kind: ListKind, n: number, direction: Direction): string {
  if (kind === 'bullet') return '•'
  if (kind === 'number') return `${n}.`
  return `${direction === 'rtl' ? hebrewNumber(n) : latinLetters(n)}.`
}

// The room kept for markers: as wide as a two-digit one (so it doesn't jump at the tenth point),
// plus a gap before the words.
export function listIndent(kind: ListKind, direction: Direction, measure: TextMeasure, size: number): number {
  const widest = kind === 'bullet' ? '•' : kind === 'number' ? '00.' : direction === 'rtl' ? 'טו.' : 'mm.'
  return Math.max(size * 1.2, measure.width(widest, direction) + listGap(size))
}

function listGap(size: number): number {
  return size * 0.45
}

// How the points of a list count so far: the kind and last number of the point at each depth, and
// whether plain words came after them (then the next list starts again from 1).
export interface ListCount {
  points: { kind: ListKind; number: number }[]
  ended: boolean
  // For a list that goes on from an earlier part of the text: the side its markers are on.
  side?: Direction
}

// Counts the next paragraph, which has words. Gives the number of its point, or null for plain words.
export function countPoint(count: ListCount, { list, level = 0, countOn }: ParagraphSettings): number | null {
  if (!list) {
    count.ended = true
    return null
  }
  if (count.ended && !countOn) count.points = []
  count.ended = false
  // Points under other points start again after the next point above them.
  count.points.length = Math.min(count.points.length, level + 1)
  while (count.points.length < level) count.points.push({ kind: list, number: 0 })
  const last = count.points[level]
  const number = last?.kind === list ? last.number + 1 : 1
  count.points[level] = { kind: list, number }
  return number
}

// What a point looks like at each depth: numbers and letters take turns, and so do dots and dashes.
export function kindAt(kind: ListKind, level: number): ListKind {
  return level % 2 === 0 || kind === 'bullet' ? kind : kind === 'number' ? 'letter' : 'number'
}

export function pointMarker(kind: ListKind, level: number, number: number, direction: Direction): string {
  return kind === 'bullet' && level % 2 === 1 ? '–' : listMarker(kindAt(kind, level), number, direction)
}

// How deep points can go under other points, and how much further in each depth starts, as a
// multiple of the size.
export const MAX_LEVEL = 5
const LEVEL_STEP = 1.6

// Lays text out. With `wrapWidth`, paragraphs wrap to fit that width (or the room `rows` leaves in
// each row, for text that flows around things); without it, lines only break where Enter was
// pressed, and the text is as wide as its longest line.
export function layoutText(
  text: string,
  settings: LayoutSettings,
  wrapWidth: number | null,
  measure: TextMeasure,
  rangeWidth = plainWidth(text, measure),
  // For part of a longer text: how the lists before it counted.
  listCount?: ListCount,
  rows?: RowSlots,
  looks?: LineLooks,
): TextLayout {
  const direction = settings.direction === 'auto' && settings.whole ? settings.whole : mainDirection(text, settings.direction)
  const lineHeight = (rows && settings.rowHeight) || settings.size * settings.lineHeight
  // Room after each paragraph. Text that flows around things keeps even rows, so it has none.
  const gap = rows ? 0 : Math.max(0, settings.paragraphSpace ?? 0) * settings.size
  // A Tab is at least this wide; the last one on a line widens to send what follows to the far edge.
  const tabGap = settings.size * TAB_GAP
  const widthOf: RangeWidth = text.includes('\t') ? withTabs(text, rangeWidth, tabGap) : rangeWidth
  // Room for a hyphen of the biggest words, so one always fits.
  const biggest = settings.rowHeight ? settings.rowHeight / (settings.size * settings.lineHeight) : 1
  const hyphenWidth = settings.hyphenate && wrapWidth !== null ? measure.width('-', 'ltr') : 0
  const raw: { start: number; full: string; direction: Direction; last: boolean; runs: TextRun[]; row: number; slot: LineSlot | null; paragraph: number; hyphen: boolean; split: boolean; align: TextAlign; step: ParagraphSteps; marker: string | null; top: number; height: number; baseline: number }[] = []
  const fullWidth = wrapWidth === null ? null : { x: 0, width: wrapWidth, narrowed: false }
  const slots: RowSlots | null = wrapWidth === null ? null : (rows ?? (() => fullWidth))
  const ascentOffset = measure.baseline?.(lineHeight) ?? (lineHeight - (measure.ascent + measure.descent)) / 2 + measure.ascent
  // Lines with bigger words are taller, which moves everything after them down by this much. Text
  // that flows around things keeps even rows.
  let pushed = 0
  const lineReach = (start: number, end: number) => {
    const tall = rows ? null : (looks?.tall(start, end) ?? null)
    if (!tall) return { height: lineHeight, baseline: ascentOffset }
    const baseline = Math.max(ascentOffset, tall.above)
    return { height: baseline + Math.max(lineHeight - ascentOffset, tall.below), baseline }
  }
  // How far a paragraph is moved in. A box too narrow for it keeps room for some words.
  const stepsOf = ({ firstLine = 0, stepIn = 0, list, level = 0 }: ParagraphSettings, side: Direction, continued: boolean): { all: number; first: number } => {
    const points = list ? listIndent(kindAt(list, level), side, measure, settings.size) + level * LEVEL_STEP * settings.size : 0
    if (wrapWidth === null) return { all: points, first: 0 }
    const most = wrapWidth * 0.7
    const more = list ? 0 : firstLine
    const all = Math.min(most, points + (stepIn + Math.max(0, -more)) * settings.size)
    return { all, first: continued ? 0 : Math.max(-all, Math.min(most - all, more * settings.size)) }
  }
  const paragraphs = text.split('\n')
  const starts: number[] = []
  for (let i = 0, at = 0; i < paragraphs.length; at += paragraphs[i++].length + 1) starts.push(at)
  const wants = paragraphs.map((_, i): ParagraphSettings => looks?.paragraph?.(starts[i]) ?? settings)
  // The points of one list all have their markers on the same side: where its first letter starts.
  const sides: (Direction | null)[] = wants.map(() => null)
  for (let i = 0; i < wants.length; i++) {
    if (!wants[i].list) continue
    let end = i + 1
    while (end < wants.length && wants[end].list) end++
    const side = settings.direction !== 'auto' ? settings.direction : ((i === 0 && listCount?.side) || (firstStrongDirection(paragraphs.slice(i, end).join('\n')) ?? direction))
    sides.fill(side, i, end)
    i = end
  }
  const count: ListCount = structuredClone(listCount) ?? { points: [], ended: false }
  const cap = wrapWidth !== null && !rows ? dropCapFor(text, { ...settings, list: wants[0].list }, wrapWidth, lineHeight, ascentOffset, measure) : null
  const steps: ParagraphSteps[] = []
  let offset = 0
  let row = 0
  const lastParagraph = settings.goesOn ? paragraphs.length - 1 : -1
  for (const [paragraphIndex, whole] of paragraphs.entries()) {
    // The big first letter stands beside the first lines, so the first paragraph starts after it.
    const skip = paragraphIndex === 0 && cap ? cap.end : 0
    const paragraph = whole.slice(skip)
    offset += skip
    // A paragraph with no letters reads like the text as a whole.
    const paragraphDirection = settings.direction === 'auto' ? ((paragraphIndex === 0 && settings.lead) || (firstStrongDirection(paragraph) ?? (skip ? cap!.direction : direction))) : settings.direction
    const levels = readingLevels(paragraph, paragraphDirection)
    const at = offset
    // Rows beside the big first letter have less room: those whose top is above its bottom, as
    // browsers wrap lines beside something floating at their side.
    const besideCap = (r: number) => !!cap && r * lineHeight + paragraphIndex * gap + pushed < cap.height - 0.5
    const capSlots: RowSlots | null =
      cap && slots
        ? (r) => (besideCap(r) ? { x: cap.direction === 'ltr' ? steps[0].all + cap.room : 0, width: wrapWidth! - steps[0].all - cap.room, narrowed: true } : slots(r))
        : slots
    // Only English words break, in paragraphs that read left to right.
    const breaks: WordBreaks | undefined = hyphenWidth && paragraphDirection === 'ltr' ? { points: hyphenPoints, hyphenWidth: hyphenWidth * biggest } : undefined
    // Moved in from the side the paragraph starts from, and its first line more (or less) than that.
    const side = sides[paragraphIndex] ?? paragraphDirection
    const goesOnHere = paragraphIndex === 0 && !!settings.continued
    const step: ParagraphSteps = { direction: paragraphDirection, side, ...stepsOf(wants[paragraphIndex], side, goesOnHere || skip > 0) }
    steps.push(step)
    const point = goesOnHere || !paragraph.trim() ? null : countPoint(count, wants[paragraphIndex])
    if (skip) {
      cap!.x += side === 'ltr' ? step.all : -step.all
    }
    let first = true
    const stepped: RowSlots | null =
      capSlots && (step.all || step.first)
        ? (r) => {
            const slot = capSlots(r)
            if (!slot) return null
            const more = first ? step.first : 0
            // Beside the big first letter, the lines are already in as far as it is wide.
            const from = !besideCap(r) ? 0 : side === 'ltr' ? slot.x : wrapWidth! - slot.x - slot.width
            const by = Math.max(0, step.all - from) + more
            // Beside things the text flows around, a row too narrow for the paragraph stays empty.
            if (rows && slot.width <= by) return null
            return { ...slot, x: side === 'ltr' ? slot.x + by : slot.x, width: Math.max(1, slot.width - by) }
          }
        : capSlots
    const before = pushed
    const lines: { text: string; row: number; slot: LineSlot | null; hyphen?: boolean; split?: boolean }[] =
      stepped === null ? [{ text: paragraph, row, slot: null }] : wrapInRows(paragraph, row, stepped, (t, from) => widthOf(at + from, at + from + t.length, paragraphDirection), breaks, measure.wordBreaks, (from, to) => {
            first = false
            pushed += lineReach(at + from, at + to).height - lineHeight
          })
    pushed = before
    const align = looks?.align(at - skip) ?? settings.align
    let start = 0
    lines.forEach((line, i) => {
      const full = line.text
      const end = start + trimEnd(full).length
      const runs = visualRuns(levels, start, end).flatMap((run) => {
        const rtl = run.level % 2 === 1
        return splitTabs(text, offset + run.start, offset + run.end, rtl).map((piece) =>
          text[piece.start] === '\t' && piece.end === piece.start + 1
            ? { ...piece, rtl, width: tabGap, tab: { leader: null, from: 0, to: 0, dots: '' } }
            : { ...piece, rtl, width: rangeWidth(piece.start, piece.end, rtl ? 'rtl' : 'ltr') },
        )
      })
      const last = i === lines.length - 1
      // The line break that ends a paragraph is part of its last line.
      const reach = lineReach(offset + start, offset + start + full.length + (last ? 1 : 0))
      const top = line.row * lineHeight + paragraphIndex * gap + pushed
      pushed += reach.height - lineHeight
      raw.push({ start: offset + start, full, direction: paragraphDirection, last: last && paragraphIndex !== lastParagraph, runs, row: line.row, slot: line.slot, paragraph: paragraphIndex, hyphen: !!line.hyphen, split: !!line.split, align, step, marker: i === 0 && point !== null ? pointMarker(wants[paragraphIndex].list!, wants[paragraphIndex].level ?? 0, point, side) : null, top, ...reach })
      start += full.length
      row = line.row + 1
    })
    offset += paragraph.length + 1
  }

  const measured = raw.map((line) => {
    const drawn = trimEnd(line.full)
    return { ...line, text: drawn, width: line.runs.reduce((sum, run) => sum + run.width, 0) + (line.hyphen ? hyphenWidth : 0) }
  })
  const width = wrapWidth ?? Math.max(1, ...measured.map((line) => line.width + line.step.all))
  const markers: ListMarker[] = []

  const lines = measured.map((line, lineIndex): LayoutLine => {
    // Each line lines up inside the room its row has.
    const { side, all } = line.step
    const room = line.slot ?? { x: side === 'ltr' ? all : 0, width: width - all }
    if (line.marker) {
      const markerWidth = measure.width(line.marker, side)
      const markerX = side === 'ltr' ? room.x - listGap(settings.size) - markerWidth : room.x + room.width + listGap(settings.size)
      markers.push({ text: line.marker, x: markerX, baseline: line.top + line.baseline, line: lineIndex, width: markerWidth, direction: side })
    }
    // The words after a line's last Tab go to the far edge (a hair inside it, so the typing box,
    // which measures on its own, never has to wrap them).
    const tabs = line.runs.filter((run) => run.tab)
    if (tabs.length) line.width = widenLastTab(tabs, room.width - (wrapWidth === null ? 0 : TAB_SLACK), line.width, settings.tabLeader ?? null)
    const justify = line.align === 'justify' && wrapWidth !== null && !line.last && !tabs.length
    const spaces = justify ? countSpaces(line.text) : 0
    const align = justify && spaces > 0 ? 'left' : resolveAlign(line.align, line.direction)
    const x = room.x + (align === 'right' ? room.width - line.width : align === 'center' ? (room.width - line.width) / 2 : 0)
    if (tabs.length) placeLeaders(line.runs, x, measure)
    return {
      start: line.start,
      end: line.start + line.text.length,
      text: line.text,
      width: spaces > 0 ? room.width : line.width,
      row: line.row,
      top: line.top,
      height: line.height,
      x,
      baseline: line.top + line.baseline,
      direction: line.direction,
      wordSpacing: spaces > 0 ? (room.width - line.width) / spaces : 0,
      runs: line.runs,
      ...(line.hyphen ? { hyphen: true } : {}),
      ...(line.split ? { split: true } : {}),
      ...(tabs.length ? { tabStops: tabStops(line.runs, x, line.width, line.direction, room, wrapWidth ?? width, side === line.direction ? all : 0) } : {}),
    }
  })
  const bottom = Math.max(lines.length ? lines[lines.length - 1].top + lines[lines.length - 1].height : lineHeight, cap?.height ?? 0)
  return { width, height: Math.max(lineHeight, bottom), lineHeight, baseline: ascentOffset, lines, direction, ...(gap ? { paragraphGap: gap } : {}), ...(cap ? { dropCap: cap } : {}), ...(markers.length ? { markers } : {}), ...(steps.some((s) => s.all || s.first) ? { steps } : {}) }
}

// The smallest gap a Tab makes, as a share of the size, and how far inside the edge the words
// after the last Tab end.
export const TAB_GAP = 1
const TAB_SLACK = 0.5

// Measures text with Tabs in it, each Tab `gap` wide.
function withTabs(text: string, width: RangeWidth, gap: number): RangeWidth {
  return (start, end, direction) => {
    let sum = 0
    let from = start
    for (let i = start; i < end; i++) {
      if (text[i] !== '\t') continue
      if (i > from) sum += width(from, i, direction)
      sum += gap
      from = i + 1
    }
    return end > from ? sum + width(from, end, direction) : sum
  }
}

// A piece of a line cut so every Tab is a piece of its own, left to right as they appear.
function splitTabs(text: string, start: number, end: number, rtl: boolean): { start: number; end: number }[] {
  const pieces: { start: number; end: number }[] = []
  let from = start
  for (let i = start; i < end; i++) {
    if (text[i] !== '\t') continue
    if (i > from) pieces.push({ start: from, end: i })
    pieces.push({ start: i, end: i + 1 })
    from = i + 1
  }
  if (end > from) pieces.push({ start: from, end })
  return rtl ? pieces.reverse() : pieces
}

// Widens the last Tab typed on a line so the line is `target` wide, and gives it what fills it.
// Returns the line's new width.
function widenLastTab(tabs: TextRun[], target: number, natural: number, leader: TabLeader | null): number {
  const last = tabs.reduce((a, b) => (b.start > a.start ? b : a))
  const extra = Math.max(0, target - natural)
  last.width += extra
  if (leader) last.tab = { leader, from: 0, to: 0, dots: '' }
  return natural + extra
}

// Where the dots or line of each filled Tab go. Dots sit on an even grid across the whole text, so
// the dots of lines above and below each other line up, as in a well-set menu.
function placeLeaders(runs: TextRun[], x: number, measure: TextMeasure): void {
  let left = x
  for (const run of runs) {
    const tab = run.tab
    if (tab?.leader) {
      const pad = measure.width(' ', 'ltr') * 0.6
      if (tab.leader === 'line') {
        tab.from = Math.min(pad, run.width / 2)
        tab.to = Math.max(tab.from, run.width - pad)
      } else {
        const step = Math.max(1, measure.width('.', 'ltr'))
        const first = Math.ceil((left + pad) / step) * step
        const count = Math.max(0, Math.floor((left + run.width - pad - first) / step))
        tab.from = first - left
        tab.to = tab.from + count * step
        tab.dots = '.'.repeat(count)
      }
    }
    left += run.width
  }
}

// Where each Tab of a line ends, counted the way a browser counts tab stops: from the line's start
// edge, moved over by however the line is lined up but not by things the text flows around. A paragraph
// moved in counts from where it is moved to (`inset`).
function tabStops(runs: TextRun[], x: number, width: number, direction: Direction, room: { x: number; width: number }, boxWidth: number, inset: number): number[] {
  const stops: { start: number; stop: number }[] = []
  let left = x
  for (const run of runs) {
    if (run.tab) {
      // Left to right: from the left edge to the Tab's right end. Right to left: from the right
      // edge to its left end.
      const stop = direction === 'ltr' ? room.x + (left + run.width - x) : boxWidth - (room.x + room.width) + (width - (left - x))
      stops.push({ start: run.start, stop: stop - inset })
    }
    left += run.width
  }
  return stops.sort((a, b) => a.start - b.start).map((s) => s.stop)
}

// The smallest and largest big first letter, in lines.
export const DROP_CAP_LINES = { min: 2, max: 5 }

// The big first letter for a text wrapped `wrapWidth` wide, or null when there's none: none
// chosen, the text starts with a space or a new line, or the box is too narrow for it. Its top
// lines up with the top of the same letter on the first line and its baseline sits on the last
// line it's beside.
function dropCapFor(text: string, settings: LayoutSettings, wrapWidth: number, lineHeight: number, ascentOffset: number, measure: TextMeasure): DropCap | null {
  const lines = Math.round(settings.dropCap ?? 0)
  if (lines < DROP_CAP_LINES.min || settings.list) return null
  const letter = graphemes(text.slice(0, 16))[0]
  if (!letter || !/[\p{L}\p{N}]/u.test(letter)) return null
  // It stands on the side its paragraph starts from.
  const rest = text.split('\n', 1)[0].slice(letter.length)
  const direction = settings.direction === 'auto' ? (firstStrongDirection(rest) ?? firstStrongDirection(letter) ?? mainDirection(text, 'auto')) : settings.direction
  const { size } = settings
  // How tall the letter's ink is for its size; a guess when it can't be measured.
  const ink = measure.letter?.(letter, size).ascent ?? size * 0.7
  const ratio = Math.min(1.2, Math.max(0.3, ink / size))
  const capSize = size + ((lines - 1) * lineHeight) / ratio
  const width = measure.letter?.(letter, capSize).width ?? (measure.width(letter, direction) * capSize) / size
  const room = width + size * 0.3
  // Too narrow a box keeps the letter small, so the words beside it still fit.
  if (wrapWidth - room < size * 2) return null
  return {
    text: letter,
    end: letter.length,
    x: direction === 'ltr' ? 0 : wrapWidth - width,
    baseline: (lines - 1) * lineHeight + ascentOffset,
    size: capSize,
    width,
    room,
    height: lines * lineHeight,
    direction,
  }
}

// The line in a row of the text, or the nearest one when that row has none.
export function lineInRow(layout: TextLayout, row: number): LayoutLine | null {
  let best: LayoutLine | null = null
  for (const line of layout.lines) {
    if (!best || Math.abs(line.row - row) < Math.abs(best.row - row)) best = line
    if (line.row >= row) break
  }
  return best
}

// The line at a height in the text (from its top), or the nearest one.
export function lineAt(layout: TextLayout, y: number): LayoutLine | null {
  let best: LayoutLine | null = null
  let bestDistance = Infinity
  for (const line of layout.lines) {
    const distance = y < line.top ? line.top - y : y < line.top + line.height ? 0 : y - (line.top + line.height) + 1e-6
    if (distance < bestDistance) {
      best = line
      bestDistance = distance
    }
    if (line.top > y) break
  }
  return best
}

// The place in the text nearest a point (from the top-left of the text), for putting the cursor
// where someone clicked.
export function indexAt(text: string, layout: TextLayout, x: number, y: number, measure: TextMeasure, rangeWidth = plainWidth(text, measure)): number {
  const line = lineAt(layout, y)
  if (!line) return 0
  let best = line.start
  let bestDistance = Infinity
  let left = line.x
  // Justified lines are stretched; the cursor positions stretch with them.
  const natural = line.hyphen ? line.width : line.runs.reduce((sum, run) => sum + run.width, 0)
  const scale = natural ? line.width / natural : 1
  for (const run of line.runs) {
    const runWidth = run.width * scale
    let index = run.start
    for (const step of [0, ...graphemes(text.slice(run.start, run.end)).map((g) => g.length)]) {
      index += step
      // A Tab is as wide as its gap.
      const before = (run.tab ? (index > run.start ? run.width : 0) : rangeWidth(run.start, index, run.rtl ? 'rtl' : 'ltr')) * scale
      const at = run.rtl ? left + runWidth - before : left + before
      const distance = Math.abs(at - x)
      if (distance < bestDistance) {
        bestDistance = distance
        best = index
      }
    }
    left += runWidth
  }
  return best
}
