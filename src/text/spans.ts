import type { SpanStyle, TextSpan, TextStyle } from '../editor/types.ts'

// Words that look different from the rest of their text. A text keeps one main style; spans list
// only the letters that differ and how. They're worked on letter by letter (texts are short), and
// always kept tidy: in order, never overlapping, never empty, and saying only what really differs.

// Letter spacing on a few letters is the space after each of them: on one letter, it's the room
// between it and the next (pro: Kerning).
export const KEYS = ['font', 'weight', 'italic', 'color', 'underline', 'strike', 'highlight', 'raise', 'letterSpacing', 'smallCaps', 'scale', 'align', 'firstLine', 'stepIn', 'list', 'level', 'countOn', 'note'] as const

// The ones that belong to a whole paragraph.
export const PARAGRAPH_KEYS = ['align', 'firstLine', 'stepIn', 'list', 'level', 'countOn'] as const

// Raised and lowered letters are this much of the text's size.
export const RAISE_SIZE = 0.62

// Each letter's own differences from the main style, one entry per letter.
function perLetter(spans: TextSpan[] | undefined, length: number): SpanStyle[] {
  const letters: SpanStyle[] = Array.from({ length }, () => ({}))
  for (const span of spans ?? []) {
    for (let i = Math.max(0, span.start); i < Math.min(length, span.end); i++) letters[i] = { ...letters[i], ...span.style }
  }
  return letters
}

// Only what differs from the main style.
function differences(style: SpanStyle, base: TextStyle): SpanStyle {
  const kept: SpanStyle = {}
  for (const key of KEYS) {
    const value = style[key]
    if (value === undefined) continue
    const same =
      key === 'scale' ? Math.abs(Number(value) - 1) < 1e-3 : key === 'color' ? String(value).toLowerCase() === base.color.toLowerCase() : key === 'letterSpacing' ? Math.abs(Number(value) - base.letterSpacing) < 1e-6 : (value || false) === (base[key as Exclude<typeof key, 'scale' | 'note'>] || false)
    if (!same) (kept as Record<string, unknown>)[key] = value
  }
  return kept
}

function sameStyle(a: SpanStyle, b: SpanStyle): boolean {
  return KEYS.every((key) => a[key] === b[key])
}

function fromLetters(letters: SpanStyle[], base: TextStyle): TextSpan[] | undefined {
  const spans: TextSpan[] = []
  letters.forEach((letter, i) => {
    const style = differences(letter, base)
    if (Object.keys(style).length === 0) return
    const last = spans[spans.length - 1]
    if (last && last.end === i && sameStyle(last.style, style)) last.end = i + 1
    else spans.push({ start: i, end: i + 1, style })
  })
  return spans.length ? spans : undefined
}

// The spans tidied for a text of this length and main style (after the main style changed, a
// span that now says the same as the main style is dropped).
export function tidySpans(spans: TextSpan[] | undefined, base: TextStyle, length: number): TextSpan[] | undefined {
  if (!spans?.length) return undefined
  // Spans in order, as they nearly always are, are tidied one by one: a story over many pages has
  // far too many letters to go through each of them.
  if (spans.some((span, i) => i > 0 && span.start < spans[i - 1].end)) return fromLetters(perLetter(spans, length), base)
  const tidy: TextSpan[] = []
  for (const span of spans) {
    const start = Math.max(0, span.start)
    const end = Math.min(length, span.end)
    if (start >= end) continue
    const style = differences(span.style, base)
    if (Object.keys(style).length === 0) continue
    const last = tidy[tidy.length - 1]
    if (last && last.end === start && sameStyle(last.style, style)) last.end = end
    else tidy.push({ start, end, style })
  }
  return tidy.length ? tidy : undefined
}

// Gives the letters from `start` to `end` a different look.
export function styleRange(spans: TextSpan[] | undefined, base: TextStyle, length: number, start: number, end: number, patch: SpanStyle): TextSpan[] | undefined {
  const letters = perLetter(spans, length)
  for (let i = Math.max(0, start); i < Math.min(length, end); i++) letters[i] = { ...letters[i], ...patch }
  return fromLetters(letters, base)
}

