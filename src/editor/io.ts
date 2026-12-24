import { withPrintSize } from './printSize.ts'
import { documentPpi } from './units.ts'
import { loadDesignFonts } from '../text/textLayer.ts'
import { flattenDocument, pickedDocument } from './compose.ts'
import { createCanvas, createDocumentFromImage, createId, getContext2d, MAX_DOCUMENT_SIDE } from './document.ts'
import { EXPORT_FORMATS, sanitizeFileName, type ExportFormat } from './fileNames.ts'
import { encodeGif, type GifFrame } from './gif.ts'
import { pageCount, pageDocuments } from './pages.ts'
import { scaledSize } from './pictureSize.ts'
import { decodeHeic, isHeic } from './heic.ts'
import { exportPdf } from './pdfExport.ts'
import { isPdf, MAX_PDF_PAGES, pagesFromPictures, pdfToDocument } from './pdfImport.ts'
import { isTiff, looksLikeTiff, readTiff } from './tiff.ts'
import { isWordFile } from './docx.ts'
import { makeZip, readZip, type ZipFiles } from './zip.ts'
import { exportSvg } from './svgExport.ts'
import { exportPsd, isPsd, psdPicture, psdToDocument } from './psdOpen.ts'
import { isSvg, svgToShapes } from './svgImport.ts'
import type { PdfSettings } from './pdfLayout.ts'
import { decodeProject, encodeProject, isProjectFile } from './project.ts'
import type { EditorDocument } from './types.ts'
import { msg, t } from '../i18n/i18n.ts'

const CANNOT_OPEN = msg("This file couldn't be opened. Try a PNG, JPG, HEIC, TIFF, GIF, WebP or BMP image.")

interface DecodedImage {
  source: CanvasImageSource
  width: number
  height: number
  release: () => void
}

async function decodeImage(file: Blob): Promise<DecodedImage> {
  try {
    const bitmap = await createImageBitmap(file)
    return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() }
  } catch {
    // Some formats (SVG, for one) can't go through createImageBitmap, but <img> can decode them.
    const url = URL.createObjectURL(file)
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      return {
        source: img,
        width: img.naturalWidth,
        height: img.naturalHeight,
        release: () => URL.revokeObjectURL(url),
      }
    } catch {
      URL.revokeObjectURL(url)
      // Phone photos (HEIC) open in Safari by themselves; other browsers read them with libheif.
      if (await isHeic(file)) return decodeHeicImage(file)
      throw new Error(t(CANNOT_OPEN))
    }
  }
}

async function decodeHeicImage(file: Blob): Promise<DecodedImage> {
  let result: Awaited<ReturnType<typeof decodeHeic>>
  try {
    result = await decodeHeic(file, MAX_DOCUMENT_SIDE)
  } catch {
    throw new Error(t(CANNOT_OPEN))
  }
  // Too big to open: only its size comes back, so the usual message can say how big it is.
  if (!(result instanceof HTMLCanvasElement)) return { source: createCanvas(1, 1), width: result.width, height: result.height, release: () => {} }
  return { source: result, width: result.width, height: result.height, release: () => {} }
}

function tooBig(image: { width: number; height: number }): Error {
  return new Error(
    t('This image is {width} × {height} pixels. Pixel Studio can open images up to {max} pixels on each side.', {
      width: image.width,
      height: image.height,
      max: MAX_DOCUMENT_SIDE.toLocaleString('en-US'),
    }),
  )
}

// The pages of a TIFF picture, from a scanner for example.
async function tiffPages(file: Blob, most: number): Promise<{ pages: HTMLCanvasElement[]; skipped: number }> {
  const read = await readTiff(file, MAX_DOCUMENT_SIDE, most).catch(() => null)
  if (read?.tooBig) throw tooBig(read.tooBig)
  if (!read?.pages.length) throw new Error(t(CANNOT_OPEN))
  return { pages: read.pages, skipped: read.count - read.pages.length }
}

