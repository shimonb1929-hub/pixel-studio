import { isNeutral } from './adjust.ts'
import { adjustArea, renderAdjusted } from './adjustSession.ts'
import { createCanvas, getContext2d, layerFromCanvas, MAX_LAYER_SIDE } from './document.ts'
import { cropDocument } from './documentOps.ts'
import { intersectRect, unionRect, type Rect } from './geometry.ts'
import { tidyGroups } from './layers.ts'
import { drawWithEffects, effectsReach, type DrawOptions, type LayerEffects } from './effects.ts'
import { drawLayerContent, layerBounds, layerPixels, partsOverlap } from './objects.ts'
import { scaledSize } from './pictureSize.ts'
import { layerVersion } from './pixelVersion.ts'
import type { EditorDocument, Layer } from './types.ts'
import { paintPage } from './gradient.ts'

// Putting the design together at full detail: for downloads, previews, the fill bucket and the
// color picker.

interface Adjusted {
  canvas: HTMLCanvasElement
  x: number
  y: number
}

// Working out adjustments at full detail takes a moment, so the result is kept until the layer,
// its pixels or the design's size change.
const adjustedCache = new WeakMap<Layer, { key: string; result: Adjusted | null }>()

// A layer with its adjustments, as pixels at full detail: the canvas and where it sits. Null when
// the layer has no adjustments.
export function adjustedLayer(doc: EditorDocument, layer: Layer): Adjusted | null {
  if (!layer.adjust || isNeutral(layer.adjust)) return null
  const key = `${doc.width}x${doc.height}:${layerVersion(layer)}`
  const cached = adjustedCache.get(layer)
  if (cached && cached.key === key) return cached.result
  const pixels = layerPixels(layer)
  const whole = { ...doc, selection: null }
  const area = adjustArea(whole, pixels, layer.adjust)
  const result = area && { canvas: renderAdjusted(whole, pixels, layer.adjust, area, 1), x: area.x, y: area.y }
  adjustedCache.set(layer, { key, result })
  return result
}

// Draws a layer as it looks in the design: adjustments, effects and blend mode included, opacity
// left to the caller.
export function drawLayer(ctx: CanvasRenderingContext2D, doc: EditorDocument, layer: Layer, options?: DrawOptions): void {
  const adjusted = adjustedLayer(doc, layer)
  if (adjusted) {
    const { canvas, x, y } = adjusted
    const bounds = { x, y, width: canvas.width, height: canvas.height }
    drawWithEffects(ctx, layer.effects, layer.blend, bounds, (c) => c.drawImage(canvas, x, y), canvas, 0, options)
  } else {
    drawWithEffects(ctx, layer.effects, layer.blend, layerBounds(layer), (c) => drawLayerContent(c, layer), layer, layerVersion(layer), { ...options, together: partsOverlap(layer) })
  }
}

// Where a layer shows: its box, what its adjustments and effects reach, within the page.
export function layerArea(doc: EditorDocument, layer: Layer, page: Rect): Rect | null {
  let bounds = layerBounds(layer)
  const adjusted = adjustedLayer(doc, layer)
  if (adjusted) bounds = unionRect(bounds, { x: adjusted.x, y: adjusted.y, width: adjusted.canvas.width, height: adjusted.canvas.height })!
  const reach = effectsReach(layer.effects)
  return intersectRect({ x: bounds.x - reach, y: bounds.y - reach, width: bounds.width + 2 * reach, height: bounds.height + 2 * reach }, page)
}

// Merges the page and all visible layers into a single canvas. A see-through page stays
// see-through unless a color is given for it (JPG has no see-through).
// `scale` makes the picture bigger or smaller than the design, with words and shapes drawn again.
export function flattenDocument(doc: EditorDocument, seeThroughColor?: string, scale = 1): HTMLCanvasElement {
  const { width, height } = scaledSize(doc.width, doc.height, scale)
  const canvas = createCanvas(width, height)
  const ctx = getContext2d(canvas)
  if (scale !== 1) {
    ctx.setTransform(width / doc.width, 0, 0, height / doc.height, 0, 0)
    ctx.imageSmoothingQuality = 'high'
  }
  paintPage(ctx, doc, doc.width, doc.height, undefined, seeThroughColor)
  for (const layer of doc.layers) {
    if (!layer.visible || layer.opacity <= 0) continue
    ctx.globalAlpha = layer.opacity
    drawLayer(ctx, doc, layer)
  }
  return canvas
}

