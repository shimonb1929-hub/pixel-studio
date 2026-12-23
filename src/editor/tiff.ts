import type { IFD } from 'utif2'
import { createCanvas, getContext2d } from './document.ts'

// TIFF pictures come from scanners, fax programs, printers and Photoshop, and can hold several
// pages. Browsers can't open them (only Safari can, and just the first page), so Pixel Studio reads
// them with UTIF, which is loaded from its own site the first time a TIFF is opened.

export async function isTiff(file: Blob): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer())
  const [a, b, c, d] = head
  return (a === 0x49 && b === 0x49 && c === 42 && d === 0) || (a === 0x4d && b === 0x4d && c === 0 && d === 42)
}

// A file whose name or kind says TIFF, for when only that is known.
export function looksLikeTiff(file: Blob): boolean {
  return /^image\/tiff?$/i.test(file.type) || ('name' in file && typeof file.name === 'string' && /\.tiff?$/i.test(file.name))
}

export interface TiffPages {
  // The first pages, or the size of a page that is too big to open.
  pages: HTMLCanvasElement[]
  tooBig?: { width: number; height: number }
  // How many pages the file has.
  count: number
}

export async function readTiff(file: Blob, maxSide: number, maxPages: number): Promise<TiffPages> {
  const [library, buffer] = await Promise.all([import('utif2'), file.arrayBuffer()])
  const utif = ('default' in library ? library.default : library) as typeof import('utif2')
  const all = utif.decode(buffer).filter(isPage)
  const pages: HTMLCanvasElement[] = []
  for (const page of all.slice(0, maxPages)) {
    const [width, height] = [tag(page, 256, 0), tag(page, 257, 0)]
    if (width > maxSide || height > maxSide) return { pages, tooBig: { width, height }, count: all.length }
    const rgba = pagePixels(utif, buffer, page)
    const canvas = createCanvas(width, height)
    getContext2d(canvas).putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer as ArrayBuffer, rgba.byteOffset, width * height * 4), width, height), 0, 0)
    pages.push(upright(canvas, tag(page, 274, 1), stretch(page), maxSide))
  }
  return { pages, count: all.length }
}

function tags(page: IFD, id: number): number[] | null {
  const value = page[`t${id}`]
  return Array.isArray(value) || ArrayBuffer.isView(value) ? (value as number[]) : null
}

function tag(page: IFD, id: number, otherwise: number): number {
  return Number(tags(page, id)?.[0] ?? otherwise)
}

// Small previews and see-through parts can be stored next to the pages.
function isPage(page: IFD): boolean {
  return tag(page, 256, 0) > 0 && tag(page, 257, 0) > 0 && (tag(page, 254, 0) & 0b101) === 0
}

// Kinds of color a TIFF can hold.
const WHITE_IS_ZERO = 0
const BLACK_IS_ZERO = 1
const RGB = 2
const CMYK = 5
const JPEG = 7

function pagePixels(utif: typeof import('utif2'), buffer: ArrayBuffer, page: IFD): Uint8Array {
  const width = tag(page, 256, 0)
  const height = tag(page, 257, 0)
  // JPEG pages always come out in three colors, also the gray ones.
  if (tag(page, 259, 1) === JPEG && tag(page, 277, 1) === 1) Object.assign(page, { t277: [3], t258: [8, 8, 8], t262: [RGB] })
  const samples = tag(page, 277, 1)
  if (tag(page, 284, 1) === 2 && samples > 1) joinPlanes(utif, buffer, page, samples)
  else utif.decodeImage(buffer, page)
  if (!page.data?.length) throw new Error('no picture in the TIFF file')

  const kind = tag(page, 262, RGB)
  const bits = tag(page, 258, 1)
  const simple = kind === WHITE_IS_ZERO || kind === BLACK_IS_ZERO || kind === RGB || kind === CMYK
  // Numbers with a decimal point, palettes and pure black-and-white are read by UTIF.
  if (!simple || (bits !== 8 && bits !== 16) || tag(page, 339, 1) === 3) return utif.toRGBA8(page)

  // UTIF leaves 16-bit numbers with the small half first: only the big half is needed.
  const step = bits / 8
  const { data } = page
  const at = (index: number) => data[index * step + step - 1] ?? 0
  const colors = kind === RGB ? 3 : kind === CMYK ? 4 : 1
  // An extra channel is only see-through when the file says so: it can also be a saved selection.
  const extra = samples > colors ? tag(page, 338, 0) : 0
  const rgba = new Uint8Array(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    const from = i * samples
    const to = i * 4
    const alpha = extra ? at(from + colors) : 255
    let [r, g, b] = [at(from), at(from), at(from)]
    if (kind === RGB) [g, b] = [at(from + 1), at(from + 2)]
    else if (kind === WHITE_IS_ZERO) r = g = b = 255 - r
    else if (kind === CMYK) [r, g, b] = [0, 1, 2].map((ink) => ((255 - at(from + ink)) * (255 - at(from + 3))) / 255)
    // Colors can be stored already mixed with how see-through they are.
    if (extra === 1 && alpha) [r, g, b] = [r, g, b].map((v) => Math.min(255, (v * 255) / alpha))
    rgba[to] = r
    rgba[to + 1] = g
    rgba[to + 2] = b
    rgba[to + 3] = alpha
  }
  return rgba
}

