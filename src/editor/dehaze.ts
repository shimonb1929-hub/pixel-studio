import { extremeAround, growGrid, guidedSmooth } from './localFilters.ts'

// Clear haze (what professionals call Dehaze): takes away the milky veil that mist, smog or a
// window puts over a photo, so far-off hills and buildings get their color and depth back. It
// uses the "dark channel" idea: in a clear photo, almost every small area has some pixel that is
// nearly black in at least one of red, green or blue. Where even the darkest of them is light, the
// light of the haze is covering it, and how much tells how much haze there is. Taking that much of
// the haze's color away brings back what is behind it. Moving the slider left adds a soft haze.
// Plain math on the photo's own pixels, so nothing is made up.

// How far around each pixel the haze is judged, in the pixels being worked on. `size` is the
// design's longer side in those pixels, so a quick small preview looks like the finished picture.
export function dehazeRadius(size: number): number {
  return Math.max(2, Math.round(size * 0.008))
}

// How far past a pixel clearing haze looks, in the pixels being worked on.
export function dehazeLookAround(amount: number, size: number): number {
  if (amount <= 0) return 0
  return 4 * dehazeRadius(size) + 2
}

// The color of the haze: the average of the haziest part of the picture (the brightest of the
// dark channel), never darker than a light gray. `rgb` holds red, green and blue (0 to 1) and
// `solid` whether each pixel shows, in the same grid as `dark`.
function hazeColor(rgb: Float32Array[], solid: Uint8Array, dark: Float32Array): [number, number, number] {
  const bins = new Uint32Array(1024)
  let total = 0
  for (let p = 0; p < dark.length; p++) {
    if (!solid[p]) continue
    bins[Math.min(1023, Math.floor(dark[p] * 1024))]++
    total++
  }
  if (total === 0) return [1, 1, 1]
  // The top thousandth (at least a few pixels).
  const wanted = Math.max(4, Math.round(total * 0.001))
  let seen = 0
  let from = 1023
  for (; from > 0; from--) {
    seen += bins[from]
    if (seen >= wanted) break
  }
  const sum = [0, 0, 0]
  let n = 0
  for (let p = 0; p < dark.length; p++) {
    if (!solid[p] || Math.min(1023, Math.floor(dark[p] * 1024)) < from) continue
    for (let c = 0; c < 3; c++) sum[c] += rgb[c][p]
    n++
  }
  if (n === 0) return [1, 1, 1]
  const floor = 0.7
  // A bright but strongly colored area (a sunset) shouldn't tint the whole photo: the haze color is
  // pulled halfway toward its own gray.
  const color = sum.map((c) => Math.max(floor, c / n))
  const gray = (color[0] + color[1] + color[2]) / 3
  return color.map((c) => (c + gray) / 2) as [number, number, number]
}

// Haze changes only slowly across a photo, so how much there is gets worked out on a copy at most
// this big (its longer side), which keeps a 12-megapixel photo quick.
const HAZE_SIDE = 1000

// Clears (amount > 0) or adds (amount < 0) haze, changing `data` (RGBA) in place. `amount` is -1 to 1.
export function dehazePixels(data: Uint8ClampedArray, width: number, height: number, amount: number, size: number): void {
  if (amount === 0 || width < 1 || height < 1) return
  const n = width * height
  if (amount < 0) {
    addHaze(data, -amount)
    return
  }
  const r = dehazeRadius(size)
  // A smaller copy, each pixel the average of a block: red, green, blue, light, and whether it shows.
  const factor = Math.max(1, Math.ceil(Math.max(width, height) / HAZE_SIDE))
  const sw = Math.ceil(width / factor)
  const sh = Math.ceil(height / factor)
  const sn = sw * sh
  const rgb = [new Float32Array(sn), new Float32Array(sn), new Float32Array(sn)]
  const counts = new Float32Array(sn)
  const shows = new Float32Array(sn)
  for (let y = 0; y < height; y++) {
    const row = Math.floor(y / factor) * sw
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      const k = row + Math.floor(x / factor)
      counts[k]++
      if (data[i + 3] === 0) continue
      shows[k]++
      rgb[0][k] += data[i]
      rgb[1][k] += data[i + 1]
      rgb[2][k] += data[i + 2]
    }
  }
  const solid = new Uint8Array(sn)
  const lowest = new Float32Array(sn)
  const light = new Float32Array(sn)
  for (let k = 0; k < sn; k++) {
    solid[k] = shows[k] * 2 >= counts[k] ? 1 : 0
    const weight = shows[k] > 0 ? 1 / (shows[k] * 255) : 0
    for (let c = 0; c < 3; c++) rgb[c][k] *= weight
    // The darkest of red, green and blue, then (below) the darkest of those around it.
    lowest[k] = solid[k] ? Math.min(rgb[0][k], rgb[1][k], rgb[2][k]) : 0
    light[k] = 0.2126 * rgb[0][k] + 0.7152 * rgb[1][k] + 0.0722 * rgb[2][k]
  }
  const sr = Math.max(1, Math.round(r / factor))
  const dark = extremeAround(lowest, sw, sh, sr)
  const air = hazeColor(rgb, solid, dark)
  // How much of each pixel is haze, smoothed so it follows the picture's edges (no halos around
  // a building against the sky). The darkest is measured against the haze's own color.
  const airLowest = Math.min(air[0], air[1], air[2])
  for (let k = 0; k < sn; k++) dark[k] /= airLowest
  const smallShare = guidedSmooth(light, dark, sw, sh, 2 * sr, 0.002)
  const smooth = factor > 1 ? growGrid(smallShare, sw, sh, factor, width, height) : smallShare
  // Up to 95% of the haze goes; some is always kept, so far things still look far away.
  const keep = 0.95 * Math.min(1, amount * 1.15)
  // How much is left of what's behind the haze: never too little, or the noise in it would be
  // stretched too far.
  const least = 0.1 + 0.15 * (1 - amount)
  // Taking the haze away darkens a photo a little; some of that is given back gently.
  const lift = 1 - 0.1 * amount
  const steps = 4096
  const lifted = new Uint8ClampedArray(steps + 1)
  for (let k = 0; k <= steps; k++) lifted[k] = Math.round(Math.pow(k / steps, lift) * 255)
  const airLight = air.map((a) => a * 255)
  for (let p = 0; p < n; p++) {
    const i = p * 4
    if (data[i + 3] === 0) continue
    const through = Math.max(least, 1 - keep * Math.max(0, Math.min(1, smooth[p])))
    const scale = steps / (255 * through)
    for (let c = 0; c < 3; c++) {
      const clear = (data[i + c] - airLight[c]) * scale + airLight[c] * (steps / 255)
      data[i + c] = lifted[clear <= 0 ? 0 : clear >= steps ? steps : Math.round(clear)]
    }
  }
}

// A soft, milky veil: everything moves toward a light gray, the dark parts most.
function addHaze(data: Uint8ClampedArray, amount: number): void {
  const veil = 0.55 * Math.min(1, amount)
  const tone = 0.86 * 255
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue
    for (let c = 0; c < 3; c++) {
      const v = data[i + c]
      data[i + c] = v + (tone - v) * veil * (1 - (0.4 * v) / 255)
    }
  }
}

