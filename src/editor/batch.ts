import { flattenDocument } from './compose.ts'
import { lookOf, withLook } from './copyLook.ts'
import { createCanvas, createDesignId, getContext2d, layerFromCanvas } from './document.ts'
import { EXPORT_FORMATS, stripExtension } from './fileNames.ts'
import { smartCropFrame } from './smartPhoto.ts'
import type { EditorDocument, Layer } from './types.ts'

// One change on many photos at once (what other programs call batch processing or actions):
// the same look, cut-out, shape and size for every photo, saved together.

export interface BatchRecipe {
  // The look of a photo in the design (its adjustments and effects) put on every photo.
  look: Layer | null
  // Everything around the main thing becomes see-through.
  cutOut: boolean
  // Cut to this shape (width divided by height), keeping the main thing in.
  shape: number | null
  // The longest side at most this many pixels.
  longest: number | null
  format: 'png' | 'jpeg' | 'webp'
  // 0–1, for JPG and WebP.
  quality: number
}

// Makes a picture smaller in a few halving steps, which keeps it sharp without jagged edges.
export function shrink(canvas: HTMLCanvasElement, longest: number): HTMLCanvasElement {
  const side = Math.max(canvas.width, canvas.height)
  if (side <= longest) return canvas
  const scale = longest / side
  const width = Math.max(1, Math.round(canvas.width * scale))
  const height = Math.max(1, Math.round(canvas.height * scale))
  let current = canvas
  while (current.width / 2 > width && current.height / 2 > height) {
    const half = createCanvas(Math.round(current.width / 2), Math.round(current.height / 2))
    const ctx = getContext2d(half)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(current, 0, 0, half.width, half.height)
    current = half
  }
  const out = createCanvas(width, height)
  const ctx = getContext2d(out)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(current, 0, 0, width, height)
  return out
}

function photoDocument(canvas: HTMLCanvasElement): EditorDocument {
  const layer = layerFromCanvas('Photo', canvas)
  return { id: createDesignId(), name: 'Photo', width: canvas.width, height: canvas.height, background: null, layers: [layer], activeLayerId: layer.id, selection: null }
}

// Cuts a photo to a shape, keeping the part that matters most.
function cutToShape(canvas: HTMLCanvasElement, ratio: number): HTMLCanvasElement {
  const doc = photoDocument(canvas)
  const frame = smartCropFrame(doc, ratio, { cx: canvas.width / 2, cy: canvas.height / 2, width: canvas.width, height: canvas.height, rotation: 0 })
  const width = Math.max(1, Math.round(Math.abs(frame.width)))
  const height = Math.max(1, Math.round(Math.abs(frame.height)))
  const out = createCanvas(width, height)
  getContext2d(out).drawImage(canvas, Math.round(frame.cx - width / 2), Math.round(frame.cy - height / 2), width, height, 0, 0, width, height)
  return out
}

// Puts the look on a photo, with everything it changes drawn in.
function withPhotoLook(canvas: HTMLCanvasElement, from: Layer): HTMLCanvasElement {
  const doc = photoDocument(canvas)
  const look = { ...lookOf(from), opacity: 1, blend: undefined }
  return flattenDocument({ ...doc, layers: [withLook(doc.layers[0], look)] })
}

// One photo done, the steps in the order that keeps it quickest and sharpest.
export async function changePhoto(photo: HTMLCanvasElement, recipe: BatchRecipe, cutOut: (canvas: HTMLCanvasElement) => Promise<HTMLCanvasElement | null>): Promise<HTMLCanvasElement> {
  let canvas = photo
  if (recipe.shape) canvas = cutToShape(canvas, recipe.shape)
  if (recipe.longest) canvas = shrink(canvas, recipe.longest)
  if (recipe.cutOut) canvas = (await cutOut(canvas)) ?? canvas
  if (recipe.look) canvas = withPhotoLook(canvas, recipe.look)
  if (recipe.format === 'jpeg') {
    // JPG can't be see-through, so see-through parts turn white.
    const white = createCanvas(canvas.width, canvas.height)
    const ctx = getContext2d(white)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, white.width, white.height)
    ctx.drawImage(canvas, 0, 0)
    canvas = white
  }
  return canvas
}

// The changed photo's file name: its own name with the new file type's ending.
export function changedName(name: string, format: BatchRecipe['format']): string {
  return `${stripExtension(name) || 'photo'}.${EXPORT_FORMATS[format].extension}`
}
