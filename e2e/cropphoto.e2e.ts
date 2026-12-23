import type { Page } from '@playwright/test'
import { designPixel, drag, expectColor, expectDesignSize, expectPickedSize, newDesign, photoTool, screenPoint, WHITE, type Size } from './helpers.ts'
import { expect, test } from './setup.ts'

const RED: [number, number, number] = [255, 0, 0]
const BLUE: [number, number, number] = [0, 0, 255]
const GREEN: [number, number, number] = [0, 128, 0]

// A picture of two colors side by side: `left` on the left half, `right` on the right.
async function twoColors(page: Page, name: string, width: number, height: number, left: string, right: string) {
  const data = await page.evaluate(
    ([w, h, a, b]) => {
      const canvas = document.createElement('canvas')
      canvas.width = w as number
      canvas.height = h as number
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = a as string
      ctx.fillRect(0, 0, w as number, h as number)
      ctx.fillStyle = b as string
      ctx.fillRect((w as number) / 2, 0, (w as number) / 2, h as number)
      return canvas.toDataURL('image/png').split(',')[1]
    },
    [width, height, left, right] as const,
  )
  return { name, mimeType: 'image/png', buffer: Buffer.from(data, 'base64') }
}

// A 200 × 100 photo in the middle of a 400 × 300 design: from 100, 100 to 300, 200.
async function withPhoto(page: Page): Promise<Size> {
  const size = await newDesign(page)
  const file = await twoColors(page, 'flag.png', 200, 100, '#ff0000', '#0000ff')
  const chooser = page.waitForEvent('filechooser')
  // Listening has really started once the page answers this.
  await page.evaluate(() => true)
  await page.keyboard.press('Control+Shift+o')
  await (await chooser).setFiles(file)
  await expect(page.getByRole('button', { name: 'Layer: flag' })).toBeVisible()
  await expectPickedSize(page, 200, 100)
  return size
}

test('one photo is cropped on its own, and can be cropped again to bring the rest back', async ({ page }) => {
  const size = await withPhoto(page)
  await page.getByRole('button', { name: 'Crop tool' }).click()
  await expect(page.getByRole('radio', { name: 'This photo' })).toBeChecked()
  // The left side of the frame, pulled to the middle: only the blue half is kept.
  await drag(page, size, [
    [100, 150],
    [200, 150],
  ])
  await expect(page.getByRole('toolbar')).toContainText('100 × 100 px')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Arrange tool' })).toHaveAttribute('aria-pressed', 'true')
  await expectPickedSize(page, 100, 100)
  expectColor(await designPixel(page, size, 150, 150), WHITE)
  expectColor(await designPixel(page, size, 250, 150), BLUE)
  await expectDesignSize(page, 400, 300)

  // It's saved with everything that was cropped away.
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: /My design 1/ }).first().click()
  await page.getByRole('button', { name: 'Layer: flag' }).click()

  // A double-click crops it again.
  await page.getByRole('button', { name: 'Arrange tool' }).click()
  const spot = await screenPoint(page, size, 250, 150)
  await page.mouse.dblclick(spot.x, spot.y)
  await expect(page.getByRole('button', { name: 'Crop tool' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('toolbar').getByRole('button', { name: 'Whole photo' }).click()
  await page.getByRole('toolbar').getByRole('button', { name: 'Crop', exact: true }).click()
  await expectPickedSize(page, 200, 100)
  expectColor(await designPixel(page, size, 150, 150), RED)
})

test('the crop frame stays inside the photo, and the whole design can still be cropped', async ({ page }) => {
  const size = await withPhoto(page)
  await page.getByRole('button', { name: 'Crop tool' }).click()
  await page.getByRole('radio', { name: 'Square' }).click()
  await expect(page.getByRole('toolbar')).toContainText('100 × 100 px')
  await page.keyboard.press('Escape')
  // A side pulled far past the photo stops at its edge.
  await drag(page, size, [
    [100, 150],
    [20, 150],
  ])
  await expect(page.getByRole('toolbar')).toContainText('200 × 100 px')
  await page.getByRole('radio', { name: 'Whole design' }).click()
  await expect(page.getByRole('toolbar')).toContainText('400 × 300 px')
  await drag(page, size, [
    [0, 150],
    [100, 150],
  ])
  await page.keyboard.press('Enter')
  await expectDesignSize(page, 300, 300)
})

test('swapping a photo keeps its place and size', async ({ page }) => {
  const size = await withPhoto(page)
  const file = await twoColors(page, 'other.png', 300, 300, '#008000', '#008000')
  const chooser = page.waitForEvent('filechooser')
  // Listening has really started once the page answers this.
  await page.evaluate(() => true)
  await photoTool(page, 'Swap the photo')
  await (await chooser).setFiles(file)
  await expect(page.getByRole('button', { name: 'Layer: other' })).toBeVisible()
  await expectPickedSize(page, 200, 100)
  expectColor(await designPixel(page, size, 110, 110), GREEN)
  expectColor(await designPixel(page, size, 90, 150), WHITE)
  await page.keyboard.press('Control+z')
  await expect(page.getByRole('button', { name: 'Layer: flag' })).toBeVisible()
})

test('a photo becomes the background, behind everything and locked in place', async ({ page }) => {
  const size = await withPhoto(page)
  await photoTool(page, 'Fill the page')
  expectColor(await designPixel(page, size, 3, 3), RED)
  expectColor(await designPixel(page, size, 397, 297), BLUE)
  await expect(page.getByRole('toolbar')).toContainText('is locked')
})
