import bidiFactory from 'bidi-js'
import type { TextLayer, TextStyle } from '../editor/types.ts'
import { cssFont } from './fonts.ts'
import { raiseShift, styleAt, styledPieces } from './spans.ts'
import { decorationLines, dropCapStyle, highlightBars, lineShift, textCurve, textLayout, type TextBar } from './textLayer.ts'

// Where every letter of a text is drawn, one by one, exactly as drawText draws it: for the
// print-shop PDF, which draws each letter from its font's own outline. Keep this in step with
// drawText in textLayer.ts.

export interface PlacedLetter {
  // One letter as people see it (with its vowel marks), as it's drawn: brackets right to left are
  // already turned the other way.
  text: string
  style: TextStyle
  // From the text's own space to where the letter's left end of its baseline sits, with the letter's
  // turn (curved text).
  matrix: DOMMatrix
  width: number
}

export interface PlacedText {
  // From the text's own space to the design.
  matrix: DOMMatrix
  letters: PlacedLetter[]
  // Lines under or through letters, and the colors behind them (drawn before the letters).
  bars: TextBar[]
  behind: TextBar[]
}

const bidi = bidiFactory()
const graphemes = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null

let measurer: CanvasRenderingContext2D | null = null
function measuring(): CanvasRenderingContext2D {
  if (!measurer) measurer = document.createElement('canvas').getContext('2d')!
  return measurer
}

// The letters of a piece in the order they show from left to right, the way the browser shows the
// piece in that reading direction: numbers inside right-to-left words keep reading left to right,
// and brackets turn around.
export function visualLetters(text: string, rtl: boolean): string[] {
  return lettersInOrder(text, rtl).map((letter) => letter.text)
}

interface LetterAt {
  text: string
  // Where the letter is in the text itself, and whether it reads from the right.
  from: number
  to: number
  rtl: boolean
}

function lettersInOrder(text: string, rtl: boolean): LetterAt[] {
  if (!text) return []
  const clusters = graphemes ? [...graphemes.segment(text)].map((s) => ({ text: s.segment, at: s.index })) : Array.from(text).map((c, i) => ({ text: c, at: i }))
  if (!rtl && !/[֐-ࣿיִ-﷿ﹰ-﻿]/.test(text)) return clusters.map((c) => ({ text: c.text, from: c.at, to: c.at + c.text.length, rtl: false }))
  const levels = bidi.getEmbeddingLevels(text, rtl ? 'rtl' : 'ltr')
  const mirrored = bidi.getMirroredCharactersMap(text, levels.levels)
  const order = bidi.getReorderedIndices(text, levels)
  const clusterOf = new Map<number, number>()
  clusters.forEach((c, i) => {
    for (let k = c.at; k < c.at + c.text.length; k++) clusterOf.set(k, i)
  })
  const seen = new Set<number>()
  const letters: LetterAt[] = []
  for (const index of order) {
    const cluster = clusterOf.get(index)
    if (cluster === undefined || seen.has(cluster)) continue
    seen.add(cluster)
    const c = clusters[cluster]
    let shown = ''
    for (let k = 0; k < c.text.length; k++) shown += mirrored.get(c.at + k) ?? c.text[k]
    letters.push({ text: shown, from: c.at, to: c.at + c.text.length, rtl: levels.levels[c.at] % 2 === 1 })
  }
  return letters
}

const SPACES = /([  ]+)/

// Like justifiedWords in textLayer.ts: words and spaces left to right, each space with its extra room.
function words(piece: string, rtl: boolean, wordSpacing: number): { text: string; extra: number }[] {
  if (!wordSpacing) return [{ text: piece, extra: 0 }]
  const parts = piece.split(SPACES).map((text) => ({ text, extra: SPACES.test(text) ? text.length * wordSpacing : 0 }))
  return rtl ? parts.reverse() : parts
}

// Lays out the letters of a piece drawn with fillText at x. Each takes the room it adds to the piece, so
// letters that sit closer together (like A and V) do so here too.
function placePiece(ctx: CanvasRenderingContext2D, text: string, rtl: boolean, x: number, baseline: number, style: TextStyle, out: PlacedLetter[]): number {
  const total = ctx.measureText(text).width
  const letters = lettersInOrder(text, rtl)
  const upTo = new Map<number, number>([[0, 0]])
  for (const { to } of letters) upTo.set(to, to === text.length ? total : ctx.measureText(text.slice(0, to)).width)
  const rooms = letters.map(({ from, to }) => upTo.get(to)! - (upTo.get(from) ?? 0))
  const sum = rooms.reduce((a, b) => a + b, 0)
  const fit = sum > 0 ? total / sum : 1
  let at = x
  letters.forEach((letter, i) => {
    const room = rooms[i] * fit
    // What brings two letters together comes before the second one, whichever way they read.
    const own = letter.rtl ? room : ctx.measureText(letter.text).width
    if (letter.text.trim()) out.push({ text: letter.text, style, matrix: new DOMMatrix().translate(at + room - own, baseline), width: own })
    at += room
  })
  return total
}

