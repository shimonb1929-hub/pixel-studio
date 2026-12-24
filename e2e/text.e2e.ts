import type { Page } from '@playwright/test'
import { clickAt, drag, newDesign, screenPoint, type Size, fromMenu, typedWords } from './helpers.ts'
import { expect, test } from './setup.ts'

const layerNames = (page: Page) => page.getByRole('list', { name: 'Layer list' }).getByRole('button', { name: /^Layer: / }).allTextContents()
const typingBox = (page: Page) => page.getByRole('textbox', { name: 'Type your text' })

async function undoLabel(page: Page) {
  await page.mouse.move(5, 5)
  await page.getByRole('button', { name: 'Undo', exact: true }).hover()
  return page.getByRole('tooltip').textContent()
}

// Where ink (anything not white) is in a part of the design: its left, right, top and bottom edges, in design pixels.
async function inkBounds(page: Page, size: Size, x: number, y: number, width: number, height: number) {
  return page.evaluate(
    ([w, h, rx, ry, rw, rh]) => {
      const main = document.querySelector('main')!
      const canvas = main.querySelector('canvas')!
      const dpr = devicePixelRatio
      const left = Math.round(((main.clientWidth - w) / 2) * dpr)
      const top = Math.round(((main.clientHeight - h) / 2) * dpr)
      const data = canvas.getContext('2d')!.getImageData(left + Math.round(rx * dpr), top + Math.round(ry * dpr), Math.round(rw * dpr), Math.round(rh * dpr))
      let minX = Infinity
      let maxX = -Infinity
      let minY = Infinity
      let maxY = -Infinity
      for (let py = 0; py < data.height; py++) {
        for (let px = 0; px < data.width; px++) {
          const i = (py * data.width + px) * 4
          // Anything clearly darker or more colorful than the white paper.
          if (765 - data.data[i] - data.data[i + 1] - data.data[i + 2] > 240) {
            minX = Math.min(minX, px)
            maxX = Math.max(maxX, px)
            minY = Math.min(minY, py)
            maxY = Math.max(maxY, py)
          }
        }
      }
      if (minX === Infinity) return null
      return { left: rx + minX / dpr, right: rx + (maxX + 1) / dpr, top: ry + minY / dpr, bottom: ry + (maxY + 1) / dpr }
    },
    [size.width, size.height, x, y, width, height] as const,
  )
}

test('click to type English; it starts where you clicked and grows to the right', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('t')
  await expect(page.getByRole('button', { name: 'Text tool' })).toHaveAttribute('aria-pressed', 'true')
  await clickAt(page, size, 60, 100)
  await expect(typingBox(page)).toBeFocused()
  await page.keyboard.type('Hello')
  await expect(typingBox(page)).toHaveText('Hello')
  await page.keyboard.press('Escape')
  await expect(typingBox(page)).toHaveCount(0)
  expect(await layerNames(page)).toEqual(['Hello'])
  await expect(page.getByRole('button', { name: 'Arrange tool' })).toHaveAttribute('aria-pressed', 'true')
  expect(await undoLabel(page)).toContain('Undo add text')
  const ink = await inkBounds(page, size, 0, 50, 400, 100)
  expect(ink).not.toBeNull()
  expect(ink!.left).toBeGreaterThanOrEqual(58)
  expect(ink!.left).toBeLessThan(70)
  expect(ink!.right).toBeGreaterThan(100)
})

test('Hebrew starts where you clicked and grows to the left', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('t')
  await clickAt(page, size, 340, 100)
  await page.keyboard.type('שלום עולם')
  await page.keyboard.press('Escape')
  expect(await layerNames(page)).toEqual(['שלום עולם'])
  const ink = await inkBounds(page, size, 0, 50, 400, 100)
  expect(ink).not.toBeNull()
  expect(ink!.right).toBeLessThanOrEqual(342)
  expect(ink!.right).toBeGreaterThan(330)
  expect(ink!.left).toBeLessThan(280)
})

test('new words reaching the page edge wrap there instead of running off the page, in English and Hebrew', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('t')
  await clickAt(page, size, 150, 60)
  await page.keyboard.type('Hello there, wide world of words')
  await page.keyboard.press('Escape')
  const english = await inkBounds(page, size, 0, 0, 400, 300)
  expect(english!.left).toBeGreaterThanOrEqual(148)
  expect(english!.right).toBeLessThanOrEqual(400)
  // It wrapped onto more lines rather than leaving the page.
  expect(english!.bottom - english!.top).toBeGreaterThan(35)

  await page.keyboard.press('t')
  await clickAt(page, size, 250, 200)
  await page.keyboard.type('שלום עולם ומלואו כולו')
  await page.keyboard.press('Escape')
  const hebrew = await inkBounds(page, size, 0, 180, 400, 120)
  expect(hebrew!.right).toBeLessThanOrEqual(252)
  expect(hebrew!.left).toBeGreaterThanOrEqual(0)
})

// A picture of part of the screen (in design pixels at 100%), compared in the page.
async function shot(page: Page, size: Size, x: number, y: number, width: number, height: number): Promise<string> {
  const corner = await screenPoint(page, size, x, y)
  const png = await page.screenshot({ clip: { x: corner.x, y: corner.y, width, height } })
  return png.toString('base64')
}

// How many pixels are ink in the first picture, and how many differ clearly between the two. On
// sharp screens, letters may be placed half a point apart (one screen pixel), which isn't a move.
async function compareShots(page: Page, a: string, b: string) {
  return page.evaluate(
    async ([first, second]) => {
      const pixels = async (data: string) => {
        const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
        const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
        const ctx = canvas.getContext('2d')!
        ctx.drawImage(bitmap, 0, 0)
        return { data: ctx.getImageData(0, 0, bitmap.width, bitmap.height).data, width: bitmap.width, height: bitmap.height }
      }
      const [pa, pb] = await Promise.all([pixels(first), pixels(second)])
      const light = (p: Uint8ClampedArray, i: number) => (p[i] + p[i + 1] + p[i + 2]) / 3
      const slack = Math.round(devicePixelRatio) - 1
      let ink = 0
      let different = 0
      for (let y = 0; y < pa.height; y++) {
        for (let x = 0; x < pa.width; x++) {
          const i = (y * pa.width + x) * 4
          const value = light(pa.data, i)
          if (value < 128) ink++
          let matched = false
          for (let dy = -slack; dy <= slack && !matched; dy++) {
            for (let dx = -slack; dx <= slack && !matched; dx++) {
              const bx = x + dx
              const by = y + dy
              if (bx < 0 || by < 0 || bx >= pb.width || by >= pb.height) continue
              if (Math.abs(value - light(pb.data, (by * pb.width + bx) * 4)) <= 96) matched = true
            }
          }
          if (!matched) different++
        }
      }
      return { ink, different }
    },
    [a, b] as const,
  )
}

test('what you see while typing is exactly what you get: Hebrew, Yiddish, English, numbers and punctuation', async ({ page }) => {
  const size = await newDesign(page, 500, 400)
  await page.addStyleTag({ content: '[aria-label="Type your text"] { caret-color: transparent !important; } [data-typing-handles] { display: none; }' })
  await page.keyboard.press('t')
  // A paragraph box that wraps its lines.
  await drag(page, size, [
    [40, 40],
    [460, 80],
  ])
  const box = typingBox(page)
  await expect(box).toBeFocused()
  await page.keyboard.insertText('מבצע 50% הנחה! על כל המוצרים (עד יום ראשון) — Sale ends Sunday, 10:00. iPhone חדש ב-₪3,999')
  await page.keyboard.press('Enter')
  await page.keyboard.insertText('װאָס מאַכסטו? אַ גוטן טאָג, ייִדן!')
  await page.keyboard.press('Enter')
  await page.keyboard.insertText('English stays left to right: "quotes", (brackets) and 1-800-555.')
  await page.keyboard.press('Enter')
  // Hebrew hyphens near the end of a line: a number after one stays with its word.
  await page.keyboard.insertText('הזמנה 123 של בן-גוריון (2024) ב-12/05/2024, 3.5% - בסדר? סכום 1,234.56 ₪ ו־$99.99 בלבד')
  const typed = (await box.boundingBox())!
  const height = Math.round(typed.height)
  expect(height).toBeGreaterThan(100)
  const whileTyping = await shot(page, size, 44, 44, 412, height - 8)

  await page.keyboard.press('Escape')
  await page.keyboard.press('b')
  await page.mouse.move(5, 5)
  await expect(page.getByRole('toolbar')).toContainText('Brush')
  const afterwards = await shot(page, size, 44, 44, 412, height - 8)
  const { ink, different } = await compareShots(page, whileTyping, afterwards)
  expect(ink).toBeGreaterThan(2000)
  expect(different / ink, `${different} of ${ink} ink pixels moved`).toBeLessThan(0.01)
})

