import { MAX_DOCUMENT_SIDE } from './document.ts'

// How big a downloaded picture is, compared with the design. Words and shapes are drawn again at
// that size, so they are sharp when it's bigger.

export const SIZE_CHOICES = [0.5, 1, 2, 3] as const

// Browsers can't make pictures much bigger than this.
const MAX_PIXELS = 120_000_000

export function scaledSize(width: number, height: number, scale: number): { width: number; height: number } {
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

export function fitsPicture(width: number, height: number, scale: number): boolean {
  const size = scaledSize(width, height, scale)
  return scale > 0 && Math.max(size.width, size.height) <= MAX_DOCUMENT_SIDE && size.width * size.height <= MAX_PIXELS
}

// The scale that makes one side exactly as many pixels as were typed.
export function scaleForSide(side: number, pixels: number): number {
  return pixels > 0 ? pixels / side : 0
}
