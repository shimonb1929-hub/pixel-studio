// Making GIF files: a still picture, or a moving one that shows each frame in turn. A GIF holds
// at most 256 colors, so the colors that matter most are picked from all the frames together,
// and in-between colors are made by mixing dots (dithering), so fades stay smooth.

export interface GifFrame {
  width: number
  height: number
  // Red, green, blue and see-through for each spot, row by row.
  data: Uint8ClampedArray
}

type Box = { colors: Uint32Array; from: number; to: number }

// Up to `count` colors that stand for all the given ones (median cut).
export function pickPalette(frames: GifFrame[], count: number): number[][] {
  const total = frames.reduce((n, f) => n + f.width * f.height, 0)
  // A sample is enough to find the colors that matter, and keeps big designs quick.
  const step = Math.max(1, Math.floor(total / 200_000))
  const sample: number[] = []
  let k = 0
  for (const f of frames) {
    for (let i = 0; i < f.width * f.height; i++, k++) {
      if (k % step || f.data[i * 4 + 3] < 128) continue
      sample.push((f.data[i * 4] << 16) | (f.data[i * 4 + 1] << 8) | f.data[i * 4 + 2])
    }
  }
  if (sample.length === 0) return [[0, 0, 0]]
  const colors = Uint32Array.from(sample)
  const boxes: Box[] = [{ colors, from: 0, to: colors.length }]
  const channel = (c: number, ch: number) => (c >> (16 - ch * 8)) & 255
  const range = (b: Box) => {
    const lo = [255, 255, 255]
    const hi = [0, 0, 0]
    for (let i = b.from; i < b.to; i++) {
      for (let ch = 0; ch < 3; ch++) {
        const v = channel(b.colors[i], ch)
        if (v < lo[ch]) lo[ch] = v
        if (v > hi[ch]) hi[ch] = v
      }
    }
    return hi.map((h, ch) => h - lo[ch])
  }
  while (boxes.length < count) {
    // Split the box whose colors spread the most (weighted by how many it holds).
    let best = -1
    let bestScore = 0
    let bestChannel = 0
    boxes.forEach((b, index) => {
      if (b.to - b.from < 2) return
      const r = range(b)
      const ch = r.indexOf(Math.max(...r))
      const score = r[ch] * Math.sqrt(b.to - b.from)
      if (score > bestScore) {
        bestScore = score
        best = index
        bestChannel = ch
      }
    })
    if (best < 0) break
    const b = boxes[best]
    const part = b.colors.subarray(b.from, b.to).sort((x, y) => channel(x, bestChannel) - channel(y, bestChannel))
    const middle = b.from + (part.length >> 1)
    boxes.splice(best, 1, { colors: b.colors, from: b.from, to: middle }, { colors: b.colors, from: middle, to: b.to })
  }
  // Each color is the middle of its box's colors.
  const seen = new Set<number>()
  const palette: number[][] = []
  for (const b of boxes) {
    const sum = [0, 0, 0]
    for (let i = b.from; i < b.to; i++) for (let ch = 0; ch < 3; ch++) sum[ch] += channel(b.colors[i], ch)
    const n = b.to - b.from
    const color = sum.map((s) => Math.round(s / n))
    const key = (color[0] << 16) | (color[1] << 8) | color[2]
    if (seen.has(key)) continue
    seen.add(key)
    palette.push(color)
  }
  return palette
}

// The nearest palette color for any color, remembered for colors close together.
function nearestFinder(palette: number[][]): (r: number, g: number, b: number) => number {
  const cache = new Int16Array(32768).fill(-1)
  return (r, g, b) => {
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)
    const known = cache[key]
    if (known >= 0) return known
    let best = 0
    let bestDistance = Infinity
    const cr = (r & 0xf8) | 4
    const cg = (g & 0xf8) | 4
    const cb = (b & 0xf8) | 4
    for (let i = 0; i < palette.length; i++) {
      const p = palette[i]
      const d = (p[0] - cr) ** 2 * 2 + (p[1] - cg) ** 2 * 4 + (p[2] - cb) ** 2 * 3
      if (d < bestDistance) {
        bestDistance = d
        best = i
      }
    }
    cache[key] = best
    return best
  }
}

