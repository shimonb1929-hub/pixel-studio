import { readFileSync } from 'node:fs'
import type { Download, Page } from '@playwright/test'
import { clickAt, drag, newDesign, screenPoint, type Size } from './helpers.ts'
import { expect, test } from './setup.ts'

// Getting a design out: how big pictures are, only what is picked, many on a sheet of paper,
// booklets, copying the page as a picture, sharing, and showing it full screen.

test.use({ permissions: ['clipboard-read', 'clipboard-write'] })

const dialogOf = (page: Page) => page.getByRole('dialog', { name: 'Download your design' })

async function draw(page: Page, size: Size, type: string, from: [number, number], to: [number, number]) {
  await page.keyboard.press('u')
  await page.getByRole('radio', { name: type, exact: true }).click()
  await drag(page, size, [from, to])
}

async function save(page: Page): Promise<Buffer> {
  const [file] = (await Promise.all([page.waitForEvent('download'), dialogOf(page).getByRole('button', { name: 'Download' }).click()])) as [Download, void]
  return readFileSync((await file.path())!)
}

// A PNG's size and the colors at some of its spots.
function look(page: Page, png: Buffer, spots: [number, number][]) {
  return page.evaluate(
    async ({ png, spots }) => {
      const picture = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))]))
      const canvas = document.createElement('canvas')
      canvas.width = picture.width
      canvas.height = picture.height
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(picture, 0, 0)
      return { width: picture.width, height: picture.height, spots: spots.map(([x, y]) => [...ctx.getImageData(x, y, 1, 1).data]) }
    },
    { png: png.toString('base64'), spots },
  )
}

async function run(page: Page, words: string) {
  await page.keyboard.press('Control+k')
  await page.getByRole('combobox', { name: 'What do you want to do?' }).fill(words)
  await page.locator('#palette-results').getByRole('option').first().click()
}

test('pictures download at twice the size or any size typed, still sharp', async ({ page }) => {
  const size = await newDesign(page)
  await draw(page, size, 'Rectangle', [100, 100], [200, 200])
  await page.keyboard.press('Control+s')
  const dialog = dialogOf(page)
  await dialog.getByRole('radio', { name: 'Twice' }).click()
  await expect(dialog).toContainText('800 × 600 pixels.')
  const twice = await look(page, await save(page), [[198, 300], [202, 300], [398, 300], [402, 300]])
  expect([twice.width, twice.height]).toEqual([800, 600])
  // The edge is just as sharp as in the design.
  expect(twice.spots.map((s) => s[0])).toEqual([255, 59, 59, 255])

  await page.keyboard.press('Control+s')
  await dialog.getByRole('radio', { name: 'My own' }).click()
  await dialog.getByLabel('Picture height in pixels').fill('99999')
  await expect(dialog).toContainText('That’s too big for a picture.')
  await expect(dialog.getByRole('button', { name: 'Download' })).toHaveAttribute('aria-disabled', 'true')
  await dialog.getByLabel('Picture height in pixels').fill('150')
  await expect(dialog.getByLabel('Picture width in pixels')).toHaveValue('200')
  const small = await look(page, await save(page), [])
  expect([small.width, small.height]).toEqual([200, 150])
})

test('one thing downloads by itself, see-through around it', async ({ page }) => {
  const size = await newDesign(page)
  await draw(page, size, 'Rectangle', [20, 20], [380, 280])
  await draw(page, size, 'Oval', [100, 100], [200, 160])
  await page.keyboard.press('v')
  const at = await screenPoint(page, size, 150, 130)
  await page.mouse.click(at.x, at.y, { button: 'right' })
  await page.getByRole('menuitem', { name: 'Download just this…' }).click()
  await expect(dialogOf(page).getByLabel('Only what is picked')).toBeChecked()
  const picture = await look(page, await save(page), [[1, 1], [50, 30]])
  expect(Math.abs(picture.width - 100)).toBeLessThanOrEqual(2)
  expect(Math.abs(picture.height - 60)).toBeLessThanOrEqual(2)
  expect(picture.spots[0][3]).toBe(0)
  expect(picture.spots[1]).toEqual([59, 91, 253, 255])
})

// Opens a PDF and finds how dark some spots are on its pages, from 0 to 1 across and down.
function pdfPages(page: Page, pdf: Buffer, spots: [number, number][]) {
  return page.evaluate(
    async ({ pdf, spots }) => {
      const { pdfToDocument } = await import('/src/editor/pdfImport.ts')
      const { pageDocuments } = await import('/src/editor/pages.ts')
      const { flattenDocument } = await import('/src/editor/compose.ts')
      const { doc } = await pdfToDocument(new File([Uint8Array.from(atob(pdf), (c) => c.charCodeAt(0))], 'print.pdf', { type: 'application/pdf' }))
      return pageDocuments(doc).map((one) => {
        const canvas = flattenDocument(one)
        const ctx = canvas.getContext('2d')!
        return { wide: canvas.width > canvas.height, inked: spots.map(([x, y]) => ctx.getImageData(Math.round(x * canvas.width), Math.round(y * canvas.height), 1, 1).data[0] < 200) }
      })
    },
    { pdf: pdf.toString('base64'), spots },
  )
}