// Texts whose lines used to sit differently while typing: a line without letters in Hebrew text, one
// line in English under a Hebrew one, brackets and numbers after a paragraph that reads the other way,
// emoji, words that wrap at a hyphen or a slash, and numbers in a font with Hebrew ones of its own.
for (const { name, text, box: wide, font } of [
  { name: 'a line with only a price in Hebrew text', text: ['מבצע היום', '3.50', 'הכל חדש'], box: [120, 460] },
  { name: 'an English line in Hebrew typed where you clicked', text: ['שלום לכולם', 'Hello', '50%!'], box: null },
  { name: 'brackets and emoji after an English paragraph', text: ['Big sale', 'מחיר {b} ב-12 (iPhone) 😀 50% הנחה'], box: [40, 460] },
  { name: 'words that wrap at a hyphen or a slash', text: ['שדרות בן-גוריון רמת־גן and/or this/that בית-ספר'], box: [40, 250] },
  { name: 'prices in Frank Ruhl Libre', text: ['רק ב $99.99 במקום $129.99 היום'], box: [40, 460], font: 'frank' },
] as { name: string; text: string[]; box: [number, number] | null; font?: string }[]) {
  test(`shown while typing exactly as on the design: ${name}`, async ({ page }) => {
    const size = await newDesign(page, 500, 400)
    await page.addStyleTag({ content: '[aria-label="Type your text"] { caret-color: transparent !important; } [data-typing-handles] { display: none; }' })
    await page.keyboard.press('t')
    if (wide) await drag(page, size, [[wide[0], 40], [wide[1], 80]])
    else await clickAt(page, size, 400, 60)
    const box = typingBox(page)
    await expect(box).toBeFocused()
    for (const [i, line] of text.entries()) {
      if (i) await page.keyboard.press('Enter')
      await page.keyboard.insertText(line)
    }
    if (font) {
      await textPanel(page).getByRole('button', { name: /^Font:/ }).click()
      await textPanel(page).getByLabel('Find a font').fill(font)
      await textPanel(page).getByRole('option', { name: 'Frank Ruhl Libre' }).click()
      await expect(textPanel(page).getByRole('button', { name: 'Font: Frank Ruhl Libre' })).toBeVisible()
    }
    // Inside the dashed frame drawn around text being typed (a box that grows has room outside it).
    const typed = (await box.boundingBox())!
    const inset = wide ? 4 : 25
    const inside = { x: Math.round(typed.x) + inset, y: Math.round(typed.y) + 4, width: Math.round(typed.width) - 2 * inset, height: Math.round(typed.height) - 8 }
    const whileTyping = (await page.screenshot({ clip: inside })).toString('base64')
    await page.keyboard.press('Escape')
    await page.keyboard.press('b')
    await page.mouse.move(5, 5)
    await expect(page.getByRole('toolbar')).toContainText('Brush')
    const { ink, different } = await compareShots(page, whileTyping, (await page.screenshot({ clip: inside })).toString('base64'))
    expect(ink).toBeGreaterThan(500)
    expect(different / ink, `${different} of ${ink} ink pixels moved`).toBeLessThan(0.05)
  })
}

test('even edges stretch a line with numbers and English in it exactly as shown while typing', async ({ page }) => {
  const size = await newDesign(page, 500, 400)
  await page.addStyleTag({ content: '[aria-label="Type your text"] { caret-color: transparent !important; } [data-typing-handles] { display: none; }' })
  await page.keyboard.press('t')
  await drag(page, size, [
    [40, 40],
    [340, 80],
  ])
  const box = typingBox(page)
  await page.keyboard.insertText('שלום 123 עולם מחיר: 50 ש"ח (כולל מע"מ) ועוד Sale today only, יום ראשון')
  await textPanel(page).getByRole('radio', { name: 'Even edges' }).click()
  await expect(box).toHaveCSS('text-align', 'justify')
  const typed = (await box.boundingBox())!
  const height = Math.round(typed.height)
  const whileTyping = await shot(page, size, 44, 44, 292, height - 8)

  await page.keyboard.press('Escape')
  await page.keyboard.press('b')
  await page.mouse.move(5, 5)
  await expect(page.getByRole('toolbar')).toContainText('Brush')
  const afterwards = await shot(page, size, 44, 44, 292, height - 8)
  const { ink, different } = await compareShots(page, whileTyping, afterwards)
  expect(ink).toBeGreaterThan(1500)
  expect(different / ink, `${different} of ${ink} ink pixels moved`).toBeLessThan(0.01)
})

const textPanel = (page: Page) => page.getByRole('region', { name: 'Text' })

// The size the Arrange bar shows for the picked object.
async function arrangedSize(page: Page): Promise<{ width: number; height: number }> {
  const text = (await page.getByRole('toolbar').textContent()) ?? ''
  const match = /(\d+) × (\d+) px/.exec(text)
  if (!match) throw new Error(`no size in "${text}"`)
  return { width: Number(match[1]), height: Number(match[2]) }
}

test('a quick heading starts with its words picked; typing replaces them and it stays centered', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('t')
  await page.getByRole('button', { name: 'Heading', exact: true }).click()
  const box = typingBox(page)
  await expect(box).toHaveText('Your heading')
  expect(await page.evaluate(() => document.getSelection()?.toString())).toBe('Your heading')
  // Letters that are also tool shortcuts just type.
  await page.keyboard.type('Move the big text')
  await expect(box).toHaveText('Move the big text')
  await expect(page.getByRole('button', { name: 'Text tool' })).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Escape')
  expect((await layerNames(page))[0]).toBe('Move the big text')
  const ink = (await inkBounds(page, size, 0, 0, 400, 300))!
  expect(Math.abs((ink.left + ink.right) / 2 - 200)).toBeLessThan(4)
})

test('click text to change it, double-click it with Arrange, and taking every letter out removes it', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('t')
  await clickAt(page, size, 60, 100)
  await page.keyboard.type('Hello')
  await page.keyboard.press('Escape')

  // Double-click with Arrange puts the cursor where you clicked.
  const point = await screenPoint(page, size, 100, 100)
  await page.mouse.dblclick(point.x, point.y)
  await expect(typingBox(page)).toHaveText('Hello')
  await page.keyboard.press('End')
  await page.keyboard.type(' world')
  await page.keyboard.press('Escape')
  expect(await layerNames(page)).toEqual(['Hello world'])
  expect(await undoLabel(page)).toContain('Undo edit text')

  // With the Text tool, a click on the text edits it.
  await page.keyboard.press('t')
  await clickAt(page, size, 80, 100)
  await expect(typingBox(page)).toHaveText('Hello world')
  await page.keyboard.press('Control+a')
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Escape')
  expect(await layerNames(page)).toEqual([])
  expect(await undoLabel(page)).toContain('Undo delete text')

  // Clicking and typing nothing leaves nothing behind.
  await page.keyboard.press('t')
  await clickAt(page, size, 200, 200)
  await expect(typingBox(page)).toBeFocused()
  await page.keyboard.press('Escape')
  expect(await layerNames(page)).toEqual([])
})

