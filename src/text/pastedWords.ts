import type { SpanStyle, TextSpan, TextStyle } from '../editor/types.ts'
import { firstStrongDirection, kindAt, MAX_LEVEL, type ListKind } from './layout.ts'
import { checkSpans } from '../editor/project.ts'
import { nearestWeight } from './fonts.ts'
import { lookAt, PARAGRAPH_KEYS, paragraphLook, styledPieces, tidySpans } from './spans.ts'

// Words copied in Word, Google Docs, a web page or another text here arrive as a web page (HTML).
// Reading it keeps what the writer meant: bold, slanted and underlined words, headings, lists, colors
// and highlights. Fonts and the size of the plain words are left behind, so what is pasted fits in
// with the design it goes into.

export interface PastedWords {
  text: string
  spans: TextSpan[]
}

// What the plain words of a page look like when it says nothing (a browser's 16 pixels).
const USUAL_SIZE = 16
const HEADINGS: Record<string, number> = { h1: 2, h2: 1.5, h3: 1.17, h4: 1, h5: 0.83, h6: 0.67 }
const FONT_SIZES = [0, 10, 13, 16, 18, 24, 32, 48]
// Each of these starts a line of its own.
const BLOCKS = new Set('address article aside blockquote body center dd div dl dt fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr li main nav ol p pre section table tbody thead tfoot tr ul'.split(' '))
const SKIPPED = new Set('script style head title meta link template noscript iframe object svg math img picture video audio canvas button select textarea input'.split(' '))

interface Look {
  bold: boolean
  italic: boolean
  underline: boolean
  strike: boolean
  raise: 'up' | 'down' | null
  size: number
  color: string | null
  highlight: string | null
  align: 'center' | 'left' | 'right' | null
  link: boolean
  pre: boolean
}

interface Point {
  list: ListKind
  level: number
  countOn: boolean
}

interface Line {
  letters: { text: string; look: Look }[]
  align: Look['align']
  point: Point | null
}

const PLAIN: Look = { bold: false, italic: false, underline: false, strike: false, raise: null, size: USUAL_SIZE, color: null, highlight: null, align: null, link: false, pre: false }

// A CSS color as #rrggbb, or null when it can't be seen or read.
export function readCssColor(value: string): string | null {
  const text = value.trim().toLowerCase()
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(text)?.[1]
  if (hex) return `#${hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex}`
  const parts = /^rgba?\(([^)]*)\)$/.exec(text)?.[1].split(/[\s,/]+/).filter(Boolean)
  if (parts && parts.length >= 3) {
    const alpha = parts[3] === undefined ? 1 : parts[3].endsWith('%') ? parseFloat(parts[3]) / 100 : parseFloat(parts[3])
    const rgb = parts.slice(0, 3).map(Number)
    if (!(alpha >= 0.5) || rgb.some((n) => !Number.isFinite(n))) return null
    return `#${rgb.map((n) => Math.min(255, Math.max(0, Math.round(n))).toString(16).padStart(2, '0')).join('')}`
  }
  return NAMED[text] ?? null
}

// The names Word and the web use for pen and text colors.
const NAMED: Record<string, string> = {
  yellow: '#ffff00', lime: '#00ff00', aqua: '#00ffff', cyan: '#00ffff', fuchsia: '#ff00ff', magenta: '#ff00ff', blue: '#0000ff', red: '#ff0000', navy: '#000080', teal: '#008080',
  green: '#008000', purple: '#800080', maroon: '#800000', olive: '#808000', orange: '#ffa500', gold: '#ffd700', pink: '#ffc0cb', brown: '#a52a2a', darkred: '#8b0000', darkblue: '#00008b', darkgreen: '#006400',
}

// Grays are only the page's own black, white or gray, which may not show on this design.
function isColorful(hex: string): boolean {
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return Math.max(...rgb) - Math.min(...rgb) >= 40
}

