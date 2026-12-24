import { readFileSync } from 'node:fs'
import jsQR from 'jsqr'
import type { Page } from '@playwright/test'
import { newDesign, screenPoint } from './helpers.ts'
import { expect, test } from './setup.ts'

// Charts made from typed numbers, QR codes a phone can read, barcodes, and signs that aren't on
// the keyboard.

test.use({ permissions: ['clipboard-read', 'clipboard-write'] })

async function pageAsPicture(page: Page) {
  await page.keyboard.press('Control+s')
  const dialog = page.getByRole('dialog', { name: 'Download your design' })
  await dialog.getByRole('radio', { name: 'Twice' }).click()
  const [file] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download' }).click()])
  const png = readFileSync((await file.path())!).toString('base64')
  const { width, height, data } = await page.evaluate(async (png) => {
    const picture = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))]))
    const canvas = document.createElement('canvas')
    canvas.width = picture.width
    canvas.height = picture.height
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(picture, 0, 0)
    let binary = ''
    for (const byte of ctx.getImageData(0, 0, picture.width, picture.height).data) binary += String.fromCharCode(byte)
    return { width: picture.width, height: picture.height, data: btoa(binary) }
  }, png)
  return { width, height, data: new Uint8ClampedArray(Buffer.from(data, 'base64')) }
}

// How many pixels are about this color.
const count = ({ data }: { data: Uint8ClampedArray }, [r, g, b]: number[]) => {
  let n = 0
  for (let i = 0; i < data.length; i += 4) if (Math.abs(data[i] - r) + Math.abs(data[i + 1] - g) + Math.abs(data[i + 2] - b) < 12) n++
  return n
}

test('a chart grows with its numbers, takes pasted rows, and can be changed later', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('t')
  await page.getByRole('button', { name: 'Chart', exact: true }).click()
  const add = page.getByRole('dialog', { name: 'Add a chart' })
  await add.getByLabel('Name 1', { exact: true }).fill('Bread')
  await add.getByLabel('Number 1', { exact: true }).fill('$10')
  // Enter goes to the next line, and makes one after the last.
  await add.getByLabel('Number 3', { exact: true }).press('Enter')
  await expect(add.getByLabel('Number 4', { exact: true })).toBeFocused()
  await add.getByLabel('Take away line 4').click()
  await add.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(add).toBeHidden()

  // One thing, picked as one, with the button to change it.
  await page.getByRole('button', { name: 'Change the chart' }).click()
  const change = page.getByRole('dialog', { name: 'Change the chart' })
  await expect(change.getByLabel('Name 1', { exact: true })).toHaveValue('Bread')
  await page.evaluate(() => navigator.clipboard.writeText('Name\tThis year\tLast year\nחלה\t40\t20\nקוגל\t30\t35'))
  await change.getByLabel('Name 1', { exact: true }).focus()
  await page.keyboard.press('Control+v')
  await expect(change.getByLabel('Name of column 2')).toHaveValue('Last year')
  await expect(change.getByLabel('Number 2, column 2')).toHaveValue('35')
  await expect(change.getByLabel('Name 3', { exact: true })).toHaveCount(0)
  await change.getByRole('radio', { name: 'Slices' }).click()
  await expect(change).toContainText('Slices show only the first column')
  await change.getByRole('radio', { name: 'Lying bars' }).click()
  await change.getByRole('button', { name: 'Change', exact: true }).click()
  await expect(change).toBeHidden()

  // Undo brings back the first chart.
  await page.keyboard.press('Control+z')
  const bar = await screenPoint(page, size, 200, 150)
  await page.mouse.click(bar.x, bar.y)
  await page.getByRole('button', { name: 'Change the chart' }).click()
  await expect(change.getByLabel('Name 1', { exact: true })).toHaveValue('Bread')
})

test('a chart given another name can still be changed', async ({ page }) => {
  await newDesign(page)
  await page.keyboard.press('t')
  await page.getByRole('button', { name: 'Chart', exact: true }).click()
  const add = page.getByRole('dialog', { name: 'Add a chart' })
  await add.getByLabel('Name 1', { exact: true }).fill('Bread')
  await add.getByRole('button', { name: 'Add', exact: true }).click()
  await page.getByRole('button', { name: /^Kept together: / }).dblclick()
  await page.keyboard.type('Sales')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Kept together: Sales' })).toBeVisible()
  await page.getByRole('button', { name: 'Change the chart' }).click()
  await expect(page.getByRole('dialog', { name: 'Change the chart' }).getByLabel('Name 1', { exact: true })).toHaveValue('Bread')
})

