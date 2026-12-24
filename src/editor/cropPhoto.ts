import { createCanvas, getContext2d } from './document.ts'
import type { Rect } from './geometry.ts'
import { layerFrame, refitHide } from './objects.ts'
import { pixelVersion } from './pixelVersion.ts'
import { bestWindow } from './saliency.ts'
import { boxedLayer, photoSaliency } from './smartPhoto.ts'
import { applyAffine, boxMatrix, boxPoint, invertAffine, type TransformBox } from './transform.ts'
import type { PixelLayer } from './types.ts'
import { wholePhoto } from './wholePhoto.ts'

// Cropping just one photo on the design, and swapping it for another. The photo keeps the whole
// picture it was cropped from, so it can be cropped again later, bigger too, with nothing lost.

type Boxed = PixelLayer & { box: TransformBox }

interface PixelRect {
  x: number
  y: number
  width: number
  height: number
}

// The photo as it was before it was cropped, with the part that shows staying right where it is.
// A photo that wasn't cropped comes back as it is, in a box. Null when there's nothing on it.
export function uncropped(layer: PixelLayer): Boxed | null {
  const boxed = boxedLayer(layer)
  const whole = boxed && wholePhoto(boxed)
  if (!boxed) return null
  const { whole: _, ...rest } = boxed
  if (!whole) return rest
  const { box, canvas } = boxed
  const middle = applyAffine(boxMatrix(box, canvas.width, canvas.height), { x: whole.canvas.width / 2 - whole.x, y: whole.canvas.height / 2 - whole.y })
  const next: Boxed = {
    ...rest,
    canvas: whole.canvas,
    x: Math.round(middle.x - whole.canvas.width / 2),
    y: Math.round(middle.y - whole.canvas.height / 2),
    box: { ...box, cx: middle.x, cy: middle.y, width: (box.width / canvas.width) * whole.canvas.width, height: (box.height / canvas.height) * whole.canvas.height },
  }
  return layer.hide ? { ...next, hide: refitHide(layer.hide, layerFrame(boxed), layerFrame(next)) } : next
}

function upright(box: TransformBox): TransformBox {
  return { ...box, width: Math.abs(box.width), height: Math.abs(box.height) }
}

// The crop frame around what shows of a photo now.
export function photoFrame(layer: PixelLayer): TransformBox | null {
  const box = boxedLayer(layer)?.box
  return box ? upright(box) : null
}

// A crop frame kept inside the photo. With `keepShape`, it gets smaller instead of changing shape.
export function frameInside(photo: TransformBox, frame: TransformBox, keepShape: boolean): TransformBox {
  const full = upright(photo)
  let { width, height } = upright(frame)
  // The frame's middle, seen from the photo's middle, along the photo's own sides.
  const cos = Math.cos(-full.rotation)
  const sin = Math.sin(-full.rotation)
  const dx = frame.cx - full.cx
  const dy = frame.cy - full.cy
  let x = dx * cos - dy * sin
  let y = dx * sin + dy * cos
  if (keepShape) {
    const k = Math.min(1, full.width / width, full.height / height)
    width *= k
    height *= k
    x = Math.max(-(full.width - width) / 2, Math.min((full.width - width) / 2, x))
    y = Math.max(-(full.height - height) / 2, Math.min((full.height - height) / 2, y))
  } else {
    const clip = (middle: number, size: number, limit: number): [number, number] => {
      const from = Math.max(-limit / 2, Math.min(limit / 2 - 1, middle - size / 2))
      const to = Math.min(limit / 2, Math.max(from + 1, middle + size / 2))
      return [(from + to) / 2, to - from]
    }
    ;[x, width] = clip(x, width, full.width)
    ;[y, height] = clip(y, height, full.height)
  }
  const c = Math.cos(full.rotation)
  const s = Math.sin(full.rotation)
  return { cx: full.cx + x * c - y * s, cy: full.cy + x * s + y * c, width, height, rotation: full.rotation }
}

// The part of the picture a frame is around, in whole pixels of the picture.
function framedPixels(photo: Boxed, frame: TransformBox): PixelRect {
  const { width: w, height: h } = photo.canvas
  const toPixels = invertAffine(boxMatrix(photo.box, w, h))
  const a = applyAffine(toPixels, boxPoint(frame, -1, -1))
  const b = applyAffine(toPixels, boxPoint(frame, 1, 1))
  const left = Math.max(0, Math.min(w - 1, Math.round(Math.min(a.x, b.x))))
  const top = Math.max(0, Math.min(h - 1, Math.round(Math.min(a.y, b.y))))
  const right = Math.max(left + 1, Math.min(w, Math.round(Math.max(a.x, b.x))))
  const bottom = Math.max(top + 1, Math.min(h, Math.round(Math.max(a.y, b.y))))
  return { x: left, y: top, width: right - left, height: bottom - top }
}

function partOf(photo: Boxed, rect: PixelRect): Boxed {
  const { canvas, box } = photo
  if (rect.x === 0 && rect.y === 0 && rect.width === canvas.width && rect.height === canvas.height) return photo
  const part = createCanvas(rect.width, rect.height)
  getContext2d(part).drawImage(canvas, -rect.x, -rect.y)
  const middle = applyAffine(boxMatrix(box, canvas.width, canvas.height), { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 })
  return {
    ...photo,
    canvas: part,
    x: Math.round(middle.x - rect.width / 2),
    y: Math.round(middle.y - rect.height / 2),
    box: { ...box, cx: middle.x, cy: middle.y, width: (box.width / canvas.width) * rect.width, height: (box.height / canvas.height) * rect.height },
    whole: { canvas, x: rect.x, y: rect.y, part, version: pixelVersion(part) },
  }
}

