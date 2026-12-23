import type { Page } from '@playwright/test'
import { designPixel, drag, expectColor, expectDesignSize, newDesign, screenPoint, WHITE, type Size } from './helpers.ts'
import { expect, test } from './setup.ts'

const BLUE: [number, number, number] = [59, 91, 253]
const undo = (page: Page) => page.getByRole('button', { name: 'Undo', exact: true })

async function dragHalfway(page: Page, size: Size, from: [number, number], to: [number, number]) {
  const [a, b] = [await screenPoint(page, size, ...from), await screenPoint(page, size, ...to)]
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move(b.x, b.y, { steps: 8 })
}

test('Escape in the middle of a drag puts everything back', async ({ page }) => {
  const size = await newDesign(page)
  // A brush stroke that is given up leaves no paint and nothing to undo.
  await dragHalfway(page, size, [50, 50], [200, 50])
  await page.keyboard.press('Escape')
  await page.mouse.up()
  expectColor(await designPixel(page, size, 120, 50), WHITE)
  await expect(undo(page)).toHaveAttribute('aria-disabled', 'true')

  await page.keyboard.press('u')
  await drag(page, size, [
    [100, 100],
    [160, 160],
  ])
  // A thing on its way somewhere else goes back; undo in the middle of the drag does the same.
  for (const keys of ['Escape', 'Control+z']) {
    await dragHalfway(page, size, [130, 130], [300, 200])
    await page.keyboard.press(keys)
    await page.mouse.up()
    expectColor(await designPixel(page, size, 130, 130), BLUE)
    expectColor(await designPixel(page, size, 300, 200), WHITE)
  }
  // It's still picked, and the next undo takes away the shape itself.
  await page.keyboard.press('Control+z')
  expectColor(await designPixel(page, size, 130, 130), WHITE)
})

test('Escape closes an open menu and keeps the selected part', async ({ page }) => {
  const size = await newDesign(page)
  await page.getByRole('button', { name: 'Add page' }).click()
  await page.keyboard.press('m')
  await drag(page, size, [
    [50, 50],
    [200, 200],
  ])
  const selected = page.getByRole('group', { name: 'Part selected' })
  await expect(selected).toBeVisible()
  for (const name of ['Menu', /^Language/, 'Page options', 'Your panels']) {
    const button = page.getByRole('button', { name, exact: true })
    await button.click()
    await expect(button).toHaveAttribute('aria-expanded', 'true')
    await page.keyboard.press('Escape')
    await expect(button).toHaveAttribute('aria-expanded', 'false')
    await expect(selected).toBeVisible()
  }
  await page.keyboard.press('Escape')
  await expect(selected).toHaveCount(0)
})

test('Enter presses the button reached with Tab, and finishes the crop after a click', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('c')
  const crop = () =>
    drag(page, size, [
      [400, 300],
      [300, 200],
    ])
  await crop()
  const bar = page.getByRole('toolbar')
  await expect(bar.getByRole('button', { name: 'Start over' })).toBeVisible()
  await page.keyboard.press('Tab')
  await bar.getByRole('button', { name: 'Start over' }).focus()
  await page.keyboard.press('Enter')
  await expectDesignSize(page, 400, 300)
  // Clicking a shape for the crop with the mouse doesn't make Enter press it again.
  await bar.getByRole('radio', { name: 'Square', exact: true }).click()
  await page.keyboard.press('Enter')
  await expectDesignSize(page, 300, 300)
})

for (const [language, word, more, italic] of [
  ['en', 'Hello', ' be', 'Italic'],
  ['he', 'שלום', ' לכם', 'נטוי'],
]) {
  test(`typing goes on after pressing a button in the Text panel (${language})`, async ({ page }) => {
    await page.evaluate((id) => localStorage.setItem('pixel-studio-language', id), language)
    await newDesignIn(page, language)
    const box = page.locator('[contenteditable]')
    await page.keyboard.insertText(word)
    await page.getByRole('button', { name: italic, exact: true }).click()
    // Real key presses: these letters are also the shortcuts of tools, and Space moves the view.
    await page.keyboard.type(more)
    await expect(box).toHaveText(word + more)
    await page.getByRole('button', { name: italic, exact: true }).click()
    await page.keyboard.press('Backspace')
    await expect(box).toHaveText((word + more).slice(0, -1))
    await page.getByRole('button', { name: italic, exact: true }).click()
    await page.keyboard.press('Control+a')
    await page.keyboard.type('X')
    await expect(box).toHaveText('X')
  })
}