function cssSize(value: string, around: number): number | null {
  const found = /^([\d.]+)(px|pt|em|rem|%)$/.exec(value.trim().toLowerCase())
  if (!found) return null
  const n = Number(found[1])
  const size = found[2] === 'px' ? n : found[2] === 'pt' ? (n * 4) / 3 : found[2] === 'rem' ? n * USUAL_SIZE : found[2] === 'em' ? n * around : (n * around) / 100
  return size > 0 ? size : null
}

function styleOf(el: Element): Map<string, string> {
  const rules = new Map<string, string>()
  for (const rule of (el.getAttribute('style') ?? '').split(';')) {
    const at = rule.indexOf(':')
    if (at > 0) rules.set(rule.slice(0, at).trim().toLowerCase(), rule.slice(at + 1).replace(/!important/i, '').trim())
  }
  return rules
}

function lookOf(el: Element, tag: string, css: Map<string, string>, around: Look): Look {
  const look = { ...around }
  if (tag === 'b' || tag === 'strong' || tag === 'th' || tag in HEADINGS) look.bold = true
  if (tag === 'i' || tag === 'em' || tag === 'cite') look.italic = true
  if (tag === 'u' || tag === 'ins') look.underline = true
  if (tag === 's' || tag === 'strike' || tag === 'del') look.strike = true
  if (tag === 'sup') look.raise = 'up'
  if (tag === 'sub') look.raise = 'down'
  if (tag === 'mark') look.highlight = '#fff176'
  if (tag === 'a' && el.hasAttribute('href')) look.link = true
  if (tag === 'center') look.align = 'center'
  if (tag === 'pre') look.pre = true
  if (tag in HEADINGS) look.size = HEADINGS[tag] * USUAL_SIZE
  if (tag === 'small') look.size *= 0.83
  if (tag === 'big') look.size *= 1.2
  if (tag === 'font') {
    look.size = FONT_SIZES[Number(el.getAttribute('size'))] ?? look.size
    look.color = readCssColor(el.getAttribute('color') ?? '') ?? look.color
  }
  const align = (css.get('text-align') ?? el.getAttribute('align') ?? '').toLowerCase()
  if (align === 'center' || align === 'left' || align === 'right') look.align = align
  else if (align) look.align = null

  const weight = css.get('font-weight')
  if (weight) look.bold = weight === 'bold' || weight === 'bolder' || Number(weight) >= 600
  const slant = css.get('font-style')
  if (slant) look.italic = /italic|oblique/.test(slant)
  const lines = css.get('text-decoration-line') ?? css.get('text-decoration')
  if (lines) {
    // Lines go on through what is inside, so "none" there doesn't take them away.
    if (/underline/.test(lines)) look.underline = true
    if (/line-through/.test(lines)) look.strike = true
  }
  const raise = css.get('vertical-align')
  if (raise === 'super') look.raise = 'up'
  else if (raise === 'sub') look.raise = 'down'
  else if (raise === 'baseline') look.raise = null
  const size = cssSize(css.get('font-size') ?? '', around.size)
  // Raised letters are written small too; that is part of being raised.
  if (size && !look.raise) look.size = size
  const color = css.get('color')
  if (color) look.color = readCssColor(color)
  // A color behind a whole block is the page's, not a pen's.
  const pen = css.get('mso-highlight') ?? css.get('background-color') ?? css.get('background')
  if (pen && !BLOCKS.has(tag) && tag !== 'td' && tag !== 'th') {
    const seen = readCssColor(pen.split(/\s+(?![^(]*\))/)[0])
    look.highlight = seen && isColorful(seen) ? seen : null
  }
  const space = css.get('white-space')
  if (space) look.pre = /^(pre|pre-wrap|break-spaces)$/.test(space)
  return look
}