test('the Text panel: size, boldness, font, color, lining up and reading direction', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('t')
  await clickAt(page, size, 100, 100)
  await page.keyboard.type('iPhone')
  await page.keyboard.insertText(' חדש')
  await page.keyboard.press('Escape')
  await expect(textPanel(page)).toBeVisible()
  // Starts with an English word, so it reads left to right until told otherwise.
  const before = (await inkBounds(page, size, 0, 50, 400, 100))!
  expect(before.left).toBeGreaterThan(98)
  expect(before.left).toBeLessThan(106)

  await textPanel(page).getByRole('radio', { name: 'Right to left' }).click()
  await expect(textPanel(page).getByRole('radio', { name: 'Right to left' })).toHaveAttribute('aria-checked', 'true')
  expect(await undoLabel(page)).toContain('Undo reading direction')
  // Now it lines up on the right, and the Hebrew word comes first, on the right.
  await expect(textPanel(page).getByRole('radio', { name: 'Line up right' })).toHaveAttribute('aria-checked', 'true')

  await textPanel(page).getByLabel('Text size in pixels').fill('60')
  await expect(page.getByRole('toolbar')).toContainText('× 72 px')
  const boldness = textPanel(page).getByRole('slider', { name: 'Boldness' })
  await boldness.focus()
  await page.keyboard.press('Home')
  await expect(boldness).toHaveAttribute('aria-valuetext', 'Thin')

  await textPanel(page).getByRole('button', { name: 'Font: Heebo' }).click()
  await textPanel(page).getByRole('radio', { name: 'Yiddish' }).click()
  await expect(textPanel(page).getByRole('option', { name: 'Pacifico' })).toHaveCount(0)
  await textPanel(page).getByRole('option', { name: 'Frank Ruhl Libre' }).click()
  await expect(textPanel(page).getByRole('button', { name: 'Font: Frank Ruhl Libre' })).toBeVisible()
  expect(await undoLabel(page)).toContain('Undo change font')

  await textPanel(page).getByRole('radio', { name: 'Center' }).click()
  await expect(textPanel(page).getByRole('radio', { name: 'Center' })).toHaveAttribute('aria-checked', 'true')

  await page.getByRole('button', { name: 'Red', exact: true }).click()
  expect(await undoLabel(page)).toContain('Undo text color')
})

test('fonts are found by what they are for, shown on the page while pointed at, and remembered', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('t')
  await clickAt(page, size, 300, 100)
  await page.keyboard.insertText('בראשית ברא')
  await page.keyboard.press('Escape')
  const ink = () => inkBounds(page, size, 0, 0, 800, 300)
  await expect.poll(ink).not.toBeNull()
  const before = await ink()

  await textPanel(page).getByRole('button', { name: /^Font:/ }).click()
  // The text is Hebrew, so the list starts with fonts that can write it.
  await expect(textPanel(page).getByRole('radio', { name: 'Hebrew' })).toHaveAttribute('aria-checked', 'true')
  await textPanel(page).getByRole('radio', { name: 'Torah & seforim' }).click()
  await expect(textPanel(page).getByRole('option', { name: 'Taamey Frank CLM' })).toBeVisible()
  await expect(textPanel(page).getByRole('option', { name: 'Pacifico' })).toHaveCount(0)

  // Pointing at a font shows it on the page; moving away puts the text back, and nothing is kept.
  await textPanel(page).getByRole('option', { name: 'Stam Ashkenaz CLM' }).hover()
  await expect.poll(ink).not.toEqual(before)
  await page.mouse.move(5, 5)
  await expect.poll(ink).toEqual(before)
  expect(await undoLabel(page)).not.toContain('font')

  await textPanel(page).getByRole('option', { name: 'Taamey Frank CLM' }).click()
  await expect(textPanel(page).getByRole('button', { name: 'Font: Taamey Frank CLM' })).toBeVisible()
  expect(await undoLabel(page)).toContain('Undo change font')

  // The font just used is offered again, and a word finds fonts by what they're for.
  await textPanel(page).getByRole('button', { name: /^Font:/ }).click()
  await expect(textPanel(page).getByRole('button', { name: 'Use Taamey Frank CLM again' })).toBeVisible()
  await textPanel(page).getByLabel('Find a font').fill('wedding')
  await expect(textPanel(page).getByRole('option', { name: 'Great Vibes' })).toBeVisible()
})

test('Hebrew in a font made only for English shows in a Hebrew font, and the panel says so', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('t')
  await clickAt(page, size, 300, 100)
  await page.keyboard.insertText('שלום')
  await page.keyboard.press('Escape')
  await textPanel(page).getByRole('button', { name: /^Font:/ }).click()
  await textPanel(page).getByRole('radio', { name: 'All' }).click()
  await textPanel(page).getByLabel('Find a font').fill('pacif')
  await textPanel(page).getByRole('option', { name: 'Pacifico' }).click()
  await expect(textPanel(page).getByRole('note')).toContainText('Pacifico has no Hebrew letters')
  expect(await inkBounds(page, size, 0, 50, 400, 100)).not.toBeNull()
})

test('corners make text bigger; side handles make it wrap', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('t')
  await clickAt(page, size, 50, 100)
  await page.keyboard.type('Hello there friends')
  await page.keyboard.press('Escape')
  const start = await arrangedSize(page)
  // The text's box: its left edge where it was clicked, its first line centered on the click.
  const right = 50 + start.width
  const bottom = 100 + start.height / 2
  await drag(page, size, [
    [right, bottom],
    [50 + start.width * 1.5, 100 - start.height / 2 + start.height * 1.5],
  ])
  await expect(textPanel(page).getByLabel('Text size in pixels')).toHaveValue('36')
  const bigger = await arrangedSize(page)
  expect(bigger.height).toBeGreaterThan(start.height * 1.4)

  // Pull the right side in: the words wrap onto more lines.
  const box = (await inkBounds(page, size, 0, 0, 400, 300))!
  await drag(page, size, [
    [50 + bigger.width, (box.top + box.bottom) / 2],
    [50 + bigger.width * 0.5, (box.top + box.bottom) / 2],
  ])
  await expect(textPanel(page).getByRole('button', { name: 'Wrap in a box' })).toHaveAttribute('aria-pressed', 'true')
  const wrapped = await arrangedSize(page)
  expect(wrapped.height).toBeGreaterThan(bigger.height * 1.5)
})

test('Yiddish with its vowel points types and is kept', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('t')
  await clickAt(page, size, 350, 150)
  await page.keyboard.insertText('אַ גוטן טאָג, װאָס מאַכסטו?')
  await expect(typingBox(page)).toHaveText('אַ גוטן טאָג, װאָס מאַכסטו?')
  await page.keyboard.press('Escape')
  expect((await layerNames(page))[0]).toBe('אַ גוטן טאָג, װאָס מאַכסטו?')
  const ink = (await inkBounds(page, size, 0, 100, 400, 100))!
  expect(ink.right).toBeLessThanOrEqual(352)
})

test('text comes back from a project file with its font, direction and color', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('t')
  await clickAt(page, size, 340, 120)
  await page.keyboard.insertText('שבת שלום, Shabbat!')
  await page.keyboard.press('Escape')
  await textPanel(page).getByRole('button', { name: /^Font:/ }).click()
  await textPanel(page).getByLabel('Find a font').fill('frank')
  await textPanel(page).getByRole('option', { name: 'Frank Ruhl Libre' }).click()
  await page.getByRole('button', { name: 'Blue', exact: true }).click()
  // The design is drawn again once the new font is in; measure it after it has settled.
  let inkBefore: Awaited<ReturnType<typeof inkBounds>> = null
  await expect
    .poll(async () => {
      const last = inkBefore
      inkBefore = await inkBounds(page, size, 0, 60, 400, 120)
      return !!last && JSON.stringify(last) === JSON.stringify(inkBefore)
    })
    .toBe(true)

  await fromMenu(page, 'Download project…')
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('dialog', { name: 'Download your design' }).getByRole('button', { name: 'Download' }).click(),
  ])
  const { readFileSync } = await import('node:fs')
  const bytes = readFileSync((await download.path())!)
  await fromMenu(page, 'Close design')
  // The design takes a moment to close; opening the file before then would race it.
  await expect(page.getByRole('main').locator('canvas:not([data-preview])')).toHaveCount(0)
  await page.locator('input[type=file]').setInputFiles({ name: 'card.pixel', mimeType: '', buffer: bytes })

  await expect(page.locator('header')).toContainText('My design 1')
  await expect.poll(async () => (await layerNames(page))[0]).toBe('שבת שלום, Shabbat!')
  // The font loads again first, which can take a moment on a busy computer.
  await expect
    .poll(
      async () => {
        const ink = await inkBounds(page, size, 0, 60, 400, 120)
        return ink && inkBefore && Math.max(Math.abs(ink.left - inkBefore.left), Math.abs(ink.right - inkBefore.right), Math.abs(ink.top - inkBefore.top))
      },
      { timeout: 15000 },
    )
    .toBeLessThanOrEqual(1)
  await page.keyboard.press('v')
  await page.getByRole('button', { name: 'Layer: \u2068שבת שלום, Shabbat!\u2069' }).click()
  await expect(textPanel(page).getByRole('button', { name: 'Font: Frank Ruhl Libre' })).toBeVisible()
})

