import type { Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { readPsd, writePsd, type PsdPixels } from '../src/editor/psd.ts'
import { clickAt, designPixel, drag, expectDesignSize, newDesign, type Size } from './helpers.ts'
import { expect, test } from './setup.ts'

const layerNames = (page: Page) => page.getByRole('list', { name: 'Layer list' }).getByRole('button', { name: /^Layer: / }).allTextContents()
const pagesBar = (page: Page) => page.getByRole('navigation', { name: 'Pages' })

async function runAction(page: Page, title: string) {
  await page.keyboard.press('Control+k')
  const search = page.getByRole('combobox', { name: 'What do you want to do?' })
  await search.fill(title)
  await expect(page.locator('#palette-results').getByRole('option').first()).toContainText(title)
  await search.press('Enter')
}

function block(width: number, height: number, color: [number, number, number, number]): PsdPixels {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < width * height; i++) data.set(color, i * 4)
  return { width, height, data }
}

// The files inside a zip file (stored, as Pixel Studio makes them).
function zipFiles(bytes: Buffer): { name: string; data: Buffer }[] {
  const files: { name: string; data: Buffer }[] = []
  let at = 0
  while (bytes.readUInt32LE(at) === 0x04034b50) {
    const size = bytes.readUInt32LE(at + 18)
    const nameLength = bytes.readUInt16LE(at + 26)
    const extra = bytes.readUInt16LE(at + 28)
    const name = bytes.subarray(at + 30, at + 30 + nameLength).toString('utf8')
    const start = at + 30 + nameLength + extra
    files.push({ name, data: bytes.subarray(start, start + size) })
    at = start + size
  }
  return files
}

// A PNG's size, from its header.
const pngSize = (png: Buffer) => ({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) })

async function download(page: Page, kind: string, more: boolean, setup?: (dialog: ReturnType<Page['getByRole']>) => Promise<void>) {
  await page.getByRole('button', { name: 'Download', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Download your design' })
  if (more) await dialog.getByRole('button', { name: 'More kinds of files' }).click()
  await dialog.getByRole('radio', { name: kind }).click()
  if (setup) await setup(dialog)
  const [file] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download' }).click()])
  return { name: file.suggestedFilename(), bytes: readFileSync((await file.path())!) }
}

async function addSquare(page: Page, size: Size) {
  await page.keyboard.press('u')
  await page.getByRole('radio', { name: 'Rectangle' }).click()
  await drag(page, size, [
    [50, 50],
    [150, 150],
  ])
}

test('a Photoshop file opens with every layer, and a design goes back to Photoshop with its layers', async ({ page }) => {
  const sky = block(120, 80, [30, 120, 220, 255])
  const sun = block(20, 20, [250, 210, 0, 255])
  const psd = writePsd(
    120,
    80,
    [
      { name: 'Sky', left: 0, top: 0, pixels: sky, opacity: 1, visible: true },
      { name: 'שמש', left: 50, top: 30, pixels: sun, opacity: 1, visible: true },
      { name: 'Draft', left: 0, top: 0, pixels: block(10, 10, [0, 0, 0, 255]), opacity: 1, visible: false },
    ],
    sky,
  )
  await page.locator('input[type=file]').setInputFiles({ name: 'poster.psd', mimeType: 'image/vnd.adobe.photoshop', buffer: Buffer.from(psd) })
  await expectDesignSize(page, 120, 80)
  const size = { width: 120, height: 80 }
  await expect.poll(() => layerNames(page)).toEqual(['Draft', 'שמש', 'Sky'])
  await expect.poll(async () => (await designPixel(page, size, 60, 40)).slice(0, 3)).toEqual([250, 210, 0])
  expect((await designPixel(page, size, 10, 70)).slice(0, 3)).toEqual([30, 120, 220])
  // The hidden layer stays hidden.
  expect((await designPixel(page, size, 3, 3)).slice(0, 3)).toEqual([30, 120, 220])

  const back = await download(page, 'For Photoshop', true)
  expect(back.name).toBe('poster.psd')
  const file = readPsd(new Uint8Array(back.bytes))
  expect(file.layers.map((l) => l.name)).toEqual(['Sky', 'שמש', 'Draft'])
  expect(file.layers[1].left).toBe(50)
  expect(file.layers[1].pixels!.width).toBe(20)
  expect(file.layers[2].visible).toBe(false)
  expect(Array.from(file.composite!.data.slice(0, 4))).toEqual([30, 120, 220, 255])
})

test('WebP, a moving picture of the pages, and every page in one zip', async ({ page }) => {
  const size = await newDesign(page, 200, 160)
  await addSquare(page, size)
  await page.keyboard.press('Escape')
  const shape = (await designPixel(page, size, 100, 100)).slice(0, 3)
  await pagesBar(page).getByRole('button', { name: 'Add page' }).click()
  await expect(pagesBar(page).getByRole('button', { name: /^Page \d+$/ })).toHaveCount(2)

  const webp = await download(page, 'Small and sharp', true)
  expect(webp.name).toMatch(/\.webp$/)
  expect(webp.bytes.subarray(8, 12).toString('latin1')).toBe('WEBP')

  const gif = await download(page, 'Moving picture', true, async (dialog) => {
    await expect(dialog).toContainText('It plays all 2 pages, one after another.')
    await dialog.getByLabel('Each page shows for').fill('5')
  })
  expect(gif.name).toMatch(/\.gif$/)
  expect(gif.bytes.subarray(0, 6).toString('latin1')).toBe('GIF89a')
  // Two frames, each shown for half a second, playing again and again.
  expect(gif.bytes.includes(Buffer.from('NETSCAPE2.0'))).toBe(true)
  let frames = 0
  for (let i = 0; i < gif.bytes.length - 1; i++) if (gif.bytes[i] === 0x21 && gif.bytes[i + 1] === 0xf9 && gif.bytes.readUInt16LE(i + 4) === 50) frames++
  expect(frames).toBe(2)
  const red = await page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/gif' }))
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(bitmap, 0, 0)
    return Array.from(ctx.getImageData(100, 100, 1, 1).data)
  }, gif.bytes.toString('base64'))
  expect(Math.abs(red[0] - shape[0]) + Math.abs(red[1] - shape[1]) + Math.abs(red[2] - shape[2])).toBeLessThan(40)

  const zip = await download(page, 'Best quality', false, async (dialog) => {
    await dialog.getByRole('checkbox', { name: /Every page/ }).check()
    await expect(dialog).toContainText('.zip')
  })
  expect(zip.name).toMatch(/\.zip$/)
  const files = zipFiles(zip.bytes)
  expect(files.map((f) => f.name)).toEqual(['My design 1 1.png', 'My design 1 2.png'].map((n) => n.replace('My design 1', zip.name.replace(/\.zip$/, ''))))
  expect(pngSize(files[1].data)).toEqual({ width: 200, height: 160 })
})

