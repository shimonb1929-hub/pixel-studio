import { createCanvas, getContext2d } from '../editor/document.ts'
import { AI_PICTURE_SIDE, findThing } from './segment.ts'

// The main thing in a photo, with everything around it made see-through, found by the AI on this
// computer. Null when the AI can't tell what to keep.
export async function cutOutMainThing(source: HTMLCanvasElement, key: string): Promise<HTMLCanvasElement | null> {
  const scale = Math.min(1, AI_PICTURE_SIDE / Math.max(source.width, source.height))
  const width = Math.max(1, Math.round(source.width * scale))
  const height = Math.max(1, Math.round(source.height * scale))
  const picture = () => {
    const small = createCanvas(width, height)
    const ctx = small.getContext('2d', { willReadFrequently: true })!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(source, 0, 0, width, height)
    return ctx.getImageData(0, 0, width, height)
  }
  // A box just inside the edges asks for the main thing in the photo.
  const inset = Math.max(1, Math.round(Math.min(width, height) * 0.01))
  const found = await findThing(`${key}:${width}x${height}`, picture, [], [inset, inset, width - inset, height - inset])
  const size = found.width * found.height
  let kept = 0
  for (let i = 0; i < size; i++) kept += found.mask[i] ? 1 : 0
  if (kept < size * 0.005 || kept > size * 0.97) return null
  const mask = createCanvas(found.width, found.height)
  const maskCtx = getContext2d(mask)
  const pixels = maskCtx.createImageData(found.width, found.height)
  for (let i = 0; i < size; i++) pixels.data[i * 4 + 3] = found.alpha[i]
  maskCtx.putImageData(pixels, 0, 0)
  const out = createCanvas(source.width, source.height)
  const ctx = getContext2d(out)
  ctx.drawImage(source, 0, 0)
  ctx.globalCompositeOperation = 'destination-in'
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(mask, 0, 0, source.width, source.height)
  return out
}
