// Small building blocks for looking at the pixels around each pixel, on plain number grids: the
// average around it, and the lowest or highest value around it. Each takes the same time whatever
// the radius, so they stay quick on big photos. Past the edges, the edge value repeats.

// The average of each value's neighbors within `r` (a square window), as a new grid.
export function boxAverage(values: Float32Array, width: number, height: number, r: number): Float32Array {
  const out = new Float32Array(values.length)
  if (r < 1) {
    out.set(values)
    return out
  }
  const scale = 1 / (2 * r + 1)
  const row = new Float32Array(width)
  for (let y = 0; y < height; y++) {
    const o = y * width
    let s = 0
    for (let k = -r; k <= r; k++) s += values[o + Math.min(width - 1, Math.max(0, k))]
    for (let x = 0; x < width; x++) {
      row[x] = s * scale
      s += values[o + Math.min(width - 1, x + r + 1)] - values[o + Math.max(0, x - r)]
    }
    out.set(row, o)
  }
  const column = new Float32Array(height)
  for (let x = 0; x < width; x++) {
    let s = 0
    for (let k = -r; k <= r; k++) s += out[Math.min(height - 1, Math.max(0, k)) * width + x]
    for (let y = 0; y < height; y++) {
      column[y] = s * scale
      s += out[Math.min(height - 1, y + r + 1) * width + x] - out[Math.max(0, y - r) * width + x]
    }
    for (let y = 0; y < height; y++) out[y * width + x] = column[y]
  }
  return out
}

// The lowest (or, with `highest`, the highest) value within `r` along one line of `n` values,
// read from `get` and written with `set` (van Herk / Gil–Werman: three passes whatever `r`).
function extremeLine(
  n: number,
  r: number,
  highest: boolean,
  get: (i: number) => number,
  set: (i: number, v: number) => void,
  before: Float32Array,
  after: Float32Array,
): void {
  const size = 2 * r + 1
  const pick = highest ? Math.max : Math.min
  const at = (i: number) => get(Math.min(n - 1, Math.max(0, i)))
  // Padded line positions run from -r to n + r - 1, in blocks of `size`.
  const total = n + 2 * r
  for (let start = 0; start < total; start += size) {
    const end = Math.min(total, start + size)
    before[start] = at(start - r)
    for (let i = start + 1; i < end; i++) before[i] = pick(before[i - 1], at(i - r))
    after[end - 1] = at(end - 1 - r)
    for (let i = end - 2; i >= start; i--) after[i] = pick(after[i + 1], at(i - r))
  }
  for (let i = 0; i < n; i++) set(i, pick(after[i], before[i + 2 * r]))
}

// The lowest value within `r` of each value (a square window), or the highest with `highest`.
export function extremeAround(values: Float32Array, width: number, height: number, r: number, highest = false): Float32Array {
  const out = new Float32Array(values.length)
  if (r < 1) {
    out.set(values)
    return out
  }
  const before = new Float32Array(Math.max(width, height) + 2 * r + 1)
  const after = new Float32Array(before.length)
  for (let y = 0; y < height; y++) {
    const o = y * width
    extremeLine(width, r, highest, (i) => values[o + i], (i, v) => (out[o + i] = v), before, after)
  }
  const column = new Float32Array(height)
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) column[y] = out[y * width + x]
    extremeLine(height, r, highest, (i) => column[i], (i, v) => (out[i * width + x] = v), before, after)
  }
  return out
}

// A "guided filter": `values` smoothed over `r`, but following the edges of `guide`, so a soft
// map (how hazy, how much paper) stops sharply where the picture has an edge. `eps` says how big
// an edge must be to stop it (in squared units of the guide).
export function guidedSmooth(guide: Float32Array, values: Float32Array, width: number, height: number, r: number, eps: number): Float32Array {
  const n = guide.length
  const product = new Float32Array(n)
  const square = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    product[i] = guide[i] * values[i]
    square[i] = guide[i] * guide[i]
  }
  const meanGuide = boxAverage(guide, width, height, r)
  const meanValues = boxAverage(values, width, height, r)
  const meanProduct = boxAverage(product, width, height, r)
  const meanSquare = boxAverage(square, width, height, r)
  // In each window, values ≈ a × guide + b.
  const a = product
  const b = square
  for (let i = 0; i < n; i++) {
    const variance = meanSquare[i] - meanGuide[i] * meanGuide[i]
    const covariance = meanProduct[i] - meanGuide[i] * meanValues[i]
    a[i] = covariance / (variance + eps)
    b[i] = meanValues[i] - a[i] * meanGuide[i]
  }
  const meanA = boxAverage(a, width, height, r)
  const meanB = boxAverage(b, width, height, r)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) out[i] = meanA[i] * guide[i] + meanB[i]
  return out
}