test('name tags made from a list, one page for each name', async ({ page }) => {
  const size = await newDesign(page, 300, 200)
  await page.keyboard.press('t')
  await clickAt(page, size, 40, 40)
  await page.keyboard.type('Hello, my name is')
  await page.keyboard.press('Escape')
  await page.keyboard.press('t')
  await clickAt(page, size, 40, 120)
  await page.keyboard.type('Your name')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Layer: Your name' }).click()

  await runAction(page, 'Make one for each')
  const dialog = page.getByRole('dialog', { name: 'Make one for each' })
  await expect(dialog.getByRole('button', { name: 'Make it' })).toHaveAttribute('aria-disabled', 'true')
  await dialog.getByLabel('The list').fill('Moshe Cohen\nשרה לוי\nDovid')
  await expect(dialog).toContainText('3 lines, so 3 designs.')
  // The picked text takes the names; the other words stay.
  await expect(dialog.getByLabel('What goes into “Your name”')).toHaveValue('0')
  await expect(dialog.getByLabel('What goes into “Hello, my name is”')).toHaveValue('-1')
  await expect(dialog.locator('canvas[data-list-preview]')).toBeVisible()
  await expect(dialog).toContainText('1 of 3')
  await dialog.getByRole('button', { name: 'Show the next one' }).click()
  await expect(dialog).toContainText('2 of 3')
  await dialog.getByRole('button', { name: 'Make 3 designs' }).click()

  await expect(pagesBar(page).getByRole('button', { name: /^Page \d+$/ })).toHaveCount(3)
  await expect.poll(() => layerNames(page)).toEqual(['Moshe Cohen', 'Hello, my name is'])
  await pagesBar(page).getByRole('button', { name: 'Page 2' }).click()
  await expect.poll(() => layerNames(page)).toEqual(['שרה לוי', 'Hello, my name is'])
  await pagesBar(page).getByRole('button', { name: 'Page 3' }).click()
  await expect.poll(() => layerNames(page)).toEqual(['Dovid', 'Hello, my name is'])
})

