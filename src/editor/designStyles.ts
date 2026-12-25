import { createId } from './document.ts'
import type { Gradient } from './gradient.ts'
import type { LayerEffects } from './effects.ts'
import { allPages, changeEveryPage } from './pages.ts'
import type { EditorDocument, Layer, SavedTextStyle, ShapeFill, TextLayer, TextStyle } from './types.ts'
import { changeText } from '../text/textLayer.ts'
import { t } from '../i18n/i18n.ts'

// The design's own colors and text styles. Colors are kept to use again anywhere in the design,
// and changing one changes it everywhere it was used. A text style is a look kept under a name:
// texts that use it change together when the style changes.

export const MAX_DESIGN_COLORS = 18
export const MAX_TEXT_STYLES = 12

function same(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase()
}

export function designColors(doc: EditorDocument): string[] {
  return doc.colors ?? []
}

export function keepColor(doc: EditorDocument, hex: string): EditorDocument {
  const colors = designColors(doc)
  if (colors.some((c) => same(c, hex))) return doc
  return { ...doc, colors: [...colors, hex.toLowerCase()].slice(-MAX_DESIGN_COLORS) }
}

export function forgetColor(doc: EditorDocument, hex: string): EditorDocument {
  const colors = designColors(doc).filter((c) => !same(c, hex))
  const next: EditorDocument = { ...doc, colors }
  if (colors.length === 0) delete next.colors
  return next
}

// What each color turns into.
type Change = (color: string) => string

const onlyFrom = (from: string, to: string): Change => (color) => (same(color, from) ? to : color)

function swapGradient(gradient: Gradient, change: Change): Gradient {
  if (!gradient.stops.some((s) => change(s.color) !== s.color)) return gradient
  return { ...gradient, stops: gradient.stops.map((s) => ({ ...s, color: change(s.color) })) }
}

function swapEffects(effects: LayerEffects, change: Change): LayerEffects {
  const next = { ...effects }
  if (next.shadow) next.shadow = { ...next.shadow, color: change(next.shadow.color) }
  if (next.glow) next.glow = { ...next.glow, color: change(next.glow.color) }
  if (next.outline) next.outline = { ...next.outline, color: change(next.outline.color) }
  if (next.innerShadow) next.innerShadow = { ...next.innerShadow, color: change(next.innerShadow.color) }
  if (next.raised) next.raised = { ...next.raised, color: change(next.raised.color) }
  if (next.colorOver) next.colorOver = { ...next.colorOver, color: change(next.colorOver.color), to: next.colorOver.to && change(next.colorOver.to) }
  return next
}

function swapFill(fill: ShapeFill, change: Change): ShapeFill {
  if (fill.kind === 'color') return { ...fill, color: change(fill.color) }
  if (fill.kind === 'gradient') return { ...fill, gradient: swapGradient(fill.gradient, change) }
  if (fill.kind === 'pattern') {
    const { color, background } = fill.pattern
    if (change(color) === color && !(background && change(background) !== background)) return fill
    return { ...fill, pattern: { ...fill.pattern, color: change(color), background: background && change(background) } }
  }
  return fill
}

function swapTextStyle(style: TextStyle, change: Change): TextStyle {
  return { ...style, color: change(style.color), ...(style.highlight ? { highlight: change(style.highlight) } : {}), ...(style.gradient ? { gradient: swapGradient(style.gradient, change) } : {}) }
}

function recolorLayer(layer: Layer, change: Change): Layer {
  const effects = layer.effects ? { effects: swapEffects(layer.effects, change) } : {}
  if (layer.kind === 'shape') {
    return { ...layer, ...effects, fill: swapFill(layer.fill, change), outline: layer.outline && { ...layer.outline, color: change(layer.outline.color), ...(layer.outline.gradient ? { gradient: swapGradient(layer.outline.gradient, change) } : {}) } }
  }
  if (layer.kind === 'text') {
    const spans = layer.spans?.map((span) => {
      const { color, highlight } = span.style
      if (!color && !highlight) return span
      return { ...span, style: { ...span.style, ...(color ? { color: change(color) } : {}), ...(highlight ? { highlight: change(highlight) } : {}) } }
    })
    return { ...layer, ...effects, style: swapTextStyle(layer.style, change), ...(spans ? { spans } : {}) }
  }
  if (layer.kind === 'table') {
    const maybe = (color: string | null) => color && change(color)
    return {
      ...layer,
      ...effects,
      style: swapTextStyle(layer.style, change),
      background: maybe(layer.background),
      header: maybe(layer.header),
      stripes: maybe(layer.stripes),
      ...(layer.cellColors ? { cellColors: layer.cellColors.map((row) => row.map(maybe)) } : {}),
      lines: { ...layer.lines, color: change(layer.lines.color) },
    }
  }
  return { ...layer, ...effects }
}