test('a bar given its own color keeps it when the numbers change', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('t')
  await page.getByRole('button', { name: 'Chart', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click()
  const before = await pageAsPicture(page)
  // The middle bar is the tallest, and stands in the middle of the page.
  const bar = await screenPoint(page, size, 200, 150)
  await page.mouse.dblclick(bar.x, bar.y)
  await page.getByLabel('Color code').fill('#ff00ff')
  await page.getByLabel('Color code').press('Enter')
  const colored = await pageAsPicture(page)
  expect(count(before, [255, 0, 255])).toBe(0)
  expect(count(colored, [255, 0, 255])).toBeGreaterThan(2000)

  // Picking one bar still opens the whole chart from the right-click menu.
  await page.mouse.click(bar.x, bar.y, { button: 'right' })
  await page.getByRole('menuitem', { name: 'Change the chart…' }).click()
  const change = page.getByRole('dialog', { name: 'Change the chart' })
  await change.getByLabel('Number 2', { exact: true }).fill('25')
  await change.getByRole('button', { name: 'Change', exact: true }).click()
  const changed = await pageAsPicture(page)
  const [tall, short] = [count(colored, [255, 0, 255]), count(changed, [255, 0, 255])]
  expect(short).toBeGreaterThan(tall * 0.5)
  expect(short).toBeLessThan(tall * 0.95)
})

test('a QR code opens the typed link when a phone reads it, and can get another link', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('t')
  await page.getByRole('button', { name: 'QR code', exact: true }).click()
  const add = page.getByRole('dialog', { name: 'Add a QR code' })
  await add.getByLabel('Link or words').fill('example.com/menu')
  await expect(add).toContainText('A phone will open https://example.com/menu.')
  await expect(add.getByRole('img', { name: 'How the code will look' })).toBeVisible()
  await add.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(add).toBeHidden()
  const first = await pageAsPicture(page)
  expect(jsQR(first.data, first.width, first.height)?.data).toBe('https://example.com/menu')

  const middle = await screenPoint(page, size, 200, 150)
  await page.mouse.click(middle.x, middle.y, { button: 'right' })
  await page.getByRole('menuitem', { name: 'Change the code…' }).click()
  const change = page.getByRole('dialog', { name: 'Change the code' })
  await expect(change.getByLabel('Link or words')).toHaveValue('example.com/menu')
  await change.getByLabel('Link or words').fill('מזל טוב')
  await expect(change).toContainText('A phone will show these words.')
  await change.getByRole('button', { name: 'Change', exact: true }).click()
  await expect(change).toBeHidden()
  const second = await pageAsPicture(page)
  const read = jsQR(second.data, second.width, second.height)
  expect(Buffer.from(read!.binaryData).toString('utf8')).toBe('מזל טוב')
})

test('a barcode takes a product number and says when it can’t hold the words', async ({ page }) => {
  await newDesign(page)
  await page.keyboard.press('t')
  await page.getByRole('button', { name: 'QR code', exact: true }).click()
  await page.getByRole('radio', { name: 'Barcode' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add a barcode' })
  await dialog.getByLabel('Number or letters').fill('שלום')
  await expect(dialog).toContainText('use a QR code')
  await dialog.getByLabel('Number or letters').fill('729000000001')
  await expect(dialog).toContainText('A product number of 12 or 13 digits')
  await dialog.getByLabel('Number or letters').press('Enter')
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: 'Change the code' })).toBeVisible()
})

test('signs go in where the cursor is, or into new text', async ({ page }) => {
  await newDesign(page)
  await page.keyboard.press('t')
  await page.getByRole('button', { name: 'Letters and signs' }).click()
  await page.getByRole('radio', { name: 'Money' }).click()
  // Nothing is being typed yet, so it starts new text.
  await page.getByRole('button', { name: 'Put in ₪' }).click()
  const typing = page.getByRole('textbox', { name: 'Type your text' })
  await expect(typing).toHaveText('₪')
  await page.keyboard.type('50 ')
  await page.getByRole('radio', { name: 'Everyday' }).click()
  await page.getByRole('button', { name: 'Put in ©' }).click()
  await page.keyboard.type(' ב')
  await page.getByRole('radio', { name: 'Vowel points' }).click()
  await page.getByRole('button', { name: /Put in .*◌ָ/ }).click()
  await expect(typing).toHaveText('₪50 © בָ')
  // Saving in the middle of typing keeps the words and opens the app's own window.
  await page.keyboard.press('Control+s')
  await expect(page.getByRole('dialog', { name: 'Download your design' })).toBeVisible()
  await page.keyboard.press('Escape')

  // Text that is only picked gets it at its end.
  await page.keyboard.press('t')
  await page.getByRole('radiogroup', { name: 'Kind of sign' }).getByRole('radio', { name: 'Numbers' }).click()
  await page.getByRole('button', { name: 'Put in ½' }).click()
  await expect(typing).toHaveText('₪50 © בָ½')
})
