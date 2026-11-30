// Reading and writing Photoshop files (.psd, and .psb for very big ones), with their layers.
// Everything here works on plain pixel lists, so it runs anywhere; io.ts turns the result into a
// design. Only what a design can hold is read: each layer's pixels, name, place, how solid it is,
// whether it shows, how it mixes, its soft hiding (a layer mask) and which folder it is in.
// Things Photoshop works out itself (adjustment layers, layer styles, clipping) can't be read
// from the file, so `inexact` says when the finished picture would look different without them.

export interface PsdPixels {
  width: number
  height: number
  // Red, green, blue and see-through for each spot, row by row.
  data: Uint8ClampedArray
}

export interface PsdLayer {
  name: string
  left: number
  top: number
  // Null for a layer with no pixels (an empty layer).
  pixels: PsdPixels | null
  // 0 to 1.
  opacity: number
  visible: boolean
  // Photoshop's four-letter name for how it mixes, like 'norm' or 'mul '.
  blend: string
  // How hidden each spot is, 0 (shows) to 255 (hidden), covering the same box as `pixels`.
  hide: Uint8ClampedArray | null
  // The outermost folder it is in, if any.
  folder: { id: number; name: string } | null
}

export interface PsdFile {
  width: number
  height: number
  // Bottom layer first.
  layers: PsdLayer[]
  // The finished picture the file keeps beside its layers.
  composite: PsdPixels | null
  // Set when the layers alone don't make the same picture as Photoshop shows.
  inexact: boolean
}

export class PsdError extends Error {}

// Additional layer information that means Photoshop changes the look in ways the layers' own
// pixels don't hold.
const LOOK_KEYS = new Set([
  'lfx2', 'lrFX', 'lmfx', // layer styles: shadows, glows, bevels
  'levl', 'curv', 'brit', 'hue ', 'hue2', 'blnc', 'blwh', 'expA', 'vibA', 'mixr', 'clrL', 'nvrt', 'post', 'thrs', 'grdm', 'selc', 'phfl', // adjustment layers
  'SoCo', 'GdFl', 'PtFl', // fill layers
  'vmsk', 'vsms', // vector masks
])

class Reader {
  offset = 0
  private view: DataView
  readonly bytes: Uint8Array
  constructor(bytes: Uint8Array) {
    this.bytes = bytes
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  }
  need(count: number) {
    if (this.offset + count > this.bytes.length) throw new PsdError('The file ends too soon.')
  }
  u8() {
    this.need(1)
    return this.bytes[this.offset++]
  }
  u16() {
    this.need(2)
    const v = this.view.getUint16(this.offset)
    this.offset += 2
    return v
  }
  i16() {
    this.need(2)
    const v = this.view.getInt16(this.offset)
    this.offset += 2
    return v
  }
  u32() {
    this.need(4)
    const v = this.view.getUint32(this.offset)
    this.offset += 4
    return v
  }
  i32() {
    this.need(4)
    const v = this.view.getInt32(this.offset)
    this.offset += 4
    return v
  }
  u64() {
    const high = this.u32()
    return high * 2 ** 32 + this.u32()
  }
  text(count: number) {
    this.need(count)
    let s = ''
    for (let i = 0; i < count; i++) s += String.fromCharCode(this.bytes[this.offset + i])
    this.offset += count
    return s
  }
  skip(count: number) {
    this.offset += count
  }
  take(count: number) {
    this.need(count)
    const part = this.bytes.subarray(this.offset, this.offset + count)
    this.offset += count
    return part
  }
}

// PackBits, the run-length packing Photoshop uses for each row.
function unpackBits(source: Uint8Array, out: Uint8Array, at: number, length: number) {
  let i = 0
  let o = at
  const end = at + length
  while (i < source.length && o < end) {
    const n = source[i++]
    if (n < 128) {
      const count = Math.min(n + 1, end - o, source.length - i)
      out.set(source.subarray(i, i + count), o)
      i += n + 1
      o += count
    } else if (n > 128) {
      const count = Math.min(257 - n, end - o)
      out.fill(source[i++], o, o + count)
      o += count
    }
  }
}