// Photoshop can store all of the red first, then all of the green, then all of the blue.
function joinPlanes(utif: typeof import('utif2'), buffer: ArrayBuffer, page: IFD, samples: number) {
  const bits = tags(page, 258) ?? [8]
  const step = bits[0] / 8
  const width = tag(page, 256, 0)
  const height = tag(page, 257, 0)
  const [offsets, sizes] = tags(page, 324) ? [324, 325] : [273, 279]
  const parts = (tags(page, offsets)?.length ?? 0) / samples
  if (!Number.isInteger(step) || !Number.isInteger(parts)) throw new Error('unknown kind of TIFF')
  const data = new Uint8Array(width * height * samples * step)
  for (let s = 0; s < samples; s++) {
    const share = (id: number) => Array.from(tags(page, id) ?? []).slice(s * parts, (s + 1) * parts)
    const plane = { ...page, t284: [1], t277: [1], t258: [bits[0]], t262: [BLACK_IS_ZERO], [`t${offsets}`]: share(offsets), [`t${sizes}`]: share(sizes) } as IFD
    utif.decodeImage(buffer, plane)
    for (let i = 0; i < width * height; i++) for (let b = 0; b < step; b++) data[(i * samples + s) * step + b] = plane.data[i * step + b]
  }
  Object.assign(page, { data, width, height })
}

// How much taller than wide the dots are: faxes often have half as many lines as dots.
function stretch(page: IFD): number {
  // Fractions come as two numbers.
  const dots = (id: number) => {
    const value: unknown = tags(page, id)?.[0]
    return Array.isArray(value) ? value[0] / value[1] : Number(value ?? 1)
  }
  const ratio = dots(282) / dots(283)
  return Number.isFinite(ratio) && ratio > 0.2 && ratio < 5 && Math.abs(ratio - 1) > 0.05 ? ratio : 1
}

// The page the right way up, with square dots. The turn is a number from 1 to 8, as in photos.
function upright(canvas: HTMLCanvasElement, turn: number, ratio: number, maxSide: number): HTMLCanvasElement {
  if ((turn < 2 || turn > 8) && ratio === 1) return canvas
  const { width, height } = canvas
  let w = ratio < 1 ? width / ratio : width
  let h = ratio > 1 ? height * ratio : height
  const fit = Math.min(1, maxSide / Math.max(w, h))
  w = Math.max(1, Math.round(w * fit))
  h = Math.max(1, Math.round(h * fit))
  const sideways = turn >= 5 && turn <= 8
  const result = createCanvas(sideways ? h : w, sideways ? w : h)
  const ctx = getContext2d(result)
  ctx.imageSmoothingQuality = 'high'
  const turns: Record<number, [number, number, number, number, number, number]> = {
    2: [-1, 0, 0, 1, w, 0],
    3: [-1, 0, 0, -1, w, h],
    4: [1, 0, 0, -1, 0, h],
    5: [0, 1, 1, 0, 0, 0],
    6: [0, 1, -1, 0, h, 0],
    7: [0, -1, -1, 0, h, w],
    8: [0, -1, 1, 0, 0, w],
  }
  if (turns[turn]) ctx.setTransform(...turns[turn])
  ctx.drawImage(canvas, 0, 0, w, h)
  return result
}
