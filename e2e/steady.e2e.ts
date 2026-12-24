import type { Page } from '@playwright/test'
import { clickAt, designPixel, drag, expectColor, newDesign, screenPoint, type Size } from './helpers.ts'
import { expect, test } from './setup.ts'

// Small things that keep the app steady: Esc lets go of what is dragged, locked things stay, and
// nothing goes out of sight by itself.

const BLUE: [number, number, number] = [59, 91, 253]
const layerList = (page: Page) => page.getByRole('list', { name: 'Layer list' })
const layerButtons = (page: Page) => layerList(page).getByRole('button', { name: /^Layer: / })
const notice = (page: Page, words: string) => page.getByRole('status').filter({ hasText: words })

async function rectangle(page: Page, size: Size, from: [number, number], to: [number, number]) {
  await page.keyboard.press('u')
  await page.getByRole('radio', { name: 'Rectangle' }).click()
  await drag(page, size, [from, to])
}

async function search(page: Page, words: string) {
  await page.keyboard.press('Control+k')
  await page.getByRole('combobox', { name: 'What do you want to do?' }).fill(words)
}

test.use({ viewport: { width: 1400, height: 1300 } })

test('Esc in the middle of dragging a layer, a page or a guide line puts it back', async ({ page }) => {
  const size = await newDesign(page)
  await rectangle(page, size, [40, 40], [80, 80])
  await rectangle(page, size, [120, 60], [160, 100])
  const names = await layerButtons(page).allTextContents()
  const row = (await layerButtons(page).last().boundingBox())!
  await page.mouse.move(row.x + 30, row.y + row.height / 2)
  await page.mouse.down()
  await page.mouse.move(row.x + 30, row.y - 60, { steps: 6 })
  await page.keyboard.press('Escape')
  await page.mouse.up()
  expect(await layerButtons(page).allTextContents()).toEqual(names)
  // What was picked still is.
  await expect(layerButtons(page).first()).toHaveAttribute('aria-pressed', 'true')

  await search(page, 'show rulers')
  await page.keyboard.press('Enter')
  const ruler = (await page.locator('[data-ruler-pull="y"]').boundingBox())!
  const at = await screenPoint(page, size, 200, 110)
  await page.mouse.move(at.x, ruler.y + 8)
  await page.mouse.down()
  await page.mouse.move(at.x, at.y, { steps: 5 })
  await expect(page.locator('[data-guide-label]')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(page.locator('[data-guide-label]')).toHaveCount(0)
  await expect(page.locator('[data-guide="y"]')).toHaveCount(0)

  // Pages: the first (with the shapes) stays first, and the page being worked on stays.
  await page.getByRole('navigation', { name: 'Pages' }).getByRole('button', { name: 'Add page' }).click()
  const pages = page.getByRole('navigation', { name: 'Pages' })
  const first = (await pages.getByRole('button', { name: 'Page 1', exact: true }).boundingBox())!
  const second = (await pages.getByRole('button', { name: 'Page 2', exact: true }).boundingBox())!
  await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2)
  await page.mouse.down()
  await page.mouse.move(second.x + second.width - 2, second.y + second.height / 2, { steps: 6 })
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(pages.getByRole('button', { name: 'Page 2', exact: true })).toHaveAttribute('aria-current', /.+/)
  await expect(layerButtons(page)).toHaveCount(0)
  // The next click works as always.
  await pages.getByRole('button', { name: 'Page 1', exact: true }).click()
  await expect(layerButtons(page)).toHaveCount(2)
})

test('a locked thing stays where it is, and the others line up with it', async ({ page }) => {
  const size = await newDesign(page)
  await rectangle(page, size, [40, 40], [80, 80])
  await page.getByRole('button', { name: 'Lock Rectangle 1' }).click()
  await rectangle(page, size, [200, 140], [240, 180])
  await layerButtons(page).last().click({ modifiers: ['Control'] })
  await search(page, 'Line up left edges')
  await page.keyboard.press('Enter')
  expectColor(await designPixel(page, size, 45, 60), BLUE)
  expectColor(await designPixel(page, size, 45, 160), BLUE)
  expectColor(await designPixel(page, size, 220, 160), [255, 255, 255])
})

test('Center brings a small thing in front of what would hide it', async ({ page }) => {
  const size = await newDesign(page)
  await rectangle(page, size, [10, 10], [50, 50])
  await rectangle(page, size, [100, 60], [300, 240])
  await clickAt(page, size, 30, 30)
  await search(page, 'center on design')
  await page.keyboard.press('Enter')
  await expect(notice(page, 'came to the front')).toBeVisible()
  await expect(layerButtons(page).first()).toHaveText(/Rectangle 1/)
  // One step takes both back.
  await page.keyboard.press('Control+z')
  await expect(layerButtons(page).first()).toHaveText(/Rectangle 2/)
})

test('a shape in the color of the one under it says so and shows its edge while picked', async ({ page }) => {
  const size = await newDesign(page)
  await rectangle(page, size, [50, 50], [350, 250])
  await expect(notice(page, 'same color')).toHaveCount(0)
  await page.keyboard.press('u')
  await page.getByRole('radio', { name: 'Oval' }).click()
  await drag(page, size, [[150, 100], [250, 200]])
  await expect(notice(page, 'same color')).toBeVisible()
  // The edge of the circle, between its handles, is drawn over the design.
  const at = await screenPoint(page, size, 200 + 50 * Math.SQRT1_2, 150 + 50 * Math.SQRT1_2)
  const drawn = () =>
    page.evaluate(([x, y]) => {
      const canvas = document.querySelectorAll('main canvas')[1] as HTMLCanvasElement
      const box = canvas.getBoundingClientRect()
      const data = canvas.getContext('2d')!.getImageData(Math.round((x - box.left - 4) * devicePixelRatio), Math.round((y - box.top - 4) * devicePixelRatio), 8 * devicePixelRatio, 8 * devicePixelRatio).data
      return data.some((v, i) => i % 4 === 3 && v > 100)
    }, [at.x, at.y])
  await expect.poll(drawn).toBe(true)
  // Another color, and it's gone.
  const code = page.getByRole('textbox', { name: 'Color code' }).first()
  await code.fill('FF0000')
  await code.press('Enter')
  await expect.poll(drawn).toBe(false)
})

test('searching for the language finds it, from any language', async ({ page }) => {
  await newDesign(page)
  await search(page, 'change language')
  await page.getByRole('option', { name: /עברית/ }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'he')
  await page.keyboard.press('Control+k')
  await page.getByRole('combobox', { name: 'מה אתה רוצה לעשות?' }).fill('language english')
  await page.keyboard.press('Enter')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
})

test.describe('on a phone on its side', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true })

  test('the design gets most of the height', async ({ page }) => {
    await page.getByRole('button', { name: /Custom size/ }).click()
    const dialog = page.getByRole('dialog', { name: 'New design' })
    await dialog.getByLabel('Width in pixels').fill('800')
    await dialog.getByLabel('Height in pixels').fill('1000')
    await dialog.getByRole('button', { name: 'Create design' }).click()
    // At least 60% of the screen's height.
    const zoom = page.getByRole('button', { name: 'Zoom level' })
    await expect.poll(async () => parseFloat((await zoom.textContent())!)).toBeGreaterThanOrEqual(23)
  })
})
