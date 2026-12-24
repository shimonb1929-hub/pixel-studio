import type { Page } from '@playwright/test'
import { designPixel, drag, expectColor, newDesign } from './helpers.ts'
import { expect, test } from './setup.ts'

const COLORS = ['#ff0000', '#00c800', '#0000ff', '#ffc800']
const RGB: [number, number, number][] = [[255, 0, 0], [0, 200, 0], [0, 0, 255], [255, 200, 0]]

async function photos(page: Page, sizes: [number, number][]) {
  const data = await page.evaluate(
    ([sizes, colors]) =>
      sizes.map(([width, height], i) => {
        const canvas = Object.assign(document.createElement('canvas'), { width, height })
        const ctx = canvas.getContext('2d')!
        ctx.fillStyle = colors[i]
        ctx.fillRect(0, 0, width, height)
        return canvas.toDataURL('image/png').split(',')[1]
      }),
    [sizes, COLORS] as const,
  )
  return data.map((d, i) => ({ name: `photo ${i + 1}.png`, mimeType: 'image/png', buffer: Buffer.from(d, 'base64') }))
}

const panel = (page: Page) => page.getByRole('region', { name: 'Photo collage' })

test('several photos become a collage: shown first, kept with Apply, taken back with one undo', async ({ page }) => {
  const size = await newDesign(page, 400, 300)
  const files = await photos(page, [[1600, 900], [600, 900], [900, 900]])
  const chooser = page.waitForEvent('filechooser')
  await page.keyboard.press('Control+Shift+o')
  await (await chooser).setFiles(files)
  await expect(page.getByRole('status').filter({ hasText: '3 photos added' })).toBeVisible()

  // They come in picked, and the bar under them offers it.
  await page.getByRole('group', { name: 'Quick choices for what is picked' }).getByRole('button', { name: 'Photo collage' }).click()
  await expect(panel(page)).toContainText('3 photos')
  await panel(page).getByRole('radio', { name: 'One big beside' }).click()
  // The first one is big on the left, the others one over the other on the right, with white between.
  await expect.poll(async () => (await designPixel(page, size, 30, 280)).slice(0, 3)).toEqual(RGB[0])
  expectColor(await designPixel(page, size, 340, 40), RGB[1])
  expectColor(await designPixel(page, size, 340, 260), RGB[2])
  expectColor(await designPixel(page, size, 340, 150), [255, 255, 255])
  expectColor(await designPixel(page, size, 2, 2), [255, 255, 255])

  // Another photo in the big place, and no space between or around.
  await panel(page).getByRole('button', { name: 'Change places' }).click()
  await panel(page).getByRole('slider', { name: 'Space between' }).press('Home')
  await expect.poll(async () => (await designPixel(page, size, 2, 2)).slice(0, 3)).toEqual(RGB[1])
  expectColor(await designPixel(page, size, 398, 298), RGB[0])

  await page.keyboard.press('Enter')
  await expect(panel(page)).toHaveCount(0)
  await expect.poll(async () => (await designPixel(page, size, 2, 2)).slice(0, 3)).toEqual(RGB[1])
  expectColor(await designPixel(page, size, 398, 298), RGB[0])
  expectColor(await designPixel(page, size, 398, 2), RGB[2])

  // One step, and Esc leaves things alone.
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await designPixel(page, size, 2, 2)).slice(0, 3)).toEqual([255, 255, 255])
  await page.keyboard.press('Control+a')
  await page.getByRole('group', { name: 'Quick choices for what is picked' }).getByRole('button', { name: 'Photo collage' }).click()
  await expect(panel(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(panel(page)).toHaveCount(0)
  await expect.poll(async () => (await designPixel(page, size, 2, 2)).slice(0, 3)).toEqual([255, 255, 255])
})

test('with no photos on the page, the collage asks for some first', async ({ page }) => {
  const size = await newDesign(page, 400, 300)
  const files = await photos(page, [[800, 800], [800, 800], [800, 800], [800, 800]])
  const chooser = page.waitForEvent('filechooser')
  await page.keyboard.press('Control+k')
  await page.keyboard.type('collage')
  await page.getByRole('option', { name: /Photo collage/ }).first().click()
  await (await chooser).setFiles(files)
  await expect(panel(page)).toContainText('4 photos')
  await panel(page).getByRole('radio', { name: 'One big on top' }).click()
  await panel(page).getByRole('button', { name: 'Apply' }).click()
  await expect(panel(page)).toHaveCount(0)
  await expect.poll(async () => (await designPixel(page, size, 200, 60)).slice(0, 3)).toEqual(RGB[0])
  expectColor(await designPixel(page, size, 40, 270), RGB[1])
  expectColor(await designPixel(page, size, 200, 270), RGB[2])
  expectColor(await designPixel(page, size, 370, 270), RGB[3])
})

test('picking another tool keeps the collage that is showing, as one step', async ({ page }) => {
  const size = await newDesign(page, 400, 300)
  const files = await photos(page, [[800, 800], [800, 800]])
  const chooser = page.waitForEvent('filechooser')
  await page.keyboard.press('Control+k')
  await page.keyboard.type('collage')
  await page.getByRole('option', { name: /Photo collage/ }).first().click()
  await (await chooser).setFiles(files)
  await expect(panel(page)).toBeVisible()
  await page.keyboard.press('b')
  await expect(panel(page)).toHaveCount(0)
  await drag(page, size, [[100, 200], [300, 200]])
  expectColor(await designPixel(page, size, 20, 100), RGB[0])
  expectColor(await designPixel(page, size, 380, 100), RGB[1])
  // The stroke is one step and the collage another.
  await page.keyboard.press('Control+z')
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await designPixel(page, size, 5, 5)).slice(0, 3)).toEqual([255, 255, 255])
})
