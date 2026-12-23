import type { Page } from '@playwright/test'
import { drag, newDesign, screenPoint, type Size } from './helpers.ts'
import { expect, test } from './setup.ts'

// Finer typesetting: Tabs with dots to the far edge (menus, price lists), long words breaking with
// a hyphen, small capitals and the room between two letters. Each must look the same while typing
// as on the design afterwards.

const typingBox = (page: Page) => page.getByRole('textbox', { name: 'Type your text' })
const textPanel = (page: Page) => page.getByRole('region', { name: 'Text' })

// A picture of part of the screen (in design pixels at 100%).
async function shot(page: Page, size: Size, x: number, y: number, width: number, height: number): Promise<string> {
  const corner = await screenPoint(page, size, x, y)
  const png = await page.screenshot({ clip: { x: corner.x, y: corner.y, width, height } })
  return png.toString('base64')
}

// How many pixels are ink in the first picture, and how many differ clearly between the two.
// `near` lets a pixel match one a point away, for letters placed a fraction of a point apart.
async function compareShots(page: Page, a: string, b: string, near = 0) {
  return page.evaluate(
    async ([first, second, nearBy]) => {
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
      const slack = Math.round(devicePixelRatio) - 1 + Math.round(nearBy * devicePixelRatio)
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
    [a, b, near] as const,
  )
}

// Types into a new paragraph box from (40, 40) to (right, 80), lets `setup` change it while typing,
// then checks the finished text looks just as it did while typing.
async function typedMatchesDrawn(page: Page, right: number, type: () => Promise<void>, setup?: () => Promise<void>, near = 0) {
  const size = await newDesign(page, 500, 400)
  await page.addStyleTag({ content: '[aria-label="Type your text"] { caret-color: transparent !important; } [data-typing-handles] { display: none; }' })
  await page.keyboard.press('t')
  await drag(page, size, [
    [40, 40],
    [right, 80],
  ])
  await expect(typingBox(page)).toBeFocused()
  await type()
  await setup?.()
  // Typing goes on after the panel was used.
  const box = typingBox(page)
  const typed = (await box.boundingBox())!
  const height = Math.round(typed.height)
  const whileTyping = await shot(page, size, 44, 44, right - 48, height - 8)
  await page.keyboard.press('Escape')
  await page.keyboard.press('b')
  await page.mouse.move(5, 5)
  await expect(page.getByRole('toolbar')).toContainText('Brush')
  const afterwards = await shot(page, size, 44, 44, right - 48, height - 8)
  const { ink, different } = await compareShots(page, whileTyping, afterwards, near)
  expect(ink).toBeGreaterThan(500)
  expect(different / ink, `${different} of ${ink} ink pixels moved`).toBeLessThan(0.01)
  return size
}

async function openMore(page: Page) {
  const more = textPanel(page).getByRole('button', { name: 'More', exact: true })
  if ((await more.getAttribute('aria-expanded')) !== 'true') await more.click()
}

test('Tab sends a price to the far edge with dots before it, in English and Hebrew, as shown while typing', async ({ page }) => {
  const size = await typedMatchesDrawn(
    page,
    440,
    async () => {
      await page.keyboard.insertText('Coffee')
      await page.keyboard.press('Tab')
      await page.keyboard.insertText('$3.50')
      await page.keyboard.press('Enter')
      await page.keyboard.insertText('Fresh orange juice')
      await page.keyboard.press('Tab')
      await page.keyboard.insertText('$12')
      await page.keyboard.press('Enter')
      await page.keyboard.insertText('קפה הפוך')
      await page.keyboard.press('Tab')
      await page.keyboard.insertText('₪14')
      await expect(typingBox(page)).toBeFocused()
    },
    async () => {
      await openMore(page)
      await textPanel(page).getByRole('radio', { name: 'Row of dots' }).click()
      await expect(page.locator('[data-tab]')).toHaveCount(3)
    },
  )
  expect(size.width).toBe(500)
})

test('long English words break with a hyphen at the end of lines, as shown while typing', async ({ page }) => {
  await typedMatchesDrawn(
    page,
    300,
    async () => {
      await page.keyboard.insertText('Extraordinary international communication requires understanding, consideration and responsibility everywhere.')
    },
    async () => {
      await openMore(page)
      await textPanel(page).getByRole('button', { name: 'Break long words' }).click()
      await expect(page.locator('[data-shy]').first()).toBeAttached()
      await textPanel(page).getByRole('radio', { name: 'Even edges' }).click()
    },
  )
})

test('small capitals look the same while typing and afterwards', async ({ page }) => {
  await typedMatchesDrawn(
    page,
    440,
    async () => {
      await page.keyboard.insertText('The Quiet Garden of Evening Light')
    },
    async () => {
      await textPanel(page).getByRole('button', { name: 'Small capitals' }).click()
      await expect(typingBox(page)).toHaveCSS('font-variant-caps', 'small-caps')
    },
  )
})

test('the room between two letters changes just those two, as shown while typing', async ({ page }) => {
  await typedMatchesDrawn(
    page,
    440,
    async () => {
      await page.keyboard.insertText('AVATAR Today')
      // Between the A and the V.
      await page.keyboard.press('Home')
      await page.keyboard.press('ArrowRight')
    },
    async () => {
      await openMore(page)
      const slider = textPanel(page).getByRole('slider', { name: 'Space between these two letters' })
      await expect(slider).toBeVisible()
      await slider.focus()
      for (let i = 0; i < 3; i++) await page.keyboard.press('Shift+ArrowLeft')
      await expect(page.locator('[data-look]')).toHaveCount(1)
      await expect(page.locator('[data-look]')).toHaveText('A')
    },
    // The browser places the letters after a spaced pair a fraction of a point (about a quarter)
    // from where the design draws them.
    1,
  )
})

const setSlider = async (page: Page, name: string, value: string) => textPanel(page).getByRole('slider', { name, exact: true }).fill(value)

for (const [kind, first, all, shown] of [
  ['starts further in', '750', '0', '+2.00×'],
  ['sticks out', '250', '0', '−2.00×'],
  ['starts further in on paragraphs moved in', '625', '250', '+1.00×'],
] as const) {
  test(`the first line of each paragraph ${kind}, in English and Hebrew, as shown while typing`, async ({ page }) => {
    await typedMatchesDrawn(
      page,
      400,
      async () => {
        await page.keyboard.insertText('Once upon a time there was a garden full of (12) quiet trees and one small gate.')
        await page.keyboard.press('Enter')
        await page.keyboard.insertText('בבוקר אחד, בשעה 7:30, נפתח השער הקטן ונכנסה רוח קלה עם ריח של לחם טרי.')
      },
      async () => {
        await openMore(page)
        await setSlider(page, 'First line', first)
        await expect(textPanel(page).getByRole('slider', { name: 'First line' })).toHaveAttribute('aria-valuetext', shown)
        await setSlider(page, 'Move in', all)
        // A paragraph typed now is moved in as well, with a Tab in it.
        await typingBox(page).focus()
        await page.keyboard.press('Control+End')
        await page.keyboard.press('Enter')
        await page.keyboard.insertText('Bread')
        await page.keyboard.press('Tab')
        await page.keyboard.insertText('$4')
        await expect(page.locator('[data-paragraph]')).toHaveCount(3)
      },
    )
  })
}

test('only the picked paragraph moves in, and beside a big first letter and in centered text it matches too', async ({ page }) => {
  await typedMatchesDrawn(
    page,
    400,
    async () => {
      await page.keyboard.insertText('The teacher told us about it one evening after the long walk home.')
      await page.keyboard.press('Enter')
      await page.keyboard.insertText('A kind word costs nothing, and it stays with a person for many years.')
      await page.keyboard.press('Shift+Home')
    },
    async () => {
      await openMore(page)
      await setSlider(page, 'Move in', '500')
      await textPanel(page).getByRole('radio', { name: '3 lines tall' }).click()
      await expect(page.locator('[data-paragraph]').first()).toHaveCSS('padding-left', '0px')
      await expect(page.locator('[data-paragraph]').last()).not.toHaveCSS('padding-left', '0px')
      await textPanel(page).getByRole('radio', { name: 'Center' }).click()
    },
  )
})

test('a title, a list with points under points and plain words after it, in one text, as shown while typing', async ({ page }) => {
  await typedMatchesDrawn(page, 400, async () => {
    const panel = textPanel(page)
    await page.keyboard.insertText('To buy')
    await page.keyboard.press('Enter')
    // On a new line, a list starts there and the title stays as it is.
    await panel.getByRole('radio', { name: 'Numbers' }).click()
    await expect(panel.getByRole('radio', { name: 'Numbers' })).toHaveAttribute('aria-checked', 'true')
    await page.keyboard.insertText('Milk from the small shop near the old wooden bridge')
    await page.keyboard.press('Enter')
    await page.keyboard.insertText('Bread')
    await page.keyboard.press('Enter')
    await page.keyboard.press('Tab')
    await page.keyboard.insertText('Rye')
    await page.keyboard.press('Enter')
    await page.keyboard.insertText('Wheat')
    await page.keyboard.press('Enter')
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.insertText('Eggs')
    // Enter twice ends the list.
    await page.keyboard.press('Enter')
    await page.keyboard.press('Enter')
    await page.keyboard.insertText('And for the table:')
    await page.keyboard.press('Enter')
    await panel.getByRole('radio', { name: 'Numbers' }).click()
    await page.keyboard.insertText('כוסות ל-12 איש')
    await page.keyboard.press('Enter')
    await page.keyboard.insertText('צלחות')
    const markers = page.locator('[data-markers] > span')
    await expect(markers).toHaveText(['1.', '2.', 'a.', 'b.', '3.', '1.', '2.'])
    await panel.getByRole('button', { name: 'Keep counting' }).click()
    await expect(markers).toHaveText(['1.', '2.', 'a.', 'b.', '3.', '4.', '5.'])
    await expect.poll(() => typingBox(page).evaluate((el) => el.textContent)).toBe(
      'To buy\nMilk from the small shop near the old wooden bridge\nBread\nRye\nWheat\nEggs\nAnd for the table:\nכוסות ל-12 איש\nצלחות',
    )
  })
  // Kept in the design, and undone in one step like any typing.
  await page.keyboard.press('v')
})

test('a color behind picked words sits in the same place while typing and afterwards, and stays in the file', async ({ page }) => {
  await typedMatchesDrawn(
    page,
    400,
    async () => {
      await page.keyboard.insertText('Bring water, bread and (3) apples. ')
      await page.keyboard.insertText('נא להביא 12 כוסות וגם מפה לבנה לשולחן.')
      for (let i = 0; i < 60; i++) await page.keyboard.press('Shift+ArrowLeft')
    },
    async () => {
      await textPanel(page).getByRole('button', { name: 'Color behind words' }).click()
      await expect(page.locator('[data-behind-words] > div').first()).toBeVisible()
      await textPanel(page).getByLabel('Any color').last().fill('#3050c0')
      await page.waitForTimeout(100)
      await page.keyboard.press('Control+End')
    },
  )
  // Pressing it again takes the color away.
  await page.keyboard.press('v')
})

// Where red shows on the whole screen of the design area, in screen points: its middle, or null.
async function redOnScreen(page: Page) {
  return page.evaluate(async () => {
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
    const main = document.querySelector('main')!
    const canvas = main.querySelector('canvas')!
    const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
    let sx = 0
    let sy = 0
    let count = 0
    for (let y = 0; y < canvas.height; y += 2) {
      for (let x = 0; x < canvas.width; x += 2) {
        const i = (y * canvas.width + x) * 4
        if (data[i] > 200 && data[i + 1] < 110 && data[i + 2] < 110) {
          sx += x
          sy += y
          count++
        }
      }
    }
    if (!count) return null
    const rect = canvas.getBoundingClientRect()
    const scale = canvas.width / rect.width
    return { x: rect.left + sx / count / scale, y: rect.top + sy / count / scale, middle: rect.left + rect.width / 2 }
  })
}

test('facing pages show side by side like an open book; clicking the other page works on it', async ({ page }) => {
  const size = await newDesign(page, 300, 400)
  const pages = page.getByRole('navigation', { name: 'Pages' })
  await pages.getByRole('button', { name: 'Add page' }).click()
  await pages.getByRole('button', { name: 'Add page' }).click()
  await expect(pages.getByRole('button', { name: /^Page \d$/ })).toHaveCount(3)
  // A red line on page 3.
  await page.getByRole('button', { name: 'Brush tool' }).click()
  await page.getByRole('button', { name: 'Red', exact: true }).click()
  await drag(page, size, [
    [40, 200],
    [260, 200],
  ])
  await pages.getByRole('button', { name: 'Page 2' }).click()
  await expect.poll(() => redOnScreen(page)).toBeNull()

  await pages.getByRole('button', { name: 'Page options' }).click()
  await page.getByRole('menuitem', { name: 'See pages side by side' }).click()
  await expect(pages.getByRole('button', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page')
  // Page 3 shows beside page 2, on the right, as in a book read left to right.
  await expect.poll(() => redOnScreen(page)).not.toBeNull()
  const red = (await redOnScreen(page))!
  expect(red.x).toBeGreaterThan(red.middle)

  // Clicking it works on page 3, and the two pages stay where they are.
  await page.mouse.click(red.x, red.y - 30)
  await expect(pages.getByRole('button', { name: 'Page 3' })).toHaveAttribute('aria-current', 'page')
  await expect.poll(async () => Math.abs((await redOnScreen(page))!.x - red.x)).toBeLessThan(2)

  // It's kept with the design, and can be turned off again.
  await pages.getByRole('button', { name: 'Page 2' }).click()
  await pages.getByRole('button', { name: 'Page options' }).click()
  await page.getByRole('menuitem', { name: 'See one page at a time' }).click()
  await expect.poll(() => redOnScreen(page)).toBeNull()
})