test('while typing, picking a font and pressing Backspace never deletes the text', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('t')
  await clickAt(page, size, 60, 100)
  await page.keyboard.type('Keep me')
  await textPanel(page).getByRole('button', { name: /^Font:/ }).click()
  await page.keyboard.press('Backspace')
  await page.keyboard.press('ArrowLeft')
  await expect(typingBox(page)).toHaveText('Keep me')
  await page.keyboard.press('Escape')
  await expect(typingBox(page)).toHaveCount(0)
  expect(await layerNames(page)).toEqual(['Keep me'])
})

// How many clearly red pixels a part of the design has.
async function redPixels(page: Page, size: Size, x: number, y: number, width: number, height: number) {
  return page.evaluate(
    ([w, h, rx, ry, rw, rh]) => {
      const main = document.querySelector('main')!
      const canvas = main.querySelector('canvas')
      if (!canvas) return 0
      const dpr = devicePixelRatio
      const left = Math.round(((main.clientWidth - w) / 2) * dpr)
      const top = Math.round(((main.clientHeight - h) / 2) * dpr)
      const data = canvas.getContext('2d')!.getImageData(left + Math.round(rx * dpr), top + Math.round(ry * dpr), Math.round(rw * dpr), Math.round(rh * dpr)).data
      let count = 0
      for (let i = 0; i < data.length; i += 4) if (data[i] > 180 && data[i + 1] < 120 && data[i + 2] < 120) count++
      return count
    },
    [size.width, size.height, x, y, width, height] as const,
  )
}

test('picked words get their own font, boldness and color, exactly as shown while typing', async ({ page }) => {
  const size = await newDesign(page, 500, 300)
  await page.addStyleTag({ content: '[aria-label="Type your text"] { caret-color: transparent !important; } [data-typing-handles] { display: none; }' })
  await page.keyboard.press('t')
  await clickAt(page, size, 30, 100)
  const box = typingBox(page)
  await page.keyboard.insertText('Sale שבת שלום today only')
  // With nothing picked, the panel says changes go to all the text.
  await expect(textPanel(page).getByRole('note')).toContainText('all the text')

  // "only" turns red and bold.
  for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+ArrowLeft')
  await expect(textPanel(page).getByRole('note')).toContainText('only the words you picked')
  await page.getByRole('button', { name: 'Red', exact: true }).click()
  const boldness = textPanel(page).getByRole('slider', { name: 'Boldness' })
  await boldness.focus()
  await page.keyboard.press('End')
  await expect(box.locator('[data-look]')).toHaveText('only')

  // "Sale" gets a font of its own.
  await box.focus()
  await page.keyboard.press('Home')
  for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+ArrowRight')
  await textPanel(page).getByRole('button', { name: /^Font:/ }).click()
  await textPanel(page).getByLabel('Find a font').fill('frank')
  await textPanel(page).getByRole('option', { name: 'Frank Ruhl Libre' }).click()
  await expect(box.locator('[data-look]')).toHaveText(['Sale', 'only'])
  // Typing more at the end of a red word keeps it red.
  await box.focus()
  await page.keyboard.press('End')
  await page.keyboard.insertText('!')
  await expect(box.locator('[data-look]')).toHaveText(['Sale', 'only!'])
  await expect(box).toHaveText('Sale שבת שלום today only!')

  // Inside the dashed frame drawn around text being typed (the box has room for a letter outside it).
  const typed = (await box.boundingBox())!
  const inside = { x: typed.x + 25, y: typed.y + 3, width: typed.width - 50, height: typed.height - 6 }
  const whileTyping = (await page.screenshot({ clip: inside })).toString('base64')
  await page.keyboard.press('Escape')
  await page.keyboard.press('b')
  await page.mouse.move(5, 5)
  const afterwards = (await page.screenshot({ clip: inside })).toString('base64')
  const { ink, different } = await compareShots(page, whileTyping, afterwards)
  expect(ink).toBeGreaterThan(800)
  expect(different / ink, `${different} of ${ink} ink pixels moved`).toBeLessThan(0.01)
  // Only the end is red.
  const ends = (await inkBounds(page, size, 0, 50, 500, 120))!
  const middle = (ends.left + ends.right) / 2
  expect(await redPixels(page, size, middle, 50, ends.right - middle + 2, 120)).toBeGreaterThan(100)
  expect(await redPixels(page, size, 0, 50, middle, 120)).toBe(0)

  // Kept in a project file too.
  await fromMenu(page, 'Download project…')
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('dialog', { name: 'Download your design' }).getByRole('button', { name: 'Download' }).click(),
  ])
  const { readFileSync } = await import('node:fs')
  const bytes = readFileSync((await download.path())!)
  await fromMenu(page, 'Close design')
  await page.locator('input[type=file]').setInputFiles({ name: 'sale.pixel', mimeType: '', buffer: bytes })
  await expect(page.locator('header')).toContainText('My design 1')
  await expect.poll(() => redPixels(page, size, middle, 50, ends.right - middle + 2, 120), { timeout: 15000 }).toBeGreaterThan(100)
  expect(await redPixels(page, size, 0, 50, middle, 120)).toBe(0)
})

test('a list in Hebrew counts א ב ג on the right, exactly as shown while typing', async ({ page }) => {
  const size = await newDesign(page, 500, 400)
  await page.addStyleTag({ content: '[aria-label="Type your text"] { caret-color: transparent !important; } [data-typing-handles] { display: none; }' })
  await page.keyboard.press('t')
  await drag(page, size, [
    [40, 40],
    [300, 80],
  ])
  const box = typingBox(page)
  await page.keyboard.insertText('לקנות חלות ויין לשבת, וגם נרות')
  await page.keyboard.press('Enter')
  await page.keyboard.insertText('להתקשר לסבא 050-1234567')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.keyboard.insertText('ללמוד 2 דפים')
  await textPanel(page).getByRole('radio', { name: 'Letters' }).click()
  // The markers show beside the words while typing; the empty line gets none.
  const markers = page.locator('[aria-hidden] > span[dir="rtl"]')
  await expect(markers).toHaveText(['א.', 'ב.', 'ג.'])
  await expect(box).toBeFocused()
  const typed = (await box.boundingBox())!
  const height = Math.round(typed.height)
  const whileTyping = await shot(page, size, 44, 44, 252, height - 8)

  await page.keyboard.press('Escape')
  await page.keyboard.press('b')
  await page.mouse.move(5, 5)
  await expect(page.getByRole('toolbar')).toContainText('Brush')
  const afterwards = await shot(page, size, 44, 44, 252, height - 8)
  const { ink, different } = await compareShots(page, whileTyping, afterwards)
  expect(ink).toBeGreaterThan(800)
  expect(different / ink, `${different} of ${ink} ink pixels moved`).toBeLessThan(0.01)
})

test('room between paragraphs shows while typing exactly as on the design, Hebrew and English', async ({ page }) => {
  const size = await newDesign(page, 500, 400)
  await page.addStyleTag({ content: '[aria-label="Type your text"] { caret-color: transparent !important; } [data-typing-handles] { display: none; }' })
  await page.keyboard.press('t')
  await drag(page, size, [
    [40, 40],
    [360, 80],
  ])
  const box = typingBox(page)
  await page.keyboard.insertText('שבת שלום, ניפגש ב-10:00')
  await page.keyboard.press('Enter')
  await page.keyboard.insertText('English (3 numbers).')
  const before = (await box.boundingBox())!.height
  await textPanel(page).getByRole('button', { name: 'More' }).click()
  await textPanel(page).getByRole('slider', { name: 'Space between paragraphs' }).fill('500')
  await expect(textPanel(page).getByRole('slider', { name: 'Space between paragraphs' })).toHaveAttribute('aria-valuetext', '1.00×')
  // New paragraphs and an empty one, typed with the room already there.
  await box.focus()
  await page.keyboard.press('Control+End')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.keyboard.insertText('פסקה אחרונה בסוף')
  await expect(box).toHaveText(/בסוף$/)
  // Backspace at the start of a paragraph joins it to the one before, here the empty one.
  await page.keyboard.press('Home')
  await page.keyboard.press('Backspace')
  await expect.poll(() => typedWords(box)).toBe('שבת שלום, ניפגש ב-10:00\nEnglish (3 numbers).\nפסקה אחרונה בסוף')
  await page.keyboard.insertText('א')
  await expect.poll(() => typedWords(box)).toBe('שבת שלום, ניפגש ב-10:00\nEnglish (3 numbers).\nאפסקה אחרונה בסוף')
  const typed = (await box.boundingBox())!
  const height = Math.round(typed.height)
  expect(height).toBeGreaterThan(before * 1.5)
  const whileTyping = await shot(page, size, 44, 44, 312, height - 8)

  await page.keyboard.press('Escape')
  await page.keyboard.press('b')
  await page.mouse.move(5, 5)
  await expect(page.getByRole('toolbar')).toContainText('Brush')
  const afterwards = await shot(page, size, 44, 44, 312, height - 8)
  const { ink, different } = await compareShots(page, whileTyping, afterwards)
  expect(ink).toBeGreaterThan(1000)
  expect(different / ink, `${different} of ${ink} ink pixels moved`).toBeLessThan(0.01)
})

