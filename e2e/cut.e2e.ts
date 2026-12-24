import type { Page } from '@playwright/test'
import { clickAt, designPixel, drag, expectColor, newDesign, WHITE, type Size } from './helpers.ts'
import { expect, test } from './setup.ts'

// Cutting, rubbing out, joining and reshaping shapes keeps them sharp shapes.

const BLUE: [number, number, number] = [59, 91, 253]

async function draw(page: Page, size: Size, kind: 'Rectangle' | 'Line', from: [number, number], to: [number, number]) {
  await page.keyboard.press('u')
  await page.getByRole('radio', { name: kind }).click()
  await drag(page, size, [from, to])
}

async function undoLabel(page: Page) {
  await page.mouse.move(5, 5)
  await page.getByRole('button', { name: 'Undo', exact: true }).hover()
  return page.getByRole('tooltip').textContent()
}

async function shapeCount(page: Page) {
  return page.getByRole('region', { name: 'Layers', exact: true }).getByRole('button', { name: /^Layer: / }).count()
}

test('scissors dragged across a rectangle cut it into two shapes', async ({ page }) => {
  const size = await newDesign(page, 400, 300)
  await draw(page, size, 'Rectangle', [100, 100], [300, 200])
  const before = await shapeCount(page)
  await page.keyboard.press('k')
  await drag(page, size, [
    [200, 50],
    [200, 250],
  ])
  expect(await undoLabel(page)).toContain('Undo cut shape')
  expect(await shapeCount(page)).toBe(before + 1)
  expectColor(await designPixel(page, size, 120, 150), BLUE)
  expectColor(await designPixel(page, size, 280, 150), BLUE)
})

test('scissors cut the shape they cross, also when the one drawn last is still picked', async ({ page }) => {
  const size = await newDesign(page, 400, 300)
  await draw(page, size, 'Rectangle', [40, 100], [140, 200])
  await draw(page, size, 'Rectangle', [240, 100], [340, 200])
  await page.keyboard.press('k')
  await drag(page, size, [
    [90, 50],
    [90, 250],
  ])
  expect(await undoLabel(page)).toContain('Undo cut shape')
  expect(await shapeCount(page)).toBe(3)
  // The picked shape alone is cut when the line crosses it too.
  await page.keyboard.press('Control+z')
  await page.keyboard.press('v')
  await clickAt(page, size, 290, 150)
  await page.keyboard.press('k')
  await drag(page, size, [
    [20, 150],
    [380, 150],
  ])
  expect(await shapeCount(page)).toBe(3)
})

test('the eraser rubs out part of a picked shape and it stays a shape', async ({ page }) => {
  const size = await newDesign(page, 400, 300)
  await draw(page, size, 'Rectangle', [100, 100], [300, 200])
  await page.keyboard.press('e')
  await drag(page, size, [
    [200, 70],
    [200, 230],
  ])
  expect(await undoLabel(page)).toContain('Undo erase')
  expectColor(await designPixel(page, size, 200, 150), WHITE)
  expectColor(await designPixel(page, size, 120, 150), BLUE)
  expectColor(await designPixel(page, size, 280, 150), BLUE)
})

test('scissors clicked on a line cut it, and Join ends puts it back together', async ({ page }) => {
  const size = await newDesign(page, 400, 300)
  await draw(page, size, 'Line', [100, 150], [300, 150])
  const before = await shapeCount(page)
  await page.keyboard.press('k')
  await clickAt(page, size, 200, 150)
  expect(await undoLabel(page)).toContain('Undo cut line')
  expect(await shapeCount(page)).toBe(before + 1)

  // Both pieces are picked together after the cut, so they can be joined straight away.
  await page.getByRole('region', { name: 'Shape' }).getByRole('button', { name: 'Join ends' }).click()
  expect(await undoLabel(page)).toContain('Undo join ends')
  expect(await shapeCount(page)).toBe(before)
})

test('a line turns into a shape of its own, and a shape grows all round', async ({ page }) => {
  const size = await newDesign(page, 400, 300)
  await draw(page, size, 'Line', [100, 60], [300, 60])
  const panel = page.getByRole('region', { name: 'Shape' })
  await panel.getByRole('button', { name: 'Change its shape' }).click()
  await panel.getByRole('button', { name: 'Line into shape' }).click()
  expect(await undoLabel(page)).toContain('Undo line into shape')
  await expect(panel.getByRole('slider', { name: 'Grow or shrink' })).toBeVisible()

  await draw(page, size, 'Rectangle', [100, 120], [300, 220])
  expectColor(await designPixel(page, size, 95, 170), WHITE)
  await panel.getByRole('slider', { name: 'Grow or shrink' }).focus()
  await page.keyboard.press('Shift+ArrowRight')
  await page.keyboard.press('Shift+ArrowRight')
  expect(await undoLabel(page)).toContain('Undo grow or shrink')
  expectColor(await designPixel(page, size, 95, 170), BLUE)
})