// A fade covers the plain color kept below it, so that color isn't one anybody sees.
function withoutHiddenColor(layer: Layer): Layer {
  if (layer.kind === 'text' && layer.style.gradient) return { ...layer, style: { ...layer.style, color: layer.style.gradient.stops[0].color } }
  if (layer.kind === 'shape' && layer.outline?.gradient) return { ...layer, outline: { ...layer.outline, color: layer.outline.gradient.stops[0].color } }
  return layer
}

// The colors these things have, the most used first, and the things with other colors. A thing's own
// photo or painting keeps its pixels.
export function colorsOf(layers: Layer[]): string[] {
  const uses = new Map<string, number>()
  const count: Change = (color) => {
    const key = color.toLowerCase()
    uses.set(key, (uses.get(key) ?? 0) + 1)
    return color
  }
  for (const layer of layers) recolorLayer(withoutHiddenColor(layer), count)
  return [...uses].sort((a, b) => b[1] - a[1]).map(([color]) => color)
}

export function recolorLayers(doc: EditorDocument, ids: string[], colors: Map<string, string>): EditorDocument {
  const change: Change = (color) => colors.get(color.toLowerCase()) ?? color
  return { ...doc, layers: doc.layers.map((l) => (ids.includes(l.id) ? recolorLayer(l, change) : l)) }
}

// Every use of a color, on every page, becomes another color: shapes, outlines, letters, words with
// their own color, gradients, shadows and glows, the page itself, and the design's colors and text
// styles. Photos and drawings keep their pixels.
export function recolorEverywhere(doc: EditorDocument, from: string, to: string): EditorDocument {
  const change = onlyFrom(from, to.toLowerCase())
  const changed = changeEveryPage(doc, (page) => ({
    ...page,
    background: page.background && change(page.background),
    pageGradient: page.pageGradient ? swapGradient(page.pageGradient, change) : page.pageGradient,
    layers: page.layers.map((layer) => recolorLayer(layer, change)),
  }))
  const next: EditorDocument = { ...changed }
  if (doc.colors) {
    // Two saved colors that become the same are one color now.
    next.colors = [...new Set(doc.colors.map((c) => change(c)))]
  }
  if (doc.textStyles) next.textStyles = doc.textStyles.map((s) => ({ ...s, style: swapTextStyle(s.style, change) }))
  return next
}

// How many things on every page use a color, so the Color panel can say what will change.
export function colorUses(doc: EditorDocument, hex: string): number {
  let count = 0
  const check = (color: string | null | undefined) => {
    if (color && same(color, hex)) count++
  }
  const checkGradient = (gradient: Gradient | null | undefined) => gradient?.stops.forEach((s) => check(s.color))
  for (const page of allPages(doc)) {
    if (!page.pageGradient) check(page.background)
    checkGradient(page.pageGradient)
    for (const layer of page.layers) {
      check(layer.effects?.shadow?.color)
      check(layer.effects?.glow?.color)
      check(layer.effects?.outline?.color)
      check(layer.effects?.innerShadow?.color)
      check(layer.effects?.raised?.color)
      check(layer.effects?.colorOver?.color)
      check(layer.effects?.colorOver?.to)
      if (layer.kind === 'shape') {
        if (layer.fill.kind === 'color') check(layer.fill.color)
        if (layer.fill.kind === 'gradient') checkGradient(layer.fill.gradient)
        if (layer.fill.kind === 'pattern') {
          check(layer.fill.pattern.color)
          check(layer.fill.pattern.background)
        }
        check(layer.outline?.color)
      } else if (layer.kind === 'text') {
        if (layer.style.gradient) checkGradient(layer.style.gradient)
        else check(layer.style.color)
        check(layer.style.highlight)
        layer.spans?.forEach((span) => {
          check(span.style.color)
          check(span.style.highlight)
        })
      } else if (layer.kind === 'table') {
        check(layer.style.color)
        check(layer.background)
        check(layer.header)
        check(layer.stripes)
        layer.cellColors?.flat().forEach(check)
        if (layer.lines.kind !== 'none') check(layer.lines.color)
      }
    }
  }
  return count
}

// Text styles.

export function textStyles(doc: EditorDocument): SavedTextStyle[] {
  return doc.textStyles ?? []
}

export function findTextStyle(doc: EditorDocument, id: string | undefined): SavedTextStyle | undefined {
  return id ? textStyles(doc).find((s) => s.id === id) : undefined
}

// The parts of a text's look a style keeps. Which way it reads always comes from its own words.
// How far it bends belongs to the text itself, like which way it reads.
function lookOf(style: TextStyle): TextStyle {
  const { gradient, bend: _, ...rest } = style
  return { ...rest, direction: 'auto', ...(gradient ? { gradient } : {}) }
}

