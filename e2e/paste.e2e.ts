import type { Page } from '@playwright/test'
import { clickAt, designPixel, drag, expectColor, expectDesignSize, newDesign } from './helpers.ts'
import { expect, test } from './setup.ts'

test.use({ permissions: ['clipboard-read', 'clipboard-write'] })

// Puts a picture on the computer's clipboard, as if it had been copied in another program.
async function copyPictureFromElsewhere(page: import('@playwright/test').Page, width: number, height: number, color: string) {
  await page.evaluate(
    async ([w, h, c]) => {
      const canvas = new OffscreenCanvas(w as number, h as number)
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = c as string
      ctx.fillRect(0, 0, w as number, h as number)
      const blob = await canvas.convertToBlob({ type: 'image/png' })
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
    },
    [width, height, color] as const,
  )
}

test('Ctrl+V pastes a picture copied in another program, in the middle of the design', async ({ page }) => {
  const size = await newDesign(page)
  await copyPictureFromElsewhere(page, 60, 40, '#0000ff')
  await page.keyboard.press('Control+v')
  await expect(page.getByRole('button', { name: 'Layer: Pasted' })).toBeVisible()
  expectColor(await designPixel(page, size, 200, 150), [0, 0, 255])
  expectColor(await designPixel(page, size, 165, 150), [255, 255, 255])
})

test('Ctrl+V with no design open makes a new design from the picture', async ({ page }) => {
  await copyPictureFromElsewhere(page, 320, 200, '#ff8800')
  await page.keyboard.press('Control+v')
  await expect(page.getByText('320 × 200 px')).toBeVisible()
  await expect(page.locator('header')).toContainText('Pasted picture')
})

test('Ctrl+C then Ctrl+V puts the copy back exactly where it came from', async ({ page }) => {
  const size = await newDesign(page)
  await page.getByRole('button', { name: 'Red', exact: true }).click()
  await page.keyboard.press('m')
  await drag(page, size, [
    [40, 40],
    [100, 100],
  ])
  await page.keyboard.press('Alt+Backspace')
  await page.keyboard.press('Control+c')
  await page.keyboard.press('Control+v')
  await expect(page.getByRole('button', { name: 'Layer: Pasted' })).toBeVisible()
  // Hide the original, so only the pasted copy can be showing.
  await page.getByRole('button', { name: 'Hide Drawing 1' }).click()
  expectColor(await designPixel(page, size, 70, 70), [239, 68, 68])
  expectColor(await designPixel(page, size, 200, 150), [255, 255, 255])
})

const layerNames = (page: Page) => page.getByRole('list', { name: 'Layer list' }).getByRole('button', { name: /^Layer: / }).allTextContents()

async function copyWordsFromElsewhere(page: Page, text: string, html?: string) {
  await page.evaluate(
    async ([words, web]) => {
      const parts: Record<string, Blob> = { 'text/plain': new Blob([words!], { type: 'text/plain' }) }
      if (web) parts['text/html'] = new Blob([web], { type: 'text/html' })
      await navigator.clipboard.write([new ClipboardItem(parts)])
    },
    [text, html] as const,
  )
}

test('copied shapes and words stay shapes and words, on another page too', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('u')
  await page.getByRole('radio', { name: 'Rectangle' }).click()
  await drag(page, size, [
    [20, 20],
    [80, 80],
  ])
  await page.keyboard.press('t')
  await clickAt(page, size, 200, 200)
  await page.keyboard.type('Hello')
  await page.keyboard.press('Escape')
  await page.keyboard.press('v')
  await page.keyboard.press('Control+a')
  await page.keyboard.press('Control+c')
  await expect(page.getByRole('status').filter({ hasText: 'Copied' })).toBeVisible()
  await page.keyboard.press('Control+v')
  await expect.poll(() => layerNames(page)).toEqual(['Hello', 'Rectangle 1', 'Hello', 'Rectangle 1'])
  // The words really are words: other programs get them as text.
  // (Putting them there takes a moment longer than pasting here does.)
  await expect.poll(() => page.evaluate(() => navigator.clipboard.read().then((items) => items[0].types.includes('image/png')))).toBe(true)

  // On a new page, they go to the very spot they were copied from.
  await page.getByRole('button', { name: 'Add page', exact: true }).first().click()
  await expect.poll(() => layerNames(page)).toEqual([])
  await page.keyboard.press('Control+v')
  await expect.poll(() => layerNames(page)).toEqual(['Hello', 'Rectangle 1'])
  expectColor(await designPixel(page, size, 25, 25), [59, 91, 253])
  await page.getByRole('button', { name: 'Layer: Hello' }).dblclick({ trial: true })
  // One undo takes both away again.
  await page.keyboard.press('Control+z')
  await expect.poll(() => layerNames(page)).toEqual([])
})