export function placeLetters(layer: TextLayer): PlacedText {
  const { box, style } = layer
  const layout = textLayout(layer)
  const w = Math.abs(box.width)
  const h = Math.abs(box.height)
  const letters: PlacedLetter[] = []
  const bars: TextBar[] = []
  const behind = highlightBars(layer, layout)
  const frame = new DOMMatrix()
    .translate(box.cx, box.cy)
    .rotate((box.rotation * 180) / Math.PI)
    .scale(box.width < 0 ? -1 : 1, box.height < 0 ? -1 : 1)

  const curved = textCurve(layer)
  if (curved) {
    for (const glyph of curved.glyphs) {
      if (!glyph.text.trim()) continue
      const [shown] = visualLetters(glyph.text, glyph.rtl)
      letters.push({ text: shown ?? glyph.text, style: glyph.style, matrix: new DOMMatrix().translate(glyph.x, glyph.y).rotate((glyph.angle * 180) / Math.PI), width: glyph.width })
    }
    return { matrix: frame.translate(-curved.center.x, -curved.center.y), letters, bars, behind: [] }
  }

  const ctx = measuring()
  ctx.font = cssFont(style)
  ctx.letterSpacing = `${style.letterSpacing * style.size}px`
  ctx.textAlign = 'left'
  if (layout.dropCap) {
    const cap = layout.dropCap
    const look = dropCapStyle(layer, cap)
    ctx.font = cssFont(look)
    ctx.letterSpacing = '0px'
    placePiece(ctx, cap.text, false, cap.x, cap.baseline, look, letters)
    ctx.font = cssFont(style)
    ctx.letterSpacing = `${style.letterSpacing * style.size}px`
  }
  for (const marker of layout.markers ?? []) placePiece(ctx, marker.text, marker.direction === 'rtl', marker.x, marker.baseline, style, letters)
  for (const line of layout.lines) {
    let x = line.x
    for (const run of line.runs) {
      // A Tab has no letters, only the dots or line that fill its gap, in the text's own look.
      if (run.tab) {
        const tab = run.tab
        if (tab.leader === 'line') {
          const thickness = Math.max(1, style.size * 0.05)
          if (tab.to > tab.from) bars.push({ x: x + tab.from, y: line.baseline - thickness, width: tab.to - tab.from, height: thickness, color: style.color })
        } else if (tab.dots) {
          ctx.direction = 'ltr'
          placePiece(ctx, tab.dots, false, x + tab.from, line.baseline, style, letters)
        }
        x += run.width
        continue
      }
      ctx.direction = run.rtl ? 'rtl' : 'ltr'
      const looks = styledPieces(layer.spans, style, run.start, run.end)
      for (const look of run.rtl ? looks.reverse() : looks) {
        const piece = layer.text.slice(look.start, look.end)
        ctx.font = cssFont(look.style)
        ctx.letterSpacing = `${look.style.letterSpacing * look.style.size}px`
        const baseline = line.baseline + raiseShift(look.style)
        const from = x
        for (const word of words(piece, run.rtl, line.wordSpacing)) {
          if (word.text) x += placePiece(ctx, word.text, run.rtl, x, baseline, look.style, letters)
          x += word.extra
        }
        const trailing = piece.length - piece.trimEnd().length
        if ((look.style.underline || look.style.strike) && piece.trim()) {
          const end = trailing > 0 && !run.rtl ? x - ctx.measureText(piece.slice(-trailing)).width : x
          const start = trailing > 0 && run.rtl ? from + ctx.measureText(piece.slice(-trailing)).width : from
          for (const [y, thickness] of decorationLines(look.style, baseline)) bars.push({ x: start, y: y - thickness / 2, width: end - start, height: thickness, color: look.style.color })
        }
        ctx.font = cssFont(style)
        ctx.letterSpacing = `${style.letterSpacing * style.size}px`
      }
    }
    // A word broken at the line's end gets its hyphen, in the look of the letter before it.
    if (line.hyphen) {
      const look = styleAt(layer.spans, style, line.end - 1)
      ctx.direction = 'ltr'
      ctx.font = cssFont(look)
      placePiece(ctx, '-', false, x, line.baseline + raiseShift(look), look, letters)
      ctx.font = cssFont(style)
    }
  }
  ctx.direction = 'ltr'
  return { matrix: frame.translate(-w / 2 + lineShift(layer, layout), -h / 2), letters, bars, behind }
}
