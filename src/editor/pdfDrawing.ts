import { isNeutral } from './adjust.ts'
import { hexToCmyk, normalizeHex } from './color.ts'
import { adjustedLayer, drawLayer } from './compose.ts'
import { createCanvas, getContext2d } from './document.ts'
import { effectsReach, hasEffects, type BlendMode } from './effects.ts'
import { intersectRect, unionRect, type Rect } from './geometry.ts'
import { paintPage } from './gradient.ts'
import { arrowHead, arrowWidth, canFill, fillRule, hasArrow, isLineShape, layerBounds, outlineCap, outlineDash, outlineIsPlain, outlineJoin, shapePath, type PathSink } from './objects.ts'
import type { PdfDrawing, PdfInkImage } from './pdf.ts'
import type { PdfLayout } from './pdfLayout.ts'
import { letterOutline } from './pdfLetters.ts'
import { tableParts } from './table.ts'
import type { EditorDocument, Layer, ShapeLayer, TextLayer } from './types.ts'
import { placeLetters } from '../text/letterPlaces.ts'

// A page for print shops, drawn the way professional programs save it: shapes and letters as real
// lines that print sharp at any size, every color in print inks (cyan, magenta, yellow, black), and
// only what has to be a picture (photos, painting, effects, soft fades, gradients and patterns) as a
// picture, at full print detail. Layers stay in their order, with how solid they are and how they
// mix, so the page prints just as it looks.

const n = (value: number) => String(Math.round(value * 1000) / 1000)

// A color as the four inks, ready for the PDF: "c m y k".
export function inks(hex: string): string {
  const { c, m, y, k } = hexToCmyk(normalizeHex(hex) ?? '#000000')
  return `${n(c / 100)} ${n(m / 100)} ${n(y / 100)} ${n(k / 100)}`
}

// How PDF names each way of mixing.
const PDF_BLEND: Record<BlendMode, string | undefined> = {
  normal: undefined,
  multiply: 'Multiply',
  screen: 'Screen',
  overlay: 'Overlay',
  'soft-light': 'SoftLight',
  'hard-light': 'HardLight',
  'color-dodge': 'ColorDodge',
  'color-burn': 'ColorBurn',
  darken: 'Darken',
  lighten: 'Lighten',
  difference: 'Difference',
  exclusion: 'Exclusion',
  hue: 'Hue',
  saturation: 'Saturation',
  color: 'Color',
  luminosity: 'Luminosity',
}

// Bézier handles this far along make a quarter circle.
const KAPPA = 0.5522847498

// A shape's outline written as PDF path commands.
export class PdfPath implements PathSink {
  d = ''
  moveTo(x: number, y: number) {
    this.d += `${n(x)} ${n(y)} m `
  }
  lineTo(x: number, y: number) {
    this.d += `${n(x)} ${n(y)} l `
  }
  bezierCurveTo(x1: number, y1: number, x2: number, y2: number, x: number, y: number) {
    this.d += `${n(x1)} ${n(y1)} ${n(x2)} ${n(y2)} ${n(x)} ${n(y)} c `
  }
  closePath() {
    this.d += 'h '
  }
  roundRect(x: number, y: number, w: number, h: number, radii?: number | DOMPointInit | (number | DOMPointInit)[]) {
    const r = Math.min(typeof radii === 'number' ? radii : 0, Math.abs(w) / 2, Math.abs(h) / 2)
    if (r <= 0) {
      this.d += `${n(x)} ${n(y)} ${n(w)} ${n(h)} re `
      return
    }
    const q = r * (1 - KAPPA)
    this.moveTo(x + r, y)
    this.lineTo(x + w - r, y)
    this.bezierCurveTo(x + w - q, y, x + w, y + q, x + w, y + r)
    this.lineTo(x + w, y + h - r)
    this.bezierCurveTo(x + w, y + h - q, x + w - q, y + h, x + w - r, y + h)
    this.lineTo(x + r, y + h)
    this.bezierCurveTo(x + q, y + h, x, y + h - q, x, y + h - r)
    this.lineTo(x, y + r)
    this.bezierCurveTo(x, y + q, x + q, y, x + r, y)
    this.closePath()
  }
  // Only whole ellipses are used for shapes.
  ellipse(cx: number, cy: number, rx: number, ry: number) {
    const kx = rx * KAPPA
    const ky = ry * KAPPA
    this.moveTo(cx + rx, cy)
    this.bezierCurveTo(cx + rx, cy + ky, cx + kx, cy + ry, cx, cy + ry)
    this.bezierCurveTo(cx - kx, cy + ry, cx - rx, cy + ky, cx - rx, cy)
    this.bezierCurveTo(cx - rx, cy - ky, cx - kx, cy - ry, cx, cy - ry)
    this.bezierCurveTo(cx + kx, cy - ry, cx + rx, cy - ky, cx + rx, cy)
    this.closePath()
  }
}

function matrixOps(m: DOMMatrix): string {
  return `${n(m.a)} ${n(m.b)} ${n(m.c)} ${n(m.d)} ${n(m.e)} ${n(m.f)} cm\n`
}