// A new design with the cursor in new text, whatever the language.
async function newDesignIn(page: Page, language: string) {
  await page.reload()
  const words = { en: ['Custom size', 'Create design'], he: ['גודל מותאם', 'יצירת עיצוב'] }[language]!
  await page.getByRole('button', { name: new RegExp(words[0]) }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: words[1] }).click()
  await page.keyboard.press('t')
  await page.locator('main').click({ position: { x: 300, y: 300 } })
  await expect(page.locator('[contenteditable]')).toBeFocused()
}

test('typing past the edge moves the view, not the buttons over it', async ({ page }) => {
  const size = await newDesign(page)
  const zoomButtons = page.getByRole('button', { name: 'Zoom level' })
  const before = await zoomButtons.boundingBox()
  await page.keyboard.press('t')
  const at = await screenPoint(page, size, 330, 200)
  await page.mouse.click(at.x, at.y)
  await page.keyboard.type(Array.from({ length: 22 }, (_, i) => `word ${i}`).join(' '))
  // The last word is in sight, and so is everything else that was.
  await expect.poll(() => page.evaluate(() => {
    const main = document.querySelector('main')!.getBoundingClientRect()
    const caret = document.getSelection()!.getRangeAt(0).getBoundingClientRect()
    return caret.bottom <= main.bottom + 1
  })).toBe(true)
  await expect.poll(() => page.evaluate(() => document.querySelector('main')!.scrollTop)).toBe(0)
  expect(await zoomButtons.boundingBox()).toEqual(before)
})

test('the wheel moves and zooms the design over words being typed and over the buttons on it', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('t')
  const at = await screenPoint(page, size, 100, 100)
  await page.mouse.click(at.x, at.y)
  await page.keyboard.insertText('Hello there')
  // Whether the browser was left to scroll or zoom the whole program itself.
  // Also how far the wheel says it turned: on sharp screens the browser reports less than was asked.
  await page.evaluate(() =>
    window.addEventListener('wheel', (event) => {
      document.body.dataset.wheel = event.defaultPrevented ? 'ours' : 'browser'
      document.body.dataset.turned = String(event.deltaY)
    }),
  )
  const turned = () => page.evaluate(() => Number(document.body.dataset.turned))
  const words = page.locator('[contenteditable]')
  const zoom = page.getByRole('button', { name: 'Zoom level' })
  for (const thing of [words, zoom]) {
    const from = (await words.boundingBox())!
    await thing.hover()
    await page.mouse.wheel(0, 40)
    await expect.poll(turned).toBeGreaterThan(0)
    const moved = await turned()
    await expect.poll(async () => (await words.boundingBox())!.y).toBeCloseTo(from.y - moved, 0)
    const before = await zoom.textContent()
    await page.keyboard.down('Control')
    await page.mouse.wheel(0, -60)
    await page.keyboard.up('Control')
    await expect(zoom).not.toHaveText(before!)
    await expect(page.locator('body')).toHaveAttribute('data-wheel', 'ours')
  }
  await expect(words).toBeFocused()
})

test('Ctrl+S and zoom keys act on the design while typing, never on the browser page', async ({ page }) => {
  await newDesign(page)
  await page.keyboard.press('t')
  await page.locator('main').click({ position: { x: 300, y: 300 } })
  await page.keyboard.insertText('Hello')
  await page.evaluate(() => window.addEventListener('keydown', (event) => (document.body.dataset.key = `${event.code} ${event.defaultPrevented ? 'ours' : 'browser'}`)))
  const zoom = page.getByRole('button', { name: 'Zoom level' })
  const before = await zoom.textContent()
  await page.keyboard.press('Control+Minus')
  await expect(zoom).not.toHaveText(before!)
  await expect(page.locator('body')).toHaveAttribute('data-key', 'Minus ours')
  await expect(page.locator('[contenteditable]')).toBeFocused()
  await page.keyboard.press('Control+s')
  const window = page.getByRole('dialog', { name: /Download/ })
  await expect(window).toBeVisible()
  await expect(page.locator('body')).toHaveAttribute('data-key', 'KeyS ours')
  // In a window that is open it does nothing, instead of saving this program as a web page.
  await page.evaluate(() => (document.body.dataset.key = ''))
  await page.keyboard.press('Control+s')
  await expect(page.locator('body')).toHaveAttribute('data-key', 'KeyS ours')
  await expect(window).toBeVisible()
})

test('Space ticks a box reached with Tab', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('u')
  await drag(page, size, [
    [50, 50],
    [120, 120],
  ])
  await page.keyboard.press('Control+k')
  await page.keyboard.insertText('Make copies')
  await page.keyboard.press('Enter')
  const card = page.getByRole('region', { name: 'Make copies' })
  await card.getByRole('button', { name: 'Apply' }).focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Shift+Tab')
  const together = card.getByRole('checkbox', { name: 'Change together' })
  await expect(together).toBeFocused()
  await page.keyboard.press('Space')
  await expect(together).toBeChecked()
})
