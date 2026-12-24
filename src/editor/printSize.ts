import { crc32 } from './zip.ts'

// How big a picture is on paper is written inside the file, so Word, a photo printer or a print
// shop puts an A4 design on an A4 sheet instead of one four times as big. Browsers leave it out.

const u32 = (value: number) => [(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255]

function withPart(bytes: Uint8Array, at: number, part: number[], skip = 0): Uint8Array {
  const out = new Uint8Array(bytes.length - skip + part.length)
  out.set(bytes.subarray(0, at))
  out.set(part, at)
  out.set(bytes.subarray(at + skip), at + part.length)
  return out
}

// The same PNG or JPG, saying how many of its pixels go in an inch of paper. Any other file is left as it is.
export function withPrintSize(bytes: Uint8Array, pixelsPerInch: number): Uint8Array {
  if (!(pixelsPerInch > 0)) return bytes
  // PNG: right after its first part, which always takes the first 33 bytes.
  if (bytes.length > 33 && bytes[0] === 0x89 && bytes[1] === 0x50) {
    const perMeter = u32(Math.round(pixelsPerInch / 0.0254))
    const part = [0x70, 0x48, 0x59, 0x73, ...perMeter, ...perMeter, 1]
    return withPart(bytes, 33, [...u32(9), ...part, ...u32(crc32(new Uint8Array(part)))])
  }
  // JPG: in its opening part, which is added when it has none.
  if (bytes.length > 20 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    const perInch = Math.min(65535, Math.max(1, Math.round(pixelsPerInch)))
    const size = [1, perInch >> 8, perInch & 255, perInch >> 8, perInch & 255]
    const opens = bytes[2] === 0xff && bytes[3] === 0xe0 && String.fromCharCode(...bytes.subarray(6, 10)) === 'JFIF'
    if (opens) return withPart(bytes, 13, size, 5)
    return withPart(bytes, 2, [0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, ...size, 0, 0])
  }
  return bytes
}
