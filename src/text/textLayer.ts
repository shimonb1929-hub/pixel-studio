import { canvasGradient } from '../editor/gradient.ts'
import { photoPattern } from '../editor/photoFill.ts'
import { mapPath } from '../editor/path.ts'
import { boxPoint, type TransformBox } from '../editor/transform.ts'
import type { EditorDocument, Point, TextLayer, TextStyle } from '../editor/types.ts'
import { cssFont, fontReady, fontStack, fontsVersion, loadFont } from './fonts.ts'
import { firstStrongDirection, indexAt, layoutText, type LayoutSettings, type DropCap, type LineLooks, type ListKind, type TabGap, mainDirection, plainWidth, resolveAlign, type RangeWidth, type TextLayout, type TextMeasure } from './layout.ts'
import { PARAGRAPH_KEYS, paragraphLook, raiseShift, styleAt, styledPieces, tidySpans } from './spans.ts'
import { avoidSlots } from './avoid.ts'
import { curvedIndexAt, curvedText, isCurved, type CurvedText } from './textCurve.ts'
import { t } from '../i18n/i18n.ts'

// Text objects: measuring and laying them out with real fonts, drawing them, and keeping their
// box fitted to the text as it changes.

let measurer: CanvasRenderingContext2D | null = null

function measuringContext(): CanvasRenderingContext2D {
  if (!measurer) measurer = document.createElement('canvas').getContext('2d')!
  return measurer
}

const widths = new Map<string, number>()
const letters = new Map<string, { width: number; ascent: number }>()
const baselines = new Map<string, number>()
let probe: { box: HTMLDivElement; marker: HTMLSpanElement } | null = null

// Where the browser puts the baseline in a line of this font and height, measured on a hidden line
// laid out exactly like the typing box, so text never jumps when typing ends.
function measuredBaseline(style: TextStyle, lineHeight: number): number | undefined {
  if (typeof document === 'undefined' || !document.body) return undefined
  const key = `${fontsVersion()}|${cssFont(style)}|${lineHeight}`
  const known = baselines.get(key)
  if (known !== undefined) return known
  if (!probe) {
    const box = document.createElement('div')
    box.setAttribute('aria-hidden', 'true')
    box.style.cssText = 'position:fixed;left:-10000px;top:0;visibility:hidden;white-space:pre;pointer-events:none'
    box.textContent = 'Hgא'
    const marker = document.createElement('span')
    marker.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline'
    box.appendChild(marker)
    document.body.appendChild(box)
    probe = { box, marker }
  }
  const { box, marker } = probe
  box.style.fontFamily = fontStack(style.font)
  box.style.fontSize = `${style.size}px`
  box.style.fontWeight = String(style.weight)
  box.style.fontStyle = style.italic ? 'italic' : 'normal'
  box.style.lineHeight = `${lineHeight}px`
  const baseline = marker.getBoundingClientRect().top - box.getBoundingClientRect().top
  if (baselines.size > 2000) baselines.clear()
  baselines.set(key, baseline)
  return baseline
}

const breaks = new Map<string, number[]>()
let breakProbe: HTMLDivElement | null = null
// Words of letters and numbers only (no maqaf), maybe with a sign or two at the end, never wrap inside.
const PLAIN_WORD = /^(?!.*\u05be)[\p{Script=Latin}\p{Script=Hebrew}\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Arabic}\p{M}\p{Nd}]*[.,:;!?]*$/u

// Where the browser may wrap a line inside a word like "and/or", "בית-ספר" or a web address, found by
// letting it wrap the word in a box with no width.
function wordBreaks(word: string): number[] {
  if (PLAIN_WORD.test(word)) return []
  const known = breaks.get(word)
  if (known) return known
  if (!breakProbe) {
    breakProbe = document.createElement('div')
    breakProbe.setAttribute('aria-hidden', 'true')
    breakProbe.style.cssText = 'position:fixed;left:-10000px;top:0;width:0;visibility:hidden;white-space:pre-wrap;pointer-events:none;font:20px/40px sans-serif'
    breakProbe.dir = 'ltr'
    document.body.appendChild(breakProbe)
  }
  breakProbe.textContent = word
  const node = breakProbe.firstChild!
  const range = document.createRange()
  const found: number[] = []
  let at = 0
  let line = 0
  for (const letter of splitLetters(word)) {
    range.setStart(node, at)
    range.setEnd(node, at + letter.length)
    const { top } = range.getBoundingClientRect()
    if (at === 0) line = top
    else if (top > line + 20) {
      found.push(at)
      line = top
    }
    at += letter.length
  }
  if (breaks.size > 5000) breaks.clear()
  breaks.set(word, found)
  return found
}