// Which kind of list a tag makes, or null for one with nothing before its lines.
function listOf(el: Element, tag: string, css: Map<string, string>): ListKind | null {
  const kind = (css.get('list-style-type') ?? css.get('list-style') ?? '').toLowerCase()
  if (/none/.test(kind)) return null
  const type = el.getAttribute('type') ?? ''
  if (tag === 'ul') return 'bullet'
  return /alpha|latin|hebrew/.test(kind) || /^a$/i.test(type) ? 'letter' : 'number'
}

class Reader {
  lines: Line[] = []
  private line: Line | null = null
  private readonly lists: { kind: ListKind | null; count: number; broken: boolean }[] = []
  // The point whose words come next, until its first line begins.
  private waiting: Point | null = null

  private current(look: Look): Line {
    if (!this.line) {
      this.line = { letters: [], align: look.align, point: this.waiting }
      // More lines inside a point are plain ones; the next point counts on after them.
      if (!this.waiting) for (const list of this.lists) list.broken = list.count > 0
      this.waiting = null
      this.lines.push(this.line)
    }
    return this.line
  }

  private put(text: string, look: Look) {
    let said = look.pre ? text.replace(/\r\n?/g, '\n') : text.replace(/[ \t\r\n\f]+/g, ' ')
    if (look.pre && said.includes('\n')) {
      said.split('\n').forEach((part, i) => {
        if (i > 0) this.breakLine(look)
        if (part) this.put(part, look)
      })
      return
    }
    if (!look.pre) {
      const last = this.line?.letters.at(-1)?.text
      if (!last || last.endsWith(' ')) said = said.replace(/^ /, '')
    }
    if (said) this.current(look).letters.push({ text: said.replace(/\u00a0/g, ' '), look })
  }

  private endLine() {
    this.line = null
  }

  private breakLine(look: Look) {
    // A line break inside a point would start another one.
    if (this.line?.point) return void this.put(' ', look)
    this.current(look)
    this.endLine()
  }

  // A list Word made is plain paragraphs that say which list they are in, each with its marker written out.
  private wordPoint(el: Element, css: Map<string, string>): Point | null {
    const depth = /level(\d+)/.exec(css.get('mso-list') ?? '')
    if (!depth) return null
    const marker = [...el.querySelectorAll('[style]')].find((e) => /mso-list:\s*ignore/i.test(e.getAttribute('style')!))?.textContent?.replace(/[\s\u00a0]/g, '')
    if (!marker) return null
    const level = Math.min(MAX_LEVEL, Number(depth[1]) - 1)
    const shown: ListKind = /^\(?\d+[.)]?$/.test(marker) ? 'number' : /^\(?([a-z]|[א-ת]{1,2})[.)]$/i.test(marker) ? 'letter' : 'bullet'
    const first = /^\(?(1|a|א)[.)]?$/i.test(marker)
    const before = this.lines.at(-1)?.point
    return { list: kindAt(shown, level), level, countOn: shown !== 'bullet' && !first && !before }
  }

  read(el: Element, around: Look) {
    for (const node of el.childNodes) {
      if (node.nodeType === 3) this.put(node.nodeValue ?? '', around)
      if (node.nodeType !== 1) continue
      const child = node as Element
      const tag = child.localName.toLowerCase()
      if (SKIPPED.has(tag)) continue
      const css = styleOf(child)
      if (css.get('display') === 'none' || css.get('mso-hide') === 'all' || /ignore/i.test(css.get('mso-list') ?? '')) continue
      const look = lookOf(child, tag, css, around)
      if (tag === 'br') {
        if (child.className !== 'Apple-interchange-newline') this.breakLine(look)
        continue
      }
      if (tag === 'td' || tag === 'th') {
        if (this.line) this.line.letters.push({ text: '\t', look })
        this.read(child, look)
        continue
      }
      if (!BLOCKS.has(tag)) {
        this.read(child, look)
        continue
      }
      this.endLine()
      const list = tag === 'ul' || tag === 'ol'
      if (list) this.lists.push({ kind: listOf(child, tag, css), count: 0, broken: false })
      if (tag === 'li') {
        const inside = this.lists.at(-1)
        // Google Docs says on each point what stands before it.
        if (inside && css.has('list-style-type')) inside.kind = listOf(child, child.parentElement?.localName === 'ul' ? 'ul' : 'ol', css)
        const depth = this.lists.filter((l) => l.kind).length
        const level = Math.min(MAX_LEVEL, Math.max(0, depth - 1))
        if (inside?.kind) {
          this.waiting = { list: kindAt(inside.kind, level), level, countOn: inside.kind !== 'bullet' && inside.broken }
          inside.count++
          inside.broken = false
        }
      }
      const before = this.lines.length
      this.read(child, look)
      // An empty paragraph is an empty line.
      if ((tag === 'p' || tag === 'div') && before === this.lines.length && !child.children.length && child.textContent) this.lines.push({ letters: [], align: null, point: null })
      const point = tag === 'p' || tag in HEADINGS || tag === 'div' ? this.wordPoint(child, css) : null
      if (point && this.lines[before]) this.lines[before].point = point
      if (tag === 'li') this.waiting = null
      if (list) this.lists.pop()
      this.endLine()
    }
  }
}

