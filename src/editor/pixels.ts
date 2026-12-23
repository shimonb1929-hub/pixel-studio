import { hexToRgb } from './color.ts'
import { flattenDocument } from './compose.ts'
import { createCanvas, getContext2d } from './document.ts'
import { floodRegion, growRegion } from './flood.ts'
import { unionRect, type Rect } from './geometry.ts'
import { selectionInfo } from './selection.ts'
import { layerPixels } from './objects.ts'
import { markPixelsChanged, pixelVersion } from './pixelVersion.ts'
import type { EditorDocument, Layer, PixelLayer } from './types.ts'

// A piece of a layer, placed somewhere in the design.
export interface Piece {
  canvas: HTMLCanvasElement
  x: number
  y: number
}

// The selected part of a layer, or the whole layer when nothing is selected.
// Null if the selection is empty.
export function copySelected(source: Layer, doc: EditorDocument): Piece | null {
  // Shapes and resized pictures are copied as the pixels you see.
  const layer = layerPixels(source)
  if (!doc.selection) {
    const canvas = createCanvas(layer.canvas.width, layer.canvas.height)
    getContext2d(canvas).drawImage(layer.canvas, 0, 0)
    return { canvas, x: layer.x, y: layer.y }
  }
  const { mask, bounds } = selectionInfo(doc.selection, doc.width, doc.height)
  if (!bounds) return null
  const canvas = createCanvas(bounds.width, bounds.height)
  const ctx = getContext2d(canvas)
  ctx.drawImage(layer.canvas, layer.x - bounds.x, layer.y - bounds.y)
  // Put back afterwards: this can become a layer, and later painting on it expects a fresh context.
  ctx.save()
  ctx.globalCompositeOperation = 'destination-in'
  ctx.drawImage(mask, -bounds.x, -bounds.y)
  ctx.restore()
  return { canvas, x: bounds.x, y: bounds.y }
}

// The area an edit of the selection (or of the whole design, with no selection) can touch.
export function editArea(doc: EditorDocument): Rect | null {
  const design = { x: 0, y: 0, width: doc.width, height: doc.height }
  return doc.selection ? selectionInfo(doc.selection, doc.width, doc.height).bounds : design
}

// Painters for editor.paint: `ctx` belongs to the layer's canvas, in the layer's own coordinates.

export function clearSelected(ctx: CanvasRenderingContext2D, layer: PixelLayer, doc: EditorDocument): void {
  ctx.globalCompositeOperation = 'destination-out'
  if (doc.selection) ctx.drawImage(selectionInfo(doc.selection, doc.width, doc.height).mask, -layer.x, -layer.y)
  else ctx.fillRect(-layer.x, -layer.y, doc.width, doc.height)
}

export function fillSelected(ctx: CanvasRenderingContext2D, layer: PixelLayer, doc: EditorDocument, color: string): void {
  if (!doc.selection) {
    ctx.fillStyle = color
    ctx.fillRect(-layer.x, -layer.y, doc.width, doc.height)
    return
  }
  const { mask, bounds } = selectionInfo(doc.selection, doc.width, doc.height)
  if (!bounds) return
  // Color shaped like the selection, soft edges included, laid over the layer.
  const paint = createCanvas(bounds.width, bounds.height)
  const pctx = getContext2d(paint)
  pctx.drawImage(mask, -bounds.x, -bounds.y)
  pctx.globalCompositeOperation = 'source-in'
  pctx.fillStyle = color
  pctx.fillRect(0, 0, bounds.width, bounds.height)
  ctx.drawImage(paint, bounds.x - layer.x, bounds.y - layer.y)
}

// True if a canvas has no visible pixels at all.
export function isBlank(canvas: HTMLCanvasElement): boolean {
  const probe = createCanvas(Math.min(canvas.width, 256), Math.min(canvas.height, 256))
  const ctx = probe.getContext('2d', { willReadFrequently: true })!
  // A shrunken copy keeps any visible pixel visible enough to notice.
  ctx.drawImage(canvas, 0, 0, probe.width, probe.height)
  const data = ctx.getImageData(0, 0, probe.width, probe.height).data
  for (let i = 3; i < data.length; i += 4) if (data[i] !== 0) return false
  return true
}