// Measures text exactly as it will be drawn: same font, letter spacing and direction.
export function textMeasure(style: TextStyle): TextMeasure {
  // Asked for once for every few letters, so each look is made ready only once.
  const key = `${style.font}|${style.size}|${style.weight}|${style.italic}|${style.smallCaps}|${style.letterSpacing}|${style.lineHeight}`
  if (measuresFor !== fontsVersion() || measures.size > 500) {
    measures.clear()
    measuresFor = fontsVersion()
  }
  let measure = measures.get(key)
  if (!measure) measures.set(key, (measure = newMeasure(style)))
  return measure
}

const measures = new Map<string, TextMeasure>()
let measuresFor = -1

function newMeasure(style: TextStyle): TextMeasure {
  const ctx = measuringContext()
  const font = cssFont(style)
  const spacing = `${style.letterSpacing * style.size}px`
  ctx.font = font
  ctx.letterSpacing = spacing
  ctx.direction = 'ltr'
  const metrics = ctx.measureText('Hgא')
  const ascent = metrics.fontBoundingBoxAscent || style.size * 0.8
  const descent = metrics.fontBoundingBoxDescent || style.size * 0.2
  const prefix = `${fontsVersion()}|${font}|${spacing}|`
  return {
    ascent,
    descent,
    baseline: (lineHeight) => measuredBaseline(style, lineHeight) ?? (lineHeight - (ascent + descent)) / 2 + ascent,
    wordBreaks: typeof document === 'undefined' || !document.body ? undefined : wordBreaks,
    // One letter at any size, without letter spacing, for a big first letter.
    letter: (text, size) => {
      const key = `${prefix}letter|${size}|${text}`
      let found = letters.get(key)
      if (!found) {
        ctx.font = cssFont({ ...style, size })
        ctx.letterSpacing = '0px'
        ctx.direction = 'ltr'
        const m = ctx.measureText(text)
        found = { width: m.width, ascent: m.actualBoundingBoxAscent || size * 0.7 }
        if (letters.size > 2000) letters.clear()
        letters.set(key, found)
      }
      return found
    },
    width: (text, direction) => {
      const key = prefix + direction + text
      let width = widths.get(key)
      if (width === undefined) {
        ctx.font = font
        ctx.letterSpacing = spacing
        ctx.direction = direction
        width = ctx.measureText(text).width
        if (widths.size > 20000) widths.clear()
        widths.set(key, width)
      }
      return width
    },
  }
}

// Measures part of a text, each look with its own font: a bold word is measured bold.
function textWidth(layer: TextLayer): RangeWidth {
  if (!layer.spans?.length) return plainWidth(layer.text, textMeasure(layer.style))
  return (start, end, direction) =>
    styledPieces(layer.spans, layer.style, start, end).reduce((sum, piece) => sum + textMeasure(piece.style).width(layer.text.slice(piece.start, piece.end), direction), 0)
}

// Each look's font, so every letter is drawn with a font that has it.
export function eachFont(layer: TextLayer): { style: TextStyle; text: string }[] {
  const fonts = [{ style: layer.style, text: layer.text }, ...(layer.spans ?? []).map((span) => ({ style: { ...layer.style, ...span.style }, text: layer.text.slice(span.start, span.end) }))]
  // A list's markers are letters too.
  for (const list of listKinds(layer)) fonts.push({ style: layer.style, text: LIST_LETTERS[list] })
  return fonts
}

const MARKER_LETTERS = '0123456789.abcdefghijklmnopqrstuvwxyzאבגדהוזחטיכלמנסעפצקרשת'
const LIST_LETTERS = { bullet: '•–', number: MARKER_LETTERS, letter: MARKER_LETTERS }

function listKinds({ style, spans }: TextLayer): Set<ListKind> {
  return new Set([style.list, ...(spans ?? []).map((span) => span.style.list)].filter((list) => !!list) as ListKind[])
}

// How tall each row is where text flows around things: even rows, tall enough for its biggest words.
export function textRowHeight(layer: TextLayer): number {
  const biggest = Math.max(1, ...(layer.spans ?? []).map((span) => span.style.scale ?? 1))
  return layer.style.size * layer.style.lineHeight * biggest
}

// How bigger words make their lines taller (the way the typing box's lines grow around them), and
// how paragraphs lined up their own way do.
function lineLooks(layer: TextLayer): LineLooks | undefined {
  const { spans = [], style, text, emptyEnd } = layer
  if (!emptyEnd && !spans.some((span) => span.style.scale !== undefined || PARAGRAPH_KEYS.some((key) => span.style[key] !== undefined))) return undefined
  return {
    tall: (start, end) => {
      let above = 0
      let below = 0
      for (const span of spans) {
        if (span.end <= start || span.start >= end || !((span.style.scale ?? 1) > 1) || span.style.raise) continue
        const look = styleAt([span], style, span.start)
        const height = look.size * look.lineHeight
        const top = textMeasure(look).baseline!(height)
        above = Math.max(above, top)
        below = Math.max(below, height - top)
      }
      return above ? { above, below } : null
    },
    align: (start) => paragraphLook(spans, style, text, start, emptyEnd).align,
    paragraph: (start) => paragraphLook(spans, style, text, start, emptyEnd),
  }
}

