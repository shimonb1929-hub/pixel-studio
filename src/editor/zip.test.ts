import { describe, expect, it } from 'vitest'
import { crc32, makeZip, uniqueNames } from './zip.ts'

describe('zip', () => {
  it('checks files the usual way', () => {
    expect(crc32(new TextEncoder().encode('hello'))).toBe(0x3610a686)
  })

  it('holds every file, with its name', async () => {
    const zip = makeZip([
      { name: 'a.png', data: Uint8Array.of(1, 2, 3) },
      { name: 'שלום.jpg', data: Uint8Array.of(4, 5) },
    ])
    const bytes = new Uint8Array(await zip.arrayBuffer())
    const view = new DataView(bytes.buffer)
    expect(view.getUint32(0, true)).toBe(0x04034b50)
    const end = bytes.length - 22
    expect(view.getUint32(end, true)).toBe(0x06054b50)
    expect(view.getUint16(end + 10, true)).toBe(2)
    expect(new TextDecoder().decode(bytes.slice(30, 35))).toBe('a.png')
    expect(Array.from(bytes.slice(35, 38))).toEqual([1, 2, 3])
  })

  it('numbers names that repeat', () => {
    expect(uniqueNames(['a.png', 'A.png', 'b.png', 'a.png'])).toEqual(['a.png', 'A (2).png', 'b.png', 'a (3).png'])
  })
})
