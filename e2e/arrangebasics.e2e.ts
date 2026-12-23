import type { Page } from '@playwright/test'
import { clickAt, designPixel, drag, expectColor, newDesign, screenPoint, WHITE, type Size } from './helpers.ts'
import { expect, test } from './setup.ts'

const BLUE: [number, number, number] = [59, 91, 253]
const layerNames = (page: Page) => page.getByRole('list', { name: 'Layer list' }).getByRole('button', { name: /^Layer: / }).allTextContents()
const layer = (page: Page, name: string) => page.getByRole('list', { name: 'Layer list' }).getByRole('button', { name: `Layer: ${name}` })
const pages = (page: Page) => page.getByRole('navigation', { name: 'Pages' })

async function draw(page: Page, size: Size, type: string, from: [number, number], to: [number, number]) {
  await page.keyboard.press('u')
  await page.getByRole('radio', { name: type, exact: true }).click()
  await drag(page, size, [from, to])
}

async function rightClick(page: Page, size: Size, x: number, y: number, item: string) {
  const at = await screenPoint(page, size, x, y)
  await page.mouse.click(at.x, at.y, { button: 'right' })
  await page.getByRole('menu').getByRole('menuitem', { name: item }).click()
}

test('several things become the same size from the Line up menu', async ({ page }) => {
  const size = await newDesign(page)
  await draw(page, size, 'Rectangle', [20, 20], [120, 60])
  await draw(page, size, 'Rectangle', [200, 100], [240, 200])
  await page.keyboard.press('Control+a')
  await page.getByRole('toolbar').getByRole('button', { name: 'Line up' }).click()
  await page.getByRole('menuitem', { name: 'Same size' }).click()
  // Both are 100 × 100 now, each around its own middle.
  expectColor(await designPixel(page, size, 25, 5), BLUE)
  expectColor(await designPixel(page, size, 115, 85), BLUE)
  expectColor(await designPixel(page, size, 175, 105), BLUE)
  expectColor(await designPixel(page, size, 265, 195), BLUE)
  expectColor(await designPixel(page, size, 145, 150), WHITE)
  await page.keyboard.press('Control+z')
  expectColor(await designPixel(page, size, 115, 85), WHITE)
})

test('right-click picks everything of the same color or kind, and locks and unlocks', async ({ page }) => {
  const size = await newDesign(page)
  await draw(page, size, 'Rectangle', [20, 20], [80, 80])
  await draw(page, size, 'Oval', [120, 20], [180, 80])
  await draw(page, size, 'Line', [20, 200], [300, 200])
  await rightClick(page, size, 50, 50, 'Pick everything in this color')
  await expect(layer(page, 'Rectangle 1')).toHaveAttribute('aria-pressed', 'true')
  await expect(layer(page, 'Oval 1')).toHaveAttribute('aria-pressed', 'true')
  await expect(layer(page, 'Line 1')).toHaveAttribute('aria-pressed', 'false')

  await clickAt(page, size, 350, 270)
  await rightClick(page, size, 50, 50, 'Lock layer')
  await expect(page.getByRole('toolbar')).toContainText('“Rectangle 1” is locked')
  // The same menu lets it go, and the page's own menu lets go of everything.
  await rightClick(page, size, 50, 50, 'Unlock layer')
  await expect(page.getByRole('toolbar')).not.toContainText('is locked')
  await rightClick(page, size, 50, 50, 'Lock layer')
  await rightClick(page, size, 350, 270, 'Unlock everything')
  await expect(page.getByRole('button', { name: 'Lock Rectangle 1' })).toBeVisible()
})

test('pages are dragged into another order', async ({ page }) => {
  const size = await newDesign(page)
  await draw(page, size, 'Rectangle', [20, 20], [80, 80])
  await pages(page).getByRole('button', { name: 'Add page' }).click()
  await draw(page, size, 'Oval', [20, 20], [80, 80])
  await pages(page).getByRole('button', { name: 'Add page' }).click()
  await draw(page, size, 'Star', [20, 20], [80, 80])
  const place = async (number: number) => (await pages(page).getByRole('button', { name: `Page ${number}` }).boundingBox())!
  const first = await place(1)
  const last = await place(3)
  await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2)
  await page.mouse.down()
  await page.mouse.move(last.x + last.width / 2, last.y + 10, { steps: 5 })
  await page.mouse.move(last.x + last.width - 2, last.y + 10, { steps: 3 })
  await page.mouse.up()
  // The open page (the star) is second now, and the first one went to the end.
  await expect(pages(page).getByRole('button', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page')
  expect(await layerNames(page)).toEqual(['Star 1'])
  await pages(page).getByRole('button', { name: 'Page 3' }).click()
  expect(await layerNames(page)).toEqual(['Rectangle 1'])
  await page.keyboard.press('Control+z')
  await pages(page).getByRole('button', { name: 'Page 1' }).click()
  expect(await layerNames(page)).toEqual(['Rectangle 1'])
})

test('page numbers count with letters, skip the cover and show words before them', async ({ page }) => {
  const size = await newDesign(page)
  await pages(page).getByRole('button', { name: 'Add page' }).click()
  await pages(page).getByRole('button', { name: 'Add page' }).click()
  await pages(page).getByRole('button', { name: 'Page options' }).click()
  await page.getByRole('menuitem', { name: 'Add page numbers' }).click()
  const options = page.getByRole('region', { name: 'Page numbers' })
  await options.getByRole('radio', { name: 'Hebrew letters' }).click()
  await options.getByLabel('Words before it').fill('דף')
  const said = async (number: number) => {
    await pages(page).getByRole('button', { name: `Page ${number}` }).click()
    await page.keyboard.press('v')
    const at = await screenPoint(page, size, 200, 286)
    await page.mouse.dblclick(at.x, at.y)
    const words = await page.getByRole('textbox', { name: 'Type your text' }).textContent()
    await page.keyboard.press('Escape')
    return words
  }
  expect(await said(3)).toBe('דף ג')
  expect(await said(2)).toBe('דף ב')

  // The menu finds the numbers again, from any page.
  await pages(page).getByRole('button', { name: 'Page options' }).click()
  await page.getByRole('menuitem', { name: 'Page number options' }).click()
  await options.getByLabel('No number on the first page').check()
  await options.getByLabel('Start at').fill('1')
  expect(await said(3)).toBe('דף ב')
  await pages(page).getByRole('button', { name: 'Page 1' }).click()
  await page.keyboard.press('h')
  expectColor(await designPixel(page, size, 200, 286), WHITE)
})