// Small pictures of a layer with each set of effects, on the page's color, for the ready-made
// effects. `aspect` is the pictures' width divided by their height.
export function effectThumbnails(doc: EditorDocument, layer: Layer, looks: LayerEffects[], maxSide: number, aspect: number): HTMLCanvasElement[] {
  // Adjustments are worked out once, not for every picture.
  const adjusted = adjustedLayer(doc, layer)
  const base: Layer = adjusted ? { ...layerPixels(layer), canvas: adjusted.canvas, x: adjusted.x, y: adjusted.y, adjust: null } : layer
  const reach = Math.max(0, ...looks.map(effectsReach))
  const bounds = layerBounds(base)
  let area = { x: bounds.x - reach, y: bounds.y - reach, width: bounds.width + 2 * reach, height: bounds.height + 2 * reach }
  // Long things (a line of text) show their middle part, big enough to see the effect.
  if (area.width > area.height * aspect) area = { ...area, x: area.x + (area.width - area.height * aspect) / 2, width: area.height * aspect }
  else if (area.height > area.width / aspect) area = { ...area, y: area.y + (area.height - area.width / aspect) / 2, height: area.width / aspect }
  const scale = Math.min(1, maxSide / Math.max(area.width, area.height, 1))
  const width = Math.max(1, Math.round(area.width * scale))
  const height = Math.max(1, Math.round(area.height * scale))
  return looks.map((effects) => {
    const canvas = createCanvas(width, height)
    const ctx = getContext2d(canvas)
    ctx.imageSmoothingQuality = 'high'
    ctx.setTransform(scale, 0, 0, scale, -area.x * scale, -area.y * scale)
    paintPage(ctx, doc, doc.width, doc.height, area)
    drawLayer(ctx, doc, { ...base, effects }, { blend: false })
    return canvas
  })
}

// Layers as one see-through picture, as they look on the design (adjustments, effects, softly
// hidden parts, how solid and how they mix included), and where it sits. Hidden layers are left
// out. Null when none show.
export function layersPicture(doc: EditorDocument, layers: Layer[]): { canvas: HTMLCanvasElement; x: number; y: number } | null {
  const joined = layers.filter((l) => l.visible)
  const area = shownArea(doc, joined)
  if (!area) return null
  const { x, y, width, height } = area
  const canvas = createCanvas(width, height)
  const ctx = getContext2d(canvas)
  // Undone afterwards, so later painting on the joined picture lands where it should.
  ctx.save()
  ctx.imageSmoothingQuality = 'high'
  ctx.translate(-x, -y)
  for (const layer of joined) {
    ctx.globalAlpha = layer.opacity
    drawLayer(ctx, doc, layer)
  }
  ctx.restore()
  return { canvas, x, y }
}

// Where layers show on the design, in whole pixels, with their shadows and glows. Null for none.
export function shownArea(doc: EditorDocument, layers: Layer[]): Rect | null {
  let area: Rect | null = null
  for (const l of layers) {
    // Adjustments like Blur can reach a little past the layer itself.
    const adjusted = adjustedLayer(doc, l)
    const bounds = adjusted ? unionRect(layerBounds(l), { x: adjusted.x, y: adjusted.y, width: adjusted.canvas.width, height: adjusted.canvas.height }) : layerBounds(l)
    const reach = effectsReach(l.effects)
    area = unionRect(area, { x: bounds.x - reach, y: bounds.y - reach, width: bounds.width + 2 * reach, height: bounds.height + 2 * reach })
  }
  if (!area) return null
  const x = Math.floor(area.x)
  const y = Math.floor(area.y)
  const width = Math.max(1, Math.min(MAX_LAYER_SIDE, Math.ceil(area.x + area.width) - x))
  const height = Math.max(1, Math.min(MAX_LAYER_SIDE, Math.ceil(area.y + area.height) - y))
  return { x, y, width, height }
}

// Only some of a design's layers, as a design of its own: just big enough for them, see-through
// around them. Null when none of them show.
export function pickedDocument(doc: EditorDocument, ids: string[]): EditorDocument | null {
  const layers = doc.layers.filter((l) => l.visible && ids.includes(l.id))
  const area = shownArea(doc, layers)
  if (!area) return null
  return cropDocument({ ...doc, layers, background: null, pageGradient: null, pages: undefined, pageIndex: undefined, layout: undefined, guides: undefined, selection: null, activeLayerId: layers[layers.length - 1].id }, area)
}

// Joins layers into one picture layer, as they look on the design, where the highest of them was.
// Hidden layers are left as they are. Returns null when fewer than two of them show.
export function mergeLayers(doc: EditorDocument, ids: string[], name: string): EditorDocument | null {
  const chosen = new Set(ids)
  const joined = doc.layers.filter((l) => chosen.has(l.id) && l.visible)
  if (joined.length < 2) return null
  const picture = layersPicture(doc, joined)
  if (!picture) return null
  const top = joined[joined.length - 1]
  const merged = layerFromCanvas(name, picture.canvas, picture.x, picture.y)
  const gone = new Set(joined.map((l) => l.id))
  // Parts of one group, joined, stay in it.
  const group = joined.every((l) => l.group?.id === top.group?.id) ? top.group : undefined
  const layers: Layer[] = []
  for (const layer of doc.layers) {
    if (layer === top) layers.push(group ? { ...merged, group } : merged)
    else if (!gone.has(layer.id)) layers.push(layer)
  }
  return tidyGroups({ ...doc, layers, activeLayerId: merged.id })
}
