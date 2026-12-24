import type { Page } from '@playwright/test'
import { designPixel, expectColor, expectDesignSize, fromMenu, newDesign, screenPoint } from './helpers.ts'
import { expect, test } from './setup.ts'

// Everyday jobs done the way a person does them, start to finish.

const RED: [number, number, number] = [239, 68, 68]
const typing = (page: Page) => page.locator('[role="textbox"][contenteditable]')

async function search(page: Page, words: string) {
  const box = page.getByRole('combobox', { name: 'What do you want to do?' })
  // The one before is all the way closed.
  await expect(page.locator('dialog')).toHaveCount(0)
  await page.keyboard.press('Control+k')
  await box.fill(words)
  return page.getByRole('listbox', { name: 'Results' }).getByRole('option')
}

test('double-clicking a calendar day writes under its date, and never over it', async ({ page }) => {
  const size = await newDesign(page, 800, 600)
  await page.keyboard.press('t')
  await page.getByRole('toolbar').getByRole('button', { name: 'Calendar' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add a calendar' })
  await dialog.getByLabel('Year', { exact: true }).fill('2026')
  await dialog.getByLabel('Month', { exact: true }).selectOption({ label: 'September' })
  await dialog.getByText('Hebrew dates too').click()
  await dialog.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(page.getByRole('toolbar')).toContainText('September 2026')

  // Far under the date of Tuesday, September 1.
  const day = await screenPoint(page, size, 294, 195)
  await page.mouse.dblclick(day.x, day.y)
  await expect(typing(page)).toContainText('1 · י״ט אלול')
  await page.keyboard.type('Trip')
  // Tab goes to the next day, and leaves its date there too.
  await page.keyboard.press('Tab')
  await expect(typing(page)).toContainText('2 · כ׳')
  await page.keyboard.type('Bake')
  await page.keyboard.press('Escape')

  await page.mouse.dblclick(day.x, day.y)
  await expect.poll(async () => (await typing(page).innerText()).trim().split(/\n+/)).toEqual(['1 · י״ט אלול', 'Trip'])
  await page.keyboard.press('Tab')
  await expect.poll(async () => (await typing(page).innerText()).trim().split(/\n+/)).toEqual(['2 · כ׳', 'Bake'])
  await page.keyboard.press('Escape')

  // Only looking at a day changes nothing.
  await page.keyboard.press('Control+z')
  await page.keyboard.press('Control+y')
  const later = await screenPoint(page, size, 294, 300)
  await page.mouse.dblclick(later.x, later.y)
  await expect(typing(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Redo' })).toHaveAttribute('aria-disabled', 'true')
})

test('double-clicking the empty room beside words picks no word to be typed over', async ({ page }) => {
  const size = await newDesign(page, 800, 600)
  await page.keyboard.press('t')
  await page.getByRole('toolbar').getByRole('button', { name: 'Table' }).click()
  await page.keyboard.type('Milk')
  await page.keyboard.press('Escape')
  await page.keyboard.press('t')
  // The first cell is 187 wide; its word sits at the left.
  const beside = await screenPoint(page, size, 270, 231)
  await page.mouse.dblclick(beside.x, beside.y)
  await expect(typing(page)).toBeVisible()
  await page.keyboard.type('X')
  await expect(typing(page)).toContainText('Milk')
})

test('text that runs off its page offers to go on over new pages, right beside it', async ({ page }) => {
  await newDesign(page, 400, 300)
  await page.keyboard.press('t')
  await page.getByRole('toolbar').getByRole('button', { name: 'Body text' }).click()
  await page.keyboard.insertText(Array.from({ length: 30 }, (_, i) => `Line ${i + 1} of the story`).join('\n'))
  await page.keyboard.press('Escape')
  await page.locator('[data-quickbar]').getByRole('button', { name: 'Go on over new pages' }).click()
  await expect(page.getByRole('button', { name: 'Page 2', exact: true })).toBeVisible()
  await expect(page.locator('[data-quickbar]').getByRole('button', { name: 'Go on over new pages' })).toHaveCount(0)
})

test('opening a panel near the bottom brings what is in it into view', async ({ page }) => {
  await newDesign(page)
  await page.keyboard.press('t')
  await page.getByRole('toolbar').getByRole('button', { name: 'Heading', exact: true }).click()
  await page.keyboard.type('Fair')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: /^Effects:/ }).click()
  await expect(page.getByRole('radio', { name: 'Soft shadow' }).or(page.getByRole('button', { name: 'Soft shadow' })).first()).toBeInViewport({ ratio: 1 })
})

test('cropping an opened picture shows just the part that was kept', async ({ page }) => {
  const base64 = await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(400, 200)
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = 'rgb(239, 68, 68)'
    ctx.fillRect(0, 0, 400, 200)
    const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer())
    return btoa(String.fromCharCode(...bytes))
  })
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: /^Open a picture/ }).click()
  await (await chooser).setFiles({ name: 'red.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') })
  await expectDesignSize(page, 400, 200)
  await page.getByRole('button', { name: 'Crop tool' }).click()
  await page.getByRole('radio', { name: 'Square' }).click()
  await page.getByRole('toolbar').getByRole('button', { name: 'Crop', exact: true }).click()
  await expectDesignSize(page, 200, 200)
  // Cropping is done, and what was cut off is gone from the screen, not left there faintly.
  await expect(page.getByRole('button', { name: 'Arrange tool' })).toHaveAttribute('aria-pressed', 'true')
  const cropped = { width: 200, height: 200 }
  expectColor(await designPixel(page, cropped, 20, 100), RED)
  const beside = await designPixel(page, cropped, -40, 100)
  expect(Math.abs(beside[0] - beside[1]), `beside the page: ${beside}`).toBeLessThan(12)
  // Cropping again shows it, to be brought back.
  await page.getByRole('button', { name: 'Crop tool' }).click()
  const again = await designPixel(page, cropped, -40, 100)
  expect(again[0] - again[1]).toBeGreaterThan(20)
})

