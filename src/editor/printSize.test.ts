import { describe, expect, it } from 'vitest'
import { withPrintSize } from './printSize.ts'

// A one-pixel PNG.
const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0))
const JFIF = [0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]
const REST = [0xff, 0xdb, 0, 4, 1, 2, 0xff, 0xd9]

describe('the size on paper inside a picture', () => {
  it('goes right after the first part of a PNG', () => {
    const out = withPrintSize(PNG, 300)
    expect(out.length).toBe(PNG.length + 21)
    expect([...out.subarray(33, 37)]).toEqual([0, 0, 0, 9])
    expect(String.fromCharCode(...out.subarray(37, 41))).toBe('pHYs')
    // 300 to the inch is 11811 to the meter.
    expect(new DataView(out.buffer).getUint32(41)).toBe(11811)
    expect(out[49]).toBe(1)
    // What a PNG reader checks it against.
    expect(new DataView(out.buffer).getUint32(50)).toBe(0x78a53f76)
    expect([...out.subarray(54)]).toEqual([...PNG.subarray(33)])
  })

  it('takes the place of the size in a JPG', () => {
    const out = withPrintSize(new Uint8Array([0xff, 0xd8, ...JFIF, ...REST]), 300)
    expect(out.length).toBe(2 + JFIF.length + REST.length)
    expect([...out.subarray(13, 18)]).toEqual([1, 1, 44, 1, 44])
    expect([...out.subarray(20)]).toEqual(REST)
  })

  it('is added to a JPG that has no opening part', () => {
    const out = withPrintSize(new Uint8Array([0xff, 0xd8, ...REST, ...new Array(20).fill(0)]), 96)
    expect([...out.subarray(2, 20)]).toEqual([0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 1, 0, 96, 0, 96, 0, 0])
    expect([...out.subarray(20, 28)]).toEqual(REST)
  })

  it('leaves other files alone', () => {
    const webp = new Uint8Array(40).fill(7)
    expect(withPrintSize(webp, 300)).toBe(webp)
  })
})
