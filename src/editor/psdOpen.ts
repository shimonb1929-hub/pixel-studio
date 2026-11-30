import { flattenDocument, drawLayer } from './compose.ts'
import { createCanvas, createDesignId, createId, getContext2d, layerFromCanvas, MAX_DOCUMENT_SIDE } from './document.ts'
import type { BlendMode } from './effects.ts'
import { isPsdBytes, PSD_BLENDS, PsdError, readPsd, writePsd, type PsdLayerIn, type PsdPixels } from './psd.ts'
import type { EditorDocument, Layer, LayerGroup, PixelLayer } from './types.ts'
import { msg, t } from '../i18n/i18n.ts'

// Opening Photoshop files as designs with their layers, and saving designs as Photoshop files.

export async function isPsd(file: Blob): Promise<boolean> {
  return isPsdBytes(new Uint8Array(await file.slice(0, 6).arrayBuffer()))
}

function toCanvas(p: PsdPixels): HTMLCanvasElement {
  const canvas = createCanvas(p.width, p.height)
  const data = new Uint8ClampedArray(p.data.length)
  data.set(p.data)
  getContext2d(canvas).putImageData(new ImageData(data, p.width, p.height), 0, 0)
  return canvas
}

const BLENDS = new Map(PSD_BLENDS)

const KEPT_PICTURE = msg('Finished picture from Photoshop')

async function readFile(file: Blob): Promise<ReturnType<typeof readPsd>> {
  try {
    return readPsd(new Uint8Array(await file.arrayBuffer()), MAX_DOCUMENT_SIDE)
  } catch (e) {
    const big = e instanceof Error ? /^TOO_BIG:(\d+)x(\d+)$/.exec(e.message) : null
    if (big) {
      throw new Error(
        t('This image is {width} × {height} pixels. Pixel Studio can open images up to {max} pixels on each side.', {
          width: big[1],
          height: big[2],
          max: MAX_DOCUMENT_SIDE.toLocaleString('en-US'),
        }),
      )
    }
    if (e instanceof PsdError && /color mode|RGB/.test(e.message)) throw new Error(t('This Photoshop file uses colors Pixel Studio can’t read yet. In Photoshop, pick Image → Mode → RGB Color, save, and open it here.'))
    throw new Error(t('This Photoshop file couldn’t be opened. It may be damaged, or saved in a way Pixel Studio can’t read yet.'))
  }
}

// A Photoshop file as a design: each layer stays its own picture, with its name, place, strength,
// mixing and soft hiding, and Photoshop's folders become things kept together. `inexact` says
// that some of Photoshop's own changes (adjustment layers, layer styles) couldn't come along, so
// the file's finished picture is kept too, hidden at the bottom.
export async function psdToDocument(file: File): Promise<{ doc: EditorDocument; inexact: boolean }> {
  const psd = await readFile(file)
  const name = file.name.replace(/\.ps[db]$/i, '') || t('Photoshop file')
  const layers: Layer[] = []
  const groups = new Map<number, LayerGroup>()
  for (const l of psd.layers) {
    if (!l.pixels) continue
    const layer: PixelLayer = { ...layerFromCanvas(l.name || t('Layer'), toCanvas(l.pixels), l.left, l.top), opacity: l.opacity, visible: l.visible }
    const blend = BLENDS.get(l.blend) as BlendMode | undefined
    if (blend && blend !== 'normal') layer.blend = blend
    if (l.hide && l.hide.some((v) => v > 0)) {
      const hide = createCanvas(l.pixels.width, l.pixels.height)
      const ctx = getContext2d(hide)
      const data = ctx.createImageData(l.pixels.width, l.pixels.height)
      for (let i = 0; i < l.hide.length; i++) data.data[i * 4 + 3] = l.hide[i]
      ctx.putImageData(data, 0, 0)
      layer.hide = { canvas: hide, rect: { x: 0, y: 0, width: 1, height: 1 } }
    }
    if (l.folder) {
      let group = groups.get(l.folder.id)
      if (!group) {
        group = { id: createId('group'), name: l.folder.name }
        groups.set(l.folder.id, group)
      }
      layer.group = group
    }
    layers.push(layer)
  }
  const keepComposite = psd.composite && (layers.length === 0 || psd.inexact)
  if (keepComposite && psd.composite) {
    const picture: PixelLayer = { ...layerFromCanvas(layers.length ? t(KEPT_PICTURE) : t('Picture'), toCanvas(psd.composite)), visible: layers.length === 0 }
    layers.unshift(picture)
  }
  const doc: EditorDocument = {
    id: createDesignId(),
    name,
    width: psd.width,
    height: psd.height,
    background: null,
    layers,
    activeLayerId: layers[layers.length - 1]?.id ?? '',
    selection: null,
  }
  return { doc, inexact: psd.inexact && layers.length > 1 }
}

