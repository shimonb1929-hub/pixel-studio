import { boxAverage, extremeAround, growGrid, shrinkGrid } from './localFilters.ts'

// Clean up a scan (what professionals call document enhance or scan cleanup): a photo of a page,
// a letter, a recipe or a drawing on paper becomes clean, like it came out of a scanner. The paper
// turns white everywhere, shadows of the hand or the phone and uneven light disappear, and the
// writing becomes dark and crisp. Plain math on the photo's own pixels, so nothing is made up.
//
// The paper's own light is found by looking, around each pixel, for the lightest color nearby
// (writing is thin and even big letters are narrow, so the paper shows close to every letter),
// then smoothing that. Each pixel is then divided by the paper's light there, which makes the
// paper white and keeps the writing.

export type ScanLook = 'color' | 'gray'

// How far around each pixel the paper is looked for, in the pixels being worked on. `size` is the
// picture's longer side in those pixels, so a small preview looks like the finished picture.
export function paperRadius(size: number): number {
  return Math.max(2, Math.round(size * 0.03))
}

// The paper's light changes only slowly across a page, so it is worked out on a copy at most this
// big (its longer side), which keeps a 12-megapixel photo quick.
const PAPER_SIDE = 1000

// The paper's light at each pixel, for one channel (0 to 1). `r` is in these pixels.
function paperLight(values: Float32Array, width: number, height: number, r: number): Float32Array {
  const factor = Math.max(1, Math.ceil(Math.max(width, height) / PAPER_SIDE))
  // Each block keeps its lightest value: the paper, not the writing on it.
  const small = factor > 1 ? shrinkGrid(values, width, height, factor, true) : { values, width, height }
  const sr = Math.max(1, Math.round(r / factor))
  const lightest = extremeAround(small.values, small.width, small.height, sr, true)
  // Smoothed, then the lightest again a little closer, so the smoothing never dips into a letter.
  const paper = extremeAround(boxAverage(lightest, small.width, small.height, sr), small.width, small.height, Math.max(1, sr >> 1), true)
  return factor > 1 ? growGrid(paper, small.width, small.height, factor, width, height) : paper
}

// Cleans `data` (RGBA) in place. `look` keeps the colors (stamps, colored ink, a drawing) or makes it
// black and white with gray edges (a printed or handwritten page).
export function cleanScan(data: Uint8ClampedArray, width: number, height: number, look: ScanLook, size = Math.max(width, height)): void {
  const n = width * height
  if (n === 0) return
  const r = paperRadius(size)
  const channels = look === 'gray' ? 1 : 3
  const values: Float32Array[] = []
  for (let c = 0; c < channels; c++) {
    const v = new Float32Array(n)
    for (let p = 0; p < n; p++) {
      const i = p * 4
      v[p] = (channels === 1 ? 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2] : data[i + c]) / 255
    }
    values.push(v)
  }
  const paper = values.map((v) => paperLight(v, width, height, r))
  // Every pixel divided by the paper's light there: the paper becomes white, whatever its shade.
  // (Paper is turned into 1 / paper once, so each pixel needs only a multiply.)
  for (const grid of paper) for (let p = 0; p < n; p++) grid[p] = 1 / Math.max(0.08, grid[p])
  // The darkest writing becomes nearly black: the darkest 1 in 200 pixels sets how far to stretch.
  const counts = new Uint32Array(256)
  let total = 0
  for (let p = 0; p < n; p++) {
    if (data[p * 4 + 3] === 0) continue
    let low = 1
    for (let c = 0; c < channels; c++) low = Math.min(low, values[c][p] * paper[c][p])
    counts[Math.round(low * 255)]++
    total++
  }
  let seen = 0
  let ink = 0
  for (; ink < 255; ink++) {
    seen += counts[ink]
    if (seen >= total * 0.005) break
  }
  const black = Math.min(0.55, (ink / 255) * 0.9)
  // Paper that is nearly white becomes fully white, so specks and the paper's grain vanish.
  const white = look === 'gray' ? 0.86 : 0.9
  const deepen = look === 'gray' ? 1.5 : 1.25
  // The new light for every flattened light, looked up instead of worked out for each pixel.
  const steps = 4096
  const table = new Uint8ClampedArray(steps + 1)
  for (let k = 0; k <= steps; k++) table[k] = Math.round(Math.pow(Math.max(0, Math.min(1, (k / steps - black) / (white - black))), deepen) * 255)
  for (let p = 0; p < n; p++) {
    const i = p * 4
    if (data[i + 3] === 0) continue
    for (let c = 0; c < 3; c++) {
      const k = channels === 1 ? 0 : c
      const flat = Math.min(1, values[k][p] * paper[k][p])
      data[i + c] = table[Math.round(flat * steps)]
    }
  }
}
