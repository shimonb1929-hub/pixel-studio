import { isNeutral } from './adjust.ts'
import { previewParts } from './adjustSession.ts'
import { drawWithEffects } from './effects.ts'
import { createCanvas, getContext2d, layerFromCanvas } from './document.ts'
import { polygonBounds, snapRect, unionRect, type Rect } from './geometry.ts'
import { drawHidden, drawLayerContent, layerBounds, layerPixels, partsOverlap } from './objects.ts'
import { layerVersion } from './pixelVersion.ts'
import { drawingScreen, sharpVersion } from './sharp.ts'
import { applyAffine, type Affine } from './transform.ts'
import type { DesignPage, EditorDocument, Layer, Viewport } from './types.ts'
import { paintPage } from './gradient.ts'
import { drawLayer } from './compose.ts'
import { fontsVersion } from '../text/fonts.ts'
import { wrapLayers } from '../text/wrapAround.ts'
import type { ChangedAreas } from './changedAreas.ts'

export const WORKSPACE_COLOR = '#e7e9ee'

// How much still shows of what hangs over the edge of the page.
export const OVER_THE_EDGE = 0.35

const CHECKER_SQUARE = 8
const checkerTiles = new Map<number, HTMLCanvasElement>()

const DOT_SPACING = 24
const dotTiles = new Map<number, HTMLCanvasElement>()

// A faint dot grid behind the design, so moving around feels like sliding over a table.
function dotTile(dpr: number): HTMLCanvasElement {
  let tile = dotTiles.get(dpr)
  if (!tile) {
    const size = Math.round(DOT_SPACING * dpr)
    tile = document.createElement('canvas')
    tile.width = tile.height = size
    const ctx = tile.getContext('2d')!
    ctx.fillStyle = 'rgba(27, 33, 48, 0.13)'
    ctx.beginPath()
    ctx.arc(size / 2, size / 2, Math.max(0.75, dpr * 0.85), 0, Math.PI * 2)
    ctx.fill()
    dotTiles.set(dpr, tile)
  }
  return tile
}

// Gray-and-white squares that show where the image is see-through.
function checkerTile(dpr: number): HTMLCanvasElement {
  let tile = checkerTiles.get(dpr)
  if (!tile) {
    const square = Math.round(CHECKER_SQUARE * dpr)
    tile = document.createElement('canvas')
    tile.width = tile.height = square * 2
    const ctx = tile.getContext('2d')!
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, square * 2, square * 2)
    ctx.fillStyle = '#e8eaee'
    ctx.fillRect(square, 0, square, square)
    ctx.fillRect(0, square, square, square)
    checkerTiles.set(dpr, tile)
  }
  return tile
}

// Two soft shadows lift the design off the table, under a white page.
function paintPageWithShadow(ctx: CanvasRenderingContext2D, left: number, top: number, width: number, height: number, dpr: number) {
  ctx.save()
  ctx.fillStyle = '#ffffff'
  ctx.shadowColor = 'rgba(16, 24, 40, 0.08)'
  ctx.shadowBlur = 4 * dpr
  ctx.shadowOffsetY = 1 * dpr
  ctx.fillRect(left, top, width, height)
  ctx.shadowColor = 'rgba(16, 24, 40, 0.10)'
  ctx.shadowBlur = 28 * dpr
  ctx.shadowOffsetY = 10 * dpr
  ctx.fillRect(left, top, width, height)
  ctx.restore()
}

// Blurring a shadow is slow, and the screen is drawn again many times a second while painting,
// zooming and scrolling. So the shadowed page is drawn once, small, and stretched to any size:
// its corners are copied as they are and its middle parts, which are the same all along, are
// stretched.
const shadowTiles = new Map<number, { canvas: HTMLCanvasElement; edge: number }>()

function shadowTile(dpr: number) {
  let tile = shadowTiles.get(dpr)
  if (!tile) {
    // How far the softest shadow reaches past the page, and then as far again inside it, so the
    // corners have faded out by the stretched middle.
    const reach = Math.ceil((28 * 1.5 + 10 + 2) * dpr)
    const edge = reach * 2
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = edge * 2 + 1
    paintPageWithShadow(canvas.getContext('2d')!, reach, reach, canvas.width - reach * 2, canvas.height - reach * 2, dpr)
    tile = { canvas, edge }
    shadowTiles.set(dpr, tile)
  }
  return tile
}

