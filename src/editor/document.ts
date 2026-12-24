import { containsRect, snapRect, unionRect, type Rect } from './geometry.ts'
import type { EditorDocument, Layer, PixelLayer } from './types.ts'
import { t } from '../i18n/i18n.ts'
import { pixelVersion } from './pixelVersion.ts'
import { wholePhoto } from './wholePhoto.ts'

// Browsers refuse or silently fail on canvases much larger than this.
export const MAX_DOCUMENT_SIDE = 10000

export type BackgroundFill = 'white' | 'black' | 'transparent'

const BACKGROUND_COLORS: Record<Exclude<BackgroundFill, 'transparent'>, string> = {
  white: '#ffffff',
  black: '#000000',
}

let nextId = 1
// Stories, notes, linked copies and things on every page keep their ids in saved designs, so ids made
// in another visit must not come up again.
const visit = Math.random().toString(36).slice(2, 10)

export function createId(prefix: string): string {
  return `${prefix}-${visit}-${nextId++}`
}

// Designs are kept in the browser between visits, so their ids must never repeat.
export function createDesignId(): string {
  // randomUUID only exists on secure (https or localhost) pages.
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
}

export function validateDocumentSize(width: number, height: number): string | null {
  if (!Number.isInteger(width) || !Number.isInteger(height)) {
    return t('Width and height must be whole numbers.')
  }
  if (width < 1 || height < 1) return t('Width and height must be at least 1 pixel.')
  if (width > MAX_DOCUMENT_SIDE || height > MAX_DOCUMENT_SIDE) {
    return t('Width and height can be at most {max} pixels.', { max: MAX_DOCUMENT_SIDE.toLocaleString('en-US') })
  }
  return null
}

export function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

export function getContext2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error(t('This browser could not create a drawing surface that large.'))
  return ctx
}

// A canvas keeps its context with whatever was last set on it (a turn, a blend, how see-through).
// Changing pixels of a picture that is already there starts from a plain one, whatever made the picture.
export function plainContext2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = getContext2d(canvas)
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.filter = 'none'
  return ctx
}

// Browsers can't make canvases much bigger than this on a side.
export const MAX_LAYER_SIDE = 16000

export function layerFromCanvas(name: string, canvas: HTMLCanvasElement, x = 0, y = 0): PixelLayer {
  return { id: createId('layer'), kind: 'raster', name, canvas, x, y, box: null, visible: true, opacity: 1, locked: false, adjust: null }
}

export function createLayer(name: string, width: number, height: number): PixelLayer {
  return layerFromCanvas(name, createCanvas(width, height))
}

// An exact copy, placed in the same spot. Shapes, text and photos inside shapes never change in place,
// so their copy can share them; pixels are copied, since painting changes them.
export function duplicateLayer(original: Layer): Layer {
  // A copy is its own thing, on this page only.
  const { everyPage: _, ...layer } = original
  const id = createId('layer')
  const name = t('{name} copy', { name: layer.name })
  if (layer.kind === 'text' && layer.flow) {
    // A copy of a box the text runs on through is ordinary text holding what the box showed.
    const { flow: __, ...plain } = layer
    return { ...plain, id, name, locked: false }
  }
  if (layer.kind !== 'raster') return { ...layer, id, name, locked: false }
  const canvas = createCanvas(layer.canvas.width, layer.canvas.height)
  getContext2d(canvas).drawImage(layer.canvas, 0, 0)
  const { whole: ___, ...rest } = layer
  const whole = wholePhoto(layer)
  // A cropped photo's copy can still be cropped another way.
  return { ...rest, id, name, locked: false, canvas, ...(whole ? { whole: { ...whole, part: canvas, version: pixelVersion(canvas) } } : {}) }
}

// The area a pixel layer's canvas covers, in design coordinates (before any resizing or turning).
export function layerRect(layer: PixelLayer): Rect {
  return { x: layer.x, y: layer.y, width: layer.canvas.width, height: layer.canvas.height }
}

// Returns a layer whose canvas covers the given area, growing a copy of it if needed.
// The original layer is left untouched, so undo can put it back.
export function coverRect(layer: PixelLayer, rect: Rect): PixelLayer {
  const current = layerRect(layer)
  if (containsRect(current, rect)) return layer
  let target = snapRect(unionRect(current, rect))
  // A layer dragged very far away would need a canvas too big for the browser; keep the area asked for.
  if (target.width > MAX_LAYER_SIDE || target.height > MAX_LAYER_SIDE) target = snapRect(rect)
  const canvas = createCanvas(target.width, target.height)
  getContext2d(canvas).drawImage(layer.canvas, layer.x - target.x, layer.y - target.y)
  const grown: PixelLayer = { ...layer, canvas, x: target.x, y: target.y }
  if (!layer.hide) return grown
  // Hidden parts are kept across the layer's pixels, so they're moved to stay where they were.
  const kept = layer.hide.rect
  const sx = layer.canvas.width / target.width
  const sy = layer.canvas.height / target.height
  return {
    ...grown,
    hide: {
      canvas: layer.hide.canvas,
      rect: { x: (layer.x - target.x) / target.width + kept.x * sx, y: (layer.y - target.y) / target.height + kept.y * sy, width: kept.width * sx, height: kept.height * sy },
    },
  }
}

// A new design is an empty page of a color (or see-through). Things are added on top of it as you
// go: painting makes its own drawing, so the eraser rubs out your drawing and never the page.
export function createBlankDocument(
  name: string,
  width: number,
  height: number,
  background: BackgroundFill,
  ppi?: number,
): EditorDocument {
  const color = background === 'transparent' ? null : BACKGROUND_COLORS[background]
  return { id: createDesignId(), name, width, height, background: color, layers: [], activeLayerId: '', selection: null, ...(ppi ? { ppi } : {}) }
}

// A picture opened as a design sits on a see-through page, so its own see-through parts stay that
// way. It starts locked, so arranging things on top never drags it along by accident; painting
// goes on a drawing above it.
export function createDocumentFromImage(
  name: string,
  image: CanvasImageSource,
  width: number,
  height: number,
): EditorDocument {
  const layer = createLayer(t('Picture'), width, height)
  getContext2d(layer.canvas).drawImage(image, 0, 0, width, height)
  return { id: createDesignId(), name, width, height, background: null, layers: [{ ...layer, locked: true }], activeLayerId: layer.id, selection: null }
}