export function packBits(row: Uint8Array): Uint8Array {
  const out: number[] = []
  let i = 0
  while (i < row.length) {
    let run = 1
    while (i + run < row.length && run < 128 && row[i + run] === row[i]) run++
    if (run >= 3) {
      out.push(257 - run, row[i])
      i += run
      continue
    }
    const start = i
    let count = 0
    while (i < row.length && count < 128) {
      if (i + 2 < row.length && row[i] === row[i + 1] && row[i] === row[i + 2]) break
      i++
      count++
    }
    out.push(count - 1)
    for (let k = start; k < start + count; k++) out.push(row[k])
  }
  return Uint8Array.from(out)
}

// One channel's values (0–255) for a width × height box, from 8 or 16 bits a value.
function readChannel(r: Reader, end: number, width: number, height: number, depth: number, big: boolean, compression?: number): Uint8Array {
  const kind = compression ?? r.u16()
  const bytesPer = depth / 8
  const rowBytes = width * bytesPer
  const raw = new Uint8Array(rowBytes * height)
  if (kind === 0) {
    raw.set(r.take(Math.min(raw.length, end - r.offset)))
  } else if (kind === 1) {
    const counts: number[] = []
    for (let y = 0; y < height; y++) counts.push(big ? r.u32() : r.u16())
    for (let y = 0; y < height; y++) unpackBits(r.take(Math.min(counts[y], end - r.offset)), raw, y * rowBytes, rowBytes)
  } else {
    throw new PsdError('This file is packed in a way Pixel Studio can’t read yet (zip).')
  }
  if (bytesPer === 1) return raw
  const out = new Uint8Array(width * height)
  // 16 bits: the high byte is enough. 32 bits: a number from 0 to 1.
  if (bytesPer === 2) for (let i = 0; i < out.length; i++) out[i] = raw[i * 2]
  else {
    const view = new DataView(raw.buffer)
    for (let i = 0; i < out.length; i++) out[i] = Math.round(Math.min(1, Math.max(0, view.getFloat32(i * 4))) ** (1 / 2.2) * 255)
  }
  return out
}

// Red, green, blue and see-through from the file's channels, in its color mode.
// `palette` is the color table of an indexed-color file: 256 reds, then 256 greens, then 256 blues.
function toRgba(channels: Map<number, Uint8Array>, count: number, mode: number, palette: Uint8Array | null = null): Uint8ClampedArray {
  const data = new Uint8ClampedArray(count * 4)
  const c0 = channels.get(0)
  const c1 = channels.get(1)
  const c2 = channels.get(2)
  const c3 = channels.get(3)
  const alpha = channels.get(-1)
  for (let i = 0; i < count; i++) {
    let r: number, g: number, b: number
    if (mode === 4) {
      // Print inks, kept inverted (255 means no ink).
      const k = (c3?.[i] ?? 255) / 255
      r = (c0?.[i] ?? 255) * k
      g = (c1?.[i] ?? 255) * k
      b = (c2?.[i] ?? 255) * k
    } else if (mode === 2 && palette) {
      const index = c0?.[i] ?? 0
      r = palette[index]
      g = palette[256 + index]
      b = palette[512 + index]
    } else if (mode === 1 || mode === 8) {
      r = g = b = c0?.[i] ?? 0
    } else {
      r = c0?.[i] ?? 0
      g = c1?.[i] ?? 0
      b = c2?.[i] ?? 0
    }
    data[i * 4] = r
    data[i * 4 + 1] = g
    data[i * 4 + 2] = b
    data[i * 4 + 3] = alpha ? alpha[i] : 255
  }
  return data
}

interface ChannelInfo {
  id: number
  length: number
}

interface Record {
  top: number
  left: number
  bottom: number
  right: number
  channels: ChannelInfo[]
  blend: string
  opacity: number
  clipped: boolean
  hidden: boolean
  name: string
  section: number
  mask: { top: number; left: number; bottom: number; right: number; color: number; off: boolean } | null
  looks: boolean
}

