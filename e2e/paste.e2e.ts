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

// What a copied page is read as: each line, with the letters that look different between marks.
async function readPage(page: Page, html: string) {
  return page.evaluate(async (web) => {
    const { readPastedPage } = await import('/src/text/pastedWords.ts' as string)
    const words = readPastedPage(new DOMParser().parseFromString(web, 'text/html'), 700)
    if (!words) return null
    const looks = words.spans.map((s: { start: number; end: number; style: object }) => `${words.text.slice(s.start, s.end).replace(/\n$/, '')}: ${JSON.stringify(s.style)}`)
    return { text: words.text, looks }
  }, html)
}

test('words from Word, Google Docs and web pages are read with their looks, headings and lists', async ({ page }) => {
  await page.goto('/')
  // Word writes lists as paragraphs with their markers inside.
  const point = (level: number, marker: string, words: string) =>
    `<p class=MsoListParagraph style='margin-left:.5in;text-indent:-.25in;mso-list:l0 level${level} lfo1'><![if !supportLists]><span style='font-family:Symbol'><span style='mso-list:Ignore'>${marker}<span style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp;&nbsp; </span></span></span><![endif]>${words}<o:p></o:p></p>`
  expect(
    await readPage(
      page,
      `<html><head><style>p{color:red}</style></head><body lang=EN-US><!--StartFragment--><h1>Baking<o:p></o:p></h1><p class=MsoNormal>A <b>bold</b>
and <i>slanted</i> word, <span style='background:yellow;mso-highlight:yellow'>marked</span>.<o:p></o:p></p><p class=MsoNormal><o:p>&nbsp;</o:p></p>${point(1, '·', 'Flour')}${point(2, 'o', 'White')}${point(1, '1.', 'Mix')}<p class=MsoNormal align=center style='text-align:center'>The end</p><!--EndFragment--></body></html>`,
    ),
  ).toEqual({
    text: 'Baking\nA bold and slanted word, marked.\n\nFlour\nWhite\nMix\nThe end',
    looks: [
      'Baking: {"weight":700,"scale":2}',
      'bold: {"weight":700}',
      'slanted: {"italic":true}',
      'marked: {"highlight":"#ffff00"}',
      'Flour: {"list":"bullet"}',
      'White: {"list":"bullet","level":1}',
      'Mix: {"list":"number"}',
      'The end: {"align":"center"}',
    ],
  })
  // Google Docs wraps everything in a bold tag that isn't bold.
  expect(
    await readPage(
      page,
      '<b style="font-weight:normal;" id="docs-internal-guid-1"><p dir="ltr"><span style="font-size:11pt;color:#000000;font-weight:400;">Plain and </span><span style="font-size:11pt;color:#ff0000;font-weight:700;text-decoration:underline;">red</span></p><br><ol><li dir="ltr" aria-level="1"><p dir="ltr"><span style="font-size:11pt;">One</span></p></li><ol><li aria-level="2" style="list-style-type:lower-alpha"><p><span style="font-size:11pt;">Under one</span></p></li></ol><li><p><span style="font-size:22pt;">Two</span></p></li></ol></b>',
    ),
  ).toEqual({
    text: 'Plain and red\n\nOne\nUnder one\nTwo',
    looks: ['red: {"weight":700,"underline":true,"color":"#ff0000"}', 'One: {"list":"number"}', 'Under one: {"list":"number","level":1}', 'Two: {"list":"number","scale":2}'],
  })
  // A web page: links stay plain, its own black or white is left behind, and nothing in it runs.
  expect(
    await readPage(
      page,
      '<meta charset="utf-8"><script>window.bad = 1</script><p style="color: rgb(255, 255, 255); background-color: rgb(20, 20, 60)">See <a href="https://example.com" style="color: rgb(0, 0, 238); text-decoration: underline">this page</a>,\n  H<sub style="font-size: 9px">2</sub>O <s>old</s></p><div dir="rtl" style="text-align: right">שלום <strong>רב</strong><br>שורה שנייה</div><ul style="list-style-type: none"><li>No dot</li></ul><img src=x onerror="window.bad = 2">',
    ),
  ).toEqual({
    text: 'See this page, H2O old\nשלום רב\nשורה שנייה\nNo dot',
    looks: ['2: {"raise":"down"}', 'old: {"strike":true}', 'רב: {"weight":700}'],
  })
  expect(await page.evaluate(() => (window as { bad?: number }).bad)).toBeUndefined()
})

test('pasted words keep their looks in the text being typed, and take them along to another text', async ({ page }) => {
  const size = await newDesign(page, 600, 500)
  await copyWordsFromElsewhere(page, 'Shopping\nMilk\nBread\n', '<h2>Shopping</h2><ul><li>Milk</li><li><b>Bread</b></li></ul>')
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await page.keyboard.press('Control+v')
  await expect(page.getByRole('status').filter({ hasText: 'Pasted as words' })).toBeVisible()
  const box = page.getByRole('textbox', { name: 'Type your text' })
  const markers = page.locator('[data-markers] > span')
  const bold = () => box.evaluate((el) => [...el.querySelectorAll('span')].filter((s) => Number(getComputedStyle(s).fontWeight) >= 600).map((s) => s.textContent!.trim()).join('|'))
  await page.keyboard.press('Enter')
  await expect(markers).toHaveText(['•', '•'])
  expect(await bold()).toBe('Shopping|Bread')

  // Pasted in the middle of a line, the words join that line; the list stays a list.
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.type(' and ')
  await copyWordsFromElsewhere(page, 'more red', 'more <span style="color:#ff0000">red</span>')
  await page.keyboard.press('Control+v')
  await page.keyboard.type('!')
  await expect(box).toContainText('Bread and more red!')
  await expect(markers).toHaveCount(2)
  await expect(box.locator('span', { hasText: /^red!?$/ }).last()).toHaveCSS('color', 'rgb(255, 0, 0)')
  // Undo takes back the typing, then the paste.
  await page.keyboard.press('Control+z')
  await page.keyboard.press('Control+z')
  await expect(box).not.toContainText('red')
  await expect(box).toContainText('Bread and')

  // Copied here, the words keep their looks in another text, and in other programs.
  await page.keyboard.press('Control+a')
  await page.keyboard.press('Control+c')
  const html = await page.evaluate(async () => (await (await navigator.clipboard.read())[0].getType('text/html')).text())
  expect(html).toContain('<ul>')
  await page.keyboard.press('Escape')
  await page.keyboard.press('t')
  await clickAt(page, size, 20, 460)
  await page.keyboard.press('Control+v')
  await expect(markers).toHaveText(['•', '•'])
  await expect(box).toContainText('Shopping')
  await page.keyboard.press('Control+x')
})
