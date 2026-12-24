import type { Adjustments } from '../editor/adjust.ts'
import type { Pixels } from '../editor/straighten.ts'

// Looks at a photo's pixels to tell what would help it: is it hazy, grainy, a photo of a page?
// Only plain math on the photo itself, so nothing leaves the computer. The numbers are careful:
// a fix is offered only when the photo clearly asks for it.

const lightOf = (data: Uint8ClampedArray, i: number) => (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255

export interface PhotoFeel {
  // How light it is on average, 0 to 1.
  light: number
  // How far apart its dark and light parts are, 0 to 1.
  contrast: number
  // How strong its colors are, 0 (gray) to 1.
  color: number
  // Above 0 when it leans to yellow and red, below 0 to blue.
  warmth: number
}

// What kind of photo it is, for putting the looks that suit it first. `data` is a small copy.
export function photoFeel(data: Uint8ClampedArray): PhotoFeel {
  const tones = new Uint32Array(256)
  let n = 0
  let light = 0
  let color = 0
  let warmth = 0
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue
    const l = lightOf(data, i)
    tones[Math.round(l * 255)]++
    light += l
    color += (Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2])) / 255
    warmth += (data[i] - data[i + 2]) / 255
    n++
  }
  if (n === 0) return { light: 0.5, contrast: 0, color: 0, warmth: 0 }
  const tone = (share: number) => {
    let seen = 0
    for (let v = 0; v < 256; v++) if ((seen += tones[v]) >= share * n) return v / 255
    return 1
  }
  return { light: light / n, contrast: tone(0.95) - tone(0.05), color: color / n, warmth: warmth / n }
}

// How much haze lies over the photo, 0 (none) to 1. In a clear photo nearly every small part has
// something almost black in at least one of red, green and blue; a veil of haze lightens them all.
export function hazeIn({ data, width, height }: Pixels): number {
  const block = Math.max(4, Math.round(Math.max(width, height) / 40))
  let sum = 0
  let blocks = 0
  const lights: number[] = []
  for (let by = 0; by < height; by += block) {
    for (let bx = 0; bx < width; bx += block) {
      let darkest = 255
      let solid = 0
      for (let y = by; y < Math.min(height, by + block); y++) {
        for (let x = bx; x < Math.min(width, bx + block); x++) {
          const i = (y * width + x) * 4
          if (data[i + 3] < 128) continue
          solid++
          darkest = Math.min(darkest, data[i], data[i + 1], data[i + 2])
          if ((x + y) % 4 === 0) lights.push(lightOf(data as Uint8ClampedArray, i))
        }
      }
      if (solid === 0) continue
      sum += darkest / 255
      blocks++
    }
  }
  if (blocks === 0 || lights.length < 16) return 0
  lights.sort((p, q) => p - q)
  const low = lights[Math.floor(lights.length * 0.02)]
  const high = lights[Math.floor(lights.length * 0.98)]
  // A plain, even picture has nothing behind the haze to bring back.
  if (high - low < 0.12) return 0
  const veil = sum / blocks
  if (low < 0.2 || veil < 0.3) return 0
  return Math.min(1, (veil - 0.15) * 1.3)
}

// How strong the fine speckles of a photo taken in low light are, measured in its quietest parts
// (a wall, a sky), where nothing else could be mistaken for them. About 0 to 25; `pixels` must be
// at the photo's own size, as shrinking it hides them.
export function grainIn({ data, width, height }: Pixels): number {
  const block = 16
  const found: number[] = []
  const at = (x: number, y: number) => lightOf(data as Uint8ClampedArray, (y * width + x) * 4) * 255
  for (let by = 1; by + block < height; by += block) {
    for (let bx = 1; bx + block < width; bx += block) {
      let sum = 0
      let light = 0
      for (let y = by; y < by + block; y++) {
        for (let x = bx; x < bx + block; x++) {
          // How far each pixel is from what its neighbors say it should be; smooth slopes give 0.
          const c = at(x, y)
          light += c
          sum += Math.abs(
            at(x - 1, y - 1) + at(x + 1, y - 1) + at(x - 1, y + 1) + at(x + 1, y + 1) - 2 * (at(x, y - 1) + at(x, y + 1) + at(x - 1, y) + at(x + 1, y)) + 4 * c,
          )
        }
      }
      const average = light / (block * block)
      // Pure black and pure white hide the speckles.
      if (average < 10 || average > 247) continue
      found.push((Math.sqrt(Math.PI / 2) / 6) * (sum / (block * block)))
    }
  }
  if (found.length < 4) return 0
  found.sort((p, q) => p - q)
  return found[Math.floor(found.length / 4)]
}

// Whether it's a photo of a page: paper nearly everywhere (light, hardly any color, and even from
// one spot to the next) with a little dark writing on it.
export function isPageIn({ data, width, height }: Pixels): boolean {
  const block = Math.max(6, Math.round(Math.max(width, height) / 24))
  let n = 0
  let dull = 0
  let ink = 0
  let even = 0
  let light = 0
  for (let by = 0; by < height; by += block) {
    for (let bx = 0; bx < width; bx += block) {
      const lights: number[] = []
      for (let y = by; y < Math.min(height, by + block); y++) {
        for (let x = bx; x < Math.min(width, bx + block); x++) {
          const i = (y * width + x) * 4
          if (data[i + 3] < 128) continue
          if (Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]) < 56) dull++
          lights.push(lightOf(data as Uint8ClampedArray, i))
        }
      }
      if (lights.length === 0) continue
      n += lights.length
      // The paper is what most of the lighter pixels here look like.
      const paper = [...lights].sort((p, q) => p - q)[Math.floor(lights.length * 0.75)]
      light += paper * lights.length
      for (const l of lights) {
        if (l < paper * 0.7) ink++
        else if (Math.abs(l - paper) < 0.07) even++
      }
    }
  }
  if (n === 0) return false
  return light / n > 0.42 && dull / n > 0.9 && even / n > 0.6 && ink / n > 0.015 && ink / n < 0.3
}

// The sliders that clean this much grain.
export const grainFix = (grain: number): Partial<Adjustments> => (grain > 4.5 ? { denoise: Math.round(Math.min(0.6, Math.max(0.3, grain / 20)) * 100) / 100 } : {})
export const hazeFix = (haze: number): Partial<Adjustments> => (haze > 0 ? { dehaze: Math.round(Math.min(0.75, Math.max(0.35, haze)) * 100) / 100 } : {})
