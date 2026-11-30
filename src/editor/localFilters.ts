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

// The lowest (or, with `highest`, the highest) value within `r` along one line of `n` values: from
// `src` (every `stride` values from `start`) into `dst` the same way (van Herk / Gil–Werman: three
// passes whatever `r`). `line` holds the padded line, `before` and `after` the running extremes.
function extremeLine(
  src: Float32Array,
  dst: Float32Array,
  start: number,
  stride: number,
  n: number,
  r: number,
  highest: boolean,
  line: Float32Array,
  before: Float32Array,
  after: Float32Array,
): void {
  const size = 2 * r + 1
  const total = n + 2 * r
  // The line with its end values repeated r times on each side.
  const first = src[start]
  const last = src[start + (n - 1) * stride]
  for (let i = 0; i < r; i++) {
    line[i] = first
    line[r + n + i] = last
  }
  for (let i = 0; i < n; i++) line[r + i] = src[start + i * stride]
  for (let from = 0; from < total; from += size) {
    const end = Math.min(total, from + size)
    let m = line[from]
    before[from] = m
    for (let i = from + 1; i < end; i++) {
      const v = line[i]
      if (highest ? v > m : v < m) m = v
      before[i] = m
    }
    m = line[end - 1]
    after[end - 1] = m
    for (let i = end - 2; i >= from; i--) {
      const v = line[i]
      if (highest ? v > m : v < m) m = v
      after[i] = m
    }
  }
  for (let i = 0; i < n; i++) {
    const a = after[i]
    const b = before[i + 2 * r]
    dst[start + i * stride] = highest ? (a > b ? a : b) : a < b ? a : b
  }
}

// The lowest value within `r` of each value (a square window), or the highest with `highest`.
export function extremeAround(values: Float32Array, width: number, height: number, r: number, highest = false): Float32Array {
  const out = new Float32Array(values.length)
  if (r < 1) {
    out.set(values)
    return out
  }
  const length = Math.max(width, height) + 2 * r + 1
  const line = new Float32Array(length)
  const before = new Float32Array(length)
  const after = new Float32Array(length)
  for (let y = 0; y < height; y++) extremeLine(values, out, y * width, 1, width, r, highest, line, before, after)
  for (let x = 0; x < width; x++) extremeLine(out, out, x, width, height, r, highest, line, before, after)
  return out
}

// A grid `factor` times smaller each way, each value the highest (or the average) of its block.
export function shrinkGrid(values: Float32Array, width: number, height: number, factor: number, highest: boolean): { values: Float32Array; width: number; height: number } {
  const sw = Math.ceil(width / factor)
  const sh = Math.ceil(height / factor)
  const out = new Float32Array(sw * sh)
  const counts = highest ? null : new Float32Array(sw * sh)
  if (highest) out.fill(-Infinity)
  for (let y = 0; y < height; y++) {
    const row = Math.floor(y / factor) * sw
    for (let x = 0; x < width; x++) {
      const k = row + Math.floor(x / factor)
      const v = values[y * width + x]
      if (highest) {
        if (v > out[k]) out[k] = v
      } else {
        out[k] += v
        counts![k]++
      }
    }
  }
  if (counts) for (let k = 0; k < out.length; k++) out[k] /= counts[k]
  return { values: out, width: sw, height: sh }
}

// A small grid made `factor` times bigger again, `width` × `height`, blending smoothly between values.
export function growGrid(small: Float32Array, sw: number, sh: number, factor: number, width: number, height: number): Float32Array {
  const out = new Float32Array(width * height)
  for (let y = 0; y < height; y++) {
    const fy = Math.min(sh - 1, Math.max(0, (y + 0.5) / factor - 0.5))
    const y0 = Math.floor(fy)
    const y1 = Math.min(sh - 1, y0 + 1)
    const ty = fy - y0
    for (let x = 0; x < width; x++) {
      const fx = Math.min(sw - 1, Math.max(0, (x + 0.5) / factor - 0.5))
      const x0 = Math.floor(fx)
      const x1 = Math.min(sw - 1, x0 + 1)
      const tx = fx - x0
      const top = small[y0 * sw + x0] * (1 - tx) + small[y0 * sw + x1] * tx
      const bottom = small[y1 * sw + x0] * (1 - tx) + small[y1 * sw + x1] * tx
      out[y * width + x] = top * (1 - ty) + bottom * ty
    }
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