test('columns from a spreadsheet fill {marks} and texts by their titles', async ({ page }) => {
  const size = await newDesign(page, 300, 200)
  await page.keyboard.press('t')
  await clickAt(page, size, 40, 40)
  await page.keyboard.type('Name')
  await page.keyboard.press('Escape')
  await page.keyboard.press('t')
  await clickAt(page, size, 40, 120)
  await page.keyboard.type('For {Reason}!')
  await page.keyboard.press('Escape')
  await runAction(page, 'Make one for each')
  const dialog = page.getByRole('dialog', { name: 'Make one for each' })
  await dialog.getByLabel('The list').fill('Name\tReason\nMoshe\tgreat reading\nSarah\thelping')
  await expect(dialog.getByRole('checkbox', { name: /The first line names the columns/ })).toBeChecked()
  await expect(dialog).toContainText('2 lines, so 2 designs.')
  await dialog.getByRole('button', { name: 'Make 2 designs' }).click()
  await expect.poll(() => layerNames(page)).toEqual(['For great reading!', 'Moshe'])
  await pagesBar(page).getByRole('button', { name: 'Page 2' }).click()
  await expect.poll(() => layerNames(page)).toEqual(['For helping!', 'Sarah'])
})

// A plain-colored PNG made in the page.
async function png(page: Page, width: number, height: number, color: string): Promise<Buffer> {
  const base64 = await page.evaluate(
    ([w, h, c]) => {
      const canvas = document.createElement('canvas')
      canvas.width = w as number
      canvas.height = h as number
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = c as string
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      return canvas.toDataURL('image/png').split(',')[1]
    },
    [width, height, color] as const,
  )
  return Buffer.from(base64, 'base64')
}

test('many photos changed at once come back in one zip', async ({ page }) => {
  await newDesign(page, 300, 300)
  const photos = [
    { name: 'one.png', mimeType: 'image/png', buffer: await png(page, 800, 400, '#3366cc') },
    { name: 'two.png', mimeType: 'image/png', buffer: await png(page, 300, 600, '#cc6633') },
  ]
  await runAction(page, 'Change many photos at once')
  const dialog = page.getByRole('dialog', { name: 'Change many photos at once' })
  await expect(dialog.getByRole('checkbox', { name: /Give them the look of the picked photo/ })).toBeDisabled()
  await dialog.locator('input[data-batch-files]').setInputFiles(photos)
  await expect(dialog).toContainText('2 photos: one.png, two.png')
  await dialog.getByRole('checkbox', { name: /Cut to the shape of this design/ }).check()
  await dialog.getByRole('checkbox', { name: /Make them smaller/ }).check()
  await dialog.getByLabel('Longest side in pixels').fill('200')
  await dialog.getByRole('radio', { name: /Best quality/ }).click()
  await expect(dialog.locator('canvas[data-batch-preview="After"]')).toBeVisible()
  const [file] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Change 2 photos' }).click()])
  expect(file.suggestedFilename()).toBe('Changed photos.zip')
  const files = zipFiles(readFileSync((await file.path())!))
  expect(files.map((f) => f.name)).toEqual(['one.png', 'two.png'])
  // Square like the design, and no bigger than 200 pixels.
  expect(pngSize(files[0].data)).toEqual({ width: 200, height: 200 })
  expect(pngSize(files[1].data)).toEqual({ width: 200, height: 200 })
  await expect(page.getByText('All 2 photos were changed.', { exact: false })).toBeVisible()
})

test('a link on a shape', async ({ page }) => {
  const size = await newDesign(page, 300, 300)
  await addSquare(page, size)
  await runAction(page, 'Link to a website')
  const dialog = page.getByRole('dialog', { name: 'Link to a website' })
  await dialog.getByLabel('Web address or email').fill('not a link')
  await expect(dialog).toContainText('That doesn’t look like a web address or an email.')
  await dialog.getByLabel('Web address or email').fill('example.com/shop')
  await expect(dialog).toContainText('Opens https://example.com/shop')
  await dialog.getByRole('button', { name: 'Add the link' }).click()
  await expect(page.getByText('Linked. It opens when clicked in the downloaded PDF.')).toBeVisible()
  const svg = await download(page, 'Sharp at any size', false)
  expect(svg.bytes.toString('utf8')).toContain('<a href="https://example.com/shop" target="_blank">')
  // In a PDF, both for screens and for print, the square is a place to click.
  for (const purpose of ['Screen', 'Printing']) {
    const pdf = (await download(page, 'PDF', false, (d) => d.getByRole('radio', { name: purpose }).click())).bytes.toString('latin1')
    expect(pdf).toContain('/Subtype /Link')
    expect(pdf).toContain('/URI (https://example.com/shop)')
    expect(pdf).toMatch(/\/Annots \[\d+ 0 R\]/)
  }
  await runAction(page, 'Link to a website')
  await expect(dialog.getByLabel('Web address or email')).toHaveValue('example.com/shop')
  await dialog.getByRole('button', { name: 'Take the link off' }).click()
  await expect(page.getByText('The link is off.')).toBeVisible()
})