function lineText({ letters }: Line): string {
  return letters.map((l) => l.text).join('')
}

// The words of a copied web page with what they look like, or null when it has none. `bold` is
// the boldness bold words get.
export function readPastedPage(page: Document, bold: number): PastedWords | null {
  const reader = new Reader()
  reader.read(page.body, PLAIN)
  const { lines } = reader
  for (const line of lines) {
    // Spaces at the end of a line are only how the page was written.
    const last = line.letters.at(-1)
    if (last && !last.look.pre) last.text = last.text.replace(/ +$/, '')
    line.letters = line.letters.filter((l) => l.text)
  }
  while (lines.length && !lineText(lines[0]).trim()) lines.shift()
  while (lines.length && !lineText(lines[lines.length - 1]).trim()) lines.pop()
  if (!lines.length) return null

  // Most of the words are the plain ones; the others are bigger or smaller than they are.
  const sizes = new Map<number, number>()
  for (const { letters } of lines) for (const { text, look } of letters) sizes.set(look.size, (sizes.get(look.size) ?? 0) + text.trim().length)
  const usual = [...sizes].sort((a, b) => b[1] - a[1])[0][0]

  let text = ''
  const spans: TextSpan[] = []
  lines.forEach((line, i) => {
    const words = lineText(line)
    const rtl = firstStrongDirection(words) === 'rtl'
    const whole: SpanStyle = {}
    // Lines on the side they start from anyway go wherever the text they're pasted into has them.
    if (line.align === 'center' || line.align === (rtl ? 'left' : 'right')) whole.align = line.align
    if (line.point && words.trim()) {
      whole.list = line.point.list
      if (line.point.level) whole.level = line.point.level
      if (line.point.countOn) whole.countOn = true
    }
    line.letters.forEach(({ text: said, look }, at) => {
      const style: SpanStyle = { ...whole }
      const ratio = Math.min(4, Math.max(0.4, Math.round((look.size / usual) * 100) / 100))
      if (look.bold) style.weight = bold
      if (look.italic) style.italic = true
      if (look.underline && !look.link) style.underline = true
      if (look.strike) style.strike = true
      if (look.raise) style.raise = look.raise
      if (look.highlight) style.highlight = look.highlight
      if (look.color && !look.link && isColorful(look.color)) style.color = look.color
      if (Math.abs(ratio - 1) > 0.08) style.scale = ratio
      const start = text.length
      text += said
      if (at === line.letters.length - 1 && i < lines.length - 1) text += '\n'
      if (Object.keys(style).length) spans.push({ start, end: text.length, style })
    })
    if (!line.letters.length && i < lines.length - 1) text += '\n'
  })
  return { text, spans }
}