// The photo cropped to a frame on the design (turned like the photo is).
export function cropPhoto(layer: PixelLayer, frame: TransformBox): PixelLayer {
  const photo = uncropped(layer)
  if (!photo) return layer
  const cropped = partOf(photo, framedPixels(photo, frame))
  return photo.hide ? { ...cropped, hide: refitHide(photo.hide, layerFrame(photo), layerFrame(cropped)) } : cropped
}

// A frame of the given shape (width ÷ height), as big as fits inside `within`, over the photo's
// main thing.
export function smartPhotoFrame(photo: Boxed, ratio: number, within: TransformBox): TransformBox {
  const full = upright(photo.box)
  const area = framedPixels(photo, within)
  const { width: w, height: h } = photo.canvas
  // The size of the frame in the picture's own pixels, which can be stretched on the design.
  const sx = full.width / w
  const sy = full.height / h
  const width = Math.min(area.width * sx, area.height * sy * ratio) / sx
  const height = (width * sx) / ratio / sy
  const found = bestWindow(photoSaliency(photo.canvas), width / w, height / h, { x: area.x / w, y: area.y / h, width: area.width / w, height: area.height / h })
  const middle = applyAffine(boxMatrix(photo.box, w, h), { x: (found.x + found.width / 2) * w, y: (found.y + found.height / 2) * h })
  return { cx: middle.x, cy: middle.y, width: width * sx, height: height * sy, rotation: full.rotation }
}

// The photo with round corners: 0 is square ones, 1 as round as they can be.
export function withRound(layer: PixelLayer, round: number): PixelLayer {
  const { round: _, ...square } = layer
  if (!(round > 0)) return layer.round ? square : layer
  const boxed = boxedLayer(square)
  return boxed ? { ...boxed, round: Math.min(1, round) } : layer
}

// The photo as a circle: cropped to a square around its main thing, as big as fits, with the
// roundest corners. It can be cropped again to show another part.
export function asCircle(layer: PixelLayer): PixelLayer {
  const place = photoFrame(layer)
  const photo = uncropped(layer)
  if (!place || !photo) return layer
  const square = Math.abs(place.width - place.height) < 1 ? place : smartPhotoFrame(photo, 1, place)
  return withRound(cropPhoto(layer, square), 1)
}

// Another picture in the photo's place: the same spot, size, turn, light and effects. It's cropped
// around its main thing where its shape is different, and can be cropped again to show another part.
export function swapPhoto(layer: PixelLayer, canvas: HTMLCanvasElement, name: string): PixelLayer {
  const place = photoFrame(layer)
  const old = boxedLayer(layer)
  if (!place || !old) return layer
  const k = Math.max(place.width / canvas.width, place.height / canvas.height)
  const { whole: _, character: __, ...rest } = old
  const full: Boxed = { ...rest, name, canvas, box: { ...place, width: canvas.width * k, height: canvas.height * k } }
  const frame = smartPhotoFrame(full, place.width / place.height, full.box)
  const cropped = partOf(full, framedPixels(full, frame))
  // Whole pixels can be a hair off the old shape; the photo fills exactly the same place.
  const swapped = { ...cropped, box: place }
  // The new photo isn't mirrored like the old one may have been, but the same side stays faded.
  return old.hide ? { ...swapped, hide: refitHide(old.hide, layerFrame(old), layerFrame(swapped)) } : swapped
}

// The photo filling a place exactly, cropped around its main thing. It can be cropped again to show
// another part.
export function photoInPlace(layer: PixelLayer, { x, y, width, height }: Rect): PixelLayer {
  const photo = uncropped(layer)
  if (!photo) return layer
  const k = Math.max(width / photo.canvas.width, height / photo.canvas.height)
  const flip = (size: number) => (size < 0 ? -1 : 1)
  const place: TransformBox = { cx: x + width / 2, cy: y + height / 2, width: width * flip(photo.box.width), height: height * flip(photo.box.height), rotation: 0 }
  const full: Boxed = { ...photo, box: { ...place, width: photo.canvas.width * k * flip(photo.box.width), height: photo.canvas.height * k * flip(photo.box.height) } }
  const cropped = cropPhoto(full, smartPhotoFrame(full, width / height, full.box))
  // Whole pixels can be a hair off the place's shape; the photo fills it exactly.
  return { ...cropped, box: place }
}

// The photo as a background: as big as the page (what sticks out past its edges doesn't show).
export function fillPageBox(box: TransformBox, page: { width: number; height: number }): TransformBox {
  const quarter = Math.round(box.rotation / (Math.PI / 2))
  const side = quarter % 2 !== 0
  const width = Math.abs(side ? box.height : box.width) || 1
  const height = Math.abs(side ? box.width : box.height) || 1
  const k = Math.max(page.width / width, page.height / height)
  return { cx: page.width / 2, cy: page.height / 2, width: box.width * k, height: box.height * k, rotation: (quarter * Math.PI) / 2 }
}