// Where a box a story runs through starts or ends inside a paragraph: the paragraph still reads the
// way it began, and its last line here isn't the paragraph's last.
export function flowEdges({ flow, text }: TextLayer): Pick<LayoutSettings, 'lead' | 'goesOn' | 'continued' | 'whole'> {
  if (!flow) return {}
  const { full, start, end } = flow
  const edges: Pick<LayoutSettings, 'lead' | 'goesOn' | 'continued' | 'whole'> = { whole: mainDirection(full, 'auto') }
  if (start > 0 && full[start - 1] !== '\n') {
    edges.continued = true
    const lead = firstStrongDirection(full.slice(full.lastIndexOf('\n', start - 1) + 1, start))
    if (lead) edges.lead = lead
  }
  if (end < full.length && end > start && full[end - 1] !== '\n' && text) edges.goesOn = true
  return edges
}

const layouts = new WeakMap<TextLayer, { version: number; layout: TextLayout }>()

// The text laid out in lines, worked out again only when the text or a font changes.
export function textLayout(layer: TextLayer): TextLayout {
  const version = fontsVersion()
  const cached = layouts.get(layer)
  if (cached && cached.version === version) return cached.layout
  const width = Math.abs(layer.box.width)
  // A paragraph box keeps out of the pictures and shapes it flows around.
  const rowHeight = textRowHeight(layer)
  const rows = layer.wrap && !isCurved(layer) && layer.avoid?.length ? avoidSlots(layer.avoid, width, rowHeight, layer.style.size) : undefined
  // A big first letter only starts a story, never a box it runs on into.
  const settings = { ...layer.style, rowHeight, ...(layer.flow && layer.flow.start > 0 ? { dropCap: 0 } : {}), ...flowEdges(layer) }
  const layout = layoutText(layer.text, settings, layer.wrap && !isCurved(layer) ? width : null, textMeasure(layer.style), textWidth(layer), layer.flow?.count, rows, lineLooks(layer))
  layouts.set(layer, { version, layout })
  return layout
}

// The look of a text's big first letter: the first letter's own look, at the big size.
export function dropCapStyle(layer: TextLayer, cap: DropCap): TextStyle {
  const [first] = styledPieces(layer.spans, layer.style, 0, cap.end)
  return { ...(first?.style ?? layer.style), size: cap.size, letterSpacing: 0, raise: null }
}

// How far the big first letter is moved down in a line as tall as the room it keeps, so its
// baseline sits where it's drawn: for the typing box, which shows it the same way.
export function dropCapShift(layer: TextLayer, cap: DropCap): number {
  const style = dropCapStyle(layer, cap)
  const measured = measuredBaseline(style, cap.height)
  if (measured === undefined) return 0
  return cap.baseline - measured
}

// The text set on its curve, or null for straight text.
export function textCurve(layer: TextLayer): CurvedText | null {
  return curvedText(layer, textLayout(layer))
}

// From the curve's own space to the design: the box's middle, turn and flips.
export function curveMatrix(layer: TextLayer, curved: CurvedText): DOMMatrix {
  const { box } = layer
  return new DOMMatrix()
    .translate(box.cx, box.cy)
    .rotate((box.rotation * 180) / Math.PI)
    .scale(box.width < 0 ? -1 : 1, box.height < 0 ? -1 : 1)
    .translate(-curved.center.x, -curved.center.y)
}

// The box curved text shows in straight while it's being typed: the same middle and turn, the
// size of its straight lines.
export function straightBox(layer: TextLayer): TransformBox {
  if (!isCurved(layer)) return layer.box
  const layout = textLayout(layer)
  const { box } = layer
  return { ...box, width: Math.sign(box.width || 1) * Math.max(1, layout.width), height: Math.sign(box.height || 1) * layout.height }
}

