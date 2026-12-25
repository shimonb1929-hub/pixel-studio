import { pickedDocument, flattenDocument } from './compose.ts'
import { hexToRgb, normalizeHex } from './color.ts'
import { createCanvas, getContext2d } from './document.ts'
import { sanitizeFileName } from './fileNames.ts'
import { exportDocument } from './io.ts'
import { mainColor, oneColor } from './oneColor.ts'
import { luminance } from './readable.ts'
import { wordsReady } from './together.ts'
import type { EditorDocument, ShapeLayer } from './types.ts'
import { makeZip, type ZipEntry } from './zip.ts'
import { loadDesignFonts } from '../text/textLayer.ts'
import { t } from '../i18n/i18n.ts'

// Everything a shop, a print shop or a website asks for when it says "send us your logo", in one
// zip file: the logo in full color, black, white and one color, each as a picture and as lines that
// stay sharp at any size, and small square pictures for website icons. Words are saved as shapes, so
// they look the same on computers without the font.

export interface LogoVersions {
  color: EditorDocument
  black: EditorDocument | null
  white: EditorDocument | null
  one: EditorDocument | null
}

// The longest side of the see-through pictures.
const PICTURE_SIDE = 3000
const ICONS = [512, 180, 32]

// The logo cut out of its page, with its words as shapes. Null when nothing shows.
export async function logoReady(design: EditorDocument, ids: string[]): Promise<EditorDocument | null> {
  await loadDesignFonts(design)
  const ready = await wordsReady(design, ids)
  return ready && pickedDocument(ready.doc, ready.ids)
}

// The darkest color with some color in it, for the one-color logo to start with.
export function strongestColor(logo: EditorDocument): string {
  const colors = logo.layers.flatMap((l) => (l.kind === 'shape' ? [mainColor(l.fill), l.outline?.color] : [])).flatMap((c) => (c ? [normalizeHex(c.slice(0, 7)) ?? []].flat() : []))
  const bright = (hex: string) => {
    const { r, g, b } = hexToRgb(hex)
    return Math.max(r, g, b) - Math.min(r, g, b) > 30
  }
  const pick = (from: string[]) => from.sort((a, b) => luminance(hexToRgb(a)) - luminance(hexToRgb(b)))[0]
  return pick(colors.filter(bright)) ?? pick(colors) ?? '#1f4fa3'
}

// The logo as one shape in one color. Null when nothing of it would be left.
export function logoShape(logo: EditorDocument): ShapeLayer | null {
  return oneColor(logo.layers.filter((l): l is ShapeLayer => l.kind === 'shape' && l.visible), '#000000', 'one-color', logo.name)
}

export function logoVersions(logo: EditorDocument, shape: ShapeLayer | null, color: string): LogoVersions {
  const inColor = (to: string) => shape && { ...logo, layers: [{ ...shape, fill: { kind: 'color' as const, color: to } }], activeLayerId: shape.id }
  return { color: logo, black: inColor('#000000'), white: inColor('#ffffff'), one: inColor(color) }
}

const bytes = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer())

// The logo in the middle of a small square, as an icon.
async function icon(logo: EditorDocument, side: number): Promise<Uint8Array> {
  const room = side * 0.92
  const scale = Math.min(room / logo.width, room / logo.height)
  const picture = flattenDocument(logo, undefined, scale)
  const canvas = createCanvas(side, side)
  getContext2d(canvas).drawImage(picture, Math.round((side - picture.width) / 2), Math.round((side - picture.height) / 2))
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'))
  if (!blob) throw new Error(t('Export failed. The image may be too large for this browser.'))
  return bytes(blob)
}

export async function logoFiles(versions: LogoVersions, name: string): Promise<Blob> {
  const base = sanitizeFileName(name) || 'logo'
  const entries: ZipEntry[] = []
  const add = async (doc: EditorDocument | null, folder: string, ending: string, kinds: ('svg' | 'png' | 'pdf')[]) => {
    if (!doc) return
    for (const kind of kinds) {
      const blob = await exportDocument(doc, kind, 1, undefined, { scale: PICTURE_SIDE / Math.max(doc.width, doc.height) })
      entries.push({ name: `${folder}/${base} ${ending}.${kind}`, data: await bytes(blob) })
    }
  }
  await add(versions.color, t('Full color'), t('Full color').toLowerCase(), ['svg', 'png', 'pdf'])
  await add(versions.black, t('Black'), t('Black').toLowerCase(), ['svg', 'png', 'pdf'])
  await add(versions.white, t('White'), t('White').toLowerCase(), ['svg', 'png', 'pdf'])
  await add(versions.one, t('One color'), t('One color').toLowerCase(), ['svg', 'png', 'pdf'])
  for (const side of ICONS) entries.push({ name: `${t('Small icons')}/${base} ${side}.png`, data: await icon(versions.color, side) })
  return makeZip(entries)
}
