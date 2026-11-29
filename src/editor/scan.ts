import { boxAverage, extremeAround } from './localFilters.ts'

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

// The paper's light at each pixel, for one channel (0 to 1).
function paperLight(values: Float32Array, width: number, height: number, r: number): Float32Array {
  const lightest = extremeAround(values, width, height, r, true)
  // Smoothed, then the lightest again a little closer, so the smoothing never dips into a letter.
  return extremeAround(boxAverage(lightest, width, height, r), width, height, Math.max(1, r >> 1), true)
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
  const flat = values.map((v, c) => {
    const out = new Float32Array(n)
    for (let p = 0; p < n; p++) out[p] = Math.min(1, v[p] / Math.max(0.08, paper[c][p]))
    return out
  })
  // The darkest writing becomes nearly black: the darkest 1 in 200 pixels sets how far to stretch.
  const counts = new Uint32Array(256)
  for (let p = 0; p < n; p++) {
    if (data[p * 4 + 3] === 0) continue
    let low = 1
    for (let c = 0; c < channels; c++) low = Math.min(low, flat[c][p])
    counts[Math.round(low * 255)]++
  }
  let seen = 0
  let ink = 0
  const total = counts.reduce((a, b) => a + b, 0)
  for (; ink < 255; ink++) {
    seen += counts[ink]
    if (seen >= total * 0.005) break
  }
  const black = Math.min(0.55, (ink / 255) * 0.9)
  // Paper that is nearly white becomes fully white, so specks and the paper's grain vanish.
  const white = look === 'gray' ? 0.86 : 0.9
  const deepen = look === 'gray' ? 1.5 : 1.25
  for (let p = 0; p < n; p++) {
    const i = p * 4
    if (data[i + 3] === 0) continue
    for (let c = 0; c < 3; c++) {
      const v = flat[channels === 1 ? 0 : c][p]
      const stretched = Math.max(0, Math.min(1, (v - black) / (white - black)))
      data[i + c] = Math.pow(stretched, deepen) * 255
    }
  }
}
