import { t } from '../i18n/i18n.ts'
import { drawLayer } from './compose.ts'
import { createCanvas, getContext2d } from './document.ts'
import { paintPage } from './gradient.ts'
import { curveMatrix, placeText, textCurve } from '../text/textLayer.ts'
import { tableTexts } from './table.ts'
import { linkAreas } from './links.ts'
import { buildPdf, type PdfPage, type PdfSheet, type PdfTextLine } from './pdf.ts'
import { pageDocuments } from './pages.ts'
import { pageDrawing } from './pdfDrawing.ts'
import { defaultWidthInches, pdfLayout, type PdfLayout, type PdfSettings } from './pdfLayout.ts'
import { bookletSheets, manySheets } from './sheets.ts'
import type { EditorDocument } from './types.ts'

// Draws part of the design at the PDF's detail: rows `top` to `top + height` of the picture.
// Text and shapes are drawn again at this size, so they stay sharp however big it prints.
function drawStrip(doc: EditorDocument, layout: PdfLayout, top: number, height: number): HTMLCanvasElement {
  const canvas = createCanvas(layout.imageWidth, height)
  const ctx = getContext2d(canvas)
  // PDFs print on paper, so a see-through page comes out white.
  const { scale, area } = layout
  ctx.setTransform(scale, 0, 0, scale, -area.x * scale, -area.y * scale - top)
  paintPage(ctx, doc, doc.width, doc.height, { x: area.x, y: area.y + top / scale, width: canvas.width / scale, height: canvas.height / scale }, '#ffffff')
  ctx.imageSmoothingQuality = 'high'
  for (const layer of doc.layers) {
    if (!layer.visible || layer.opacity <= 0) continue
    ctx.globalAlpha = layer.opacity
    drawLayer(ctx, doc, layer)
  }
  return canvas
}

function canvasToJpeg(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? blob.arrayBuffer().then((b) => resolve(new Uint8Array(b)), reject) : reject(new Error(t('Export failed. The image may be too large for this browser.')))),
      'image/jpeg',
      0.92,
    )
  })
}

// The text objects of a page, to lay invisibly over its picture so the text can be selected,
// searched and copied, Hebrew and Yiddish included.
function pageText(doc: EditorDocument, layout: PdfLayout): PdfTextLine[] {
  const { area, imageBox, pageHeight } = layout
  const k = imageBox.width / area.width
  const toPage = new DOMMatrix([k, 0, 0, -k, imageBox.x - area.x * k, pageHeight - imageBox.y + area.y * k])
  const lines: PdfTextLine[] = []
  const texts = doc.layers.flatMap((layer) => (!layer.visible || layer.opacity <= 0 ? [] : layer.kind === 'text' ? [layer] : layer.kind === 'table' ? tableTexts(layer) : []))
  for (const layer of texts) {
    if (!layer.text.trim()) continue
    const curved = textCurve(layer)
    if (curved) {
      // Each letter of curved text is its own little line, turned the way it's drawn.
      const frame = toPage.multiply(curveMatrix(layer, curved))
      for (const glyph of curved.glyphs) {
        if (!glyph.text.trim()) continue
        const m = frame
          .multiply(new DOMMatrix().translate(glyph.x, glyph.y).rotate((glyph.angle * 180) / Math.PI))
          .multiply(new DOMMatrix([1, 0, 0, -1, 0, 0]))
        lines.push({ matrix: [m.a, m.b, m.c, m.d, m.e, m.f], size: glyph.style.size, glyphs: [{ text: glyph.text, x: 0, width: glyph.width }] })
      }
      continue
    }
    const placed = placeText(layer)
    for (const line of placed.lines) {
      if (line.glyphs.length === 0) continue
      const m = toPage.multiply(placed.matrix).multiply(new DOMMatrix([1, 0, 0, -1, 0, line.baseline]))
      lines.push({ matrix: [m.a, m.b, m.c, m.d, m.e, m.f], size: line.size ?? layer.style.size, glyphs: line.glyphs })
    }
  }
  return lines
}

