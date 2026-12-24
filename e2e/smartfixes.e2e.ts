import type { Page } from '@playwright/test'
import { clickAt, designPixel, expectColor, newDesign, photoTool, WHITE, type Size, fromMenu } from './helpers.ts'
import { expect, test } from './setup.ts'

// Select the sky, Clear haze and Clean up a scan: plain math on the user's own pixels, no download.
// Test pictures are drawn in code: plain shapes and colors, never real photos.
type Drawing = 'landscape' | 'page' | 'hazy'

async function drawn(page: Page, kind: Drawing): Promise<Buffer> {
  const base64 = await page.evaluate(async (kind) => {
    const width = 400
    const height = 300
    const canvas = new OffscreenCanvas(width, height)
    const g = canvas.getContext('2d')!
    if (kind === 'page') {
      // Yellowish paper in a shadow that gets darker to the left, with lines of dark writing.
      const shade = g.createLinearGradient(0, 0, width, 0)
      shade.addColorStop(0, 'rgb(120, 112, 95)')
      shade.addColorStop(1, 'rgb(235, 225, 195)')
      g.fillStyle = shade
      g.fillRect(0, 0, width, height)
      g.fillStyle = 'rgba(20, 20, 30, 0.85)'
      for (let y = 40; y < 260; y += 30) for (let x = 30; x < 370; x += 22) g.fillRect(x, y, 16, 3)
    } else {
      // A blue sky, lighter near the hills, over rough green hills.
      const sky = g.createLinearGradient(0, 0, 0, 160)
      sky.addColorStop(0, 'rgb(60, 120, 220)')
      sky.addColorStop(1, 'rgb(150, 190, 235)')
      g.fillStyle = sky
      g.fillRect(0, 0, width, height)
      g.fillStyle = 'rgb(40, 110, 50)'
      g.beginPath()
      g.moveTo(0, 170)
      for (let x = 0; x <= width; x += 10) g.lineTo(x, 160 + Math.sin(x / 30) * 15)
      g.lineTo(width, height)
      g.lineTo(0, height)
      g.fill()
      let seed = 7
      const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 8) / 0xffffff
      for (let i = 0; i < 3000; i++) {
        g.fillStyle = `rgb(${20 + random() * 40}, ${80 + random() * 70}, ${30 + random() * 30})`
        g.fillRect(random() * width, 185 + random() * 115, 3, 3)
      }
      if (kind === 'hazy') {
        // A milky veil over everything.
        g.fillStyle = 'rgba(225, 228, 232, 0.55)'
        g.fillRect(0, 0, width, height)
      }
    }
    const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer())
    let text = ''
    for (const byte of bytes) text += String.fromCharCode(byte)
    return btoa(text)
  }, kind)
  return Buffer.from(base64, 'base64')
}

// Adds a photo; a 400 × 300 one is placed at 80% size, from (40, 30) to (360, 270).
async function addPhoto(page: Page, kind: Drawing) {
  const buffer = await drawn(page, kind)
  const chooser = page.waitForEvent('filechooser')
  await fromMenu(page, 'Add a photo…')
  await (await chooser).setFiles({ name: `${kind}.png`, mimeType: 'image/png', buffer })
  await expect(page.getByRole('button', { name: `Layer: ${kind}` })).toBeVisible()
}

const light = (rgb: number[]) => 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]

test('Select the sky selects just the sky, so deleting it leaves the hills', async ({ page }) => {
  const size = await newDesign(page)
  await addPhoto(page, 'landscape')
  await page.keyboard.press('v')
  await clickAt(page, size, 200, 150)
  await page.keyboard.press('m')
  const sky = page.getByRole('button', { name: 'Select the sky' })
  await sky.hover()
  await expect(page.getByRole('tooltip')).toContainText('Select Sky')
  await sky.click()
  await expect(page.getByText('The sky is selected.')).toBeVisible()
  await page.getByRole('button', { name: 'Delete selected area' }).click()
  // Sky gone (the white page shows), hills kept.
  await expect.poll(async () => light(await designPixel(page, size, 200, 50))).toBeGreaterThan(250)
  expectColor(await designPixel(page, size, 100, 40), WHITE)
  expect((await designPixel(page, size, 200, 250))[1]).toBeLessThan(200)
  expect((await designPixel(page, size, 200, 250))[0]).toBeLessThan(120)
})

test('Select the sky says so when there is no sky', async ({ page }) => {
  // A plain page is all one smooth color: that is not a sky.
  await newDesign(page)
  await page.keyboard.press('m')
  await page.getByRole('button', { name: 'Select the sky' }).click()
  await expect(page.getByText('No sky was found.')).toBeVisible()
})

