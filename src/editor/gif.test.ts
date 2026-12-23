import { describe, expect, it } from 'vitest'
import { encodeGif, gifMaker, pickPalette, type GifFrame } from './gif.ts'

// A small GIF reader, to check what was written: the palette and each frame's palette numbers.
function readGif(bytes: Uint8Array) {
  let at = 6
  const u16 = () => bytes[at++] | (bytes[at++] << 8)
  const width = u16()
  const height = u16()
  const flags = bytes[at++]
  at += 2
  const size = 1 << ((flags & 7) + 1)
  const palette: number[][] = []
  for (let i = 0; i < size; i++) palette.push([bytes[at++], bytes[at++], bytes[at++]])
  const frames: { indices: number[]; delay: number; clear: number | null }[] = []
  let delay = 0
  let clear: number | null = null
  let loops = false
  while (at < bytes.length) {
    const kind = bytes[at++]
    if (kind === 0x3b) break
    if (kind === 0x21) {
      const label = bytes[at++]
      if (label === 0xf9) {
        at++
        const f = bytes[at++]
        delay = u16()
        const index = bytes[at++]
        clear = f & 1 ? index : null
        at++
      } else {
        if (label === 0xff) loops = true
        while (bytes[at]) at += bytes[at] + 1
        at++
      }
      continue
    }
    at += 9
    const min = bytes[at++]
    const data: number[] = []
    while (bytes[at]) {
      const n = bytes[at++]
      for (let i = 0; i < n; i++) data.push(bytes[at++])
    }
    at++
    // LZW
    const clearCode = 1 << min
    let codeSize = min + 1
    let dict: number[][] = []
    const reset = () => {
      dict = Array.from({ length: clearCode + 2 }, (_, i) => [i])
      codeSize = min + 1
    }
    reset()
    const indices: number[] = []
    let bit = 0
    let prev: number[] | null = null
    for (;;) {
      let code = 0
      for (let i = 0; i < codeSize; i++, bit++) code |= ((data[bit >> 3] >> (bit & 7)) & 1) << i
      if (code === clearCode) {
        reset()
        prev = null
        continue
      }
      if (code === clearCode + 1) break
      const entry: number[] = code < dict.length ? dict[code] : [...prev!, prev![0]]
      indices.push(...entry)
      if (prev) dict.push([...prev, entry[0]])
      if (dict.length === 1 << codeSize && codeSize < 12) codeSize++
      prev = entry
    }
    frames.push({ indices, delay, clear })
  }
  return { width, height, palette, frames, loops }
}

function frame(width: number, height: number, color: (x: number, y: number) => [number, number, number, number]): GifFrame {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set(color(x, y), (y * width + x) * 4)
  return { width, height, data }
}

describe('gif', () => {
  it('keeps a few colors exactly', () => {
    const f = frame(30, 20, (x) => (x < 10 ? [255, 0, 0, 255] : x < 20 ? [0, 128, 255, 255] : [255, 255, 255, 255]))
    const gif = readGif(encodeGif([f], { delay: 100, loop: false, dither: false }))
    expect(gif.width).toBe(30)
    expect(gif.frames).toHaveLength(1)
    const colors = gif.frames[0].indices.map((i) => gif.palette[i].join())
    expect(colors).toHaveLength(600)
    expect(colors[0]).toBe('255,0,0')
    expect(colors[15]).toBe('0,128,255')
    expect(colors[29]).toBe('255,255,255')
  })

  it('plays pages as frames, again and again, with see-through parts', () => {
    const a = frame(64, 64, (x, y) => [x * 4, y * 4, 100, x < 8 ? 0 : 255])
    const b = frame(64, 64, (x, y) => [255 - x * 4, y * 4, 0, 255])
    const gif = readGif(encodeGif([a, b], { delay: 500, loop: true, dither: true }))
    expect(gif.loops).toBe(true)
    expect(gif.frames).toHaveLength(2)
    expect(gif.frames[0].delay).toBe(50)
    expect(gif.frames[0].indices).toHaveLength(64 * 64)
    const clear = gif.frames[0].clear
    expect(clear).not.toBeNull()
    expect(gif.frames[0].indices[0]).toBe(clear)
    expect(gif.frames[0].indices[20]).not.toBe(clear)
    // Close to the real color (a 4096-step gradient through 255 colors, with mixed dots).
    const at = 30 * 64 + 40
    const got = gif.palette[gif.frames[1].indices[at]]
    const want = [255 - 40 * 4, 30 * 4, 0]
    expect(Math.abs(got[0] - want[0]) + Math.abs(got[1] - want[1]) + Math.abs(got[2] - want[2])).toBeLessThan(90)
  })

  it('makes a long moving picture one frame at a time, keeping only what changed', () => {
    const at = (left: number) => frame(40, 20, (x) => (x >= left && x < left + 10 ? [200, 0, 0, 255] : [255, 255, 255, 255]))
    const maker = gifMaker([at(0), at(20)], true)
    maker.add(at(0), 8)
    maker.add(at(20), 8)
    const gif = readGif(maker.finish())
    expect(gif.loops).toBe(true)
    expect(gif.frames.map((f) => f.delay)).toEqual([8, 8])
    const [first, second] = gif.frames
    expect(gif.palette[first.indices[5]]).toEqual([200, 0, 0])
    // Red moved from the left to the middle; the rest stays as it was.
    expect(gif.palette[second.indices[5]]).toEqual([255, 255, 255])
    expect(gif.palette[second.indices[25]]).toEqual([200, 0, 0])
    expect(second.indices[35]).toBe(second.clear)
  })

  it('packs big busy pictures without losing a spot', () => {
    let seed = 7
    const random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % 6
    const colors: [number, number, number, number][] = [[0, 0, 0, 255], [255, 0, 0, 255], [0, 255, 0, 255], [0, 0, 255, 255], [255, 255, 0, 255], [255, 255, 255, 255]]
    const f = frame(300, 200, () => colors[random()])
    const gif = readGif(encodeGif([f], { delay: 100, loop: false, dither: false }))
    const got = gif.frames[0].indices.map((i) => gif.palette[i].join())
    const want = Array.from({ length: 300 * 200 }, (_, i) => Array.from(f.data.slice(i * 4, i * 4 + 3)).join())
    expect(got).toEqual(want)
  })

  it('picks the colors that matter', () => {
    const f = frame(10, 10, (x) => (x < 5 ? [10, 10, 10, 255] : [240, 240, 240, 255]))
    expect(pickPalette([f], 256)).toHaveLength(2)
  })
})