// Whether nothing on the layer needs it to be a picture: no effects, no soft fades, no adjustments.
function plainLayer(layer: Layer): boolean {
  return !layer.hide && !hasEffects(layer.effects) && (!layer.adjust || isNeutral(layer.adjust))
}

// Shapes filled with one color (or nothing) and outlined with one color are drawn as lines.
export function shapeIsLines(layer: ShapeLayer): boolean {
  if (!plainLayer(layer)) return false
  const fills = canFill(layer.geometry) && layer.fill.kind !== 'none'
  if (fills && layer.fill.kind !== 'color') return false
  // Outlines with a gradient, changing thickness, or sitting inside or outside the edge are pictures.
  return outlineIsPlain(layer.outline)
}

export function shapeOps(layer: ShapeLayer): string {
  const { geometry, fill, outline, box } = layer
  const w = Math.abs(box.width)
  const h = Math.abs(box.height)
  let ops = 'q\n' + matrixOps(new DOMMatrix().translate(box.cx, box.cy).rotate((box.rotation * 180) / Math.PI).scale(box.width < 0 ? -1 : 1, box.height < 0 ? -1 : 1))
  const path = shapePath(geometry, w, h, outline?.width ?? 0, new PdfPath()).d
  if (canFill(geometry) && fill.kind === 'color') ops += `${inks(fill.color)} k ${path}${fillRule(geometry) === 'evenodd' ? 'f*' : 'f'}\n`
  if (outline && outline.width > 0) {
    const dash = outlineDash(outline)
    const cap = { butt: 0, round: 1, square: 2 }[outlineCap(outline, isLineShape(geometry))]
    const join = { miter: 0, round: 1, bevel: 2 }[outlineJoin(outline)]
    ops += `${inks(outline.color)} K ${n(outline.width)} w ${join} j ${cap} J ${dash ? `[${dash.pattern.map(n).join(' ')}] 0 d` : '[] 0 d'}\n${path}S\n`
    if (hasArrow(geometry)) {
      const [tip, left, right] = arrowHead(geometry, arrowWidth(outline), w, h)
      ops += `${inks(outline.color)} k ${n(tip.x)} ${n(tip.y)} m ${n(left.x)} ${n(left.y)} l ${n(right.x)} ${n(right.y)} l h f\n`
    }
  }
  return ops + 'Q\n'
}

// Text in one color per letter is drawn as letters; text filled with a photo or a gradient is a
// picture, and so are small capitals (the browser makes them up when the font has none).
export function textIsLetters(layer: TextLayer): boolean {
  const smallCaps = layer.style.smallCaps || layer.spans?.some((span) => span.style.smallCaps)
  return plainLayer(layer) && !layer.photo && !layer.style.gradient && !smallCaps
}

// The text's letters from their fonts' outlines. Null when a letter's font can't be read, so the
// text comes as a picture instead and still prints right.
export async function textOps(layer: TextLayer): Promise<string | null> {
  if (!layer.text.trim()) return ''
  const placed = placeLetters(layer)
  let ops = 'q\n' + matrixOps(placed.matrix)
  for (const letter of placed.letters) {
    const outline = await letterOutline(letter.text, letter.style)
    if (!outline) return null
    if (!outline.path) continue
    const color = inks(letter.style.color)
    ops += 'q\n' + matrixOps(letter.matrix)
    ops += outline.bolder ? `${color} k ${color} K ${n(outline.bolder)} w 1 j [] 0 d ${outline.path}B\n` : `${color} k ${outline.path}f\n`
    ops += 'Q\n'
  }
  for (const bar of placed.bars) ops += `${inks(bar.color)} k ${n(bar.x)} ${n(bar.y)} ${n(bar.width)} ${n(bar.height)} re f\n`
  return ops + 'Q\n'
}

async function deflate(bytes: Uint8Array): Promise<Uint8Array> {
  const packed = new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()
  return new Uint8Array(await packed)
}

// A picture's pixels as print inks, and how solid each one is. Null when nothing shows.
export function toInks(rgba: Uint8ClampedArray): { inks: Uint8Array; alpha: Uint8Array | null } | null {
  const count = rgba.length / 4
  const out = new Uint8Array(count * 4)
  const alpha = new Uint8Array(count)
  let solid = true
  let any = false
  for (let i = 0, j = 0; i < count; i++, j += 4) {
    const a = rgba[j + 3]
    alpha[i] = a
    if (a < 255) solid = false
    if (a === 0) continue
    any = true
    const r = rgba[j] / 255
    const g = rgba[j + 1] / 255
    const b = rgba[j + 2] / 255
    const k = 1 - Math.max(r, g, b)
    if (k >= 1) {
      out[j + 3] = 255
      continue
    }
    const left = 1 - k
    out[j] = Math.round(((1 - r - k) / left) * 255)
    out[j + 1] = Math.round(((1 - g - k) / left) * 255)
    out[j + 2] = Math.round(((1 - b - k) / left) * 255)
    out[j + 3] = Math.round(k * 255)
  }
  if (!any) return null
  return { inks: out, alpha: solid ? null : alpha }
}