for (const [language, words] of [
  ['English', 'Once upon a time a little letter grew very big, and the words (all 12 of them) wrapped around it.'],
  ['Hebrew', 'בראשית היה דף ריק, ואז באו 12 מילים (אחת אחרי השנייה) וגלשו מסביב לאות הגדולה.'],
] as const) {
  test(`a big first letter in ${language} shows while typing exactly as on the design`, async ({ page }) => {
    const size = await newDesign(page, 500, 400)
    await page.addStyleTag({ content: '[aria-label="Type your text"] { caret-color: transparent !important; } [data-typing-handles] { display: none; }' })
    await page.keyboard.press('t')
    await drag(page, size, [
      [40, 40],
      [340, 80],
    ])
    const box = typingBox(page)
    await page.keyboard.insertText(words)
    await textPanel(page).getByRole('button', { name: 'More' }).click()
    await textPanel(page).getByRole('radio', { name: '3 lines tall' }).click()
    await expect(textPanel(page).getByRole('radio', { name: '3 lines tall' })).toHaveAttribute('aria-checked', 'true')
    // Typing goes on at the end, and a new first letter becomes the big one.
    await box.focus()
    await page.keyboard.press('Control+End')
    await page.keyboard.insertText(' סוף')
    await page.keyboard.press('Control+Home')
    await page.keyboard.insertText(language === 'English' ? 'A' : 'ו')
    await expect(page.locator('[data-drop-cap]')).toHaveText(language === 'English' ? 'A' : 'ו')
    await expect.poll(() => typedWords(box)).toBe(`${language === 'English' ? 'A' : 'ו'}${words} סוף`)
    const typed = (await box.boundingBox())!
    const height = Math.round(typed.height)
    const whileTyping = await shot(page, size, 44, 44, 292, height - 8)

    await page.keyboard.press('Escape')
    await page.keyboard.press('b')
    await page.mouse.move(5, 5)
    await expect(page.getByRole('toolbar')).toContainText('Brush')
    const afterwards = await shot(page, size, 44, 44, 292, height - 8)
    const { ink, different } = await compareShots(page, whileTyping, afterwards)
    expect(ink).toBeGreaterThan(1000)
    expect(different / ink, `${different} of ${ink} ink pixels moved`).toBeLessThan(0.01)
  })
}

test('an English list counts by itself and comes back from a project file', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('t')
  await clickAt(page, size, 60, 60)
  await page.keyboard.insertText('Bread\nMilk')
  await textPanel(page).getByRole('radio', { name: 'Numbers' }).click()
  const markers = page.locator('[aria-hidden] > span[dir="ltr"]')
  await expect(markers).toHaveText(['1.', '2.'])
  await page.keyboard.press('Enter')
  await page.keyboard.insertText('Eggs')
  await expect(markers).toHaveText(['1.', '2.', '3.'])
  await page.keyboard.press('Escape')
  await expect(textPanel(page).getByRole('radio', { name: 'Numbers' })).toHaveAttribute('aria-checked', 'true')

  await fromMenu(page, 'Download project…')
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('dialog', { name: 'Download your design' }).getByRole('button', { name: 'Download' }).click(),
  ])
  const { readFileSync } = await import('node:fs')
  const bytes = readFileSync((await download.path())!)
  await fromMenu(page, 'Close design')
  await expect(page.getByRole('main').locator('canvas:not([data-preview])')).toHaveCount(0)
  await page.locator('input[type=file]').setInputFiles({ name: 'list.pixel', mimeType: '', buffer: bytes })
  await expect.poll(async () => (await layerNames(page))[0]).toBe('Bread')
  await page.keyboard.press('v')
  await page.getByRole('button', { name: /^Layer: .?Bread.?$/ }).click()
  await expect(textPanel(page).getByRole('radio', { name: 'Numbers' })).toHaveAttribute('aria-checked', 'true')
})

test('your own font file is added, used, kept for next time and goes inside downloads', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('t')
  await clickAt(page, size, 300, 100)
  await page.keyboard.insertText('שלום עולם')
  await page.keyboard.press('Escape')
  await textPanel(page).getByRole('button', { name: /^Font:/ }).click()

  // Not a font: said in plain words, and nothing changes.
  await textPanel(page).getByLabel('Font file').setInputFiles({ name: 'photo.ttf', mimeType: 'font/ttf', buffer: Buffer.from('this is not a font at all') })
  await expect(textPanel(page).getByRole('alert')).toContainText('isn’t a font file')

  const { readFileSync } = await import('node:fs')
  const font = readFileSync('public/fonts/heebo/heebo-hebrew-wght-normal.woff2')
  await textPanel(page).getByLabel('Font file').setInputFiles({ name: 'My-Hebrew_Letters.woff2', mimeType: 'font/woff2', buffer: font })
  // It's used right away, and has the Hebrew letters the text needs.
  await expect(textPanel(page).getByRole('button', { name: 'Font: My Hebrew Letters' })).toBeVisible()
  await expect(textPanel(page).getByText('has no Hebrew letters')).toHaveCount(0)
  await textPanel(page).getByRole('button', { name: /^Font:/ }).click()
  await expect(textPanel(page).getByRole('group', { name: 'Your fonts' }).getByRole('option', { name: 'My Hebrew Letters' })).toBeVisible()
  await textPanel(page).getByRole('button', { name: /^Font:/ }).click()

  // An SVG download carries the font inside.
  await page.getByRole('button', { name: /What do you want to do/ }).click()
  await page.getByRole('combobox', { name: 'What do you want to do?' }).fill('svg')
  await page.getByRole('combobox', { name: 'What do you want to do?' }).press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Download your design' })
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download' }).click()])
  const svg = readFileSync((await download.path())!, 'utf8')
  expect(svg).toMatch(/@font-face\{font-family:"ps-own-[0-9a-f]{16}";src:url\(data:font\/woff2;base64,/)

  // Still on the list after the page is opened again.
  await page.reload()
  await page.getByRole('button', { name: /Custom size/ }).waitFor()
  await newDesign(page)
  await page.keyboard.press('t')
  await clickAt(page, size, 100, 100)
  await page.keyboard.insertText('Hi')
  await page.keyboard.press('Escape')
  await textPanel(page).getByRole('button', { name: /^Font:/ }).click()
  const mine = textPanel(page).getByRole('group', { name: 'Your fonts' })
  await expect(mine.getByRole('option', { name: 'My Hebrew Letters' })).toBeVisible()
  await mine.getByRole('button', { name: 'Remove My Hebrew Letters from your fonts' }).click()
  await expect(mine).toHaveCount(0)
})

test('See all fonts big: every font writes your words side by side, and a click uses it', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('t')
  await clickAt(page, size, 300, 100)
  await page.keyboard.type('שלום')
  await page.keyboard.press('Escape')
  await textPanel(page).getByRole('button', { name: /^Font: / }).click()
  await textPanel(page).getByRole('button', { name: 'See all fonts big' }).click()
  const gallery = page.getByRole('dialog', { name: 'All fonts' })
  await expect(gallery).toBeVisible()
  // Your own words are shown, and Hebrew text starts with only the fonts that have the letters.
  await expect(gallery.getByRole('textbox', { name: 'Your words' })).toHaveValue('שלום')
  await expect(gallery.getByRole('radio', { name: 'Hebrew' })).toHaveAttribute('aria-checked', 'true')
  await expect(gallery.getByRole('option', { name: 'Pacifico' })).toHaveCount(0)
  await expect(gallery.getByRole('option', { name: 'Heblock' })).toContainText('שלום')

  // Narrow it down by kind and by name. Keys pressed here leave the design alone.
  await gallery.getByRole('radio', { name: 'Typewriter' }).click()
  await page.keyboard.press('Control+z')
  await page.keyboard.press('Delete')
  expect(await layerNames(page)).toEqual(['שלום'])
  await expect(gallery.getByRole('option', { name: 'Heblock' })).toHaveCount(0)
  await gallery.getByRole('radio', { name: 'Every kind' }).click()
  await gallery.getByPlaceholder('Find a font, or try “wedding”').fill('heblock')
  await expect(gallery.getByRole('option')).toHaveCount(1)

  await gallery.getByRole('option', { name: 'Heblock' }).click()
  await expect(gallery).toBeHidden()
  await expect(textPanel(page).getByRole('button', { name: 'Font: Heblock' })).toBeVisible()
  expect(await undoLabel(page)).toContain('Undo change font')
})