function drawPageShadow(ctx: CanvasRenderingContext2D, left: number, top: number, width: number, height: number, dpr: number) {
  const { canvas, edge } = shadowTile(dpr)
  const reach = edge / 2
  // A page smaller than the corners is quick to shadow directly.
  if (width < edge * 2 || height < edge * 2) {
    paintPageWithShadow(ctx, left, top, width, height, dpr)
    return
  }
  const x0 = left - reach
  const y0 = top - reach
  const w = width + reach * 2
  const h = height + reach * 2
  // Source and screen positions of the three columns and three rows.
  const src = [0, edge, edge + 1, canvas.width]
  const xs = [x0, x0 + edge, x0 + w - edge, x0 + w]
  const ys = [y0, y0 + edge, y0 + h - edge, y0 + h]
  ctx.save()
  ctx.imageSmoothingEnabled = false
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      ctx.drawImage(canvas, src[col], src[row], src[col + 1] - src[col], src[row + 1] - src[row], xs[col], ys[row], xs[col + 1] - xs[col], ys[row + 1] - ys[row])
    }
  }
  ctx.restore()
}

export interface Surface {
  // Size in CSS pixels; the canvas itself is width * dpr by height * dpr.
  width: number
  height: number
  dpr: number
}

export interface RenderPart {
  canvas: HTMLCanvasElement
  x: number
  y: number
  // When set, places the canvas through this transform instead of at x, y.
  transform?: Affine
  // Where the canvas changes, for a big picture being painted on: the screen then keeps a copy
  // at its own size and redraws only the changed parts of it.
  changes?: ChangedAreas
}

// Shrinking a big picture to the screen's size with good quality takes a while when it is done for
// every frame. While it's being painted on, a copy at the screen's size is kept instead, and only
// the parts that changed are shrunk again.
let screenCopy: { key: string; changes: ChangedAreas; canvas: HTMLCanvasElement; left: number; top: number } | null = null

let scratch: HTMLCanvasElement | null = null
function scratchCanvas(width: number, height: number): HTMLCanvasElement {
  scratch ??= document.createElement('canvas')
  if (scratch.width < width || scratch.height < height) {
    scratch.width = Math.max(scratch.width, width)
    scratch.height = Math.max(scratch.height, height)
  }
  return scratch
}

function drawScreenCopy(ctx: CanvasRenderingContext2D, part: RenderPart): boolean {
  const m = ctx.getTransform()
  const { width: w, height: h } = part.canvas
  if (!part.changes || part.transform || m.b !== 0 || m.c !== 0 || m.a <= 0 || m.d <= 0 || m.a >= 1 || m.d >= 1) return false
  // Where the picture lands in the screen's pixels.
  const x = m.a * part.x + m.e
  const y = m.d * part.y + m.f
  const left = Math.floor(x)
  const top = Math.floor(y)
  const cw = Math.ceil(x - left + m.a * w) + 1
  const ch = Math.ceil(y - top + m.d * h) + 1
  const key = [m.a, m.d, x - left, y - top, w, h, ctx.canvas.width, ctx.canvas.height].join('|')
  let copy = screenCopy
  const fresh = !copy || copy.key !== key || copy.changes !== part.changes || copy.canvas.width !== cw || copy.canvas.height !== ch
  if (fresh) {
    const canvas = copy?.canvas ?? document.createElement('canvas')
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw
      canvas.height = ch
    }
    copy = screenCopy = { key, changes: part.changes, canvas, left, top }
  }
  copy = copy!
  copy.left = left
  copy.top = top
  const c = copy.canvas.getContext('2d')!
  const changed = part.changes.take()
  c.imageSmoothingEnabled = true
  c.imageSmoothingQuality = 'high'
  if (fresh || changed === 'all') {
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.clearRect(0, 0, cw, ch)
    c.setTransform(m.a, 0, 0, m.d, x - left, y - top)
    c.drawImage(part.canvas, 0, 0)
  } else {
    c.setTransform(1, 0, 0, 1, 0, 0)
    for (const area of changed) {
      // The changed area in the copy's pixels, a pixel wider all round for the smoothing.
      const x0 = Math.max(0, Math.floor(x - left + m.a * area.x) - 1)
      const y0 = Math.max(0, Math.floor(y - top + m.d * area.y) - 1)
      const x1 = Math.min(cw, Math.ceil(x - left + m.a * (area.x + area.width)) + 1)
      const y1 = Math.min(ch, Math.ceil(y - top + m.d * (area.y + area.height)) + 1)
      if (x1 <= x0 || y1 <= y0) continue
      c.clearRect(x0, y0, x1 - x0, y1 - y0)
      // The same part of the picture, kept inside it.
      const sx0 = Math.max(0, (x0 - (x - left)) / m.a)
      const sy0 = Math.max(0, (y0 - (y - top)) / m.d)
      const sx1 = Math.min(w, (x1 - (x - left)) / m.a)
      const sy1 = Math.min(h, (y1 - (y - top)) / m.d)
      if (sx1 <= sx0 || sy1 <= sy0) continue
      // Copied out at full size first: shrinking straight from a big canvas that keeps changing
      // costs nearly as much as shrinking all of it.
      const ix0 = Math.floor(sx0)
      const iy0 = Math.floor(sy0)
      const iw = Math.ceil(sx1) - ix0
      const ih = Math.ceil(sy1) - iy0
      const piece = scratchCanvas(iw, ih)
      const p = piece.getContext('2d')!
      p.clearRect(0, 0, iw, ih)
      p.drawImage(part.canvas, ix0, iy0, iw, ih, 0, 0, iw, ih)
      c.drawImage(piece, sx0 - ix0, sy0 - iy0, sx1 - sx0, sy1 - sy0, x - left + sx0 * m.a, y - top + sy0 * m.d, (sx1 - sx0) * m.a, (sy1 - sy0) * m.d)
    }
  }
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(copy.canvas, left, top)
  ctx.restore()
  return true
}