// Whether a page read this way says the same as the plain words that came with it. Some programs send
// a page that hides or leaves out words; then the plain ones are right.
export function saysTheSame(pasted: PastedWords, plain: string): boolean {
  const letters = (words: string) => words.replace(/[^\p{L}\p{N}]/gu, '').length
  const there = letters(plain)
  return !there || letters(pasted.text) >= there * 0.85
}

const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

// Words copied here, as a web page other programs can read: bold stays bold in Word or an email.
export function wordsToPage(text: string, spans: TextSpan[] | undefined, base: TextStyle, start = 0, end = text.length): string {
  let html = ''
  const open: string[] = []
  const closeTo = (depth: number) => {
    while (open.length > depth) html += `</li></${open.pop()}>`
  }
  let at = start
  while (at < end) {
    const stop = text.indexOf('\n', at)
    const lineEnd = stop === -1 || stop > end ? end : stop
    const { list, level = 0, align } = paragraphLook(spans, base, text, text.lastIndexOf('\n', at - 1) + 1)
    const words = styledPieces(spans, base, at, lineEnd)
      .map(({ start: from, end: to, style }) => {
        const css = [
          style.weight >= 600 ? 'font-weight:700' : '',
          style.italic ? 'font-style:italic' : '',
          style.underline || style.strike ? `text-decoration:${[style.underline && 'underline', style.strike && 'line-through'].filter(Boolean).join(' ')}` : '',
          style.highlight ? `background-color:${style.highlight}` : '',
          style.color.toLowerCase() === base.color.toLowerCase() ? '' : `color:${style.color}`,
          style.size === base.size || style.raise ? '' : `font-size:${Math.round((style.size / base.size) * 100)}%`,
        ].filter(Boolean)
        const said = escape(text.slice(from, to)).replaceAll('\t', '&#9;')
        const inner = css.length ? `<span style="${css.join(';')}">${said}</span>` : said
        return style.raise ? `<${style.raise === 'up' ? 'sup' : 'sub'}>${inner}</${style.raise === 'up' ? 'sup' : 'sub'}>` : inner
      })
      .join('')
    const dir = firstStrongDirection(text.slice(at, lineEnd)) === 'rtl' ? ' dir="rtl"' : ''
    const side = align === 'center' || align === 'left' || align === 'right' ? ` style="text-align:${align}"` : ''
    if (list && text.slice(at, lineEnd).trim()) {
      const shown = kindAt(list, level)
      const tag = shown === 'bullet' ? 'ul' : 'ol'
      closeTo(level + 1)
      if (open.length === level + 1 && open[level] === tag) html += `</li><li${dir}${side}>`
      else {
        closeTo(level)
        while (open.length <= level) {
          open.push(tag)
          html += `<${tag}${shown === 'letter' ? ' type="a"' : ''}${dir}><li${dir}${side}>`
        }
      }
      html += words
    } else {
      closeTo(0)
      html += `<p${dir}${side}>${words || '&nbsp;'}</p>`
    }
    at = lineEnd + 1
  }
  closeTo(0)
  return html
}

// The looks of some of a text's letters, counted from where they start.
export function cutSpans(spans: TextSpan[] | undefined, base: TextStyle, start: number, end: number): TextSpan[] {
  return tidySpans(spans?.flatMap((s) => (s.start < end && s.end > start ? [{ ...s, start: Math.max(s.start, start) - start, end: Math.min(s.end, end) - start }] : [])), base, end - start) ?? []
}

// Words copied here carry their exact looks along too, for pasting into another text of Pixel Studio.
const OWN = 'data-pixel-words'