// Draws curved text letter by letter, each turned to follow the curve.
function drawCurved(ctx: CanvasRenderingContext2D, layer: TextLayer, curved: CurvedText): void {
  const { box, style } = layer
  const w = Math.abs(box.width)
  const h = Math.abs(box.height)
  ctx.save()
  ctx.translate(box.cx, box.cy)
  ctx.rotate(box.rotation)
  ctx.scale(box.width < 0 ? -1 : 1, box.height < 0 ? -1 : 1)
  ctx.translate(-curved.center.x, -curved.center.y)
  ctx.letterSpacing = '0px'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  for (const glyph of curved.glyphs) {
    if (!glyph.text.trim()) continue
    const cos = Math.cos(glyph.angle)
    const sin = Math.sin(glyph.angle)
    ctx.save()
    ctx.translate(glyph.x, glyph.y)
    ctx.rotate(glyph.angle)
    ctx.font = cssFont(glyph.style)
    ctx.direction = glyph.rtl ? 'rtl' : 'ltr'
    if (layer.photo && glyph.style.color === style.color) {
      // The photo stays put across the whole text while each letter is turned on its own.
      const toLetter = new DOMMatrix().rotate((-glyph.angle * 180) / Math.PI).translate(-glyph.x, -glyph.y)
      ctx.fillStyle = photoPattern(ctx, layer.photo, w, h, curved.center.x, curved.center.y, toLetter)
    } else if (glyph.style.color !== style.color || !style.gradient) ctx.fillStyle = glyph.style.color
    else {
      // The gradient stays put across the whole text while each letter is turned on its own.
      const toLetter = (p: Point) => {
        const dx = p.x - glyph.x
        const dy = p.y - glyph.y
        return { x: dx * cos + dy * sin, y: -dx * sin + dy * cos }
      }
      ctx.fillStyle = canvasGradient(ctx, style.gradient, w, h, curved.center.x, curved.center.y, toLetter)
    }
    // Right to left, a letter starts from its right end.
    ctx.textAlign = glyph.rtl ? 'right' : 'left'
    ctx.fillText(glyph.text, glyph.rtl ? glyph.width : 0, 0)
    ctx.restore()
  }
  ctx.restore()
}

// How far drawn letters can reach past the text's box: tails of script letters, accents, italics.
export function textReach(layer: TextLayer): number {
  return layer.style.size * 0.6 * Math.max(1, ...(layer.spans ?? []).map((span) => span.style.scale ?? 1))
}

// How far the lines sit from the box's left edge. Normally none; if a font arrived after the box
// was fitted, the text keeps its place by its lined-up side.
export function lineShift(layer: TextLayer, layout: TextLayout): number {
  if (layer.wrap || isCurved(layer)) return 0
  const w = Math.abs(layer.box.width)
  const align = resolveAlign(layer.style.align, layout.direction)
  return align === 'right' ? w - layout.width : align === 'center' ? (w - layout.width) / 2 : 0
}

// Draws a text object in design coordinates.
export function drawText(ctx: CanvasRenderingContext2D, layer: TextLayer): void {
  const { box, style } = layer
  for (const font of eachFont(layer)) if (!fontReady(font.style, font.text)) void loadFont(font.style, font.text)
  const layout = textLayout(layer)
  const curved = curvedText(layer, layout)
  if (curved) return drawCurved(ctx, layer, curved)
  const w = Math.abs(box.width)
  const h = Math.abs(box.height)
  ctx.save()
  ctx.translate(box.cx, box.cy)
  ctx.rotate(box.rotation)
  ctx.scale(box.width < 0 ? -1 : 1, box.height < 0 ? -1 : 1)
  const shift = lineShift(layer, layout)
  ctx.translate(-w / 2 + shift, -h / 2)
  ctx.font = cssFont(style)
  ctx.letterSpacing = `${style.letterSpacing * style.size}px`
  // A photo or a gradient spans the whole box, so it runs across all the letters together.
  const fill = layer.photo
    ? photoPattern(ctx, layer.photo, w, h, w / 2 - shift, h / 2)
    : style.gradient
      ? canvasGradient(ctx, style.gradient, w, h, w / 2 - shift, h / 2)
      : style.color
  for (const bar of highlightBars(layer, layout)) {
    ctx.fillStyle = bar.color
    ctx.fillRect(bar.x, bar.y, bar.width, bar.height)
  }
  ctx.fillStyle = fill
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  // The big first letter, in its own look.
  if (layout.dropCap) {
    const cap = layout.dropCap
    const look = dropCapStyle(layer, cap)
    ctx.save()
    ctx.font = cssFont(look)
    ctx.letterSpacing = '0px'
    ctx.direction = 'ltr'
    if (look.color !== style.color) ctx.fillStyle = look.color
    ctx.fillText(cap.text, cap.x, cap.baseline)
    ctx.restore()
  }
  // A list's dots, numbers or letters, in the text's own look.
  const typedTo = layer.typedTo ?? Infinity
  for (const marker of layout.markers ?? []) {
    if (layout.lines[marker.line].start >= typedTo) continue
    ctx.direction = marker.direction
    ctx.fillText(marker.text, marker.x, marker.baseline)
  }
  for (const line of layout.lines) {
    // Each piece reads one way; they're placed left to right in the order they appear.
    let x = line.x
    for (const run of line.runs) {
      // A Tab draws only what fills its gap.
      if (run.tab) {
        if (run.start < typedTo) drawTabLeader(ctx, run.tab, x, line.baseline, style)
        x += run.width
        continue
      }
      ctx.direction = run.rtl ? 'rtl' : 'ltr'
      // Inside a piece, each look is drawn on its own; right to left, the first one is on the right.
      const looks = styledPieces(layer.spans, style, run.start, run.end)
      for (const look of run.rtl ? looks.reverse() : looks) {
        const piece = layer.text.slice(look.start, look.end)
        if (look.style !== style) {
          ctx.font = cssFont(look.style)
          ctx.letterSpacing = `${look.style.letterSpacing * look.style.size}px`
          // Words with a color of their own show it; the others keep the text's photo or gradient.
          ctx.fillStyle = look.style.color !== style.color ? look.style.color : fill
        }
        // A line with even edges is drawn word by word, each space widened by the same amount
        // (the browser's own word spacing is not to be trusted inside mixed-direction text).
        const baseline = line.baseline + raiseShift(look.style)
        const from = x
        for (const word of justifiedWords(piece, run.rtl, line.wordSpacing)) {
          if (word.text) ctx.fillText(word.text, x, baseline)
          x += (word.text ? ctx.measureText(word.text).width : 0) + word.extra
        }
        // Lines under or through the letters, as wide as the piece (spaces at a line's end left out).
        const trailing = piece.length - piece.trimEnd().length
        if ((look.style.underline || look.style.strike) && piece.trim()) {
          const end = trailing > 0 && !run.rtl ? x - ctx.measureText(piece.slice(-trailing)).width : x
          const start = trailing > 0 && run.rtl ? from + ctx.measureText(piece.slice(-trailing)).width : from
          for (const [y, thickness] of decorationLines(look.style, baseline)) ctx.fillRect(start, y - thickness / 2, end - start, thickness)
        }
        if (look.style !== style) {
          ctx.font = cssFont(style)
          ctx.letterSpacing = `${style.letterSpacing * style.size}px`
          ctx.fillStyle = fill
        }
      }
    }
    // A word broken at the line's end gets its hyphen, in the look of the letter before it.
    if (line.hyphen) {
      const look = styleAt(layer.spans, style, line.end - 1)
      ctx.save()
      ctx.direction = 'ltr'
      ctx.font = cssFont(look)
      if (look.color !== style.color) ctx.fillStyle = look.color
      ctx.fillText('-', x, line.baseline + raiseShift(look))
      ctx.restore()
    }
  }
  ctx.restore()
}

