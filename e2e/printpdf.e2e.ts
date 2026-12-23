import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { clickAt, drag, newDesign, type Size } from './helpers.ts'
import { expect, test } from './setup.ts'

// The print-shop PDF draws shapes and letters as real lines in print inks. These tests open the
// PDF with the same reader the app uses for opening PDFs and check it looks like the design.

async function download(page: Page, format: 'PNG' | 'PDF'): Promise<Buffer> {
  await page.keyboard.press('Control+s')
  const dialog = page.getByRole('dialog', { name: 'Download your design' })
  await dialog.getByRole('radio', { name: format }).click()
  if (format === 'PDF') await dialog.getByRole('radio', { name: 'Printing' }).click()
  const [file] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download' }).click()])
  // The window closes a moment after the file is made.
  await expect(dialog).toBeHidden()
  return readFileSync((await file.path())!)
}

// How much of the PDF's ink is somewhere other than in the picture of the design, and the other
// way round, as shares of all the inked spots. Also counts the inked spots in `area`.
function compare(page: Page, png: Buffer, pdf: Buffer, area: { x: number; y: number; width: number; height: number }) {
  return page.evaluate(
    async ({ png, pdf, area }) => {
      const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
      const { pdfToDocument } = await import('/src/editor/pdfImport.ts')
      const { doc } = await pdfToDocument(new File([bytes(pdf)], 'print.pdf', { type: 'application/pdf' }))
      const printed = (doc.layers[0] as unknown as { canvas: HTMLCanvasElement }).canvas
      const picture = await createImageBitmap(new Blob([bytes(png)], { type: 'image/png' }))
      const { width, height } = picture
      const read = (source: CanvasImageSource) => {
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')!
        ctx.fillStyle = '#fff'
        ctx.fillRect(0, 0, width, height)
        ctx.drawImage(source, 0, 0, width, height)
        return ctx.getImageData(0, 0, width, height).data
      }
      const a = read(picture)
      const b = read(printed)
      const inked = (d: Uint8ClampedArray, i: number) => 765 - d[i] - d[i + 1] - d[i + 2] > 120
      let both = 0
      let onlyOne = 0
      let inArea = 0
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const i = (y * width + x) * 4
          const p = inked(a, i)
          const q = inked(b, i)
          if (p && q) both++
          else if (p !== q) onlyOne++
          if (q && x >= area.x && x < area.x + area.width && y >= area.y && y < area.y + area.height) inArea++
        }
      }
      return { size: [printed.width, printed.height], mismatch: onlyOne / Math.max(1, both + onlyOne), inArea }
    },
    { png: png.toString('base64'), pdf: pdf.toString('base64'), area },
  )
}

async function rectangle(page: Page, size: Size, from: [number, number], to: [number, number]) {
  await page.keyboard.press('u')
  await page.getByRole('radio', { name: 'Rectangle' }).click()
  await drag(page, size, [from, to])
}

test('a print-shop PDF draws shapes and letters as real lines in print inks, and looks like the design', async ({ page }) => {
  const size = await newDesign(page, 400, 300)
  await rectangle(page, size, [40, 40], [200, 120])
  await page.keyboard.press('t')
  await clickAt(page, size, 60, 200)
  await page.keyboard.type('Print shop 2025')
  await page.keyboard.press('Escape')
  await page.keyboard.press('t')
  await clickAt(page, size, 340, 260)
  await page.keyboard.type('שָׁלוֹם (עולם)')
  await page.keyboard.press('Escape')
  // A brush stroke is painting, so it comes along as a picture.
  await page.keyboard.press('b')
  await drag(page, size, [
    [250, 60],
    [360, 140],
  ])
  await page.keyboard.press('Escape')

  const png = await download(page, 'PNG')
  const pdf = await download(page, 'PDF')
  const file = pdf.toString('latin1')
  // Colors are in the four print inks, and nothing is in screen colors.
  expect(file).toContain('/DeviceCMYK')
  expect(file).not.toContain('/DeviceRGB')
  expect(file).toContain('/Group << /Type /Group /S /Transparency /CS /DeviceCMYK >>')
  // The rectangle is a filled path and the letters are outlines, so there is only one picture: the
  // brush stroke, with its see-through parts.
  expect(file.match(/\/Subtype \/Image/g)).toHaveLength(2)
  expect(file).toContain('/SMask')
  expect(file).toMatch(/ k [\d. -]+ re f\n/)
  // The letters can still be found and copied.
  expect(file).toContain('3 Tr')

  const result = await compare(page, png, pdf, { x: 180, y: 230, width: 200, height: 50 })
  expect(result.size).toEqual([400, 300])
  // Hebrew with its vowel points prints where it shows.
  expect(result.inArea).toBeGreaterThan(300)
  expect(result.mismatch).toBeLessThan(0.06)
})