// Shown in place of a layer while it's being painted on, moved, resized or adjusted: either
// pictures to draw, or a changed copy of the layer, or changed copies of several layers.
// `copy`: the changed layers are new copies, shown just above the originals, which stay as they are
// (while dragging out a copy).
export type LayerOverride = { layerId: string; parts: RenderPart[] } | { layerId: string; layer: Layer; copy?: boolean } | { layers: Map<string, Layer>; copy?: boolean }

// Adjusted layers are shown with just the detail the screen needs, worked out again only when the
// layer, its pixels, the zoom or the design's size change.
const adjustedParts = new WeakMap<Layer, { key: string; parts: RenderPart[] }>()

function adjustedOnScreen(doc: EditorDocument, layer: Layer, screenScale: number): RenderPart[] | null {
  if (!layer.adjust || isNeutral(layer.adjust)) return null
  const key = `${doc.width}x${doc.height}:${screenScale.toFixed(3)}:${layerVersion(layer)}:${sharpVersion()}`
  const cached = adjustedParts.get(layer)
  if (cached && cached.key === key) return cached.parts
  const parts = previewParts({ ...doc, selection: null }, layerPixels(layer), layer.adjust, screenScale)
  adjustedParts.set(layer, { key, parts })
  return parts
}

// The area pictures cover, in design pixels.
function partsBounds(parts: RenderPart[]): Rect {
  let bounds: Rect | null = null
  for (const part of parts) {
    const w = part.canvas.width
    const h = part.canvas.height
    if (!part.transform) {
      bounds = unionRect(bounds, { x: part.x, y: part.y, width: w, height: h })
      continue
    }
    const corners = [
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: 0, y: h },
      { x: w, y: h },
    ].map((p) => applyAffine(part.transform!, p))
    bounds = unionRect(bounds, polygonBounds(corners)!)
  }
  return bounds ?? { x: 0, y: 0, width: 0, height: 0 }
}

// What stands in for a layer's own pixels (being painted on, a part being moved), with the layer's
// adjustments over it, so it looks the same as it will when it's kept.
function partsAdjusted(doc: EditorDocument, layer: Layer, parts: RenderPart[], screenScale: number): RenderPart[] {
  if (!layer.adjust || isNeutral(layer.adjust) || parts.length === 0) return parts
  let picture: { canvas: HTMLCanvasElement; x: number; y: number } = parts[0]
  if (parts.length > 1 || parts[0].transform) {
    const { x, y, width, height } = snapRect(partsBounds(parts))
    const canvas = createCanvas(Math.max(1, width), Math.max(1, height))
    const ctx = getContext2d(canvas)
    ctx.translate(-x, -y)
    drawParts(ctx, parts)
    picture = { canvas, x, y }
  }
  return previewParts({ ...doc, selection: null }, layerFromCanvas(layer.name, picture.canvas, picture.x, picture.y), layer.adjust, screenScale)
}

// The design's layers, put together on their own, at screen size.
let pageBuffer: HTMLCanvasElement | null = null
function pageCanvas(width: number, height: number): HTMLCanvasElement {
  if (!pageBuffer) pageBuffer = document.createElement('canvas')
  if (pageBuffer.width !== width || pageBuffer.height !== height) {
    pageBuffer.width = width
    pageBuffer.height = height
  } else {
    pageBuffer.getContext('2d')!.clearRect(0, 0, width, height)
  }
  return pageBuffer
}