// The dots or line that fill a Tab's gap, starting `x` from the text's left.
export function drawTabLeader(ctx: CanvasRenderingContext2D, tab: TabGap, x: number, baseline: number, style: TextStyle): void {
  if (tab.leader === 'line') {
    const thickness = Math.max(1, style.size * 0.05)
    if (tab.to > tab.from) ctx.fillRect(x + tab.from, baseline - thickness, tab.to - tab.from, thickness)
  } else if (tab.dots) {
    ctx.save()
    ctx.direction = 'ltr'
    ctx.fillText(tab.dots, x + tab.from, baseline)
    ctx.restore()
  }
}

// A filled box in the text's own space: a line under letters, or the color behind them.
export interface TextBar {
  x: number
  y: number
  width: number
  height: number
  color: string
}

// The colors behind words, drawn before the letters. Each is as tall as the browser makes it while
// typing (from the font's highest point to its lowest), and runs on from word to word without a gap.
export function highlightBars(layer: TextLayer, layout: TextLayout): TextBar[] {
  const { style, spans, text } = layer
  if (!style.highlight && !spans?.some((span) => span.style.highlight)) return []
  const ctx = measuringContext()
  const bars: TextBar[] = []
  const add = (x: number, width: number, baseline: number, look: TextStyle) => {
    if (!look.highlight || width <= 0) return
    ctx.font = cssFont(look)
    const { fontBoundingBoxAscent: above, fontBoundingBoxDescent: below } = ctx.measureText('x')
    const y = baseline + raiseShift(look) - above
    const last = bars[bars.length - 1]
    if (last && last.color === look.highlight && Math.abs(last.x + last.width - x) < 0.01 && Math.abs(last.y - y) < 0.01 && Math.abs(last.height - above - below) < 0.01) last.width = x + width - last.x
    else bars.push({ x, y, width, height: above + below, color: look.highlight })
  }
  if (layout.dropCap) {
    const cap = layout.dropCap
    const look = dropCapStyle(layer, cap)
    ctx.font = cssFont(look)
    // Only as tall as the letter itself: its font's own room would cover the lines around it.
    const { actualBoundingBoxAscent: above, actualBoundingBoxDescent: below } = ctx.measureText(cap.text)
    if (look.highlight) bars.push({ x: cap.x, y: cap.baseline - above, width: cap.width, height: above + below, color: look.highlight })
  }
  for (const line of layout.lines) {
    let x = line.x
    for (const run of line.runs) {
      if (run.tab) {
        add(x, run.width, line.baseline, styleAt(spans, style, run.start))
        x += run.width
        continue
      }
      ctx.direction = run.rtl ? 'rtl' : 'ltr'
      const looks = styledPieces(spans, style, run.start, run.end)
      for (const look of run.rtl ? looks.reverse() : looks) {
        ctx.font = cssFont(look.style)
        ctx.letterSpacing = `${look.style.letterSpacing * look.style.size}px`
        const width = justifiedWords(text.slice(look.start, look.end), run.rtl, line.wordSpacing).reduce((sum, word) => sum + (word.text ? ctx.measureText(word.text).width : 0) + word.extra, 0)
        add(x, width, line.baseline, look.style)
        x += width
      }
    }
  }
  return bars
}

