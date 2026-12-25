import type { Page } from '@playwright/test'
import { clickAt, designPixel, drag, expectColor, newDesign, screenPoint, WHITE, type Size } from './helpers.ts'
import { expect, test } from './setup.ts'

const BLUE: [number, number, number] = [59, 91, 253]
const panel = (page: Page) => page.getByRole('region', { name: 'Shape' })

async function draw(page: Page, size: Size, kind: string, from: [number, number], to: [number, number]) {
  await page.keyboard.press('u')
  await page.getByRole('radio', { name: kind, exact: true }).click()
  await drag(page, size, [from, to])
}

test('a star gets rounder and spikier, and stays a star', async ({ page }) => {
  const size = await newDesign(page, 400, 300)
  await draw(page, size, 'Star', [100, 50], [300, 250])
  expectColor(await designPixel(page, size, 200, 58), BLUE)
  await panel(page).getByRole('slider', { name: 'Round corners' }).focus()
  for (let i = 0; i < 3; i++) await page.keyboard.press('Shift+ArrowRight')
  // The tip is round now, so its very end is gone.
  await expect.poll(async () => (await designPixel(page, size, 200, 54)).slice(0, 3)).toEqual([...WHITE])
  expectColor(await designPixel(page, size, 200, 160), BLUE)
  await panel(page).getByRole('slider', { name: 'Spiky' }).focus()
  await page.keyboard.press('Home')
  await expect(panel(page).getByRole('slider', { name: 'Points' })).toHaveAttribute('aria-valuetext', '6')
  expectColor(await designPixel(page, size, 150, 80), BLUE)
})

test('a circle becomes a pie and a ring', async ({ page }) => {
  const size = await newDesign(page, 400, 300)
  await draw(page, size, 'Oval', [100, 50], [300, 250])
  await page.keyboard.press('v')
  await panel(page).getByRole('button', { name: 'Change its shape' }).click()
  const hole = panel(page).getByRole('slider', { name: 'Hole' })
  await hole.focus()
  for (let i = 0; i < 5; i++) await page.keyboard.press('Shift+ArrowRight')
  await expect.poll(async () => (await designPixel(page, size, 200, 150)).slice(0, 3)).toEqual([...WHITE])
  expectColor(await designPixel(page, size, 120, 150), BLUE)
  await panel(page).getByRole('slider', { name: 'Slice' }).focus()
  for (let i = 0; i < 5; i++) await page.keyboard.press('Shift+ArrowLeft')
  await expect.poll(async () => (await designPixel(page, size, 120, 150)).slice(0, 3)).toEqual([...WHITE])
  expectColor(await designPixel(page, size, 280, 150), BLUE)
})

test('edit points of a shape with a hole, and round just one corner', async ({ page }) => {
  const size = await newDesign(page, 400, 300)
  await draw(page, size, 'Rectangle', [100, 50], [300, 250])
  await draw(page, size, 'Rectangle', [160, 110], [240, 190])
  await page.keyboard.press('v')
  await clickAt(page, size, 120, 70)
  await clickAt(page, size, 200, 150, ['Shift'])
  await page.getByRole('toolbar').getByRole('button', { name: 'Make one shape' }).click()
  await page.getByRole('menuitem', { name: 'Cut out' }).click()
  await expect.poll(async () => (await designPixel(page, size, 200, 150)).slice(0, 3)).toEqual([...WHITE])
  const reshape = panel(page).getByRole('button', { name: 'Change its shape' })
  if ((await reshape.getAttribute('aria-expanded')) !== 'true') await reshape.click()
  await panel(page).getByRole('button', { name: 'Edit points' }).click()
  // A corner of the hole moves on its own.
  await drag(page, size, [[160, 110], [120, 70]])
  await expect.poll(async () => (await designPixel(page, size, 145, 95)).slice(0, 3)).toEqual([...WHITE])
  // Just the outside's top left corner gets round.
  const corner = await screenPoint(page, size, 300, 50)
  await page.mouse.click(corner.x, corner.y)
  await page.getByRole('slider', { name: 'Round this corner' }).focus()
  for (let i = 0; i < 5; i++) await page.keyboard.press('Shift+ArrowRight')
  await page.keyboard.press('v')
  await expect.poll(async () => (await designPixel(page, size, 296, 54)).slice(0, 3)).toEqual([...WHITE])
  expectColor(await designPixel(page, size, 296, 244), BLUE)
})