function drawParts(ctx: CanvasRenderingContext2D, parts: RenderPart[]) {
  for (const part of parts) {
    if (parts.length === 1 && drawScreenCopy(ctx, part)) continue
    if (!part.transform) {
      ctx.drawImage(part.canvas, part.x, part.y)
      continue
    }
    const { a, b, c, d, e, f } = part.transform
    ctx.save()
    ctx.transform(a, b, c, d, e, f)
    // Turned or resized pictures always need smoothing, whatever the zoom.
    ctx.imageSmoothingEnabled = true
    ctx.drawImage(part.canvas, 0, 0)
    ctx.restore()
  }
}

// The layers as they look right now, with the ones being changed shown changed. While something
// text flows around is moved or resized (or the text is), the text flows around it as it goes.
function shownLayers(layers: Layer[], override: LayerOverride | null | undefined): Layer[] {
  if (!override || 'parts' in override) return layers
  const changedOf = (l: Layer) => ('layers' in override ? override.layers.get(l.id) : override.layerId === l.id ? override.layer : undefined)
  const changed = override.copy
    ? layers.flatMap((l) => {
        const copy = changedOf(l)
        return copy ? [l, copy] : [l]
      })
    : layers.map((l) => changedOf(l) ?? l)
  return changed.some((l) => l.textWrap) ? wrapLayers(changed) : changed
}

// The page facing the open one in a book (pro: Spreads), drawn beside it: a picture of it, made
// again only when that page or the zoom changes.
export interface FacingPage {
  page: DesignPage
  side: 'left' | 'right'
}

let facingPicture: { page: DesignPage; scale: number; fonts: number; canvas: HTMLCanvasElement } | null = null

function pictureOfFacing(doc: EditorDocument, page: DesignPage, width: number, height: number): HTMLCanvasElement {
  const scale = width / page.width
  if (facingPicture && facingPicture.page === page && facingPicture.fonts === fontsVersion() && Math.abs(facingPicture.scale - scale) < 1e-9) return facingPicture.canvas
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.setTransform(scale, 0, 0, height / page.height, 0, 0)
  paintPage(ctx, page, page.width, page.height, undefined, '#ffffff')
  for (const layer of page.layers) {
    if (!layer.visible || layer.opacity <= 0) continue
    ctx.globalAlpha = layer.opacity
    drawLayer(ctx, doc, layer)
  }
  facingPicture = { page, scale, fonts: fontsVersion(), canvas }
  return canvas
}

// Where the facing page sits on screen, in CSS pixels.
export function facingRect(doc: EditorDocument, viewport: Viewport, facing: FacingPage): Rect {
  const width = facing.page.width * viewport.zoom
  const x = facing.side === 'left' ? viewport.panX - width : viewport.panX + doc.width * viewport.zoom
  return { x, y: viewport.panY, width, height: facing.page.height * viewport.zoom }
}