test('many cards fill one sheet of paper', async ({ page }) => {
  const size = await newDesign(page)
  await draw(page, size, 'Rectangle', [100, 75], [300, 225])
  await run(page, 'business cards')
  const dialog = dialogOf(page)
  await expect(dialog.getByRole('radio', { name: 'As many as fit' })).toBeChecked()
  await dialog.getByRole('radio', { name: 'Letter' }).click()
  await dialog.getByLabel('Width in inches').fill('4')
  await expect(dialog).toContainText('6 fit on each sheet, 2 across and 3 down. It takes 1 sheet of paper.')
  await dialog.getByLabel('Width in inches').fill('40')
  await expect(dialog).toContainText('That’s too big for this paper.')
  await dialog.getByLabel('Width in inches').fill('4')
  await dialog.getByLabel('Cut lines').check()
  const pdf = await save(page)
  // Six 4 × 3 inch cards in the middle of the page: the middles are filled, the edges between aren't.
  const sheets = await pdfPages(page, pdf, [[2.25 / 8.5, 2.5 / 11], [6.25 / 8.5, 2.5 / 11], [2.25 / 8.5, 8.5 / 11], [6.25 / 8.5, 8.5 / 11], [0.5, 0.5], [0.5, 2.5 / 11]])
  expect(sheets).toEqual([{ wide: false, inked: [true, true, true, true, false, false] }])
  // The card itself is in the file only once.
  expect(pdf.toString('latin1').match(/\/Subtype \/Form/g)).toHaveLength(1)
})

test('a booklet puts the pages in folding order, from the right for Hebrew', async ({ page }) => {
  const size = await newDesign(page, 300, 400)
  // Four pages; only the first has something on it.
  await draw(page, size, 'Rectangle', [50, 50], [250, 350])
  for (let i = 0; i < 3; i++) await page.getByRole('navigation', { name: 'Pages' }).getByRole('button', { name: 'Add page' }).click()
  await run(page, 'folded booklet')
  const dialog = dialogOf(page)
  await expect(dialog).toContainText('It takes 1 sheet of paper.')
  await expect(dialog.getByLabel('Opens from the right')).not.toBeChecked()
  const spots: [number, number][] = [[0.25, 0.5], [0.75, 0.5]]
  // Page 1 is on the right of the outside, so it's the front once folded.
  expect(await pdfPages(page, await save(page), spots)).toEqual([
    { wide: true, inked: [false, true] },
    { wide: true, inked: [false, false] },
  ])
  await run(page, 'folded booklet')
  await dialog.getByLabel('Opens from the right').check()
  expect((await pdfPages(page, await save(page), spots))[0].inked).toEqual([true, false])
})

test('the page is copied as a picture, and shared through the share window', async ({ page }) => {
  await newDesign(page)
  await page.evaluate(() => {
    const seen = window as unknown as { shared?: string[] }
    navigator.canShare = () => true
    navigator.share = async (data) => {
      seen.shared = data!.files!.map((file) => `${file.name} ${file.type}`)
    }
  })
  await run(page, 'copy the page as a picture')
  await expect(page.getByText('The page is copied as a picture')).toBeVisible()
  const copied = await page.evaluate(async () => {
    const [item] = await navigator.clipboard.read()
    const picture = await createImageBitmap(await item.getType('image/png'))
    return [picture.width, picture.height]
  })
  expect(copied).toEqual([400, 300])
  await page.keyboard.press('Control+s')
  await dialogOf(page).getByLabel('File name').fill('card')
  await dialogOf(page).getByRole('button', { name: 'Share' }).click()
  await expect(dialogOf(page)).toBeHidden()
  expect(await page.evaluate(() => (window as unknown as { shared: string[] }).shared)).toEqual(['card.png image/png'])
})

test('the design shows full screen, a page at a time', async ({ page }) => {
  const size = await newDesign(page)
  await draw(page, size, 'Rectangle', [0, 0], [400, 300])
  await page.getByRole('navigation', { name: 'Pages' }).getByRole('button', { name: 'Add page' }).click()
  await page.getByRole('navigation', { name: 'Pages' }).getByRole('button', { name: 'Page 1' }).click()
  await page.keyboard.press('v')
  await clickAt(page, size, 395, 295)
  await run(page, 'show full screen')
  const show = page.getByRole('dialog', { name: 'Full screen' })
  const shown = () =>
    show.getByRole('img').evaluate((canvas: HTMLCanvasElement) => [...canvas.getContext('2d')!.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data].slice(0, 3))
  await expect(show).toContainText('1 of 2')
  expect(await shown()).toEqual([59, 91, 253])
  await page.keyboard.press('ArrowRight')
  await expect(show).toContainText('2 of 2')
  expect(await shown()).toEqual([255, 255, 255])
  await page.keyboard.press('ArrowLeft')
  await expect(show).toContainText('1 of 2')
  // A click turns the page too, and the buttons do what they say.
  await show.getByRole('img').click()
  await expect(show).toContainText('2 of 2')
  await show.getByRole('button', { name: 'Close full screen' }).click()
  await expect(show).toBeHidden()
  // The design is just as it was.
  await expect(page.getByRole('navigation', { name: 'Pages' }).getByRole('button', { name: 'Page 1' })).toHaveAttribute('aria-current', 'page')
})
