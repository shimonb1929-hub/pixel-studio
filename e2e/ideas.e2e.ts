import type { Page } from '@playwright/test'
import { clickAt, designPixel, expectColor, expectDesignSize, fromMenu, newDesign } from './helpers.ts'
import { describeProblems, findFitProblems } from './fit.ts'
import { expect, test } from './setup.ts'

// Show me ideas: one photo, and what it could become. The test pictures are drawn in code from plain
// shapes: a hill, water and a sail boat, never real photos and never people.

type Kind = 'dark' | 'page' | 'plain'

async function drawn(page: Page, kind: Kind): Promise<Buffer> {
  const base64 = await page.evaluate(async (kind) => {
    const width = 400
    const height = 300
    const canvas = new OffscreenCanvas(width, height)
    const g = canvas.getContext('2d')!
    if (kind === 'page') {
      const shade = g.createLinearGradient(0, 0, width, 0)
      shade.addColorStop(0, 'rgb(150, 142, 125)')
      shade.addColorStop(1, 'rgb(235, 225, 195)')
      g.fillStyle = shade
      g.fillRect(0, 0, width, height)
      g.fillStyle = 'rgba(20, 20, 30, 0.85)'
      for (let y = 40; y < 260; y += 24) for (let x = 30; x < 370; x += 22) g.fillRect(x, y, 16, 4)
    } else {
      const rect = (color: string, x: number, y: number, w: number, h: number) => ((g.fillStyle = color), g.fillRect(x, y, w, h))
      rect('rgb(120, 170, 220)', 0, 0, width, 160)
      rect('rgb(40, 100, 130)', 0, 160, width, 140)
      rect('rgb(200, 60, 40)', 220, 190, 120, 40)
      g.fillStyle = 'rgb(245, 240, 225)'
      g.beginPath()
      g.moveTo(280, 60)
      g.lineTo(330, 185)
      g.lineTo(280, 185)
      g.fill()
      if (kind === 'dark') rect('rgba(0, 0, 0, 0.65)', 0, 0, width, height)
    }
    const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer())
    let text = ''
    for (const byte of bytes) text += String.fromCharCode(byte)
    return btoa(text)
  }, kind)
  return Buffer.from(base64, 'base64')
}

const ideas = (page: Page) => page.getByRole('dialog', { name: 'Show me ideas' })
const light = (rgb: number[]) => 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]

async function fromStart(page: Page, kind: Kind, button: string | RegExp = /Show me ideas/) {
  const buffer = await drawn(page, kind)
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('main').getByRole('button', { name: button }).click()
  await (await chooser).setFiles({ name: `${kind}.png`, mimeType: 'image/png', buffer })
}

test('from the start screen: a dark photo is offered its fix first, and one step undoes it', async ({ page }) => {
  await fromStart(page, 'dark')
  const dialog = ideas(page)
  const better = dialog.getByRole('region', { name: 'Make it better' })
  await expect(better.getByRole('button', { name: /^Fix / }).first()).toBeVisible()
  await expectDesignSize(page, 400, 300)
  const size = { width: 400, height: 300 }
  const before = light(await designPixel(page, size, 60, 60))

  // Looking changes nothing: tapping an idea only shows it large, and Before shows the photo again.
  await better.getByRole('button', { name: 'Fix light' }).click()
  await expect(dialog.getByRole('img', { name: 'Larger preview of Fix light' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Before' }).click()
  await expect(dialog.getByRole('img', { name: 'Your photo as it is now' })).toBeVisible()
  expect(light(await designPixel(page, size, 60, 60))).toBeCloseTo(before, 0)

  await dialog.getByRole('button', { name: 'Use this one' }).click()
  await expect(dialog).toHaveCount(0)
  await expect.poll(async () => light(await designPixel(page, size, 60, 60))).toBeGreaterThan(before + 25)
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect.poll(async () => light(await designPixel(page, size, 60, 60))).toBeLessThan(before + 3)
})

test('from the Photo panel: a look goes on the picked photo and stays changeable', async ({ page }) => {
  const size = await newDesign(page)
  const buffer = await drawn(page, 'plain')
  const chooser = page.waitForEvent('filechooser')
  await fromMenu(page, 'Add a photo…')
  await (await chooser).setFiles({ name: 'boat.png', mimeType: 'image/png', buffer })
  await expect(page.getByRole('button', { name: 'Layer: boat' })).toBeVisible()
  await page.keyboard.press('v')
  await clickAt(page, size, 200, 150)
  await page.getByRole('region', { name: 'Photo', exact: true }).getByRole('button', { name: 'Show me ideas' }).click()
  const looks = ideas(page).getByRole('region', { name: 'Give it a look' })
  await expect(looks.getByRole('button', { name: /./ }).first()).toBeVisible()
  if (!(await looks.getByRole('button', { name: 'Black & white' }).isVisible())) await looks.getByRole('button', { name: 'More ideas' }).click()
  await looks.getByRole('button', { name: 'Black & white' }).click()
  await ideas(page).getByRole('button', { name: 'Use this one' }).click()
  // The red boat is gray now; its place and the page around it are as they were.
  await expect.poll(async () => {
    const [r, g, b] = await designPixel(page, size, 240, 198)
    return Math.max(r, g, b) - Math.min(r, g, b)
  }).toBeLessThan(4)
  expectColor(await designPixel(page, size, 10, 10), [255, 255, 255])
  // Adjust shows the look, ready to be changed.
  await page.getByRole('button', { name: 'Adjust tool' }).click()
  await expect(page.getByRole('radio', { name: 'Black & white' })).toHaveAttribute('aria-checked', 'true')
})

test('a photo of a page is offered a clean scan', async ({ page }) => {
  await fromStart(page, 'page')
  const dialog = ideas(page)
  await expect(dialog.getByRole('img', { name: 'Larger preview of Clean up a scan' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Use this one' }).click()
  // The shadowed paper turns white.
  await expect.poll(async () => light(await designPixel(page, { width: 400, height: 300 }, 15, 15))).toBeGreaterThan(245)
})

for (const [screen, width, height] of [['phone', 390, 844], ['small phone on its side', 667, 375], ['tablet', 820, 1180], ['laptop', 1280, 720]] as const) {
  for (const lang of ['en', 'yi'] as const) {
    test(`the ideas fit on a ${screen} in ${lang}`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await page.evaluate((l) => localStorage.setItem('pixel-studio-language', l), lang)
      await page.reload()
      await fromStart(page, 'dark', lang === 'en' ? /Show me ideas/ : /ווייז מיר אידעעס/)
      const dialog = page.getByRole('dialog')
      await expect(dialog.getByRole('region').nth(1)).toBeVisible()
      expect(describeProblems(await findFitProblems(page))).toEqual([])
    })
  }
}
