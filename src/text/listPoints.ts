import type { SpanStyle, TextLayer } from '../editor/types.ts'
import { MAX_LEVEL } from './layout.ts'
import { paragraphLook, styleRange, wholeParagraphs } from './spans.ts'

// Lists while typing: Tab puts a point under the one before it, Shift+Tab brings it back out, and
// Enter on an empty point (or Backspace at the start of one) ends the list there. The texts given back
// still have to be fitted to their boxes again.

export type ListKey = 'tab' | 'back-tab' | 'enter' | 'backspace'

interface Paragraph {
  start: number
  end: number
}

function lookOf(layer: TextLayer, { start }: Paragraph) {
  return paragraphLook(layer.spans, layer.style, layer.text, start, layer.emptyEnd)
}

export function hasList({ style, spans, emptyEnd }: TextLayer): boolean {
  return !!style.list || !!emptyEnd?.list || !!spans?.some((span) => span.style.list)
}

// The paragraphs the letters from `start` to `end` are in, one by one.
function paragraphsIn(text: string, start: number, end: number): Paragraph[] {
  const whole = wholeParagraphs(text, start, end)
  const found: Paragraph[] = []
  let at = whole.start
  do {
    const next = wholeParagraphs(text, at, at)
    found.push(next)
    at = next.end
  } while (at < whole.end)
  // The empty line after the last line break is a paragraph too.
  if (end === text.length && text.endsWith('\n') && found[found.length - 1].start < end) found.push({ start: end, end })
  return found
}

function withLook(layer: TextLayer, { start, end }: Paragraph, patch: SpanStyle): TextLayer {
  // An empty last paragraph has no letters to keep its look on yet.
  if (start === end) return { ...layer, emptyEnd: { ...layer.emptyEnd, ...patch } }
  return { ...layer, spans: styleRange(layer.spans, layer.style, layer.text.length, start, end, patch) }
}

// The points picked in the text (or the one the cursor is in) moved under the point before them
// (`by` 1) or back out (-1). Past the first depth, back out ends the list for them when `end` is set.
export function movePoints(layer: TextLayer, start: number, end: number, by: 1 | -1, ends = false): TextLayer {
  let next = layer
  for (const paragraph of paragraphsIn(layer.text, start, end)) {
    const { list, level = 0 } = lookOf(next, paragraph)
    if (!list) continue
    if (level + by < 0) {
      if (ends) next = withLook(next, paragraph, { list: null, level: 0, countOn: false })
    } else if (level + by <= MAX_LEVEL) next = withLook(next, paragraph, { level: level + by })
  }
  return next
}

// What a key does to the points at the cursor, or null when it does what it always does.
export function listKey(layer: TextLayer, key: ListKey, start: number, end: number): TextLayer | null {
  const points = paragraphsIn(layer.text, start, end)
  if (!points.some((p) => lookOf(layer, p).list)) return null
  const [first] = points
  const atStart = start === end && start === first.start
  const empty = !layer.text.slice(first.start, first.end).replace('\n', '')
  if (key === 'back-tab') return movePoints(layer, start, end, -1)
  // Inside a point, Tab still sends the words after it to the far edge.
  if (key === 'tab') return atStart || points.length > 1 || (start === first.start && end >= first.end - 1) ? movePoints(layer, start, end, 1) : null
  if (key === 'enter') return atStart && empty ? movePoints(layer, start, end, -1, true) : null
  return atStart ? movePoints(layer, start, end, -1, true) : null
}

// For a point after plain words: whether its list goes on counting from the list before it. Null
// when there is no numbered list before it, or no plain words in between.
export function countsOn(layer: TextLayer, at: number): boolean | null {
  const list = listAt(layer, at)
  return list && list.look.list !== 'bullet' && list.earlier ? !!list.look.countOn : null
}

export function countOn(layer: TextLayer, at: number, on: boolean): TextLayer {
  const list = listAt(layer, at)
  return list ? withLook(layer, list.first, { countOn: on }) : layer
}

// The list a place in the text is in: its first point, and whether a numbered list comes before it.
function listAt(layer: TextLayer, at: number) {
  let first: Paragraph | null = null
  let earlier = false
  for (const paragraph of paragraphsIn(layer.text, 0, layer.text.length)) {
    if (paragraph.start > at) break
    if (!layer.text.slice(paragraph.start, paragraph.end).trim()) continue
    const { list } = lookOf(layer, paragraph)
    if (list) first ??= paragraph
    else {
      if (first && lookOf(layer, first).list !== 'bullet') earlier = true
      first = null
    }
  }
  return first && { first, look: lookOf(layer, first), earlier }
}

// Which lines a list chosen with only a cursor is for, or null for the whole text: a new empty line
// starts a list of its own, and in a text where only some lines are points, it's the list the cursor
// is in, or just its paragraph.
export function listRange(layer: TextLayer, at: number): Paragraph | null {
  const all = paragraphsIn(layer.text, 0, layer.text.length)
  const here = all.findIndex((p) => at >= p.start && (at < p.end || p === all[all.length - 1]))
  const isList = all.map((p) => !!lookOf(layer, p).list)
  const newLine = !layer.text.slice(all[here].start, all[here].end).trim() && !!layer.text.trim()
  if (!newLine && isList.every((list) => list === isList[0])) return null
  let from = here
  let to = here
  if (isList[here]) {
    while (from > 0 && isList[from - 1]) from--
    while (to < all.length - 1 && isList[to + 1]) to++
  }
  return { start: all[from].start, end: all[to].end }
}

// The look of the paragraph the cursor is in, and lines given a look of their own.
export function paragraphAt(layer: TextLayer, at: number) {
  return lookOf(layer, wholeParagraphs(layer.text, at, at))
}

export function styleParagraphs(layer: TextLayer, { start, end }: Paragraph, patch: SpanStyle): TextLayer {
  return paragraphsIn(layer.text, start, end).reduce((next, paragraph) => withLook(next, paragraph, patch), layer)
}