test('raised and lowered letters (m², H₂O) look exactly as shown while typing; whole text gets a line under', async ({ page }) => {
  const size = await newDesign(page, 500, 300)
  await page.addStyleTag({ content: '[aria-label="Type your text"] { caret-color: transparent !important; } [data-typing-handles] { display: none; }' })
  await page.keyboard.press('t')
  await clickAt(page, size, 30, 100)
  const box = typingBox(page)
  await page.keyboard.insertText('m2 and H2O')
  // Raise and Lower wait until some letters are picked.
  await expect(textPanel(page).getByRole('button', { name: 'Raise' })).toHaveAttribute('aria-disabled', 'true')
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Shift+ArrowRight')
  await textPanel(page).getByRole('button', { name: 'Raise' }).click()
  await box.focus()
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('Shift+ArrowLeft')
  await textPanel(page).getByRole('button', { name: 'Lower' }).click()
  await expect(box.locator('[data-look]')).toHaveText(['2', '2'])
  await expect(box).toHaveText('m2 and H2O')
  // Typing goes on after a button, with nothing picked.
  await expect(box).toBeFocused()
  await page.keyboard.press('End')

  const typed = (await box.boundingBox())!
  const inside = { x: typed.x + 25, y: typed.y + 3, width: typed.width - 50, height: typed.height - 6 }
  const whileTyping = (await page.screenshot({ clip: inside })).toString('base64')
  await page.keyboard.press('Escape')
  await page.keyboard.press('b')
  await page.mouse.move(5, 5)
  const afterwards = (await page.screenshot({ clip: inside })).toString('base64')
  const { ink, different } = await compareShots(page, whileTyping, afterwards)
  expect(ink).toBeGreaterThan(300)
  expect(different / ink, `${different} of ${ink} ink pixels moved`).toBeLessThan(0.02)

  // The raised 2 reaches higher than the m, and the lowered 2 lower than the H.
  const all = (await inkBounds(page, size, 0, 40, 500, 140))!
  const m = (await inkBounds(page, size, all.left, 40, 12, 140))!
  const end = (await inkBounds(page, size, all.right - 8, 40, 8, 140))!
  expect(all.top).toBeLessThan(m.top - 4)
  expect(all.bottom).toBeGreaterThan(end.bottom + 2)

  // A line under the whole text, from its first letter to its last.
  await page.keyboard.press('v')
  await clickAt(page, size, (all.left + all.right) / 2, (all.top + all.bottom) / 2)
  await textPanel(page).getByRole('button', { name: 'Line under' }).click()
  expect(await undoLabel(page)).toContain('Undo line under')
  await page.keyboard.press('Escape')
  const lined = (await inkBounds(page, size, 0, 40, 500, 140))!
  let widest = 0
  for (let y = Math.floor(lined.bottom) - 12; y < lined.bottom; y++) {
    const row = await inkBounds(page, size, 0, y, 500, 1)
    widest = Math.max(widest, row ? row.right - row.left : 0)
  }
  expect(widest).toBeGreaterThan((all.right - all.left) * 0.9)
})

test('while typing, the text has handles: a corner makes it bigger, a side rewraps it, the edge moves it, and typing goes on', async ({ page }) => {
  const size = await newDesign(page, 600, 400)
  await page.keyboard.press('t')
  await clickAt(page, size, 300, 150)
  await page.keyboard.type('איד שלום')
  const box = typingBox(page)
  const fontSize = async () => Number.parseFloat(await box.evaluate((el) => getComputedStyle(el).fontSize))
  const before = await fontSize()
  const pull = async (handle: ReturnType<Page['locator']>, dx: number, dy: number) => {
    const at = (await handle.boundingBox())!
    await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2)
    await page.mouse.down()
    await page.mouse.move(at.x + at.width / 2 + dx, at.y + at.height / 2 + dy, { steps: 8 })
    await page.mouse.up()
  }

  // A corner makes the letters bigger, and the cursor stays in the text.
  await pull(page.getByRole('button', { name: 'Pull a corner to make the text bigger or smaller' }).nth(3), -80, 60)
  expect(await fontSize()).toBeGreaterThan(before * 1.3)
  await expect(box).toBeFocused()

  // The edge moves it.
  const beforeMove = (await box.boundingBox())!
  await pull(page.getByRole('button', { name: 'Drag the edge to move the text' }).nth(1), 0, 80)
  const afterMove = (await box.boundingBox())!
  expect(Math.abs(afterMove.y - beforeMove.y - 80)).toBeLessThan(3)
  expect(Math.abs(afterMove.x - beforeMove.x)).toBeLessThan(3)

  // A side makes the lines shorter, so the words wrap.
  const bigger = await fontSize()
  await pull(page.getByRole('button', { name: 'Pull a side to make the lines longer or shorter' }).first(), 120, 0)
  expect(await fontSize()).toBeCloseTo(bigger, 3)
  expect((await box.boundingBox())!.height).toBeGreaterThan(afterMove.height * 1.5)

  // Typing goes on, and Esc keeps it all.
  await page.keyboard.type('!')
  await expect(box).toHaveText('איד שלום!')
  await page.keyboard.press('Escape')
  expect(await layerNames(page)).toEqual(['איד שלום!'])
  const ink = (await inkBounds(page, size, 0, 0, 600, 400))!
  expect(ink.bottom - ink.top).toBeGreaterThan(100)
  expect(ink.top).toBeGreaterThan(150)
})

test('change letters to capitals, small letters, or a capital at each word or sentence', async ({ page }) => {
  await newDesign(page)
  await page.keyboard.press('t')
  await page.mouse.click(500, 400)
  await page.keyboard.insertText('hello big world. one more')
  await page.keyboard.press('Escape')
  const panel = textPanel(page)
  await panel.getByRole('button', { name: 'More' }).click()
  await panel.getByRole('button', { name: 'All capitals', exact: true }).click()
  await expect.poll(() => layerNames(page)).toContainEqual(expect.stringContaining('HELLO BIG WORLD'))
  await panel.getByRole('button', { name: 'First word capital' }).click()
  await expect.poll(() => layerNames(page)).toContainEqual(expect.stringContaining('Hello big world. One'))
  await panel.getByRole('button', { name: 'Each word capital' }).click()
  await expect.poll(() => layerNames(page)).toContainEqual(expect.stringContaining('Hello Big World. One'))
  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(() => layerNames(page)).toContainEqual(expect.stringContaining('Hello big world. One'))
})

test('words in Hebrew have no capitals, so the letter buttons stay away', async ({ page }) => {
  await newDesign(page)
  await page.keyboard.press('t')
  await page.mouse.click(500, 400)
  await page.keyboard.insertText('שבת שלום 2025')
  await page.keyboard.press('Escape')
  await textPanel(page).getByRole('button', { name: 'More' }).click()
  await expect(textPanel(page).getByRole('slider', { name: 'Letter spacing' })).toBeVisible()
  await expect(textPanel(page).getByRole('button', { name: 'All capitals', exact: true })).toHaveCount(0)
})