// What applying a style changes on a text.
export function lookPatch(look: TextStyle): Partial<TextStyle> {
  const { direction: _, bend: __, ...rest } = look
  return { ...rest, gradient: look.gradient ?? null, smallCaps: !!look.smallCaps, tabLeader: look.tabLeader ?? null, hyphenate: !!look.hyphenate, highlight: look.highlight ?? null, firstLine: look.firstLine ?? 0, stepIn: look.stepIn ?? 0 }
}

function sameGradientLook(a: Gradient | null | undefined, b: Gradient | null | undefined): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
}

// Whether a text still looks exactly like its style.
export function matchesStyle(style: TextStyle, look: TextStyle): boolean {
  return (
    style.font === look.font &&
    Math.abs(style.size - look.size) < 0.01 &&
    style.weight === look.weight &&
    style.italic === look.italic &&
    same(style.color, look.color) &&
    style.align === look.align &&
    Math.abs(style.letterSpacing - look.letterSpacing) < 1e-6 &&
    Math.abs(style.lineHeight - look.lineHeight) < 1e-6 &&
    Math.abs((style.paragraphSpace ?? 0) - (look.paragraphSpace ?? 0)) < 1e-6 &&
    Math.abs((style.firstLine ?? 0) - (look.firstLine ?? 0)) < 1e-6 &&
    Math.abs((style.stepIn ?? 0) - (look.stepIn ?? 0)) < 1e-6 &&
    (style.dropCap ?? 0) === (look.dropCap ?? 0) &&
    (style.highlight ?? null) === (look.highlight ?? null) &&
    !!style.smallCaps === !!look.smallCaps &&
    (style.tabLeader ?? null) === (look.tabLeader ?? null) &&
    !!style.hyphenate === !!look.hyphenate &&
    sameGradientLook(style.gradient, look.gradient)
  )
}

export function nextStyleName(doc: EditorDocument): string {
  const names = new Set(textStyles(doc).map((s) => s.name))
  for (let n = textStyles(doc).length + 1; ; n++) {
    const name = t('Style {number}', { number: n })
    if (!names.has(name)) return name
  }
}

function eachText(doc: EditorDocument, change: (layer: TextLayer) => TextLayer): EditorDocument {
  return changeEveryPage(doc, (page) => ({ ...page, layers: page.layers.map((layer) => (layer.kind === 'text' ? change(layer) : layer)) }))
}

// Styles opened from a project keep their ids, so a new one must not take one of theirs.
export function newStyleId(doc: EditorDocument): string {
  let id = createId('style')
  while (findTextStyle(doc, id)) id = createId('style')
  return id
}

// Keeps a text's look as a new style; the texts given use it from now on.
export function saveTextStyle(doc: EditorDocument, name: string, style: TextStyle, textIds: string[], id = newStyleId(doc)): EditorDocument {
  const saved: SavedTextStyle = { id, name, style: lookOf(style) }
  const next = textIds.length ? eachText(doc, (layer) => (textIds.includes(layer.id) ? { ...layer, styleId: id } : layer)) : doc
  return { ...next, textStyles: [...textStyles(doc), saved] }
}

// Gives texts a style's look, and links them to it.
export function applyTextStyle(doc: EditorDocument, styleId: string, textIds: string[]): EditorDocument {
  const saved = findTextStyle(doc, styleId)
  if (!saved) return doc
  return eachText(doc, (layer) => (textIds.includes(layer.id) ? { ...changeText(layer, { style: lookPatch(saved.style) }), styleId } : layer))
}

// Changes a style, and every text that uses it, on every page.
export function updateTextStyle(doc: EditorDocument, styleId: string, style: TextStyle): EditorDocument {
  const saved = findTextStyle(doc, styleId)
  if (!saved) return doc
  const look = lookOf(style)
  const next = eachText(doc, (layer) => (layer.styleId === styleId ? changeText(layer, { style: lookPatch(look) }) : layer))
  return { ...next, textStyles: textStyles(doc).map((s) => (s.id === styleId ? { ...s, style: look } : s)) }
}

export function renameTextStyle(doc: EditorDocument, styleId: string, name: string): EditorDocument {
  return { ...doc, textStyles: textStyles(doc).map((s) => (s.id === styleId ? { ...s, name } : s)) }
}

// Removes a style. Texts that used it keep how they look.
export function removeTextStyle(doc: EditorDocument, styleId: string): EditorDocument {
  const next = eachText(doc, (layer) => {
    if (layer.styleId !== styleId) return layer
    const { styleId: _, ...rest } = layer
    return rest
  })
  const left = textStyles(doc).filter((s) => s.id !== styleId)
  const result: EditorDocument = { ...next, textStyles: left }
  if (left.length === 0) delete result.textStyles
  return result
}

// How many texts on every page use a style.
export function styleUses(doc: EditorDocument, styleId: string): number {
  return allPages(doc).reduce((sum, page) => sum + page.layers.filter((l) => l.kind === 'text' && l.styleId === styleId).length, 0)
}