// Where the lines under and through letters go (their middles) and how thick they are.
export function decorationLines(style: TextStyle, baseline: number): [number, number][] {
  const thickness = Math.max(1, style.size * 0.06)
  const lines: [number, number][] = []
  if (style.underline) lines.push([baseline + style.size * 0.12, thickness])
  if (style.strike) lines.push([baseline - style.size * 0.3, thickness])
  return lines
}

const SPACES = /([ \u00a0]+)/

// A piece cut into its words and spaces, in the order they're drawn from left to right, each with
// the extra room its spaces get on a line with even edges. Without extra room it's one piece.
function justifiedWords(piece: string, rtl: boolean, wordSpacing: number): { text: string; extra: number }[] {
  if (!wordSpacing) return [{ text: piece, extra: 0 }]
  const words = piece.split(SPACES).map((text) => ({ text, extra: SPACES.test(text) ? text.length * wordSpacing : 0 }))
  return rtl ? words.reverse() : words
}

export interface PlacedGlyph {
  // One letter as people see it (a letter with its vowel marks stays together).
  text: string
  // Where it starts on its line and how wide it is, in design pixels.
  x: number
  width: number
}

export interface PlacedLine {
  baseline: number
  // The letters' size, when it isn't the text's own (a big first letter).
  size?: number
  // Left to right as they appear, so right-to-left words come last letter first.
  glyphs: PlacedGlyph[]
}

const graphemes = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null

function splitLetters(text: string): string[] {
  return graphemes ? [...graphemes.segment(text)].map((s) => s.segment) : Array.from(text)
}

// Where every letter of a text object is drawn, for text people can select in a PDF: the matrix
// from the text's own coordinates to the design (like drawText uses), and each line's letters.
export function placeText(layer: TextLayer): { matrix: DOMMatrix; lines: PlacedLine[] } {
  const { box, style } = layer
  const layout = textLayout(layer)
  const w = Math.abs(box.width)
  const h = Math.abs(box.height)
  const matrix = new DOMMatrix()
    .translate(box.cx, box.cy)
    .rotate((box.rotation * 180) / Math.PI)
    .scale(box.width < 0 ? -1 : 1, box.height < 0 ? -1 : 1)
    .translate(-w / 2 + lineShift(layer, layout), -h / 2)
  const ctx = measuringContext()
  const lines = layout.lines.flatMap((line): PlacedLine[] => {
    // Words of another size are a stretch of their own.
    const stretches: PlacedLine[] = [{ baseline: line.baseline, size: style.size, glyphs: [] }]
    const add = (glyph: PlacedGlyph, size: number) => {
      const last = stretches[stretches.length - 1]
      if (last.size === size) last.glyphs.push(glyph)
      else stretches.push({ baseline: line.baseline, size, glyphs: [glyph] })
    }
    // A list's marker is part of the line, so copied text keeps its numbers.
    const marker = layout.markers?.find((m) => layout.lines[m.line] === line)
    if (marker?.direction === 'ltr') add({ text: marker.text, x: marker.x, width: marker.width }, style.size)
    let x = line.x
    for (const run of line.runs) {
      if (run.tab) {
        x += run.width
        continue
      }
      ctx.direction = run.rtl ? 'rtl' : 'ltr'
      const looks = styledPieces(layer.spans, style, run.start, run.end)
      for (const look of run.rtl ? looks.reverse() : looks) {
        ctx.font = cssFont(look.style)
        ctx.letterSpacing = `${look.style.letterSpacing * look.style.size}px`
        // Word by word on a line with even edges, exactly as drawText draws it.
        for (const word of justifiedWords(layer.text.slice(look.start, look.end), run.rtl, line.wordSpacing)) {
          const total = word.text ? ctx.measureText(word.text).width : 0
          const letters = splitLetters(word.text)
          if (run.rtl) letters.reverse()
          const widths = letters.map((letter) => ctx.measureText(letter).width)
          // Letters measured one by one add up a little differently (joins, kerning), so they're
          // stretched to fill exactly the width that's drawn. Widened spaces share the extra room.
          const sum = widths.reduce((a, b) => a + b, 0)
          const fit = sum > 0 ? total / sum : 1
          const extra = letters.length ? word.extra / letters.length : 0
          letters.forEach((letter, i) => {
            const width = widths[i] * fit + extra
            add({ text: letter, x, width }, look.style.size)
            x += width
          })
        }
      }
    }
    if (marker?.direction === 'rtl') add({ text: marker.text, x: marker.x, width: marker.width }, style.size)
    return stretches
  })
  // The big first letter comes first, so copied text starts with it.
  const cap = layout.dropCap
  if (cap) lines.unshift({ baseline: cap.baseline, size: cap.size, glyphs: [{ text: cap.text, x: cap.x, width: cap.width }] })
  return { matrix, lines }
}

