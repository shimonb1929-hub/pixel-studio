import type { Page } from '@playwright/test'
import { clickAt, designPixel, drag, expectColor, newDesign, WHITE, type Size } from './helpers.ts'
import { expect, test } from './setup.ts'

const BLUE: [number, number, number] = [59, 91, 253]

async function twoSquares(page: Page): Promise<Size> {
  const size = await newDesign(page, 400, 300)
  for (const [from, to] of [[[60, 60], [200, 200]], [[140, 100], [300, 240]]] as [number, number][][]) {
    await page.keyboard.press('u')
    await page.getByRole('radio', { name: 'Rectangle' }).click()
    await drag(page, size, [from, to])
  }
  await page.keyboard.press('v')
  await clickAt(page, size, 80, 80)
  await clickAt(page, size, 280, 220, ['Shift'])
  return size
}

test('build a shape: brush over pieces to join them, take one away, step back, and keep it', async ({ page }) => {
  const size = await twoSquares(page)
  await page.getByRole('toolbar').getByRole('button', { name: 'Make one shape' }).click()
  await page.getByRole('menuitem', { name: 'Build a shape' }).click()
  const panel = page.getByRole('region', { name: 'Build a shape' })
  await expect(panel).toBeVisible()
  await expect(page.locator('[data-piece="piece"]')).toHaveCount(3)

  // Joining the left square with the middle.
  await drag(page, size, [[80, 80], [170, 150]])
  await expect(page.locator('[data-piece="made"]')).toHaveCount(1)
  // Taking away what is left of the other one.
  await panel.getByRole('radio', { name: 'Remove pieces' }).click()
  await clickAt(page, size, 280, 220)
  await expect.poll(async () => (await designPixel(page, size, 250, 180)).slice(0, 3)).toEqual([...WHITE])
  expectColor(await designPixel(page, size, 80, 90), BLUE)
  // Ctrl+Z goes back one step here, not out of it.
  await page.keyboard.press('Control+z')
  await expect(panel).toBeVisible()
  await expect.poll(async () => (await designPixel(page, size, 250, 180))[0]).toBeLessThan(100)
  await clickAt(page, size, 280, 220)
  await panel.getByRole('button', { name: 'Done' }).click()
  await expect(panel).toHaveCount(0)
  await expect.poll(async () => (await designPixel(page, size, 250, 180)).slice(0, 3)).toEqual([...WHITE])
  expectColor(await designPixel(page, size, 190, 190), BLUE)
  // One step to undo.
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await designPixel(page, size, 250, 180))[0]).toBeLessThan(100)
})

test('Esc leaves the shapes as they were, and keys can do it all', async ({ page }) => {
  const size = await twoSquares(page)
  await page.getByRole('toolbar').getByRole('button', { name: 'Make one shape' }).click()
  await page.getByRole('menuitem', { name: 'Build a shape' }).click()
  const pieces = page.locator('[data-piece]')
  await pieces.nth(0).focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('[data-piece="made"]')).toHaveCount(1)
  await page.locator('[data-piece="piece"]').first().focus()
  await page.keyboard.press('Shift+Enter')
  await expect(page.locator('[data-piece]')).toHaveCount(2)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('region', { name: 'Build a shape' })).toHaveCount(0)
  expectColor(await designPixel(page, size, 80, 90), BLUE)
})

test('split where they cross: each piece moves on its own', async ({ page }) => {
  const size = await twoSquares(page)
  await page.getByRole('toolbar').getByRole('button', { name: 'Make one shape' }).click()
  await page.getByRole('menuitem', { name: 'Split where they cross' }).click()
  await page.keyboard.press('Escape')
  await drag(page, size, [[170, 150], [350, 60]])
  await expect.poll(async () => (await designPixel(page, size, 170, 150)).slice(0, 3)).toEqual([...WHITE])
  expectColor(await designPixel(page, size, 80, 90), BLUE)
})