// Where a layer shows: its box, what its adjustments and effects reach, within the page.
function layerArea(doc: EditorDocument, layer: Layer, page: Rect): Rect | null {
  let bounds = layerBounds(layer)
  const adjusted = adjustedLayer(doc, layer)
  if (adjusted) bounds = unionRect(bounds, { x: adjusted.x, y: adjusted.y, width: adjusted.canvas.width, height: adjusted.canvas.height })!
  const reach = effectsReach(layer.effects)
  return intersectRect({ x: bounds.x - reach, y: bounds.y - reach, width: bounds.width + 2 * reach, height: bounds.height + 2 * reach }, page)
}

// A picture of part of the page at print detail, drawn by `draw` in design coordinates.
async function picture(area: Rect, scale: number, draw: (ctx: CanvasRenderingContext2D) => void): Promise<{ image: PdfInkImage; area: Rect } | null> {
  const x = Math.floor(area.x * scale) / scale
  const y = Math.floor(area.y * scale) / scale
  const width = Math.max(1, Math.ceil((area.x + area.width - x) * scale))
  const height = Math.max(1, Math.ceil((area.y + area.height - y) * scale))
  const canvas = createCanvas(width, height)
  const ctx = getContext2d(canvas)
  ctx.imageSmoothingQuality = 'high'
  ctx.setTransform(scale, 0, 0, scale, -x * scale, -y * scale)
  draw(ctx)
  const pixels = toInks(ctx.getImageData(0, 0, width, height).data)
  canvas.width = canvas.height = 0
  if (!pixels) return null
  const image: PdfInkImage = { width, height, data: await deflate(pixels.inks), ...(pixels.alpha ? { alpha: await deflate(pixels.alpha) } : {}) }
  // Lets the page breathe between pictures of a big poster.
  await new Promise((resolve) => setTimeout(resolve))
  return { image, area: { x, y, width: width / scale, height: height / scale } }
}

export async function pageDrawing(doc: EditorDocument, layout: PdfLayout): Promise<PdfDrawing> {
  const { area, imageBox, pageHeight, scale } = layout
  const k = imageBox.width / area.width
  const images: PdfInkImage[] = []
  const states: PdfDrawing['states'] = []
  const stateIndex = new Map<string, number>()
  // From the design (y down, in design pixels) to the page.
  let content = `q\n${matrixOps(new DOMMatrix([k, 0, 0, -k, imageBox.x - area.x * k, pageHeight - imageBox.y + area.y * k]))}${n(area.x)} ${n(area.y)} ${n(area.width)} ${n(area.height)} re W n\n`

  const place = (made: { image: PdfInkImage; area: Rect }) => {
    images.push(made.image)
    const { x, y, width, height } = made.area
    content += `q ${n(width)} 0 0 ${n(-height)} ${n(x)} ${n(y + height)} cm /Im${images.length - 1} Do Q\n`
  }

  if (doc.background) {
    if (doc.pageGradient) {
      const made = await picture(area, scale, (ctx) => paintPage(ctx, doc, doc.width, doc.height, area))
      if (made) place(made)
    } else {
      content += `${inks(doc.background)} k ${n(area.x)} ${n(area.y)} ${n(area.width)} ${n(area.height)} re f\n`
    }
  }

  for (const layer of doc.layers) {
    if (!layer.visible || layer.opacity <= 0) continue
    const blend = PDF_BLEND[layer.blend ?? 'normal']
    const mixed = layer.opacity < 1 || blend
    content += 'q\n'
    if (mixed) {
      const key = `${layer.opacity}|${blend ?? ''}`
      let index = stateIndex.get(key)
      if (index === undefined) {
        index = states.length
        states.push({ opacity: layer.opacity, ...(blend ? { blend } : {}) })
        stateIndex.set(key, index)
      }
      content += `/GS${index} gs\n`
    }
    let drawn: string | null = null
    if (layer.kind === 'shape' && shapeIsLines(layer)) drawn = shapeOps(layer)
    else if (layer.kind === 'text' && textIsLetters(layer)) drawn = await textOps(layer)
    else if (layer.kind === 'table' && plainLayer(layer)) {
      drawn = ''
      for (const part of tableParts(layer)) {
        const ops = part.kind === 'shape' && shapeIsLines(part) ? shapeOps(part) : part.kind === 'text' && textIsLetters(part) ? await textOps(part) : null
        if (ops === null) {
          drawn = null
          break
        }
        drawn += ops
      }
    }
    if (drawn !== null) content += drawn
    else {
      const where = layerArea(doc, layer, area)
      const made = where && (await picture(where, scale, (ctx) => drawLayer(ctx, doc, layer, { blend: false })))
      if (made) place(made)
    }
    content += 'Q\n'
  }
  content += 'Q\n'
  return { content, images, states }
}
