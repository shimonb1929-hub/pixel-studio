import { findThing, type FoundMask } from './segment.ts'

// Finding what a photo is of, for Remove background, Blur the background and Show me ideas.

// How much of the picture's edge a mask covers, 0 to 1. The main thing rarely covers most of it; the
// background nearly always does.
export function edgeShare(mask: ArrayLike<number>, width: number, height: number): number {
  let on = 0
  for (let x = 0; x < width; x++) on += (mask[x] ? 1 : 0) + (mask[(height - 1) * width + x] ? 1 : 0)
  for (let y = 0; y < height; y++) on += (mask[y * width] ? 1 : 0) + (mask[y * width + width - 1] ? 1 : 0)
  return on / (2 * (width + height))
}

// Whether every spot (or any spot, for `grow`) within `radius` is on, across and then down.
// Outside the picture counts as off when shrinking.
function spread(mask: Uint8Array, width: number, height: number, radius: number, grow: boolean): Uint8Array<ArrayBuffer> {
  const pass = (from: Uint8Array, lines: number, length: number, at: (line: number, i: number) => number) => {
    const out = new Uint8Array(from.length)
    for (let line = 0; line < lines; line++) {
      let on = 0
      for (let i = -radius; i < length; i++) {
        if (i + radius < length) on += from[at(line, i + radius)]
        if (i - radius - 1 >= 0) on -= from[at(line, i - radius - 1)]
        if (i >= 0) out[at(line, i)] = grow ? (on > 0 ? 1 : 0) : on === 2 * radius + 1 ? 1 : 0
      }
    }
    return out
  }
  return pass(pass(mask, height, width, (y, x) => y * width + x), width, height, (x, y) => y * width + x)
}

// Everything a mask left out, without the thin lines left between two parts of the background (where
// the water meets the sky, or along the picture's edge).
export function turnedAround({ mask, alpha, width, height }: FoundMask): FoundMask {
  const rest = mask.map((v) => (v ? 0 : 1))
  const radius = Math.max(1, Math.round(Math.max(width, height) * 0.005))
  const solid = spread(spread(rest, width, height, radius, false), width, height, radius * 2, true)
  return { mask: rest.map((v, i) => v & solid[i]), alpha: alpha.map((v, i) => (solid[i] ? 255 - v : 0)), width, height }
}

// The main thing in a picture. `key` stands for the picture, so asking again is quick.
export async function findMainThingIn(key: string, picture: () => ImageData, width: number, height: number): Promise<FoundMask> {
  // A box just inside the edges asks for the main thing in the photo.
  const inset = Math.max(1, Math.round(Math.min(width, height) * 0.01))
  const found = await findThing(key, picture, [], [inset, inset, width - inset, height - inset])
  // Sometimes it takes the background instead, which goes all the way around: then what is left is it.
  return edgeShare(found.mask, found.width, found.height) > 0.9 ? turnedAround(found) : found
}