test('the search box finds how to do everyday things, in everyday words', async ({ page }) => {
  await newDesign(page)
  await expect((await search(page, 'curve text')).first()).toContainText('Bend words')
  await page.keyboard.press('Escape')
  await expect((await search(page, 'add shadow')).first()).toContainText('Shadow, glow or outline')
  await page.keyboard.press('Escape')
  await expect((await search(page, 'change background color')).first()).toContainText('Color the page')
  await page.keyboard.press('Escape')
  await expect((await search(page, 'add music')).first()).toContainText('music')
  await page.keyboard.press('Escape')
  // Choosing one gets the tool ready, and the steps stay until they're not needed.
  await (await search(page, 'make text bigger')).first().click()
  await expect(page.getByRole('button', { name: 'Text tool' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('status').filter({ hasText: 'Pull a corner to make them bigger' })).toBeVisible()
})

test('pictures know how big they are on paper', async ({ page }) => {
  await newDesign(page)
  for (const [kind, ending] of [['PNG', 'png'], ['JPG', 'jpg']]) {
    await page.locator('header').getByRole('button', { name: 'Download', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Download your design' })
    await dialog.getByRole('radio', { name: new RegExp(kind) }).click()
    const download = page.waitForEvent('download')
    await dialog.getByRole('button', { name: 'Download', exact: true }).click()
    const chunks: Buffer[] = []
    for await (const chunk of await (await download).createReadStream()) chunks.push(chunk as Buffer)
    const bytes = Buffer.concat(chunks)
    // 300 to the inch, as sizes are counted everywhere else in the app.
    if (ending === 'png') expect(bytes.subarray(37, 50)).toEqual(Buffer.from([0x70, 0x48, 0x59, 0x73, 0, 0, 0x2e, 0x23, 0, 0, 0x2e, 0x23, 1]))
    else expect(bytes.subarray(13, 18)).toEqual(Buffer.from([1, 1, 44, 1, 44]))
    // The picture still opens.
    const size = await page.evaluate(async ([data, type]) => {
      const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type }))
      return [bitmap.width, bitmap.height]
    }, [bytes.toString('base64'), ending === 'png' ? 'image/png' : 'image/jpeg'])
    expect(size).toEqual([400, 300])
  }
})

test('a video starts with its title, and a poster made after it is not a video', async ({ page }) => {
  await newDesign(page, 320, 180)
  await page.getByRole('button', { name: 'Video', exact: true }).click()
  const timeline = page.locator('#video-timeline')
  for (const kind of [/^Title/, /^The end/]) {
    await timeline.getByRole('button', { name: 'Ready scenes' }).click()
    await timeline.getByRole('menuitem', { name: kind }).click()
  }
  // The empty scene it began with is the title now.
  await expect(timeline.getByRole('button', { name: /^Scene \d+$/ })).toHaveCount(2)
  await expect(page.locator('header').getByText(/^(Saving…|Saved|Not saved)$/)).toHaveText('Saved')

  await fromMenu(page, 'Close design')
  await newDesign(page, 300, 200)
  await expect(timeline).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Video', exact: true })).toHaveAttribute('aria-pressed', 'false')
  await fromMenu(page, 'Close design')
  await page.getByRole('button', { name: 'Open My design 1' }).click()
  await expect(timeline).toBeVisible()
})

test('a wide design prints on paper lying down', async ({ page }) => {
  await page.evaluate(() => {
    window.print = () => document.body.setAttribute('data-printed', document.querySelector('#pixel-studio-print style')!.textContent!.includes('size: landscape') ? 'wide' : 'tall')
  })
  await newDesign(page, 400, 200)
  await page.keyboard.press('Control+p')
  await expect(page.locator('body')).toHaveAttribute('data-printed', 'wide')
})