test('undo while typing goes back word by word and look by look, and redo brings it all back', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('t')
  await clickAt(page, size, 60, 100)
  const box = typingBox(page)
  await page.keyboard.type('Hello big world')
  await page.keyboard.press('Control+Shift+ArrowLeft')
  await textPanel(page).getByRole('button', { name: 'Italic' }).click()
  await expect(box.locator('[data-look]')).toHaveText('world')
  await page.keyboard.press('End')
  await page.keyboard.type('!')

  await page.keyboard.press('Control+z')
  await expect(box).toHaveText('Hello big world')
  await page.keyboard.press('Control+z')
  await expect(box.locator('[data-look]')).toHaveCount(0)
  await expect(box).toHaveText('Hello big world')
  // The Undo button goes through the same steps, and typing goes on.
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(box).toHaveText('Hello big ')
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  await page.keyboard.press('Control+Shift+z')
  await page.keyboard.press('Control+Shift+z')
  await expect(box).toHaveText('Hello big world!')
  await expect(box.locator('[data-look]')).toHaveText('world!')
  await page.keyboard.press('Escape')
  expect(await layerNames(page)).toEqual(['Hello big world!'])
})

test('after a button or slider in a panel, typing goes on in the text instead of switching tools', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('t')
  await clickAt(page, size, 60, 100)
  const box = typingBox(page)
  await page.keyboard.type('One ')
  await textPanel(page).getByRole('button', { name: 'Italic' }).click()
  await page.keyboard.type('book ')
  await page.getByRole('button', { name: 'Red', exact: true }).click()
  await page.keyboard.type('gem ')
  await textPanel(page).getByRole('slider', { name: 'Boldness' }).focus()
  await page.keyboard.press('End')
  await page.keyboard.type('hat')
  await expect(box).toHaveText('One book gem hat')
  await expect(box).toBeFocused()
  await page.keyboard.press('Escape')
  expect(await layerNames(page)).toEqual(['One book gem hat'])
})

test('a word a phone keyboard is still putting together shows whole, and is kept when you click away', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('t')
  await clickAt(page, size, 300, 100)
  const keyboard = await page.context().newCDPSession(page)
  await keyboard.send('Input.imeSetComposition', { text: 'שלום', selectionStart: 4, selectionEnd: 4 })
  await expect(typingBox(page)).toHaveText('שלום')
  // The box is as wide as the whole word (it used to stay one letter wide).
  expect((await typingBox(page).boundingBox())!.width).toBeGreaterThan(60)
  await clickAt(page, size, 60, 250)
  expect(await layerNames(page)).toEqual(['שלום'])
})

// The lines in the typing box, for text whose lines have blocks of their own.
const typedLines = (page: Page) => typingBox(page).evaluate((el) => [...el.querySelectorAll(':scope > [data-paragraph]')].map((line) => line.textContent?.replace('\n', '')))

test('a phone keyboard types Hebrew on the second line, and not onto the end of the first', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('t')
  await clickAt(page, size, 300, 100)
  await page.keyboard.type('שלום')
  await page.keyboard.press('Enter')
  const keyboard = await page.context().newCDPSession(page)
  for (const text of ['ע', 'עו', 'עול', 'עולם']) await keyboard.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length })
  await expect.poll(() => typedLines(page)).toEqual(['שלום', 'עולם'])
  await keyboard.send('Input.insertText', { text: 'עולם' })
  await expect.poll(() => typedLines(page)).toEqual(['שלום', 'עולם'])
})

test('typing on an empty line between lines of Hebrew stays on that line', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('t')
  await clickAt(page, size, 300, 100)
  for (const key of ['א', 'Enter', 'Enter', 'ב', 'ArrowUp']) await (key.length > 1 ? page.keyboard.press(key) : page.keyboard.type(key))
  await page.keyboard.type('שלום')
  await expect.poll(() => typedLines(page)).toEqual(['א', 'שלום', 'ב'])
  // A picked line that goes takes its own line break along, and no other.
  await page.keyboard.press('Control+Home')
  await page.keyboard.press('Shift+ArrowDown')
  await page.keyboard.press('Shift+Home')
  await page.keyboard.type('ג')
  await expect.poll(() => typedLines(page)).toEqual(['גשלום', 'ב'])
})

test('a list that was ended stays ended after typing higher up', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('t')
  await clickAt(page, size, 60, 100)
  await textPanel(page).getByRole('radio', { name: 'Dots', exact: true }).click()
  await page.keyboard.type('one')
  for (const key of ['Enter', 'Enter', 'Control+Home']) await page.keyboard.press(key)
  await page.keyboard.type('X')
  await page.keyboard.press('Control+End')
  await page.keyboard.type('plain')
  await expect.poll(() => typedLines(page)).toEqual(['Xone', 'plain'])
  // The line after the list starts at the edge, with no room for a dot.
  const rooms = await typingBox(page).evaluate((el) => [...el.querySelectorAll<HTMLElement>(':scope > [data-paragraph]')].map((line) => parseFloat(getComputedStyle(line).paddingLeft) > 0))
  expect(rooms).toEqual([true, false])
})

test('the size box can be emptied to type a new size', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('t')
  await clickAt(page, size, 60, 100)
  await page.keyboard.type('Big')
  const field = textPanel(page).getByLabel('Text size in pixels')
  await field.click()
  await page.keyboard.press('End')
  for (let i = 0; i < 4; i++) await page.keyboard.press('Backspace')
  await page.keyboard.type('72')
  await expect(field).toHaveValue('72')
  await expect(typingBox(page)).toHaveCSS('font-size', '72px')
})

test('shortcuts for the whole program work while typing, and Ctrl+S saves the design with the words', async ({ page }) => {
  const size = await newDesign(page, 500, 400)
  await page.keyboard.press('t')
  await clickAt(page, size, 60, 100)
  await page.keyboard.type('Hello')
  const zoom = page.getByRole('button', { name: 'Zoom level' })
  await page.keyboard.press('Control+Equal')
  await expect(zoom).not.toHaveText('100%')
  await page.keyboard.type(' you')
  await expect(typingBox(page)).toHaveText('Hello you')
  await page.keyboard.press('Control+k')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(typingBox(page)).toBeFocused()
  await page.keyboard.press('Control+s')
  await expect(page.getByRole('dialog', { name: 'Download your design' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('list', { name: 'Layer list' }).getByRole('button', { name: 'Layer: Hello you' })).toBeVisible()
})

test('how solid a text is and its lock, changed while typing, stay after typing', async ({ page }) => {
  const size = await newDesign(page, 500, 400)
  await page.keyboard.press('t')
  await clickAt(page, size, 60, 100)
  await page.keyboard.type('First')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Enter')
  await page.keyboard.press('End')
  await page.keyboard.type('!')
  const solid = page.getByRole('slider', { name: 'How solid' })
  await solid.focus()
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowRight')
  const chosen = await solid.inputValue()
  await page.getByRole('button', { name: 'Lock First' }).click()
  await clickAt(page, size, 450, 350)
  await expect(page.getByRole('button', { name: 'Unlock First!' })).toBeVisible()
  await expect(solid).toHaveValue(chosen)
})

test('a link asked for while typing goes on the words being typed', async ({ page }) => {
  const size = await newDesign(page, 500, 400)
  await page.keyboard.press('t')
  await clickAt(page, size, 60, 100)
  await page.keyboard.type('First')
  await page.keyboard.press('Escape')
  await page.keyboard.press('t')
  await clickAt(page, size, 60, 250)
  await page.keyboard.type('Second')
  const chooseLink = async () => {
    await fromMenu(page, 'Link to a website…')
  }
  await chooseLink()
  const field = page.getByRole('dialog').getByRole('textbox')
  await field.fill('https://example.com')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: 'Layer: Second' }).click()
  await chooseLink()
  await expect(field).toHaveValue('example.com')
})

test('undoing further back than the typing never loses the words: redo brings them all back', async ({ page }) => {
  const size = await newDesign(page, 500, 400)
  const names = () => page.getByRole('list', { name: 'Layer list' }).getByRole('button', { name: /^Layer: / }).allTextContents()
  await page.keyboard.press('t')
  await clickAt(page, size, 60, 100)
  await page.keyboard.type('שלום עולם')
  for (let i = 0; i < 3; i++) await page.keyboard.press('Control+z')
  await expect(typingBox(page)).toHaveCount(0)
  await expect.poll(names).toEqual([])
  await page.keyboard.press('Control+y')
  await expect.poll(names).toEqual(['שלום עולם'])
  // Text typed in again goes back to how it was, not away.
  await page.keyboard.press('Enter')
  await page.keyboard.press('End')
  await page.keyboard.type('!')
  await page.keyboard.press('Control+z')
  await page.keyboard.press('Control+z')
  await expect(typingBox(page)).toHaveCount(0)
  await expect.poll(names).toEqual(['שלום עולם'])
  await page.keyboard.press('Control+y')
  await expect.poll(names).toEqual(['שלום עולם!'])
})