// A design point in the text's own coordinates: from its top-left corner, unturned and unflipped.
export function textLocalPoint(layer: TextLayer, point: Point): Point {
  const { box } = layer
  const dx = point.x - box.cx
  const dy = point.y - box.cy
  const cos = Math.cos(-box.rotation)
  const sin = Math.sin(-box.rotation)
  const x = (dx * cos - dy * sin) * (box.width < 0 ? -1 : 1)
  const y = (dx * sin + dy * cos) * (box.height < 0 ? -1 : 1)
  return { x: x + Math.abs(box.width) / 2, y: y + Math.abs(box.height) / 2 }
}

// The place in the text nearest a design point, for putting the cursor where someone clicked.
export function textIndexAt(layer: TextLayer, point: Point): number {
  const layout = textLayout(layer)
  const local = textLocalPoint(layer, point)
  const curved = curvedText(layer, layout)
  if (curved) {
    const { box } = layer
    return curvedIndexAt(curved, { x: local.x - Math.abs(box.width) / 2 + curved.center.x, y: local.y - Math.abs(box.height) / 2 + curved.center.y }, layer.text.length)
  }
  return indexAt(layer.text, layout, local.x - lineShift(layer, layout), local.y, textMeasure(layer.style), textWidth(layer))
}

// The side of the box that stays put while the text changes: where lines line up.
function anchorSide(layout: TextLayout, style: TextStyle): -1 | 0 | 1 {
  const align = resolveAlign(style.align, layout.direction)
  return align === 'right' ? 1 : align === 'center' ? 0 : -1
}

// A box of a new size whose `side` (-1 left, 0 middle, 1 right) and top stay where they were.
function keepSide(box: TransformBox, width: number, height: number, side: -1 | 0 | 1): TransformBox {
  const anchor = boxPoint(box, side, -1)
  const next = { ...box, width: Math.sign(box.width || 1) * width, height: Math.sign(box.height || 1) * height }
  const moved = boxPoint(next, side, -1)
  return { ...next, cx: next.cx + anchor.x - moved.x, cy: next.cy + anchor.y - moved.y }
}

// The text with its box fitted to it again after a change, keeping its lined-up side in place.
export function fitText(layer: TextLayer): TextLayer {
  const layout = textLayout(layer)
  const curved = curvedText(layer, layout)
  // Curved text keeps its middle in place: the arc grows or shrinks around it, and an edge it runs
  // along stays where it is.
  if (curved) return { ...layer, box: { ...layer.box, width: Math.sign(layer.box.width || 1) * curved.width, height: Math.sign(layer.box.height || 1) * curved.height } }
  const width = layer.wrap ? Math.abs(layer.box.width) : layout.width
  const box = keepSide(layer.box, width, layout.height, anchorSide(layout, layer.style))
  // Words inside a shape grow up and down from their middle.
  if (layer.middle) {
    const middle = boxPoint(box, 0, 0)
    const was = boxPoint(layer.box, 0, 0)
    const along = (was.x - middle.x) * -Math.sin(box.rotation) + (was.y - middle.y) * Math.cos(box.rotation)
    return { ...layer, box: { ...box, cx: box.cx - Math.sin(box.rotation) * along, cy: box.cy + Math.cos(box.rotation) * along } }
  }
  return { ...layer, box }
}

// New words typed on one line would run straight off the page. Once they reach the page's edge,
// they start wrapping there instead, the way a beginner expects; the side they started from stays put.
export function keepOnPage(layer: TextLayer, pageWidth: number): TextLayer {
  if (layer.wrap || layer.flow || layer.box.rotation !== 0) return layer
  const layout = textLayout(layer)
  const side = anchorSide(layout, layer.style)
  const left = layer.box.cx - Math.abs(layer.box.width) / 2
  const right = left + Math.abs(layer.box.width)
  if (left >= 0 && right <= pageWidth) return layer
  const anchor = side === -1 ? left : side === 1 ? right : layer.box.cx
  const room = side === -1 ? pageWidth - anchor : side === 1 ? anchor : 2 * Math.min(anchor, pageWidth - anchor)
  // Started near the edge, as when Hebrew is written from a click on the left: wrapped there it would be
  // a narrow column, so it slides onto the page instead, until it is a good part of the page wide.
  if (room < Math.max(layer.style.size * 3, pageWidth * 0.4)) {
    const width = Math.abs(layer.box.width)
    if (width <= pageWidth) return { ...layer, box: { ...layer.box, cx: Math.min(pageWidth - width / 2, Math.max(width / 2, layer.box.cx)) } }
    return fitText({ ...layer, wrap: true, box: { ...layer.box, cx: pageWidth / 2, width: Math.sign(layer.box.width || 1) * pageWidth } })
  }
  const box = keepSide(layer.box, room, Math.abs(layer.box.height), side)
  return fitText({ ...layer, wrap: true, box })
}

