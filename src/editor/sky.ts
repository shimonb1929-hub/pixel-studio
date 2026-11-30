import { boxAverage } from './localFilters.ts'

// Select the sky (what professionals call Select Sky): finds the sky in a photo with one click, so
// only the sky can be made bluer, darker or warmer. Plain math on the photo's own pixels, quick and
// offline: the sky is the smooth, light part that starts at the top of the photo and changes only
// gently from one pixel to the next. Starting from the top edge, it spreads to every neighbor that
// is smooth and close in color; clouds and birds inside it are taken in too.

// The answer: how much each pixel is sky (0 or 1), the same size as the picture given.
export interface SkyFound {
  sky: Float32Array
  // How much of the picture is sky, 0 to 1.
  share: number
}

// How rough a pixel's surroundings are may be at most this much (in 0 to 1 color steps) for sky.
const SMOOTH = 0.045
// Neighbors in the sky differ by at most this much in any of red, green or blue.
const STEP = 0.06
// Less sky than this share of the picture counts as no sky.
const LEAST = 0.02
const MOST = 0.97

// Whether a color could be sky: blue, a light gray or white (clouds, a pale or overcast sky), or a
// light warm color (a sunrise or sunset).
function skyLike(r: number, g: number, b: number): boolean {
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b
  if (light < 0.2) return false
  const max = Math.max(r, g, b)
  const strength = max > 0 ? (max - Math.min(r, g, b)) / max : 0
  const blue = b >= r && b >= g * 0.92
  return blue || (strength < 0.25 && light > 0.42) || light > 0.5
}

// Finds the sky in an RGBA picture, or null when there is none to find.
export function findSky(data: Uint8ClampedArray, width: number, height: number): SkyFound | null {
  const n = width * height
  if (width < 4 || height < 4) return null
  const r = new Float32Array(n)
  const g = new Float32Array(n)
  const b = new Float32Array(n)
  const solid = new Uint8Array(n)
  for (let p = 0; p < n; p++) {
    r[p] = data[p * 4] / 255
    g[p] = data[p * 4 + 1] / 255
    b[p] = data[p * 4 + 2] / 255
    solid[p] = data[p * 4 + 3] >= 128 ? 1 : 0
  }
  // How much the color changes from each pixel to its neighbors, averaged nearby: high on leaves,
  // buildings and edges, low in the sky.
  const change = new Float32Array(n)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x
      const right = x + 1 < width ? p + 1 : p
      const down = y + 1 < height ? p + width : p
      change[p] = Math.max(
        Math.abs(r[p] - r[right]) + Math.abs(r[p] - r[down]),
        Math.abs(g[p] - g[right]) + Math.abs(g[p] - g[down]),
        Math.abs(b[p] - b[right]) + Math.abs(b[p] - b[down]),
      )
    }
  }
  const rough = boxAverage(change, width, height, Math.max(1, Math.round(Math.max(width, height) / 250)))
  const open = new Uint8Array(n)
  for (let p = 0; p < n; p++) open[p] = solid[p] && rough[p] < SMOOTH && skyLike(r[p], g[p], b[p]) ? 1 : 0

  // Starting points: smooth sky-colored pixels along the top.
  const sky = new Uint8Array(n)
  const queue = new Int32Array(n)
  let head = 0
  let tail = 0
  const topRows = Math.max(1, Math.round(height * 0.02))
  let seeds = 0
  for (let p = 0; p < topRows * width; p++) {
    if (!open[p]) continue
    sky[p] = 1
    queue[tail++] = p
    seeds++
  }
  // Too little of the top looks like sky (a photo of a wall, a face up close, a page).
  if (seeds < topRows * width * 0.15) return null

  while (head < tail) {
    const p = queue[head++]
    const x = p % width
    const y = (p - x) / width
    for (let k = 0; k < 4; k++) {
      if ((k === 0 && x === 0) || (k === 1 && x === width - 1) || (k === 2 && y === 0) || (k === 3 && y === height - 1)) continue
      const q = k === 0 ? p - 1 : k === 1 ? p + 1 : k === 2 ? p - width : p + width
      if (sky[q] || !open[q]) continue
      if (Math.abs(r[p] - r[q]) > STEP || Math.abs(g[p] - g[q]) > STEP || Math.abs(b[p] - b[q]) > STEP) continue
      sky[q] = 1
      queue[tail++] = q
    }
  }

  takeInHoles(sky, r, g, b, width, height)
  let count = 0
  for (let p = 0; p < n; p++) count += sky[p]
  // Nearly all of it smooth and light is a plain background or a page, not a sky.
  if (count < n * LEAST || count > n * MOST) return null
  return { sky: Float32Array.from(sky), share: count / n }
}

// Parts surrounded by sky that don't reach any edge of the picture (a bird, a plane,
// a cloud with a rough edge, a kite) become sky too, when they are small or look like a cloud.
function takeInHoles(sky: Uint8Array, r: Float32Array, g: Float32Array, b: Float32Array, width: number, height: number): void {
  const n = width * height
  const seen = new Uint8Array(n)
  const queue = new Int32Array(n)
  const small = n * 0.02
  for (let start = 0; start < n; start++) {
    if (sky[start] || seen[start]) continue
    let head = 0
    let tail = 0
    queue[tail++] = start
    seen[start] = 1
    let edge = false
    let light = 0
    let strength = 0
    while (head < tail) {
      const p = queue[head++]
      const x = p % width
      const y = (p - x) / width
      if (x === 0 || x === width - 1 || y === 0 || y === height - 1) edge = true
      const max = Math.max(r[p], g[p], b[p])
      light += 0.2126 * r[p] + 0.7152 * g[p] + 0.0722 * b[p]
      strength += max > 0 ? (max - Math.min(r[p], g[p], b[p])) / max : 0
      for (let k = 0; k < 4; k++) {
        if ((k === 0 && x === 0) || (k === 1 && x === width - 1) || (k === 2 && y === 0) || (k === 3 && y === height - 1)) continue
        const q = k === 0 ? p - 1 : k === 1 ? p + 1 : k === 2 ? p - width : p + width
        if (sky[q] || seen[q]) continue
        seen[q] = 1
        queue[tail++] = q
      }
    }
    if (edge) continue
    const cloud = light / tail > 0.55 && strength / tail < 0.2
    if (tail > small && !cloud) continue
    for (let i = 0; i < tail; i++) sky[queue[i]] = 1
  }
}