// Where each link is on the paper. Parts outside what is printed are left out.
function pageLinks(doc: EditorDocument, layout: PdfLayout): PdfPage['links'] {
  const { area, imageBox } = layout
  const k = imageBox.width / area.width
  return linkAreas(doc).flatMap((a) => {
    const left = Math.max(a.x, area.x)
    const top = Math.max(a.y, area.y)
    const right = Math.min(a.x + a.width, area.x + area.width)
    const bottom = Math.min(a.y + a.height, area.y + area.height)
    if (right <= left || bottom <= top) return []
    return [{ box: { x: imageBox.x + (left - area.x) * k, y: imageBox.y + (top - area.y) * k, width: (right - left) * k, height: (bottom - top) * k }, url: a.url }]
  })
}

// The sheets of paper the pages are put on, when several go on one.
function sheetsFor(layouts: PdfLayout[], settings: PdfSettings): PdfSheet[] | undefined {
  const { sheet, bleed } = settings
  if (settings.purpose !== 'print' || !sheet || sheet.kind === 'one') return undefined
  const sizes = layouts.map((layout) => layout.trimBox)
  // Pages of a different size (rare) each keep the first page's room.
  const laid =
    sheet.kind === 'booklet'
      ? bookletSheets(sizes, sheet.paper, !!sheet.rightToLeft)
      : manySheets(sizes.length, sizes[0].width, sizes[0].height, sheet.paper, { bleed, cropMarks: settings.cropMarks, repeat: sheet.repeat })
  if (laid.length === 0) throw new Error(t('That’s too big for this paper. Make it smaller, or pick bigger paper.'))
  return laid.map(({ width, height, marks, places }) => ({
    width,
    height,
    marks,
    places: places.map((place) => {
      const { trimBox, bleedBox } = layouts[place.page]
      const scale = Math.min(place.width / trimBox.width, place.height / trimBox.height)
      const x = place.x + (place.width - trimBox.width * scale) / 2 - trimBox.x * scale
      const y = place.y + (place.height - trimBox.height * scale) / 2 - trimBox.y * scale
      return { page: place.page, x, y, scale, show: { x: x + bleedBox.x * scale, y: y + bleedBox.y * scale, width: bleedBox.width * scale, height: bleedBox.height * scale } }
    }),
  }))
}

// Every page of the design, one after another. Pages of another size get paper of their own size,
// at the same inches per pixel as the open page.
export async function exportPdf(doc: EditorDocument, settings: PdfSettings): Promise<Blob> {
  const print = settings.purpose === 'print'
  const inchesPerPixel = (settings.widthInches > 0 ? settings.widthInches : defaultWidthInches(doc.width)) / doc.width
  const pages: PdfPage[] = []
  const layouts: PdfLayout[] = []
  const together = print && !!settings.sheet && settings.sheet.kind !== 'one'
  for (const page of pageDocuments(doc)) {
    const layout = pdfLayout(page.width, page.height, {
      ...settings,
      ...(page.width === doc.width ? {} : { widthInches: page.width * inchesPerPixel }),
      // On a shared sheet the cut lines go around the edge of the paper, not around each page, and
      // nothing is cut off a booklet.
      ...(together ? { cropMarks: false, bleed: settings.bleed && settings.sheet!.kind === 'many' } : {}),
    })
    layouts.push(layout)
    // For paper, shapes and letters are drawn as real lines in print inks. For screens a JPG
    // picture keeps the file small enough to send.
    const look: Pick<PdfPage, 'image' | 'drawing'> = print
      ? { drawing: await pageDrawing(page, layout) }
      : { image: { width: layout.imageWidth, height: layout.imageHeight, data: await canvasToJpeg(drawStrip(page, layout, 0, layout.imageHeight)), filter: 'DCTDecode' } }
    pages.push({
      width: layout.pageWidth,
      height: layout.pageHeight,
      ...look,
      imageBox: layout.imageBox,
      trimBox: print ? layout.trimBox : undefined,
      bleedBox: print ? layout.bleedBox : undefined,
      marks: layout.marks,
      text: pageText(page, layout),
      links: pageLinks(page, layout),
    })
  }
  return new Blob([buildPdf(pages, doc.name, new Date(), sheetsFor(layouts, settings))], { type: 'application/pdf' })
}