export function copiedPage(layer: { text: string; spans?: TextSpan[]; style: TextStyle }, start = 0, end = layer.text.length): string {
  const { text, style } = layer
  let spans = cutSpans(layer.spans, style, start, end)
  // Only some words of a line are just words: they don't bring along where their line stood.
  const lineEnd = text.indexOf('\n', start)
  const wholeLine = (start === 0 || text[start - 1] === '\n') && (lineEnd === -1 ? end === text.length : lineEnd <= end)
  if (!wholeLine) {
    const cut = lineEnd === -1 ? end - start : Math.min(end, lineEnd + 1) - start
    spans = spans.flatMap((span) => [
      ...(span.start < cut ? [{ start: span.start, end: Math.min(cut, span.end), style: withoutLine(span.style) }] : []),
      ...(span.end > cut ? [{ ...span, start: Math.max(cut, span.start) }] : []),
    ])
  }
  const own = escape(JSON.stringify({ text: text.slice(start, end), spans })).replaceAll('"', '&quot;')
  return `<div ${OWN}="${own}">${wordsToPage(text, layer.spans, style, start, end)}</div>`
}

function withoutLine(style: SpanStyle): SpanStyle {
  return Object.fromEntries(Object.entries(style).filter(([key]) => !(PARAGRAPH_KEYS as readonly string[]).includes(key)))
}

// The words in a copied page with their looks, for a text whose main style is `base`. Null when there
// is nothing more to them than the plain words.
export function pastedWords(html: string, plain: string, base: TextStyle): PastedWords | null {
  if (!html || typeof DOMParser === 'undefined') return null
  // A page read this way is only looked at: nothing in it runs and nothing is fetched.
  const page = new DOMParser().parseFromString(html, 'text/html')
  const copied = page.querySelectorAll(`[${OWN}]`)
  const own = copied.length === 1 && copied[0].getAttribute(OWN)
  const words = (own && ownWords(own, base)) || readPastedPage(page, nearestWeight(base.font, 700))
  if (!words || !words.spans.length || !saysTheSame(words, plain)) return null
  const text = words.text.replace(/\r\n?/g, '\n')
  const spans = tidySpans(words.spans, base, text.length)
  return spans ? { text, spans } : null
}

// Anyone can put anything on the clipboard, so it is checked like a file that is opened.
function ownWords(value: string, base: TextStyle): PastedWords | null {
  try {
    const { text, spans } = JSON.parse(value) as { text: unknown; spans: unknown }
    if (typeof text !== 'string' || !text) return null
    return { text, spans: checkSpans(spans, base, text.length) }
  } catch {
    return null
  }
}

// Puts words in place of the letters from `start` to `end`. They keep their own looks; a line that is
// already there keeps being the line it was.
export function putWords(layer: { text: string; spans?: TextSpan[]; style: TextStyle }, start: number, end: number, words: PastedWords): { text: string; spans: TextSpan[] | undefined; at: number } {
  const { text, style } = layer
  const after = text.slice(end)
  const next = text.slice(0, start) + words.text + after
  const lineStart = text.lastIndexOf('\n', start - 1) + 1
  const stop = text.indexOf('\n', end)
  const emptyLine = !text.slice(lineStart, start).trim() && !text.slice(end, stop === -1 ? text.length : stop).trim()
  let pasted = words.spans
  if (!emptyLine) {
    const kept = lookAt(layer.spans, lineStart < start ? lineStart : end)
    const line = Object.fromEntries(PARAGRAPH_KEYS.filter((key) => kept[key] !== undefined).map((key) => [key, kept[key]]))
    const cut = words.text.includes('\n') ? words.text.indexOf('\n') + 1 : words.text.length
    const first = styledPieces(words.spans, style, 0, cut).map((piece) => ({ start: piece.start, end: piece.end, style: { ...withoutLine(lookAt(words.spans, piece.start)), ...line } }))
    pasted = [...first, ...words.spans.flatMap((s) => (s.end > cut ? [{ ...s, start: Math.max(cut, s.start) }] : []))]
  }
  const by = start + words.text.length
  const spans = [
    ...cutSpans(layer.spans, style, 0, start),
    ...pasted.map((s) => ({ ...s, start: s.start + start, end: s.end + start })),
    ...cutSpans(layer.spans, style, end, text.length).map((s) => ({ ...s, start: s.start + by, end: s.end + by })),
  ]
  return { text: next, spans: tidySpans(spans, style, next.length), at: by }
}
