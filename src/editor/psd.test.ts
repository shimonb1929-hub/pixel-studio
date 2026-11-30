import { describe, expect, it } from 'vitest'
import { packBits, readPsd, writePsd, type PsdPixels } from './psd.ts'

function pixels(width: number, height: number, color: [number, number, number, number]): PsdPixels {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < width * height; i++) data.set(color, i * 4)
  return { width, height, data }
}

describe('psd', () => {
  it('packs rows so they unpack the same', () => {
    const row = Uint8Array.from([1, 1, 1, 1, 2, 3, 4, 4, 5, 5, 5, ...new Array(300).fill(9), 7])
    const packed = packBits(row)
    expect(packed.length).toBeLessThan(row.length)
    // Read back through a one-layer file.
    const p = { width: row.length, height: 1, data: new Uint8ClampedArray(row.length * 4) }
    row.forEach((v, i) => p.data.set([v, v, v, 255], i * 4))
    const file = readPsd(writePsd(row.length, 1, [{ name: 'Row', left: 0, top: 0, pixels: p, opacity: 1, visible: true }], p))
    expect(Array.from(file.layers[0].pixels!.data.filter((_, i) => i % 4 === 0))).toEqual(Array.from(row))
  })

  it('keeps every layer with its name, place, strength and showing', () => {
    const composite = pixels(40, 30, [255, 255, 255, 255])
    const bytes = writePsd(40, 30, [
      { name: 'Sky', left: 0, top: 0, pixels: pixels(40, 30, [20, 120, 220, 255]), opacity: 1, visible: true },
      { name: 'שמש', left: 5, top: -3, pixels: pixels(10, 8, [250, 200, 0, 128]), opacity: 0.5, visible: false, blend: 'scrn' },
    ], composite)
    const file = readPsd(bytes)
    expect(file.width).toBe(40)
    expect(file.height).toBe(30)
    expect(file.layers).toHaveLength(2)
    const [sky, sun] = file.layers
    expect(sky.name).toBe('Sky')
    expect(Array.from(sky.pixels!.data.slice(0, 4))).toEqual([20, 120, 220, 255])
    expect(sun.name).toBe('שמש')
    expect(sun.left).toBe(5)
    expect(sun.top).toBe(-3)
    expect(sun.pixels!.width).toBe(10)
    expect(Array.from(sun.pixels!.data.slice(0, 4))).toEqual([250, 200, 0, 128])
    expect(sun.opacity).toBeCloseTo(0.5, 1)
    expect(sun.visible).toBe(false)
    expect(sun.blend).toBe('scrn')
    expect(file.inexact).toBe(false)
    expect(Array.from(file.composite!.data.slice(0, 4))).toEqual([255, 255, 255, 255])
  })

  it('reads indexed colors through their color table', () => {
    const bytes: number[] = [...'8BPS'].map((c) => c.charCodeAt(0))
    const u16 = (v: number) => bytes.push((v >> 8) & 255, v & 255)
    const u32 = (v: number) => bytes.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255)
    u16(1)
    bytes.push(0, 0, 0, 0, 0, 0)
    u16(1) // channels
    u32(1) // height
    u32(2) // width
    u16(8)
    u16(2) // indexed
    u32(768)
    const table = new Array(768).fill(0)
    table[1] = 255 // index 1: red
    table[512 + 2] = 255 // index 2: blue
    bytes.push(...table)
    u32(0) // resources
    u32(0) // layers
    u16(0) // raw
    bytes.push(1, 2)
    const file = readPsd(Uint8Array.from(bytes))
    expect(Array.from(file.composite!.data)).toEqual([255, 0, 0, 255, 0, 0, 255, 255])
  })

  it('says when a file is not a Photoshop file or too big', () => {
    expect(() => readPsd(new Uint8Array(30))).toThrow()
    const bytes = writePsd(20, 20, [], pixels(20, 20, [0, 0, 0, 255]))
    expect(() => readPsd(bytes, 10)).toThrow(/TOO_BIG:20x20/)
    // A flat file still opens, from its finished picture.
    const flat = readPsd(bytes)
    expect(flat.layers).toHaveLength(0)
    expect(flat.composite!.width).toBe(20)
  })
})