test('Clear haze brings back the depth of a hazy photo and stays changeable', async ({ page }) => {
  const size = await newDesign(page)
  await addPhoto(page, 'hazy')
  await page.keyboard.press('v')
  await clickAt(page, size, 200, 150)
  const hillBefore = await designPixel(page, size, 200, 250)
  await page.keyboard.press('Control+k')
  const search = page.getByRole('combobox', { name: 'What do you want to do?' })
  await search.fill('dehaze')
  await expect(page.locator('#palette-results').getByRole('option').first()).toContainText('Clear haze')
  await search.press('Enter')
  const panel = page.getByRole('region', { name: 'Adjust' })
  const haze = panel.getByRole('slider', { name: 'Clear haze' })
  await expect(haze).toBeFocused()
  for (let i = 0; i < 8; i++) await haze.press('Shift+ArrowRight')
  await expect(haze).toHaveAttribute('aria-valuetext', '+80')
  // The hills get dark and green again.
  await expect.poll(async () => light(await designPixel(page, size, 200, 250))).toBeLessThan(light(hillBefore) - 40)
  await haze.hover()
  await expect(page.getByRole('tooltip')).toContainText('Dehaze')
  await page.keyboard.press('Enter')
  await expect.poll(async () => light(await designPixel(page, size, 200, 250))).toBeLessThan(light(hillBefore) - 40)
  await page.keyboard.press('Control+z')
  await expect.poll(async () => Math.abs(light(await designPixel(page, size, 200, 250)) - light(hillBefore))).toBeLessThan(4)
})

test('Clean up a scan makes the paper white and the writing dark, and keeps it with one undo step', async ({ page }) => {
  const size = await newDesign(page)
  await addPhoto(page, 'page')
  await page.keyboard.press('v')
  await clickAt(page, size, 200, 150)
  // Paper in the shadow on the left, between two lines of writing.
  const shadowBefore = await designPixel(page, size, 60, 80)
  expect(light(shadowBefore)).toBeLessThan(170)

  await photoTool(page, 'Clean up a scan')
  const panel = page.getByRole('region', { name: 'Clean up a scan' })
  await expect(panel).toContainText('Nothing changes until you press Apply')
  await expect.poll(async () => light(await designPixel(page, size, 60, 80))).toBeGreaterThan(240)
  await expect.poll(async () => light(await designPixel(page, size, 300, 80))).toBeGreaterThan(240)

  await panel.getByRole('radio', { name: 'Black and white' }).click()
  await expect(panel.getByRole('radio', { name: 'Black and white' })).toHaveAttribute('aria-checked', 'true')
  await panel.getByRole('button', { name: 'Apply' }).click()
  await expect(panel).toBeHidden()
  const paper = await designPixel(page, size, 60, 80)
  expect(light(paper)).toBeGreaterThan(240)
  expect(Math.abs(paper[0] - paper[2])).toBeLessThan(4)

  await page.keyboard.press('Control+z')
  await expect.poll(async () => light(await designPixel(page, size, 60, 80))).toBeLessThan(170)

  // Esc leaves the photo as it was.
  await photoTool(page, 'Clean up a scan')
  await expect(panel).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await expect.poll(async () => light(await designPixel(page, size, 60, 80))).toBeLessThan(170)
})

test('a scan being cleaned is still kept when another page is opened right away', async ({ page }) => {
  const size = await newDesign(page)
  const pages = page.getByRole('navigation', { name: 'Pages' })
  await pages.getByRole('button', { name: 'Add page' }).click()
  await addPhoto(page, 'page')
  await page.keyboard.press('v')
  await clickAt(page, size, 200, 150)
  await photoTool(page, 'Clean up a scan')
  await expect(page.getByRole('region', { name: 'Clean up a scan' })).toBeVisible()
  // Apply, and the other page in the same moment.
  const apply = await page.getByRole('region', { name: 'Clean up a scan' }).getByRole('button', { name: 'Apply' }).elementHandle()
  await pages.getByRole('button', { name: /^Page 1$/ }).evaluate((other, button) => {
    ;(button as HTMLElement).click()
    ;(other as HTMLElement).click()
  }, apply)
  await expect.poll(async () => light(await designPixel(page, size, 60, 80))).toBeGreaterThan(250)
  await page.waitForTimeout(500)
  await pages.getByRole('button', { name: /^Page 2$/ }).click()
  await expect(page.getByRole('button', { name: 'Layer: page' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Clean up a scan' })).toBeHidden()
  await expect.poll(async () => light(await designPixel(page, size, 300, 80))).toBeGreaterThan(240)
  expect(light(await designPixel(page, size, 60, 80))).toBeGreaterThan(240)
})