// Changes the text or how it looks, keeping the box fitted. A change to the whole text's look
// reaches every word: a word that had its own color takes the new one too.
export function changeText(layer: TextLayer, patch: Partial<Pick<TextLayer, 'text' | 'wrap' | 'spans'>> & { style?: Partial<TextStyle> }): TextLayer {
  const style = { ...layer.style, ...patch.style }
  let spans = 'spans' in patch ? patch.spans : layer.spans
  if (patch.style && spans) {
    const changed = Object.keys(patch.style)
    spans = spans.map((span) => ({ ...span, style: Object.fromEntries(Object.entries(span.style).filter(([key]) => !changed.includes(key))) }))
  }
  const next: TextLayer = { ...layer, ...patch, style, spans: tidySpans(spans, style, (patch.text ?? layer.text).length) }
  if (!next.spans) delete next.spans
  const fitted = fitText(next)
  // Bending or straightening keeps the text's middle where it was.
  if (isCurved(layer) !== isCurved(next)) return { ...fitted, box: { ...fitted.box, cx: layer.box.cx, cy: layer.box.cy } }
  return fitted
}

// The text placed in a box dragged with the handles: corners make the letters bigger or smaller,
// the side handles change where lines wrap.
export function textInBox(layer: TextLayer, box: TransformBox): TextLayer {
  // A box text runs on from keeps its letters' size: any handle just makes the box itself
  // bigger or smaller, and the text shared between the boxes moves along.
  if (layer.flow) return { ...layer, box, flow: { ...layer.flow, height: Math.max(1, Math.abs(box.height)) } }
  const oldWidth = Math.abs(layer.box.width) || 1
  const oldHeight = Math.abs(layer.box.height) || 1
  const scale = Math.abs(box.height) / oldHeight
  const resized = Math.abs(scale - 1) > 1e-6
  const widthChanged = Math.abs(Math.abs(box.width) - oldWidth) > 1e-6
  if (!resized && !widthChanged) return { ...layer, box }
  if (resized) {
    const style = { ...layer.style, size: Math.max(1, layer.style.size * scale) }
    // An edge the words run along grows with them.
    const along = layer.along && { ...layer.along, path: mapPath(layer.along.path, (p) => ({ x: p.x * scale, y: p.y * scale })) }
    const next: TextLayer = { ...layer, ...(along ? { along } : {}), style, box: { ...box, width: layer.wrap ? box.width : Math.sign(box.width || 1) * oldWidth * scale } }
    const fitted = fitText(next)
    // Centered on the dragged box, so the corner that was pulled meets the pointer.
    return { ...fitted, box: { ...fitted.box, cx: box.cx, cy: box.cy } }
  }
  // Only the width changed: the lines wrap to the new width and the top stays put.
  const wrapped = fitText({ ...layer, wrap: true, box: { ...box, width: Math.sign(box.width || 1) * Math.max(1, Math.abs(box.width)) } })
  return { ...wrapped, box: keepSide({ ...box, height: layer.box.height }, Math.abs(wrapped.box.width), Math.abs(wrapped.box.height), 0) }
}

// A short name for the Layers panel, from the text itself.
export function textName(text: string): string {
  const first = text.split('\n').find((line) => line.trim()) ?? ''
  const trimmed = first.trim().replace(/\s+/g, ' ')
  if (!trimmed) return t('Text')
  const letters = [...trimmed]
  return letters.length > 28 ? `${letters.slice(0, 27).join('')}…` : trimmed
}

// The box for new text, before anything is typed: a sliver centered on the point. The first letter
// decides which side stays there: the left for English, the right for Hebrew and Yiddish, so the
// text always starts where you clicked and grows the way it reads.
export function newTextBox(point: { x: number; y: number }, style: TextStyle): TransformBox {
  return { cx: point.x, cy: point.y, width: 1, height: style.size * style.lineHeight, rotation: 0 }
}

export { mainDirection }

// Waits until every font the design's text uses has loaded, so downloads never show a stand-in.
export async function loadDesignFonts(doc: EditorDocument): Promise<void> {
  await Promise.all(doc.layers.flatMap((layer) => (layer.kind === 'text' ? eachFont(layer).map((font) => loadFont(font.style, font.text)) : layer.kind === 'table' ? [loadFont(layer.style, layer.cells.flat().join('')), loadFont({ ...layer.style, weight: 700 }, layer.cells[0].join(''))] : [])))
}