// Each spot as a palette number. See-through spots get `clear`.
function toIndices(frame: GifFrame, palette: number[][], nearest: (r: number, g: number, b: number) => number, clear: number, dither: boolean): Uint8Array {
  const { width, height, data } = frame
  const out = new Uint8Array(width * height)
  // Leftover color from neighbours, for mixing dots.
  const error = dither ? new Float32Array((width + 2) * 2 * 3) : null
  for (let y = 0; y < height; y++) {
    const row = (y % 2) * (width + 2) * 3
    const next = ((y + 1) % 2) * (width + 2) * 3
    if (error) error.fill(0, next, next + (width + 2) * 3)
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      if (data[i * 4 + 3] < 128) {
        out[i] = clear
        continue
      }
      let r = data[i * 4]
      let g = data[i * 4 + 1]
      let b = data[i * 4 + 2]
      const e = row + (x + 1) * 3
      if (error) {
        r = Math.max(0, Math.min(255, r + error[e]))
        g = Math.max(0, Math.min(255, g + error[e + 1]))
        b = Math.max(0, Math.min(255, b + error[e + 2]))
      }
      const index = nearest(r, g, b)
      out[i] = index
      if (error) {
        const p = palette[index]
        const diff = [r - p[0], g - p[1], b - p[2]]
        for (let ch = 0; ch < 3; ch++) {
          const d = diff[ch]
          error[e + 3 + ch] += (d * 7) / 16
          error[next + x * 3 + ch] += (d * 3) / 16
          error[next + (x + 1) * 3 + ch] += (d * 5) / 16
          error[next + (x + 2) * 3 + ch] += d / 16
        }
      }
    }
  }
  return out
}

class Bytes {
  private chunks: Uint8Array[] = []
  private current: number[] = []
  push(...values: number[]) {
    for (const v of values) this.current.push(v & 255)
    if (this.current.length > 65536) this.flush()
  }
  u16(v: number) {
    this.push(v & 255, (v >> 8) & 255)
  }
  private flush() {
    this.chunks.push(Uint8Array.from(this.current))
    this.current = []
  }
  result(): Uint8Array {
    this.flush()
    const total = this.chunks.reduce((n, c) => n + c.length, 0)
    const out = new Uint8Array(total)
    let at = 0
    for (const c of this.chunks) {
      out.set(c, at)
      at += c.length
    }
    return out
  }
}

// The GIF way of packing the palette numbers (LZW), in blocks of up to 255 bytes.
function lzw(indices: Uint8Array, minCodeSize: number, out: Bytes) {
  out.push(minCodeSize)
  const clearCode = 1 << minCodeSize
  const endCode = clearCode + 1
  let codeSize = minCodeSize + 1
  let nextCode = endCode + 1
  let dict = new Map<number, number>()
  let bitBuffer = 0
  let bitCount = 0
  let block: number[] = []
  const emit = (code: number) => {
    bitBuffer |= code << bitCount
    bitCount += codeSize
    while (bitCount >= 8) {
      block.push(bitBuffer & 255)
      bitBuffer >>>= 8
      bitCount -= 8
      if (block.length === 255) {
        out.push(255, ...block)
        block = []
      }
    }
  }
  emit(clearCode)
  let prefix = indices[0]
  for (let i = 1; i < indices.length; i++) {
    const c = indices[i]
    const key = (prefix << 8) | c
    const known = dict.get(key)
    if (known !== undefined) {
      prefix = known
      continue
    }
    emit(prefix)
    if (nextCode < 4096) {
      dict.set(key, nextCode++)
      if (nextCode > 1 << codeSize && codeSize < 12) codeSize++
    } else {
      emit(clearCode)
      dict = new Map()
      codeSize = minCodeSize + 1
      nextCode = endCode + 1
    }
    prefix = c
  }
  emit(prefix)
  emit(endCode)
  if (bitCount > 0) block.push(bitBuffer & 255)
  for (let i = 0; i < block.length; i += 255) {
    const part = block.slice(i, i + 255)
    out.push(part.length, ...part)
  }
  out.push(0)
}