// Keeps spans on the same letters after typing changed the text from `before` to `after`. Letters
// typed in the middle of a styled word look like the letter before them, as in any word processor;
// `typed` gives them a look of their own instead (a style picked with nothing selected).
export function editSpans(spans: TextSpan[] | undefined, base: TextStyle, before: string, after: string, typed?: SpanStyle): TextSpan[] | undefined {
  if (!spans?.length && !typed) return undefined
  let head = 0
  while (head < before.length && head < after.length && before[head] === after[head]) head++
  let tail = 0
  while (tail < before.length - head && tail < after.length - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++
  const letters = perLetter(spans, before.length)
  const inserted = after.length - head - tail
  // New letters look like the one before them. At the very start they take the first letter's look,
  // and at the start of any paragraph they line up and are moved in like that paragraph.
  const behind = letters[head + (before.length - head - tail)]
  // (A new line starts like the one it was made from.)
  const starts = head > 0 && before[head - 1] === '\n' && after[head] !== '\n' ? letters[head] : undefined
  const paragraph = starts ? PARAGRAPH_KEYS.map((key) => [key, starts[key]] as const) : []
  const like: SpanStyle = typed ? { ...typed } : (head > 0 ? { ...letters[head - 1], ...Object.fromEntries(paragraph) } : (behind ?? {}))
  // Words typed after the number of a note are ordinary words.
  if (like.note) {
    delete like.note
    delete like.raise
  }
  const next = [...letters.slice(0, head), ...Array.from({ length: inserted }, () => ({ ...like })), ...letters.slice(before.length - tail)]
  return fromLetters(next, base)
}

// The text with a sign no one types in the place of each note's number, for looking at its words:
// "word¹" is the word "word".
export const NOTE_SIGN = '\ufffc'
export function hideNotes(text: string, spans: TextSpan[] | undefined): string {
  let shown = text
  for (const { start, end, style } of spans ?? []) if (style.note) shown = shown.slice(0, start) + NOTE_SIGN.repeat(end - start) + shown.slice(end)
  return shown
}

// How one letter differs from the rest of its text.
export function lookAt(spans: TextSpan[] | undefined, index: number): SpanStyle {
  return spans?.find((span) => index >= span.start && index < span.end)?.style ?? {}
}

// The full look of one letter.
export function styleAt(spans: TextSpan[] | undefined, base: TextStyle, index: number): TextStyle {
  for (const span of spans ?? []) if (index >= span.start && index < span.end) return fullLook(span.style, base)
  return base
}

// The stretch from `from` to `to` cut where the look changes, each piece with its full look.
export function styledPieces(spans: TextSpan[] | undefined, base: TextStyle, from: number, to: number): { start: number; end: number; style: TextStyle }[] {
  if (!spans?.length) return from < to ? [{ start: from, end: to, style: base }] : []
  const pieces: { start: number; end: number; style: TextStyle }[] = []
  let at = from
  for (const span of spans) {
    if (span.end <= at) continue
    if (span.start >= to) break
    if (span.start > at) pieces.push({ start: at, end: span.start, style: base })
    const end = Math.min(to, span.end)
    pieces.push({ start: Math.max(at, span.start), end, style: fullLook(span.style, base) })
    at = end
  }
  if (at < to) pieces.push({ start: at, end: to, style: base })
  return pieces
}

// A look on top of the text's own: words can be bigger or smaller than the rest, and raised and
// lowered letters are smaller.
function fullLook({ scale = 1, ...look }: SpanStyle, base: TextStyle): TextStyle {
  const style = { ...base, ...look }
  const size = base.size * scale * (style.raise ? RAISE_SIZE : 1)
  return size === base.size ? style : { ...style, size }
}

// How far raised or lowered letters sit from the line, in design pixels (up is negative).
export function raiseShift(style: TextStyle): number {
  const size = style.size / RAISE_SIZE
  return style.raise === 'up' ? -size * 0.36 : style.raise === 'down' ? size * 0.14 : 0
}

// How the paragraph starting at `start` lines up and is moved in: its first letter decides (an empty
// last paragraph goes on like the one before it).
export function paragraphLook(spans: TextSpan[] | undefined, base: TextStyle, text: string, start: number, emptyEnd?: SpanStyle): Pick<TextStyle, (typeof PARAGRAPH_KEYS)[number]> {
  if (emptyEnd && start === text.length) return fullLook({ ...lookAt(spans, start - 1), ...emptyEnd }, base)
  if (!spans?.length) return base
  return styleAt(spans, base, Math.min(start, text.length - 1))
}

// The whole paragraphs that the letters from `start` to `end` are in, with their line breaks.
export function wholeParagraphs(text: string, start: number, end: number): { start: number; end: number } {
  const close = text.indexOf('\n', Math.max(start, end - 1))
  // (Nothing is before the first letter; asked for a place before it, lastIndexOf looks at the first.)
  return { start: start > 0 ? text.lastIndexOf('\n', start - 1) + 1 : 0, end: close === -1 ? text.length : close + 1 }
}

// How much bigger or smaller than the text's own size letters with this look are.
export function scaleOf(style: TextStyle, base: TextStyle): number {
  return style.size / (style.raise ? RAISE_SIZE : 1) / base.size
}

// The look shared by every letter from `start` to `end`: each setting is the letters' common value,
// or undefined where they differ (the Text panel shows that as "mixed").
export function sharedStyle(spans: TextSpan[] | undefined, base: TextStyle, start: number, end: number): SpanStyle {
  const pieces = styledPieces(spans, base, start, Math.max(end, start + 1))
  const shared: SpanStyle = {}
  for (const key of KEYS) {
    const values = new Set(pieces.map((p) => (key === 'scale' ? Math.round(scaleOf(p.style, base) * 1000) / 1000 : (p.style as SpanStyle)[key])))
    if (values.size === 1) (shared as Record<string, unknown>)[key] = [...values][0]
  }
  return shared
}

// Keeps spans on the right letters after stretches of the text were replaced (Find and change):
// each piece in `changes` (in order, never overlapping) took the place of the letters from
// `start` to `end` and is `length` letters long. The new letters look like the first letter they
// replaced, so a bold word that is changed stays bold.
export function replaceSpans(spans: TextSpan[] | undefined, base: TextStyle, before: number, changes: { start: number; end: number; length: number }[]): TextSpan[] | undefined {
  if (!spans?.length) return undefined
  const letters = perLetter(spans, before)
  const next: SpanStyle[] = []
  let at = 0
  for (const change of changes) {
    next.push(...letters.slice(at, change.start))
    const like = letters[change.start] ?? letters[change.start - 1] ?? {}
    for (let i = 0; i < change.length; i++) next.push({ ...like })
    at = change.end
  }
  next.push(...letters.slice(at))
  return fromLetters(next, base)
}