test('several picked things can be cut at once', async ({ page }) => {
  const size = await newDesign(page)
  for (const x of [20, 120]) {
    await page.keyboard.press('u')
    await page.getByRole('radio', { name: 'Rectangle' }).click()
    await drag(page, size, [
      [x, 20],
      [x + 50, 70],
    ])
  }
  await page.keyboard.press('v')
  await page.keyboard.press('Control+a')
  await page.keyboard.press('Control+x')
  await expect.poll(() => layerNames(page)).toEqual([])
  await page.keyboard.press('Control+v')
  await expect.poll(() => layerNames(page)).toHaveLength(2)
  expectColor(await designPixel(page, size, 40, 40), [59, 91, 253])
})

test('words copied in another program become words, Hebrew ones too', async ({ page }) => {
  await newDesign(page)
  await copyWordsFromElsewhere(page, 'שלום וברכה')
  await page.keyboard.press('Control+v')
  await expect(page.getByRole('button', { name: /^Layer: .?שלום וברכה/ })).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: 'Pasted as words' })).toBeVisible()
  await copyWordsFromElsewhere(page, `${'A long letter that goes on and on. '.repeat(20)}\n\nThe end.`)
  await page.keyboard.press('Control+v')
  await expect(page.getByRole('button', { name: /^Layer: A long letter/ })).toBeVisible()
})

test('rows copied in a spreadsheet become a table', async ({ page }) => {
  await newDesign(page)
  await copyWordsFromElsewhere(page, 'Dish\tPrice\nSoup\t$5\nFish\t$12', '<table><tr><td>Dish</td></tr></table>')
  // The Paste button works too, not only the keys.
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('menuitem', { name: 'Paste' }).click()
  await expect(page.getByRole('button', { name: 'Layer: Table' })).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: 'Pasted as a table' })).toBeVisible()
})

// A plain picture file of one color.
async function pictureFile(page: Page, name: string, width: number, height: number, color: string) {
  const data = await page.evaluate(
    ([w, h, c]) => {
      const canvas = document.createElement('canvas')
      canvas.width = w as number
      canvas.height = h as number
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = c as string
      ctx.fillRect(0, 0, w as number, h as number)
      return canvas.toDataURL('image/png').split(',')[1]
    },
    [width, height, color] as const,
  )
  return { name, mimeType: 'image/png', buffer: Buffer.from(data, 'base64') }
}

test('several photos added at once go side by side, as one step', async ({ page }) => {
  await newDesign(page)
  const files = [await pictureFile(page, 'one.png', 300, 200, '#ff0000'), await pictureFile(page, 'two.png', 300, 200, '#00ff00'), await pictureFile(page, 'three.png', 300, 200, '#0000ff')]
  const chooser = page.waitForEvent('filechooser')
  // Listening has really started once the page answers this.
  await page.evaluate(() => true)
  await page.keyboard.press('Control+Shift+o')
  await (await chooser).setFiles(files)
  await expect.poll(() => layerNames(page)).toEqual(['three', 'two', 'one'])
  await expect(page.getByRole('status').filter({ hasText: '3 photos added' })).toBeVisible()
  await page.keyboard.press('Control+z')
  await expect.poll(() => layerNames(page)).toEqual([])
})

test('several pictures opened together become one design with a page for each', async ({ page }) => {
  const files = [await pictureFile(page, 'one.png', 300, 200, '#ff0000'), await pictureFile(page, 'two.png', 200, 300, '#00ff00')]
  const chooser = page.waitForEvent('filechooser')
  // Listening has really started once the page answers this.
  await page.evaluate(() => true)
  await page.getByRole('button', { name: 'Open a picture…' }).click()
  await (await chooser).setFiles(files)
  await expect(page.getByRole('button', { name: /^Page 2/ }).first()).toBeVisible()
  await expectDesignSize(page, 300, 200)
})