export interface GifOptions {
  // How long each frame shows, in milliseconds.
  delay: number
  // Plays again from the start forever.
  loop: boolean
  dither: boolean
}

// All frames must be the same size.
export function encodeGif(frames: GifFrame[], options: GifOptions): Uint8Array {
  const { width, height } = frames[0]
  const seeThrough = frames.some((f) => {
    for (let i = 3; i < f.data.length; i += 4) if (f.data[i] < 128) return true
    return false
  })
  const palette = pickPalette(frames, seeThrough ? 255 : 256)
  const clear = palette.length
  const used = palette.length + (seeThrough ? 1 : 0)
  let bits = 1
  while (1 << bits < used) bits++
  const size = 1 << bits
  const nearest = nearestFinder(palette)
  const out = new Bytes()
  startGif(out, width, height, palette, bits, size, frames.length > 1 && options.loop)
  for (const frame of frames) {
    const indices = toIndices(frame, palette, nearest, clear, options.dither)
    // Delay in hundredths of a second; with see-through parts, each frame is cleared first.
    addFrame(out, width, height, indices, bits, Math.max(2, Math.round(options.delay / 10)), seeThrough ? 2 : 1, seeThrough ? clear : null)
  }
  out.push(0x3b)
  return out.result()
}

function startGif(out: Bytes, width: number, height: number, palette: number[][], bits: number, size: number, loop: boolean) {
  for (const c of 'GIF89a') out.push(c.charCodeAt(0))
  out.u16(width)
  out.u16(height)
  out.push(0x80 | 0x70 | (bits - 1), 0, 0)
  for (let i = 0; i < size; i++) out.push(...(palette[i] ?? [0, 0, 0]))
  if (loop) out.push(0x21, 0xff, 11, ...Array.from('NETSCAPE2.0', (c) => c.charCodeAt(0)), 3, 1, 0, 0, 0)
}

// `delay` is in hundredths of a second; `after` is what happens to the frame when its time is over
// (1 stays, 2 cleared).
function addFrame(out: Bytes, width: number, height: number, indices: Uint8Array, bits: number, delay: number, after: number, clear: number | null) {
  out.push(0x21, 0xf9, 4, (after << 2) | (clear !== null ? 1 : 0))
  out.u16(delay)
  out.push(clear ?? 0, 0)
  out.push(0x2c)
  out.u16(0)
  out.u16(0)
  out.u16(width)
  out.u16(height)
  out.push(0)
  lzw(indices, Math.max(2, bits), out)
}

// Makes a long moving GIF one frame at a time, so a whole video never has to be held at once. The
// colors come from a few frames looked at first. Spots that didn't change since the frame before
// are left see-through, which makes the file much smaller.
export function gifMaker(samples: GifFrame[], loop: boolean): { add: (frame: GifFrame, delay: number) => void; finish: () => Uint8Array } {
  const { width, height } = samples[0]
  const palette = pickPalette(samples, 255)
  const clear = palette.length
  let bits = 1
  while (1 << bits < palette.length + 1) bits++
  const nearest = nearestFinder(palette)
  const out = new Bytes()
  startGif(out, width, height, palette, bits, 1 << bits, loop)
  let before: Uint32Array | null = null
  return {
    add: (frame, delay) => {
      const spots = new Uint32Array(frame.data.buffer.slice(frame.data.byteOffset, frame.data.byteOffset + frame.data.byteLength))
      const indices = toIndices(frame, palette, nearest, clear, true)
      if (before) for (let i = 0; i < spots.length; i++) if (spots[i] === before[i]) indices[i] = clear
      before = spots
      addFrame(out, width, height, indices, bits, delay, 1, clear)
    },
    finish: () => {
      out.push(0x3b)
      return out.result()
    },
  }
}
