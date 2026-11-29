import { extremeAround, guidedSmooth } from './localFilters.ts'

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
// dark channel), never darker than a light gray.
function hazeColor(data: Uint8ClampedArray, dark: Float32Array): [number, number, number] {
  const bins = new Uint32Array(1024)
  let total = 0
  for (let p = 0; p < dark.length; p++) {
    if (data[p * 4 + 3] === 0) continue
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
  let r = 0
  let g = 0
  let b = 0
  let n = 0
  for (let p = 0; p < dark.length; p++) {
    const i = p * 4
    if (data[i + 3] === 0 || Math.min(1023, Math.floor(dark[p] * 1024)) < from) continue
    r += data[i]
    g += data[i + 1]
    b += data[i + 2]
    n++
  }
  if (n === 0) return [1, 1, 1]
  const floor = 0.7
  // A bright but strongly colored area (a sunset) shouldn't tint the whole photo: the haze color is
  // pulled halfway toward its own gray.
  const color = [r / n / 255, g / n / 255, b / n / 255].map((c) => Math.max(floor, c))
  const gray = (color[0] + color[1] + color[2]) / 3
  return color.map((c) => (c + gray) / 2) as [number, number, number]
}

// Clears (amount > 0) or adds (amount < 0) haze, changing `data` (RGBA) in place. `amount` is -1 to 1.
export function dehazePixels(data: Uint8ClampedArray, width: number, height: number, amount: number, size: number): void {
  if (amount === 0 || width < 1 || height < 1) return
  const n = width * height
  if (amount < 0) {
    addHaze(data, -amount)
    return
  }
  const r = dehazeRadius(size)
  // The darkest of red, green and blue at each pixel, and the darkest of those around it.
  const lowest = new Float32Array(n)
  const light = new Float32Array(n)
  for (let p = 0; p < n; p++) {
    const i = p * 4
    lowest[p] = data[i + 3] === 0 ? 0 : Math.min(data[i], data[i + 1], data[i + 2]) / 255
    light[p] = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255
  }
  const dark = extremeAround(lowest, width, height, r)
  const air = hazeColor(data, dark)
  // How much of each pixel is haze, smoothed so it follows the picture's edges (no halos around
  // a building against the sky). The darkest is measured against the haze's own color.
  const hazeShare = new Float32Array(n)
  const airLowest = Math.min(air[0], air[1], air[2])
  for (let p = 0; p < n; p++) hazeShare[p] = dark[p] / airLowest
  const smooth = guidedSmooth(light, hazeShare, width, height, 2 * r, 0.002)
  // Up to 95% of the haze goes; some is always kept, so far things still look far away.
  const keep = 0.95 * Math.min(1, amount * 1.15)
  // How much is left of what's behind the haze: never too little, or the noise in it would be
  // stretched too far.
  const least = 0.1 + 0.15 * (1 - amount)
  // Taking the haze away darkens a photo a little; some of that is given back gently.
  const lift = 1 - 0.1 * amount
  for (let p = 0; p < n; p++) {
    const i = p * 4
    if (data[i + 3] === 0) continue
    const through = Math.max(least, 1 - keep * Math.max(0, Math.min(1, smooth[p])))
    for (let c = 0; c < 3; c++) {
      const v = data[i + c] / 255
      const clear = Math.max(0, Math.min(1, (v - air[c]) / through + air[c]))
      data[i + c] = Math.pow(clear, lift) * 255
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

