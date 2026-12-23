import type { Page } from '@playwright/test'
import { designPixel, drag, expectColor, expectPickedSize, INK, newDesign, WHITE } from './helpers.ts'
import { expect, test } from './setup.ts'

const BLUE: [number, number, number] = [59, 91, 253]
const shapePanel = (page: Page) => page.getByRole('region', { name: 'Shape' })
const pickReady = async (page: Page, name: string) => {
  await page.keyboard.press('u')
  await page.getByRole('toolbar').getByRole('button', { name: /^More shapes/ }).click()
  await page.getByRole('menu', { name: 'More shapes' }).getByRole('menuitemradio', { name, exact: true }).click()
}

test('ready shapes are drawn like any other shape, and Shift keeps their proportions', async ({ page }) => {
  const size = await newDesign(page)
  await pickReady(page, 'Heart')
  await expect(page.getByRole('button', { name: 'More shapes: Heart' })).toBeVisible()
  await drag(page, size, [
    [100, 50],
    [200, 150],
  ])
  await expect(page.getByRole('button', { name: 'Layer: Heart 1' })).toBeVisible()
  await expectPickedSize(page, 100, 100)
  expectColor(await designPixel(page, size, 150, 110), BLUE)
  // The dip at the top and the corners at the bottom stay empty.
  expectColor(await designPixel(page, size, 150, 54), WHITE)
  expectColor(await designPixel(page, size, 105, 145), WHITE)

  // The middle of a ring is a hole.
  await pickReady(page, 'Ring')
  await drag(page, size, [
    [250, 50],
    [350, 150],
  ])
  expectColor(await designPixel(page, size, 257, 100), BLUE)
  expectColor(await designPixel(page, size, 300, 100), WHITE)

  // An arrow is wider than tall; with Shift it stays that way.
  await pickReady(page, 'Block arrow')
  await page.keyboard.down('Shift')
  await drag(page, size, [
    [50, 180],
    [173, 190],
  ])
  await page.keyboard.up('Shift')
  await expectPickedSize(page, 123, 96)

  // Going back to a rectangle draws rectangles again.
  await page.keyboard.press('u')
  await page.getByRole('radio', { name: 'Rectangle' }).click()
  await expect(page.getByRole('button', { name: 'More shapes', exact: true })).toBeVisible()
})

test('searching for a shape opens the ready shapes', async ({ page }) => {
  await newDesign(page)
  await page.keyboard.press('Control+k')
  const search = page.getByRole('combobox', { name: 'What do you want to do?' })
  await search.fill('speech bubble')
  await page.getByRole('option', { name: /Hearts, arrows, speech bubbles/ }).click()
  await expect(page.getByRole('menu', { name: 'More shapes' })).toBeVisible()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'More shapes: Check mark' })).toBeVisible()
})

test('a line gets arrow heads at its start, its end or both, in other looks and sizes', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('u')
  await page.getByRole('radio', { name: 'Line', exact: true }).click()
  await drag(page, size, [
    [60, 150],
    [340, 150],
  ])
  const heads = shapePanel(page).getByRole('radiogroup', { name: 'Arrow heads' })
  await expect(heads.getByRole('radio', { name: 'No arrow head' })).toBeChecked()
  await expect(shapePanel(page).getByRole('radiogroup', { name: 'Arrow head look' })).toHaveCount(0)
  await heads.getByRole('radio', { name: 'At the start' }).click()
  expectColor(await designPixel(page, size, 82, 160), INK)
  expectColor(await designPixel(page, size, 318, 160), WHITE)
  await heads.getByRole('radio', { name: 'At both ends' }).click()
  expectColor(await designPixel(page, size, 82, 160), INK)
  expectColor(await designPixel(page, size, 318, 160), INK)
  // A short bar right at the tip.
  await shapePanel(page).getByRole('radio', { name: 'Short bar' }).click()
  expectColor(await designPixel(page, size, 64, 162), INK)
  expectColor(await designPixel(page, size, 82, 160), WHITE)
  const bigger = shapePanel(page).getByRole('slider', { name: 'Arrow head size' })
  await bigger.focus()
  await page.keyboard.press('End')
  await expect(bigger).toHaveAttribute('aria-valuetext', '300%')
  expectColor(await designPixel(page, size, 64, 195), INK)
  await heads.getByRole('radio', { name: 'No arrow head' }).click()
  expectColor(await designPixel(page, size, 64, 162), WHITE)
})