function readRecord(r: Reader, big: boolean): Record {
  const top = r.i32()
  const left = r.i32()
  const bottom = r.i32()
  const right = r.i32()
  const count = r.u16()
  const channels: ChannelInfo[] = []
  for (let i = 0; i < count; i++) channels.push({ id: r.i16(), length: big ? r.u64() : r.u32() })
  if (r.text(4) !== '8BIM') throw new PsdError('A layer in this file is damaged.')
  const blend = r.text(4)
  const opacity = r.u8() / 255
  const clipped = r.u8() !== 0
  const flags = r.u8()
  r.u8()
  const extraEnd = r.u32() + r.offset
  let mask: Record['mask'] = null
  const maskLength = r.u32()
  if (maskLength >= 18) {
    const at = r.offset
    const mTop = r.i32()
    const mLeft = r.i32()
    const mBottom = r.i32()
    const mRight = r.i32()
    const color = r.u8()
    const maskFlags = r.u8()
    mask = { top: mTop, left: mLeft, bottom: mBottom, right: mRight, color, off: (maskFlags & 2) !== 0 }
    r.offset = at + maskLength
  } else r.offset += maskLength
  r.skip(r.u32())
  const nameLength = r.u8()
  // Old files name layers in the Mac's own letters; the full name in any language (luni) replaces it.
  let name = r.text(nameLength)
  r.offset += (4 - ((nameLength + 1) % 4)) % 4
  let section = 0
  let looks = false
  while (r.offset + 12 <= extraEnd) {
    const sig = r.text(4)
    if (sig !== '8BIM' && sig !== '8B64') break
    const key = r.text(4)
    const longKeys = ['LMsk', 'Lr16', 'Lr32', 'Layr', 'Mt16', 'Mt32', 'Mtrn', 'Alph', 'FMsk', 'lnk2', 'FEid', 'FXid', 'PxSD']
    const length = big && longKeys.includes(key) ? r.u64() : r.u32()
    const at = r.offset
    if (key === 'luni' && length >= 4) {
      const chars = r.u32()
      let unicode = ''
      for (let i = 0; i < chars && r.offset + 2 <= at + length; i++) unicode += String.fromCharCode(r.u16())
      name = unicode.replace(/\0+$/, '')
    } else if ((key === 'lsct' || key === 'lsdk') && length >= 4) {
      section = r.u32()
    } else if (LOOK_KEYS.has(key)) {
      looks = true
    }
    r.offset = at + length
    // Lengths are rounded up to an even count.
    if (r.offset % 2 && r.offset < extraEnd && length % 2) r.offset++
  }
  r.offset = extraEnd
  return { top, left, bottom, right, channels, blend, opacity, clipped, hidden: (flags & 2) !== 0, name, section, mask, looks }
}

export function isPsdBytes(head: Uint8Array): boolean {
  return head.length >= 6 && head[0] === 0x38 && head[1] === 0x42 && head[2] === 0x50 && head[3] === 0x53 && (head[5] === 1 || head[5] === 2)
}