test('a color behind words is under the letters in a print-shop PDF', async ({ page }) => {
  const size = await newDesign(page, 400, 300)
  await page.keyboard.press('t')
  await clickAt(page, size, 40, 120)
  await page.keyboard.type('Bring bread שלום 12')
  await page.keyboard.press('Escape')
  const panel = page.getByRole('region', { name: 'Text' })
  await panel.getByRole('button', { name: 'Color behind words' }).click()
  await panel.getByRole('radio', { name: 'Green' }).click()
  const png = await download(page, 'PNG')
  const pdf = await download(page, 'PDF')
  expect(pdf.toString('latin1')).not.toContain('/Subtype /Image')
  const result = await compare(page, png, pdf, { x: 0, y: 0, width: 400, height: 300 })
  expect(result.inArea).toBeGreaterThan(300)
  expect(result.mismatch).toBeLessThan(0.06)
})

test('a print-shop PDF of plain shapes and lines has no pictures in it at all', async ({ page }) => {
  const size = await newDesign(page, 400, 300)
  await rectangle(page, size, [40, 40], [160, 160])
  await page.keyboard.press('u')
  await page.getByRole('radio', { name: 'Line' }).click()
  await drag(page, size, [
    [200, 250],
    [380, 250],
  ])
  const pdf = await download(page, 'PDF')
  const file = pdf.toString('latin1')
  expect(file).not.toContain('/Subtype /Image')
  // The line is a stroke with round ends.
  expect(file).toMatch(/ K [\d.]+ w 1 j 1 J \[\] 0 d\n[^\n]* S\n/)
  const png = await download(page, 'PNG')
  const result = await compare(page, png, pdf, { x: 0, y: 0, width: 400, height: 300 })
  expect(result.mismatch).toBeLessThan(0.04)
})

test('a print-shop PDF keeps Tab dots and broken words with their hyphen', async ({ page }) => {
  const size = await newDesign(page, 400, 300)
  await page.keyboard.press('t')
  await drag(page, size, [
    [20, 20],
    [260, 60],
  ])
  await page.keyboard.insertText('Coffee')
  await page.keyboard.press('Tab')
  await page.keyboard.insertText('$3.50')
  await page.keyboard.press('Enter')
  await page.keyboard.insertText('Extraordinary international communication everywhere')
  const panel = page.getByRole('region', { name: 'Text' })
  const more = panel.getByRole('button', { name: 'More', exact: true })
  if ((await more.getAttribute('aria-expanded')) !== 'true') await more.click()
  await panel.getByRole('radio', { name: 'Row of dots' }).click()
  await panel.getByRole('button', { name: 'Break long words' }).click()
  await page.keyboard.press('Escape')

  const pdf = await download(page, 'PDF')
  expect(pdf.toString('latin1')).not.toContain('/Subtype /Image')
  const png = await download(page, 'PNG')
  const result = await compare(page, png, pdf, { x: 0, y: 0, width: 400, height: 300 })
  expect(result.inArea).toBeGreaterThan(500)
  expect(result.mismatch).toBeLessThan(0.08)
})
