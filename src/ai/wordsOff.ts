import { distanceToShape } from '../editor/distance.ts'
import { healPixels } from '../editor/heal.ts'
import type { FoundLine, OcrBox } from './ocrLayout.ts'

// Taking the found words off the picture (what professionals do by hand with Content-Aware Fill
// before retyping a sign): the letters' pixels are found in each line's box and filled in from the
// paper or wall around them, the same way Fix spots works. Then the real, changeable text put on
// top is all that shows. Plain math on the picture's own pixels, so it works offline.

// The letters in one line's box: the pixels on the side of the light/dark split that covers less of
// the box (letters cover less than what's behind them). 1 = letter, in a grid the size of the box.
export function letterMarks(data: Uint8ClampedArray, width: number, box: { x: number; y: number; width: number; height: number }): Uint8Array {
  const marks = new Uint8Array(box.width * box.height)
  const light = new Uint8Array(box.width * box.height)
  const histogram = new Uint32Array(256)
  for (let y = 0; y < box.height; y++) {
    for (let x = 0; x < box.width; x++) {
      const i = ((box.y + y) * width + box.x + x) * 4
      const a = data[i + 3] / 255
      const v = Math.round((data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) * a + 255 * (1 - a))
      light[y * box.width + x] = v
      histogram[v]++
    }
  }
  // Otsu's split: the brightness that makes the two groups most different.
  const total = light.length
  let sumAll = 0
  for (let v = 0; v < 256; v++) sumAll += v * histogram[v]
  let below = 0
  let sumBelow = 0
  let best = -1
  let split = 128
  let darkCount = 0
  for (let v = 0; v < 256; v++) {
    below += histogram[v]
    if (below === 0) continue
    const above = total - below
    if (above === 0) break
    sumBelow += v * histogram[v]
    const spread = below * above * (sumBelow / below - (sumAll - sumBelow) / above) ** 2
    if (spread > best) {
      best = spread
      split = v
      darkCount = below
    }
  }
  const inkIsDark = darkCount <= total - darkCount
  for (let p = 0; p < light.length; p++) marks[p] = (inkIsDark ? light[p] <= split : light[p] > split) ? 1 : 0
  return marks
}

// The box around a line, in whole pixels inside the picture, grown by `by` on every side.
function around(box: OcrBox, by: number, width: number, height: number) {
  const x = Math.max(0, Math.floor(box.x0 - by))
  const y = Math.max(0, Math.floor(box.y0 - by))
  return { x, y, width: Math.min(width, Math.ceil(box.x1 + by)) - x, height: Math.min(height, Math.ceil(box.y1 + by)) - y }
}

// Takes the letters of every found line off `data` (RGBA, the picture's own pixels), in place.
export function takeWordsOff(data: Uint8ClampedArray, width: number, height: number, lines: FoundLine[]): void {
  for (const line of lines) {
    const tall = line.box.y1 - line.box.y0
    if (tall < 2 || line.box.x1 - line.box.x0 < 2) continue
    // The letters are looked for a little past the box (its edges can cut through a letter), and
    // grown so their soft edges and shadows go too.
    const letters = around(line.box, Math.max(1, tall * 0.08), width, height)
    if (letters.width < 2 || letters.height < 2) continue
    const marks = letterMarks(data, width, letters)
    const growth = Math.max(2, Math.round(tall * 0.06))
    // The filling looks at what is around the line, about a line's height on every side.
    const area = around(line.box, tall * 1.2 + growth, width, height)
    const hole = new Uint8Array(area.width * area.height)
    for (let y = 0; y < letters.height; y++)
      for (let x = 0; x < letters.width; x++) if (marks[y * letters.width + x]) hole[(letters.y - area.y + y) * area.width + (letters.x - area.x + x)] = 1
    const distance = distanceToShape(hole, area.width, area.height)
    for (let p = 0; p < hole.length; p++) hole[p] = distance[p] <= growth ? 1 : 0
    const piece = new Uint8ClampedArray(area.width * area.height * 4)
    for (let y = 0; y < area.height; y++) piece.set(data.subarray(((area.y + y) * width + area.x) * 4, ((area.y + y) * width + area.x + area.width) * 4), y * area.width * 4)
    healPixels(piece, area.width, area.height, hole)
    for (let y = 0; y < area.height; y++) data.set(piece.subarray(y * area.width * 4, (y + 1) * area.width * 4), ((area.y + y) * width + area.x) * 4)
  }
}