// The largest side a design can have, so files too big to open are named, not half-read.
export function readPsd(bytes: Uint8Array, maxSide = Infinity): PsdFile {
  const r = new Reader(bytes)
  if (!isPsdBytes(bytes)) throw new PsdError('This is not a Photoshop file.')
  r.offset = 4
  const version = r.u16()
  const big = version === 2
  r.offset += 6
  const channelCount = r.u16()
  const height = r.u32()
  const width = r.u32()
  const depth = r.u16()
  const mode = r.u16()
  if (![1, 8, 16, 32].includes(depth)) throw new PsdError('This file uses a color depth Pixel Studio can’t read.')
  if (depth === 1) throw new PsdError('This is a black-and-white bitmap file. Save it as grayscale in Photoshop, then open it here.')
  if (![1, 2, 3, 4, 8].includes(mode)) throw new PsdError('This file uses a color mode Pixel Studio can’t read yet. Save it as RGB in Photoshop, then open it here.')
  if (width > maxSide || height > maxSide) throw new PsdError(`TOO_BIG:${width}x${height}`)
  // Color mode data: the color table of an indexed-color file.
  const colorDataLength = r.u32()
  const palette = mode === 2 && colorDataLength >= 768 ? r.take(768) : null
  if (mode === 2 && !palette) throw new PsdError('This indexed-color file has no color table.')
  r.skip(colorDataLength - (palette ? 768 : 0))
  r.skip(r.u32()) // image resources
  const layerAndMaskLength = big ? r.u64() : r.u32()
  const layerAndMaskEnd = r.offset + layerAndMaskLength
  const layers: PsdLayer[] = []
  let inexact = false
  if (layerAndMaskLength > 0) {
    const infoLength = big ? r.u64() : r.u32()
    const infoEnd = r.offset + infoLength
    if (infoLength > 0) {
      const count = Math.abs(r.i16())
      const records: Record[] = []
      for (let i = 0; i < count; i++) records.push(readRecord(r, big))
      // Folders: Photoshop keeps them as an "end of folder" layer below the folder's layers and the
      // folder itself above them, so going from the bottom, a folder opens at its end marker.
      const open: { id: number; name: string; hidden: boolean; opacity: number }[] = []
      const folderOf: ({ id: number; name: string; hidden: boolean; opacity: number }[] | null)[] = new Array(count).fill(null)
      let nextFolder = 1
      // The folder's name is only known at its top, so names are filled in afterwards.
      const folders = new Map<number, { name: string; hidden: boolean; opacity: number }>()
      for (let i = 0; i < count; i++) {
        const rec = records[i]
        if (rec.section === 3) {
          const id = nextFolder++
          const folder = { id, name: '', hidden: false, opacity: 1 }
          folders.set(id, folder)
          open.push(folder)
        } else if (rec.section === 1 || rec.section === 2) {
          const folder = open.pop()
          if (folder) {
            folder.name = rec.name
            folder.hidden = rec.hidden
            folder.opacity = rec.opacity
            if (rec.looks || (rec.blend !== 'pass' && rec.blend !== 'norm')) inexact = true
          }
        } else folderOf[i] = [...open]
      }
      for (let i = 0; i < count; i++) {
        const rec = records[i]
        const w = rec.right - rec.left
        const h = rec.bottom - rec.top
        const channels = new Map<number, Uint8Array>()
        let hide: Uint8ClampedArray | null = null
        for (const channel of rec.channels) {
          const end = r.offset + channel.length
          if (channel.length < 2) {
            r.offset = end
            continue
          }
          if (channel.id === -2 && rec.mask && !rec.mask.off) {
            const m = rec.mask
            const mw = m.right - m.left
            const mh = m.bottom - m.top
            if (mw > 0 && mh > 0 && w > 0 && h > 0) {
              const values = readChannel(r, end, mw, mh, depth, big)
              // Spread over the layer's own box: outside the mask's box its one color counts.
              hide = new Uint8ClampedArray(w * h).fill(255 - m.color)
              for (let y = 0; y < h; y++) {
                const my = rec.top + y - m.top
                if (my < 0 || my >= mh) continue
                for (let x = 0; x < w; x++) {
                  const mx = rec.left + x - m.left
                  if (mx >= 0 && mx < mw) hide[y * w + x] = 255 - values[my * mw + mx]
                }
              }
            }
          } else if (channel.id >= -1 && w > 0 && h > 0) {
            channels.set(channel.id, readChannel(r, end, w, h, depth, big))
          }
          r.offset = end
        }
        if (rec.section !== 0) continue
        const inFolders = folderOf[i] ?? []
        if (rec.looks || rec.clipped) inexact = true
        // An adjustment or fill layer has no pixels of its own but changes the picture.
        if ((w <= 0 || h <= 0) && rec.looks) inexact = true
        const outer = inFolders[0]
        const visible = !rec.hidden && inFolders.every((f) => !folders.get(f.id)?.hidden)
        const opacity = inFolders.reduce((o, f) => o * (folders.get(f.id)?.opacity ?? 1), rec.opacity)
        layers.push({
          name: rec.name,
          left: rec.left,
          top: rec.top,
          pixels: w > 0 && h > 0 ? { width: w, height: h, data: toRgba(channels, w * h, mode, palette) } : null,
          opacity,
          visible,
          blend: rec.blend,
          hide,
          folder: outer ? { id: outer.id, name: folders.get(outer.id)?.name || 'Folder' } : null,
        })
      }
    }
    r.offset = infoEnd
  }
  r.offset = layerAndMaskEnd
  let composite: PsdPixels | null = null
  if (r.offset + 2 <= bytes.length) {
    try {
      const compression = r.u16()
      const count = width * height
      const channels = new Map<number, Uint8Array>()
      const used = mode === 4 ? 4 : mode === 3 ? 3 : 1
      const planes = Math.min(channelCount, used + 1)
      if (compression === 1) {
        // Every row's packed length comes first, for all the channels.
        const counts: number[] = []
        for (let i = 0; i < channelCount * height; i++) counts.push(big ? r.u32() : r.u16())
        const bytesPer = depth / 8
        for (let c = 0; c < planes; c++) {
          const raw = new Uint8Array(width * bytesPer * height)
          for (let y = 0; y < height; y++) unpackBits(r.take(counts[c * height + y]), raw, y * width * bytesPer, width * bytesPer)
          const values = bytesPer === 1 ? raw : Uint8Array.from({ length: count }, (_, i) => raw[i * bytesPer])
          channels.set(c === used ? -1 : c, values)
        }
      } else if (compression === 0) {
        for (let c = 0; c < planes; c++) {
          const values = readChannel(r, bytes.length, width, height, depth, big, 0)
          channels.set(c === used ? -1 : c, values)
        }
      }
      // In a file without layers, an extra channel is a kept selection, not see-through parts.
      if (layers.length === 0) channels.delete(-1)
      if (channels.size) composite = { width, height, data: toRgba(channels, count, mode, palette) }
    } catch {
      composite = null
    }
  }
  if (layers.length === 0 && !composite) throw new PsdError('This Photoshop file has no picture in it.')
  return { width, height, layers, composite, inexact }
}