// Finding what's drawn means reading every pixel, so the answer is kept until the pixels change.
const boundsCache = new WeakMap<HTMLCanvasElement, { version: number; x: number; y: number; bounds: Rect | null }>()

// Like contentBounds, remembered until the layer's pixels change or it moves.
export function cachedContentBounds(layer: PixelLayer): Rect | null {
  const version = pixelVersion(layer.canvas)
  const cached = boundsCache.get(layer.canvas)
  if (cached && cached.version === version) {
    const { bounds } = cached
    return bounds && { ...bounds, x: bounds.x + layer.x - cached.x, y: bounds.y + layer.y - cached.y }
  }
  const bounds = contentBounds(layer)
  boundsCache.set(layer.canvas, { version, x: layer.x, y: layer.y, bounds })
  return bounds
}

// The smallest rectangle around a layer's visible pixels, in design coordinates. Null if blank.
export function contentBounds(layer: PixelLayer): Rect | null {
  const bounds = canvasContentBounds(layer.canvas)
  return bounds && { ...bounds, x: bounds.x + layer.x, y: bounds.y + layer.y }
}

// The rows are read from the top and the bottom in bands, so a picture that fills its canvas (most
// photos) is answered after reading just a few rows. Each pixel is checked as one number.
const BAND = 64

function canvasContentBounds(canvas: HTMLCanvasElement): Rect | null {
  const { width, height } = canvas
  if (width === 0 || height === 0) return null
  const probe = createCanvas(width, Math.min(height, BAND))
  const ctx = probe.getContext('2d', { willReadFrequently: true })!
  // One band of rows, each pixel as one number with its alpha in the top byte.
  const band = (top: number): { rows: number; pixels: Uint32Array } => {
    const rows = Math.min(BAND, height - top)
    ctx.clearRect(0, 0, width, rows)
    ctx.drawImage(canvas, 0, top, width, rows, 0, 0, width, rows)
    return { rows, pixels: new Uint32Array(ctx.getImageData(0, 0, width, rows).data.buffer) }
  }
  const rowHas = (pixels: Uint32Array, row: number) => {
    const start = row * width
    for (let i = start, end = start + width; i < end; i++) if (pixels[i] > 0xffffff) return true
    return false
  }
  let minY = -1
  let maxY = -1
  let minX = width
  let maxX = -1
  // Each band read is remembered while the edges are found, so no band is read twice.
  const bands = new Map<number, Uint32Array>()
  const read = (top: number) => {
    let pixels = bands.get(top)
    if (!pixels) {
      pixels = band(top).pixels
      bands.set(top, pixels)
    }
    return pixels
  }
  for (let top = 0; top < height && minY < 0; top += BAND) {
    const pixels = read(top)
    const rows = Math.min(BAND, height - top)
    for (let r = 0; r < rows; r++) {
      if (rowHas(pixels, r)) {
        minY = top + r
        break
      }
    }
  }
  if (minY < 0) return null
  const lastBand = Math.floor((height - 1) / BAND) * BAND
  for (let top = lastBand; top >= 0 && maxY < 0; top -= BAND) {
    const pixels = read(top)
    const rows = Math.min(BAND, height - top)
    for (let r = rows - 1; r >= 0; r--) {
      if (rowHas(pixels, r)) {
        maxY = top + r
        break
      }
    }
  }
  // Left and right: only the parts of each row outside what's already found need checking.
  for (let top = Math.floor(minY / BAND) * BAND; top <= maxY; top += BAND) {
    const pixels = read(top)
    bands.delete(top)
    const from = Math.max(minY, top) - top
    const to = Math.min(maxY, top + BAND - 1) - top
    for (let r = from; r <= to; r++) {
      const start = r * width
      for (let x = 0; x < minX; x++) {
        if (pixels[start + x] > 0xffffff) {
          minX = x
          break
        }
      }
      for (let x = width - 1; x > maxX; x--) {
        if (pixels[start + x] > 0xffffff) {
          maxX = x
          break
        }
      }
      if (minX === 0 && maxX === width - 1) break
    }
    if (minX === 0 && maxX === width - 1) break
  }
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 }
}