// The finished picture of a Photoshop file, for adding it to a design as one picture.
export async function psdPicture(file: Blob): Promise<HTMLCanvasElement> {
  const psd = await readFile(file)
  if (psd.composite) return toCanvas(psd.composite)
  const canvas = createCanvas(psd.width, psd.height)
  const ctx = getContext2d(canvas)
  for (const l of psd.layers) {
    if (!l.pixels || !l.visible) continue
    ctx.globalAlpha = l.opacity
    ctx.drawImage(toCanvas(l.pixels), l.left, l.top)
  }
  return canvas
}

function pixelsOf(canvas: HTMLCanvasElement, x: number, y: number, width: number, height: number): PsdPixels {
  return { width, height, data: getContext2d(canvas).getImageData(x, y, width, height).data }
}

// The part of a canvas that has anything on it, or null when it is empty.
function usedArea(canvas: HTMLCanvasElement): { x: number; y: number; width: number; height: number } | null {
  const { width, height } = canvas
  const data = getContext2d(canvas).getImageData(0, 0, width, height).data
  let left = width
  let top = height
  let right = -1
  let bottom = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] === 0) continue
      if (x < left) left = x
      if (x > right) right = x
      if (y < top) top = y
      bottom = y
    }
  }
  return right < 0 ? null : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 }
}

// The page being worked on as a Photoshop file. Each layer comes along as it looks (its
// adjustments and effects drawn in), keeping its name, whether it shows, and how solid it is, so
// it can be worked on further in Photoshop. Words and shapes become pictures there.
export function exportPsd(doc: EditorDocument): Blob {
  const composite = flattenDocument(doc)
  const layers: PsdLayerIn[] = []
  if (doc.background) {
    const page = createCanvas(doc.width, doc.height)
    const ctx = getContext2d(page)
    ctx.fillStyle = doc.background
    ctx.fillRect(0, 0, doc.width, doc.height)
    // A page with fading colors looks the same as in the design.
    const plain = { ...doc, layers: [] }
    ctx.drawImage(flattenDocument(plain), 0, 0)
    layers.push({ name: t('Page'), left: 0, top: 0, pixels: pixelsOf(page, 0, 0, doc.width, doc.height), opacity: 1, visible: true })
  }
  for (const layer of doc.layers) {
    const canvas = createCanvas(doc.width, doc.height)
    // How it mixes stays a setting in Photoshop, not drawn in.
    drawLayer(getContext2d(canvas), doc, { ...layer, blend: undefined })
    const area = usedArea(canvas)
    if (!area) continue
    layers.push({
      name: layer.name,
      left: area.x,
      top: area.y,
      pixels: pixelsOf(canvas, area.x, area.y, area.width, area.height),
      opacity: layer.opacity,
      visible: layer.visible,
      blend: PSD_BLENDS.find(([, ours]) => ours === (layer.blend ?? 'normal'))?.[0],
    })
  }
  const bytes = writePsd(doc.width, doc.height, layers, pixelsOf(composite, 0, 0, doc.width, doc.height))
  return new Blob([bytes as BlobPart], { type: 'image/vnd.adobe.photoshop' })
}