// Decodes a picture file into a canvas, checking that it's a size Pixel Studio can handle.
// An SVG is drawn at least `svgSide` big, as it stays sharp at any size.
export async function imageFileToCanvas(file: Blob, svgSide = 0): Promise<HTMLCanvasElement> {
  if (await isPsd(file)) return psdPicture(file)
  if (await isTiff(file)) return (await tiffPages(file, 1)).pages[0]
  const image = await decodeImage(file)
  try {
    if (image.width < 1 || image.height < 1) throw new Error(t(CANNOT_OPEN))
    if (image.width > MAX_DOCUMENT_SIDE || image.height > MAX_DOCUMENT_SIDE) throw tooBig(image)
    const grow = image.source instanceof HTMLImageElement ? Math.max(1, svgSide / Math.max(image.width, image.height)) : 1
    const canvas = createCanvas(Math.round(image.width * grow), Math.round(image.height * grow))
    getContext2d(canvas).drawImage(image.source, 0, 0, canvas.width, canvas.height)
    return canvas
  } finally {
    image.release()
  }
}

// The files inside a Word document, or null when it's another kind of file.
async function wordFiles(file: File): Promise<ZipFiles | null> {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer())
  // Word's older files, and documents locked with a password, start like this.
  if (head[0] === 0xd0 && head[1] === 0xcf && /\.docx?$/i.test(file.name)) {
    throw new Error(t('This is an older kind of Word file, or it is locked with a password. Open it in Word, save it as a Word Document (.docx) without a password, and open that here.'))
  }
  if (head[0] !== 0x50 || head[1] !== 0x4b) return null
  const files = await readZip(file)
  return files && isWordFile(files) ? files : null
}

// Opens a picture as a new design, a PDF with each of its pages, or a project file with all its
// layers. skipped counts the pages of a very long PDF that were left out; note says anything else
// worth knowing about how it opened.
export async function openDesignFileWithNote(file: File): Promise<{ doc: EditorDocument; skipped: number; note?: string }> {
  if (await isProjectFile(file)) return { doc: await decodeProject(file), skipped: 0 }
  if (await isPsd(file)) {
    const { doc, inexact } = await psdToDocument(file)
    const note = inexact
      ? t('Some of Photoshop’s own changes (like adjustment layers or layer styles) can’t come along, so a few layers may look a little different. The finished picture from Photoshop is kept too, hidden at the bottom of Layers.')
      : undefined
    return { doc, skipped: 0, note }
  }
  if (await isPdf(file)) {
    try {
      return await pdfToDocument(file)
    } catch {
      throw new Error(t("This PDF couldn't be opened. It may be locked with a password or damaged."))
    }
  }
  if (await isTiff(file)) {
    const { pages, skipped } = await tiffPages(file, MAX_PDF_PAGES)
    // One picture opens like any other; several open as pages, like a PDF.
    if (pages.length === 1) return { doc: createDocumentFromImage(file.name, pages[0], pages[0].width, pages[0].height), skipped }
    return { doc: pagesFromPictures(file.name, pages), skipped }
  }
  const files = await wordFiles(file)
  if (files) {
    const { wordToDocument } = await import('./wordOpen.ts')
    return { ...(await wordToDocument(file, files, imageFileToCanvas)), skipped: 0 }
  }
  if (file.type && !file.type.startsWith('image/') && !looksLikeTiff(file) && !(await isHeic(file))) {
    throw new Error(t('"{name}" is not a picture or a Pixel Studio project.', { name: file.name }))
  }
  const canvas = await imageFileToCanvas(file)
  if (isSvg(file)) {
    const opened = await svgDesign(file, canvas)
    if (opened) return { doc: opened, skipped: 0 }
  }
  return { doc: createDocumentFromImage(file.name, canvas, canvas.width, canvas.height), skipped: 0 }
}

// An SVG opens as shapes that stay sharp and editable, kept together. The picture it makes stays
// hidden below them, so nothing is lost (words in the SVG, for one, show only in the picture).
async function svgDesign(file: File, picture: HTMLCanvasElement): Promise<EditorDocument | null> {
  const result = await svgToShapes(await file.text(), { id: createId('group'), name: file.name.replace(/\.svg$/i, '') || t('Drawing') })
  if (!result) return null
  const doc = createDocumentFromImage(file.name, picture, result.width, result.height)
  const original = { ...doc.layers[0], name: t('Original picture'), visible: false }
  return { ...doc, layers: [original, ...result.shapes], activeLayerId: result.shapes[result.shapes.length - 1].id }
}