// Photoshop's names for how a layer mixes, and ours.
export const PSD_BLENDS: [string, string][] = [
  ['norm', 'normal'],
  ['mul ', 'multiply'],
  ['scrn', 'screen'],
  ['over', 'overlay'],
  ['sLit', 'soft-light'],
  ['hLit', 'hard-light'],
  ['dark', 'darken'],
  ['lite', 'lighten'],
  ['div ', 'color-dodge'],
  ['idiv', 'color-burn'],
  ['diff', 'difference'],
  ['smud', 'exclusion'],
  ['hue ', 'hue'],
  ['sat ', 'saturation'],
  ['colr', 'color'],
  ['lum ', 'luminosity'],
]

export interface PsdLayerIn {
  name: string
  left: number
  top: number
  pixels: PsdPixels
  opacity: number
  visible: boolean
  blend?: string
}

class Writer {
  private parts: Uint8Array[] = []
  length = 0
  push(part: Uint8Array) {
    this.parts.push(part)
    this.length += part.length
  }
  u8(v: number) {
    this.push(Uint8Array.of(v & 255))
  }
  u16(v: number) {
    this.push(Uint8Array.of((v >> 8) & 255, v & 255))
  }
  u32(v: number) {
    this.push(Uint8Array.of((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255))
  }
  text(s: string) {
    this.push(Uint8Array.from(s, (c) => c.charCodeAt(0) & 255))
  }
  bytes(): Uint8Array {
    const out = new Uint8Array(this.length)
    let at = 0
    for (const p of this.parts) {
      out.set(p, at)
      at += p.length
    }
    return out
  }
}

// One channel packed row by row, with the row lengths first (and the packing kind when asked).
function packedChannel(values: Uint8Array, width: number, height: number, withKind: boolean): Uint8Array {
  const w = new Writer()
  if (withKind) w.u16(1)
  const rows: Uint8Array[] = []
  for (let y = 0; y < height; y++) rows.push(packBits(values.subarray(y * width, (y + 1) * width)))
  for (const row of rows) w.u16(row.length)
  for (const row of rows) w.push(row)
  return w.bytes()
}

function plane(p: PsdPixels, c: number): Uint8Array {
  const out = new Uint8Array(p.width * p.height)
  for (let i = 0; i < out.length; i++) out[i] = p.data[i * 4 + c]
  return out
}

// A Photoshop file with each layer kept apart (bottom first), and the finished picture for
// programs that only show that.
export function writePsd(width: number, height: number, layers: PsdLayerIn[], composite: PsdPixels): Uint8Array {
  const w = new Writer()
  w.text('8BPS')
  w.u16(1)
  w.push(new Uint8Array(6))
  w.u16(4)
  w.u32(height)
  w.u32(width)
  w.u16(8)
  w.u16(3)
  w.u32(0) // color mode data
  w.u32(0) // image resources

  const info = new Writer()
  info.u16(layers.length === 0 ? 0 : 0x10000 - layers.length) // negative: the first alpha is the merged see-through
  const channelData: Uint8Array[][] = []
  for (const layer of layers) {
    const { width: lw, height: lh } = layer.pixels
    const channels = [-1, 0, 1, 2].map((id) => ({ id, data: packedChannel(plane(layer.pixels, id === -1 ? 3 : id), lw, lh, true) }))
    channelData.push(channels.map((c) => c.data))
    info.u32(layer.top)
    info.u32(layer.left)
    info.u32(layer.top + lh)
    info.u32(layer.left + lw)
    info.u16(channels.length)
    for (const c of channels) {
      info.u16(c.id & 0xffff)
      info.u32(c.data.length)
    }
    info.text('8BIM')
    info.text(layer.blend ?? 'norm')
    info.u8(Math.round(Math.max(0, Math.min(1, layer.opacity)) * 255))
    info.u8(0)
    info.u8(layer.visible ? 0 : 2)
    info.u8(0)
    const extra = new Writer()
    extra.u32(0) // no mask
    extra.u32(0) // no blending ranges
    const ascii = Array.from(layer.name, (c) => (c.charCodeAt(0) < 128 ? c : '_')).join('').slice(0, 255)
    extra.u8(ascii.length)
    extra.text(ascii)
    const pad = (4 - ((ascii.length + 1) % 4)) % 4
    extra.push(new Uint8Array(pad))
    // The name in full, in any language.
    const unicode = new Writer()
    unicode.u32(layer.name.length)
    for (let i = 0; i < layer.name.length; i++) unicode.u16(layer.name.charCodeAt(i))
    if (unicode.length % 4) unicode.push(new Uint8Array(4 - (unicode.length % 4)))
    extra.text('8BIM')
    extra.text('luni')
    extra.u32(unicode.length)
    extra.push(unicode.bytes())
    info.u32(extra.length)
    info.push(extra.bytes())
  }
  for (const channels of channelData) for (const c of channels) info.push(c)
  if (info.length % 2) info.u8(0)

  const layerInfo = info.bytes()
  w.u32(layerInfo.length + 4 + 4)
  w.u32(layerInfo.length)
  w.push(layerInfo)
  w.u32(0) // global mask info

  // The finished picture, channel after channel, all row lengths first.
  w.u16(1)
  const planes = [0, 1, 2, 3].map((c) => plane(composite, c))
  const rows = planes.map((values) => Array.from({ length: height }, (_, y) => packBits(values.subarray(y * width, (y + 1) * width))))
  for (const channel of rows) for (const row of channel) w.u16(row.length)
  for (const channel of rows) for (const row of channel) w.push(row)
  return w.bytes()
}