// After a layer's pixels changed only inside `rect` (in the layer's own pixels), the area that has
// something drawn is worked out from the old one by reading just that part, instead of the whole
// layer. `after` holds the changed part as it is now. `grows` says nothing there got more
// see-through (painting). Otherwise the old answer still holds when the change stays clear of its
// edges: whatever made each edge is outside the change, so it is still there.
export function pixelsChangedIn(canvas: HTMLCanvasElement, rect: Rect, after: HTMLCanvasElement, grows: boolean, blankBefore = false): void {
  const cached = boundsCache.get(canvas)
  const version = pixelVersion(canvas)
  markPixelsChanged(canvas)
  const old = cached && cached.version === version ? cached : blankBefore ? { x: 0, y: 0, bounds: null } : null
  if (!old) return
  // The old answer in the canvas's own pixels.
  const before = old.bounds && { ...old.bounds, x: old.bounds.x - old.x, y: old.bounds.y - old.y }
  const inside = (a: number, from: number, size: number) => a >= from && a < from + size
  const touchesEdge =
    before &&
    (inside(before.y, rect.y, rect.height) ||
      inside(before.y + before.height - 1, rect.y, rect.height) ||
      inside(before.x, rect.x, rect.width) ||
      inside(before.x + before.width - 1, rect.x, rect.width))
  if (!grows && touchesEdge) return
  const added = canvasContentBounds(after)
  const now = added ? unionRect(before, { ...added, x: added.x + rect.x, y: added.y + rect.y }) : before
  boundsCache.set(canvas, { version: version + 1, x: 0, y: 0, bounds: now })
}

export interface FillPieces {
  // The area itself, painted over what's there.
  core: Piece
  // A one-pixel rim around it, slipped underneath what's already on the layer, so outlines keep
  // their soft edges and no pale gap is left along them.
  rim: Piece
}

// Works out the fill for a click at `point`: the connected area of similar color in what you see
// (all visible layers), kept inside the selection if there is one. Null if there's nothing to fill.
export function fillArea(doc: EditorDocument, point: { x: number; y: number }, color: string, tolerance: number): FillPieces | null {
  const px = Math.floor(point.x)
  const py = Math.floor(point.y)
  if (px < 0 || py < 0 || px >= doc.width || py >= doc.height) return null
  const flat = flattenDocument(doc)
  const pixels = flat.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, doc.width, doc.height).data
  const region = floodRegion(pixels, doc.width, doc.height, px, py, tolerance)
  if (!region) return null
  const grown = growRegion(region, doc.width, doc.height)
  const { x, y, width, height } = grown.bounds

  // How much of each pixel the selection allows, 0–255; everything when nothing is selected.
  let allowed: Uint8ClampedArray | null = null
  if (doc.selection) {
    const { mask } = selectionInfo(doc.selection, doc.width, doc.height)
    allowed = mask.getContext('2d', { willReadFrequently: true })!.getImageData(x, y, width, height).data
  }

  const { r, g, b } = hexToRgb(color)
  const core = new ImageData(width, height)
  const rim = new ImageData(width, height)
  let any = false
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      const i = (y + row) * doc.width + (x + col)
      if (!grown.mask[i]) continue
      const alpha = allowed ? allowed[(row * width + col) * 4 + 3] : 255
      if (alpha === 0) continue
      const target = region.mask[i] ? core : rim
      target.data.set([r, g, b, alpha], (row * width + col) * 4)
      // The rim only slips underneath the edges, so on its own it changes nothing you can see.
      if (target === core) any = true
    }
  }
  if (!any) return null
  const toPiece = (data: ImageData): Piece => {
    const canvas = createCanvas(width, height)
    getContext2d(canvas).putImageData(data, 0, 0)
    return { canvas, x, y }
  }
  return { core: toPiece(core), rim: toPiece(rim) }
}
