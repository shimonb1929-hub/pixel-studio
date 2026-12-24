import { createCanvas, getContext2d } from '../editor/document.ts'
import { usableSubject } from './blurBackground.ts'
import { findMainThing } from './blurBackgroundRender.ts'
import type { FoundMask } from './segment.ts'

const edges = new WeakMap<FoundMask, HTMLCanvasElement>()

// A photo (at any size) with everything around its main thing see-through.
export function cutFrom(source: HTMLCanvasElement, found: FoundMask): HTMLCanvasElement {
  let edge = edges.get(found)
  if (!edge) {
    edge = createCanvas(found.width, found.height)
    const ctx = getContext2d(edge)
    const pixels = ctx.createImageData(found.width, found.height)
    for (let i = 0; i < found.alpha.length; i++) pixels.data[i * 4 + 3] = found.alpha[i]
    ctx.putImageData(pixels, 0, 0)
    edges.set(found, edge)
  }
  const out = createCanvas(source.width, source.height)
  const ctx = getContext2d(out)
  // Put back afterwards: this can become a layer, and later painting on it expects a fresh context.
  ctx.save()
  ctx.drawImage(source, 0, 0)
  ctx.globalCompositeOperation = 'destination-in'
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(edge, 0, 0, source.width, source.height)
  ctx.restore()
  return out
}

// The main thing in a photo, with everything around it made see-through, found by the AI on this
// computer. Null when the AI can't tell what to keep.
export async function cutOutMainThing(source: HTMLCanvasElement, key: string): Promise<HTMLCanvasElement | null> {
  const found = await findMainThing(source, key)
  return usableSubject(found.mask) ? cutFrom(source, found) : null
}
