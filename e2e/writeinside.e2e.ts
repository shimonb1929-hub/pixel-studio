import type { Page } from '@playwright/test'
import { designPixel, drag, expectColor, inkIn, newDesign, screenPoint, type Size, WHITE } from './helpers.ts'
import { expect, test } from './setup.ts'

const typing = (page: Page) => page.locator('[role="textbox"][contenteditable]')

async function shape(page: Page, size: Size, kind: string, from: [number, number], to: [number, number]) {
  await page.keyboard.press('u')
  await page.getByRole('radio', { name: kind, exact: true }).first().click()
  await drag(page, size, [from, to])
  await page.keyboard.press('v')
}

async function doubleClick(page: Page, size: Size, x: number, y: number) {
  const at = await screenPoint(page, size, x, y)
  await page.mouse.dblclick(at.x, at.y)
}

test('double-clicking a shape writes inside it, and the words move with it', async ({ page }) => {
  const size = await newDesign(page, 400, 300)
  await shape(page, size, 'Rectangle', [40, 40], [240, 120])
  await expect.poll(async () => (await designPixel(page, size, 50, 50))[2]).toBeGreaterThan(200)
  const blue = (await designPixel(page, size, 50, 50)).slice(0, 3) as [number, number, number]

  await doubleClick(page, size, 140, 80)
  await expect(typing(page)).toBeFocused()
  await page.keyboard.type('Read more')
  await page.keyboard.press('Escape')
  await expect(typing(page)).toHaveCount(0)
  // The words are white on the blue, in the middle of it.
  expect((await designPixel(page, size, 50, 50)).slice(0, 3)).toEqual(blue)
  const left = await inkIn(page, size, 45, 45, 25, 70)
  expect(left).toBe(await inkIn(page, size, 210, 45, 25, 70))

  // They move together with the shape, and come along in one undo.
  await drag(page, size, [[50, 50], [100, 180]])
  await expect.poll(async () => (await designPixel(page, size, 45, 45)).slice(0, 3)).toEqual(WHITE)
  expectColor(await designPixel(page, size, 100, 180), blue)

  // Another double-click goes on with the same words.
  await doubleClick(page, size, 100, 240)
  await expect(typing(page)).toHaveText('Read more')
  await page.keyboard.type(' here')
  await page.keyboard.press('Escape')
  await doubleClick(page, size, 100, 240)
  await expect(typing(page)).toHaveText('Read more here')
  await page.keyboard.press('Escape')

  for (let i = 0; i < 3; i++) await page.keyboard.press('Control+z')
  await doubleClick(page, size, 50, 50)
  await expect(typing(page)).toHaveText('')
  // Nothing typed leaves the shape as it was.
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: /^Layer: / })).toHaveCount(1)
})

test('Hebrew words go inside a circle from the bar under it', async ({ page }) => {
  const size = await newDesign(page, 400, 300)
  await shape(page, size, 'Oval', [100, 50], [300, 250])
  await page.getByRole('group', { name: 'Quick choices for what is picked' }).getByRole('button', { name: 'Write inside' }).click()
  await page.keyboard.type('ברוכים הבאים לחנות שלנו')
  const box = (await typing(page).boundingBox())!
  const middle = await screenPoint(page, size, 200, 150)
  // Growing onto more lines keeps the words in the middle of the circle.
  expect(Math.abs(box.y + box.height / 2 - middle.y)).toBeLessThan(3)
  expect(Math.abs(box.x + box.width / 2 - middle.x)).toBeLessThan(3)
  await page.keyboard.press('Escape')

  // It opens the same way after a reload.
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: /My design 1/ }).first().click()
  // The design has to be on the screen before it can be clicked.
  await expect.poll(async () => (await designPixel(page, size, 200, 70))[2]).toBeGreaterThan(200)
  await page.keyboard.press('v')
  await doubleClick(page, size, 200, 90)
  await expect(typing(page)).toHaveText('ברוכים הבאים לחנות שלנו')
})