for (const [way, wrapped] of [['in a box', true], ['on lines of their own', false]] as const) {
  test(`one text with bigger, smaller and bold words, a centered heading and a line on the far side, ${way}, exactly as shown while typing`, async ({ page }) => {
    const size = await newDesign(page, 560, 460)
    await page.addStyleTag({ content: '[aria-label="Type your text"] { caret-color: transparent !important; } [data-typing-handles] { display: none; }' })
    await page.keyboard.press('t')
    if (wrapped) {
      await drag(page, size, [
        [40, 30],
        [440, 80],
      ])
    } else await clickAt(page, size, 40, 60)
    const box = typingBox(page)
    const lines = ['שמחת הבית', 'Please come on Sunday at 7:30, with a (small) smile.', 'בואו כולם, הכניסה חופשית ב-3 כניסות', 'The family']
    for (const [i, line] of lines.entries()) {
      if (i) await page.keyboard.press('Enter')
      await page.keyboard.insertText(line)
    }
    const pick = (words: string) =>
      box.evaluate((el, words) => {
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const at = (node as Text).data.indexOf(words)
          if (at < 0) continue
          const range = document.createRange()
          range.setStart(node, at)
          range.setEnd(node, at + words.length)
          ;(el as HTMLElement).focus()
          getSelection()!.removeAllRanges()
          getSelection()!.addRange(range)
          return
        }
        throw new Error(`no ${words}`)
      }, words)
    const sizeBox = textPanel(page).getByRole('spinbutton', { name: 'Text size in pixels' })
    const usual = Number(await sizeBox.inputValue())

    // The heading: twice as big, in the middle. The other lines keep their size and their side.
    await pick('שמחת הבית')
    await expect(textPanel(page).getByRole('note')).toContainText('only the words you picked')
    await textPanel(page).getByRole('radio', { name: 'Center' }).click()
    await sizeBox.fill(String(usual * 2))
    await expect(sizeBox).toHaveValue(String(usual * 2))
    await pick('Sunday')
    await expect(sizeBox).toHaveValue(String(usual))
    await sizeBox.fill(String(Math.round(usual * 1.5)))
    await pick('small')
    await sizeBox.fill(String(Math.round(usual * 0.6)))
    // Ctrl+B with the cursor in a word changes just that word (new text starts bold), and typing goes on.
    await pick('family')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('Control+b')
    await expect(textPanel(page).getByRole('button', { name: 'Bold' })).toHaveAttribute('aria-pressed', 'true')
    await pick('family')
    await expect(textPanel(page).getByRole('button', { name: 'Bold' })).toHaveAttribute('aria-pressed', 'false')
    await textPanel(page).getByRole('radio', { name: 'Line up right' }).click()
    await expect(box).toBeFocused()
    await page.keyboard.press('End')
    await page.keyboard.insertText('!')
    await expect.poll(() => typedWords(box)).toBe([...lines.slice(0, 3), 'The family!'].join('\n'))

    const typed = (await box.boundingBox())!
    // The big words make their own lines taller, so the text is taller than four lines (or more, wrapped).
    expect(typed.height).toBeGreaterThan(usual * 1.2 * 5.2)
    // Text that isn't in a box has room for more letters at both sides, past its dashed outline.
    const side = wrapped ? 3 : usual + 3
    const clip = { x: typed.x + side, y: typed.y + 3, width: typed.width - 2 * side, height: typed.height - 6 }
    const whileTyping = (await page.screenshot({ clip })).toString('base64')
    await page.keyboard.press('Escape')
    await page.keyboard.press('b')
    await page.mouse.move(5, 5)
    await expect(page.getByRole('toolbar')).toContainText('Brush')
    const afterwards = (await page.screenshot({ clip })).toString('base64')
    const { ink, different } = await compareShots(page, whileTyping, afterwards)
    expect(ink).toBeGreaterThan(1500)
    expect(different / ink, `${different} of ${ink} ink pixels moved`).toBeLessThan(0.01)
  })
}

test('undo while typing takes back the last thing done, looks and lists too, and redo brings it back', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('t')
  await clickAt(page, size, 60, 60)
  const box = page.getByRole('textbox', { name: 'Type your text' })
  // New text is bold, so Ctrl+B makes the picked letters thin.
  const looks = () => box.evaluate((el) => [...el.querySelectorAll('span')].filter((s) => Number(getComputedStyle(s).fontWeight) < 600).map((s) => s.textContent).join('|'))
  await page.keyboard.type('Hello world')
  await page.keyboard.press('Shift+ArrowLeft')
  await page.keyboard.press('Shift+ArrowLeft')
  await page.keyboard.press('Control+b')
  await expect.poll(looks).toBe('ld')
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Milk')
  await page.getByRole('radiogroup', { name: 'List' }).getByRole('radio', { name: 'Dots' }).click()
  await expect(page.locator('[data-markers] > span')).toHaveCount(2)

  // The Undo button and the keys do the same.
  await page.getByRole('button', { name: /^Undo/ }).first().click()
  await expect(page.locator('[data-markers] > span')).toHaveCount(0)
  await expect(box).toHaveText('Hello world\nMilk', { useInnerText: true })
  await page.keyboard.press('Control+z')
  await expect(box).toHaveText('Hello world', { useInnerText: true })
  // A new line is a step of its own.
  await page.keyboard.press('Control+z')
  await expect.poll(looks).toBe('ld')
  await page.keyboard.press('Control+z')
  expect(await looks()).toBe('')
  // The same letters are picked as when they were made thin.
  expect(await page.evaluate(() => String(document.getSelection()))).toBe('ld')
  // Typing goes back a word at a time.
  await page.keyboard.press('Control+z')
  await expect(box).toHaveText('Hello ')
  await page.keyboard.press('Control+z')
  await expect(box).toHaveText('')

  await page.keyboard.press('Control+Shift+z')
  await expect(box).toHaveText('Hello ')
  await page.keyboard.press('Control+Shift+z')
  await expect(box).toHaveText('Hello world')
  await page.keyboard.press('Control+y')
  await expect.poll(looks).toBe('ld')
  // The cursor is where it was: typing goes on at the end, and what was ahead is forgotten.
  await page.keyboard.press('End')
  await page.keyboard.type('!')
  await expect(box).toHaveText('Hello world!')
  await page.keyboard.press('Control+y')
  await expect(box).toHaveText('Hello world!')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Layer: Hello world!' })).toBeVisible()
  // Finished, all of it is one step of the design.
  await page.keyboard.press('Control+z')
  await expect(page.getByRole('button', { name: 'Layer: Hello world!' })).toHaveCount(0)
})

test('a font that takes a while to load goes on the words it was chosen for', async ({ page }) => {
  const size = await newDesign(page, 600, 400)
  let letGo = () => {}
  const wait = new Promise<void>((resolve) => (letGo = resolve))
  await page.route(/fredoka.*\.woff2/, async (route) => {
    await wait
    await route.continue()
  })
  for (const [words, y] of [['First', 60], ['Second', 260]] as const) {
    await page.keyboard.press('t')
    await clickAt(page, size, 60, y)
    await page.keyboard.type(words)
    await page.keyboard.press('Escape')
  }
  const layer = (name: string) => page.getByRole('button', { name: `Layer: ${name}` })
  await layer('First').click()
  await textPanel(page).getByRole('button', { name: 'Font: Heebo' }).click()
  await textPanel(page).getByRole('option', { name: 'Fredoka' }).click()
  await layer('Second').click()
  const loaded = page.waitForResponse(/fredoka.*latin-wght.*\.woff2/)
  letGo()
  await (await loaded).finished()
  // Time for the font to go on the words.
  await page.waitForTimeout(500)
  await layer('First').click()
  await expect(textPanel(page).getByRole('button', { name: 'Font: Fredoka' })).toBeVisible()
  await layer('Second').click()
  await expect(textPanel(page).getByRole('button', { name: 'Font: Heebo' })).toBeVisible()
})