export function renderScene(
  ctx: CanvasRenderingContext2D,
  surface: Surface,
  doc: EditorDocument,
  viewport: Viewport,
  override?: LayerOverride | null,
  facing?: FacingPage | null,
  // While cropping, everything shows, so what was cropped off can be brought back.
  cropping = false,
): void {
  const { dpr } = surface
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.fillStyle = WORKSPACE_COLOR
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)

  // The document's rectangle in device pixels, snapped so its edges stay sharp.
  const left = Math.round(viewport.panX * dpr)
  const top = Math.round(viewport.panY * dpr)
  const width = Math.max(1, Math.round((viewport.panX + doc.width * viewport.zoom) * dpr) - left)
  const height = Math.max(1, Math.round((viewport.panY + doc.height * viewport.zoom) * dpr) - top)

  const dots = ctx.createPattern(dotTile(dpr), 'repeat')
  if (dots) {
    dots.setTransform(new DOMMatrix([1, 0, 0, 1, left, top]))
    ctx.fillStyle = dots
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  }

  if (facing) {
    const rect = facingRect(doc, viewport, facing)
    const fx = Math.round(rect.x * dpr)
    const fy = Math.round(rect.y * dpr)
    const fw = Math.max(1, Math.round((rect.x + rect.width) * dpr) - fx)
    const fh = Math.max(1, Math.round((rect.y + rect.height) * dpr) - fy)
    // Only when it's somewhere on screen.
    if (fx < ctx.canvas.width && fx + fw > 0 && fy < ctx.canvas.height && fy + fh > 0 && fw * fh < 64e6) {
      drawPageShadow(ctx, fx, fy, fw, fh, dpr)
      ctx.drawImage(pictureOfFacing(doc, facing.page, fw, fh), fx, fy, fw, fh)
    }
  }

  drawPageShadow(ctx, left, top, width, height, dpr)

  const pattern = ctx.createPattern(checkerTile(dpr), 'repeat')
  if (pattern) {
    pattern.setTransform(new DOMMatrix([1, 0, 0, 1, left, top]))
    ctx.fillStyle = pattern
    ctx.fillRect(left, top, width, height)
  }

  if (doc.background) {
    ctx.save()
    ctx.translate(left, top)
    ctx.scale(width / doc.width, height / doc.height)
    paintPage(ctx, doc, doc.width, doc.height)
    ctx.restore()
  }

  // Layers that mix with what's below need something real below them: on a see-through page they
  // are put together on their own first, so they never mix with the gray-and-white squares.
  const mixing = !doc.background && doc.layers.some((l) => l.visible && l.blend && l.blend !== 'normal')
  const page = mixing ? pageCanvas(width, height) : null
  const target = page ? page.getContext('2d')! : ctx
  target.save()
  target.setTransform(width / doc.width, 0, 0, height / doc.height, page ? 0 : left, page ? 0 : top)
  // Smooth when shrinking; show crisp square pixels when zoomed in.
  target.imageSmoothingEnabled = width < doc.width
  target.imageSmoothingQuality = 'high'
  const screenScale = width / doc.width
  // Pictures shown bigger get their sharp copies in the background (see sharp.ts).
  drawingScreen(() => {
    for (const layer of shownLayers(doc.layers, override)) {
      if (override && 'parts' in override && override.layerId === layer.id) {
        if (layer.visible && layer.opacity > 0) {
          target.globalAlpha = layer.opacity
          const parts = partsAdjusted(doc, layer, override.parts, screenScale)
          drawWithEffects(target, layer.effects, layer.blend, partsBounds(parts), (c) => drawHidden(c, layer, partsBounds(parts), (h) => drawParts(h, parts)), parts, 0)
        }
        continue
      }
      if (!layer.visible || layer.opacity <= 0) continue
      target.save()
      // A locked picture can't be pulled back onto the page, so what was cropped off is just gone.
      if (layer.locked && !cropping) {
        target.beginPath()
        target.rect(0, 0, doc.width, doc.height)
        target.clip()
      }
      target.globalAlpha = layer.opacity
      const adjusted = adjustedOnScreen(doc, layer, screenScale)
      if (adjusted) drawWithEffects(target, layer.effects, layer.blend, partsBounds(adjusted), (c) => drawParts(c, adjusted), adjusted, 0)
      // Effects are worked out again once a sharp copy is ready. (The screen's count never matches
      // a download's, so a download never reuses what the screen drew before the copy was ready.)
      else drawWithEffects(target, layer.effects, layer.blend, layerBounds(layer), (c) => drawLayerContent(c, layer), layer, layerVersion(layer) + (sharpVersion() + 1) * 1e6, { together: partsOverlap(layer) })
      target.restore()
    }
  })
  target.restore()
  if (page) ctx.drawImage(page, left, top)

  // What hangs over the edge won't be on the finished page, so it only shows faintly: enough to pick
  // it up and pull it back, while the page itself looks just like the download.
  const hangsOver = (b: Rect) => b.x < -1 || b.y < -1 || b.x + b.width > doc.width + 1 || b.y + b.height > doc.height + 1
  if (doc.layers.some((l) => l.visible && l.opacity > 0 && hangsOver(override && 'parts' in override && override.layerId === l.id ? partsBounds(override.parts) : layerBounds(l)))) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, ctx.canvas.width, ctx.canvas.height)
    ctx.rect(left, top, width, height)
    if (facing) {
      const rect = facingRect(doc, viewport, facing)
      ctx.rect(rect.x * dpr, rect.y * dpr, rect.width * dpr, rect.height * dpr)
    }
    ctx.globalAlpha = 1 - OVER_THE_EDGE
    ctx.fillStyle = WORKSPACE_COLOR
    ctx.fill('evenodd')
    ctx.restore()
  }

  ctx.strokeStyle = 'rgba(16, 24, 40, 0.10)'
  ctx.lineWidth = 1
  ctx.strokeRect(left - 0.5, top - 0.5, width + 1, height + 1)
}