// More choices for some kinds of files.
export interface ExportExtras {
  // A GIF of a design with several pages plays them one after another.
  gif?: { delay: number; loop: boolean }
  // Pictures of a design with several pages: every page, together in one zip file.
  everyPage?: boolean
  // How big pictures are, compared with the design: 1 is the same size.
  scale?: number
  // Only these layers, see-through around them, instead of the whole page.
  only?: string[]
  // The file's name without its ending, for the pictures inside a zip file.
  baseName?: string
}

const CANNOT_EXPORT = msg('Export failed. The image may be too large for this browser.')

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(t(CANNOT_EXPORT)))), mime, quality)
  })
}

// One page as a picture file.
async function pagePicture(doc: EditorDocument, format: 'png' | 'jpeg' | 'webp', quality: number, scale = 1): Promise<Blob> {
  // JPG has no transparency, so see-through areas become white instead of black.
  const canvas = flattenDocument(doc, format === 'jpeg' ? '#ffffff' : undefined, scale)
  const blob = await canvasToBlob(canvas, EXPORT_FORMATS[format].mime, quality)
  // Browsers that can't make a kind of file quietly make a PNG instead.
  if (blob.type !== EXPORT_FORMATS[format].mime) throw new Error(t('This browser can’t make WebP files. Try Chrome, Edge or Firefox, or pick Best quality.'))
  if (format === 'webp') return blob
  // The size on paper that the rest of the app shows for this design, however many pixels it's saved with.
  const sized = withPrintSize(new Uint8Array(await blob.arrayBuffer()), documentPpi(doc) * scale)
  return new Blob([sized as BlobPart], { type: blob.type })
}

// Every page drawn the size of the first, for the frames of a moving picture.
function gifFrames(doc: EditorDocument, everyPage: boolean, scale: number): GifFrame[] {
  const pages = everyPage ? pageDocuments(doc) : [doc]
  const { width, height } = scaledSize(doc.width, doc.height, scale)
  return pages.map((page) => {
    const flat = flattenDocument(page, undefined, scale)
    let canvas = flat
    if (flat.width !== width || flat.height !== height) {
      canvas = createCanvas(width, height)
      const fit = Math.min(width / flat.width, height / flat.height)
      const w = flat.width * fit
      const h = flat.height * fit
      getContext2d(canvas).drawImage(flat, (width - w) / 2, (height - h) / 2, w, h)
    }
    return { width, height, data: getContext2d(canvas).getImageData(0, 0, width, height).data }
  })
}

// quality is 0–1 and only affects JPG and WebP; pdf says how a PDF is laid out.
export async function exportDocument(design: EditorDocument, format: ExportFormat, quality: number, pdf?: PdfSettings, extras: ExportExtras = {}): Promise<Blob> {
  if (format === 'project') return encodeProject(design)
  const doc = extras.only ? pickedDocument(design, extras.only) : design
  if (!doc) throw new Error(t('Nothing that shows is picked. Click something with Arrange first.'))
  await loadDesignFonts(doc)
  if (format === 'pdf') {
    for (const page of pageDocuments(doc)) await loadDesignFonts(page)
    return exportPdf(doc, pdf ?? { purpose: 'print', widthInches: 0, bleed: false, cropMarks: false })
  }
  if (format === 'svg') return exportSvg(doc)
  if (format === 'psd') return exportPsd(doc)
  if (format === 'gif') {
    const play = !!extras.gif && pageCount(doc) > 1
    if (play) for (const page of pageDocuments(doc)) await loadDesignFonts(page)
    const frames = gifFrames(doc, play, extras.scale ?? 1)
    const bytes = encodeGif(frames, { delay: extras.gif?.delay ?? 1000, loop: extras.gif?.loop ?? true, dither: true })
    return new Blob([bytes as BlobPart], { type: EXPORT_FORMATS.gif.mime })
  }
  if (extras.everyPage && pageCount(doc) > 1) {
    const pages = pageDocuments(doc)
    const base = sanitizeFileName(extras.baseName ?? doc.name) || 'image'
    const digits = String(pages.length).length
    const entries = []
    for (let i = 0; i < pages.length; i++) {
      await loadDesignFonts(pages[i])
      const blob = await pagePicture(pages[i], format, quality, extras.scale)
      entries.push({ name: `${base} ${String(i + 1).padStart(digits, '0')}.${EXPORT_FORMATS[format].extension}`, data: new Uint8Array(await blob.arrayBuffer()) })
    }
    return makeZip(entries)
  }
  return pagePicture(doc, format, quality, extras.scale)
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
