import type { Page } from '@playwright/test'
import { drag, newDesign, screenPoint, type Size } from './helpers.ts'
import { expect, test } from './setup.ts'

const layerNames = (page: Page) => page.getByRole('list', { name: 'Layer list' }).getByRole('button', { name: /^Layer: / }).allTextContents()
const textPanel = (page: Page) => page.getByRole('region', { name: 'Text' })

const STORY = 'Once there was a small boat that sailed every morning across the calm blue lake to bring bread and milk to the village on the far shore'

// Whether anything is drawn (not white) in a part of the design.
async function hasInk(page: Page, size: Size, x: number, y: number, width: number, height: number) {
  return page.evaluate(
    ([w, h, rx, ry, rw, rh]) => {
      const main = document.querySelector('main')!
      const canvas = main.querySelector('canvas')!
      const dpr = devicePixelRatio
      const left = Math.round(((main.clientWidth - w) / 2) * dpr)
      const top = Math.round(((main.clientHeight - h) / 2) * dpr)
      const data = canvas.getContext('2d')!.getImageData(left + Math.round(rx * dpr), top + Math.round(ry * dpr), Math.round(rw * dpr), Math.round(rh * dpr)).data
      for (let i = 0; i < data.length; i += 4) if (765 - data[i] - data[i + 1] - data[i + 2] > 240) return true
      return false
    },
    [size.width, size.height, x, y, width, height] as const,
  )
}

async function writeStory(page: Page, size: Size) {
  await page.keyboard.press('t')
  await drag(page, size, [
    [20, 20],
    [180, 40],
  ])
  await page.keyboard.type(STORY)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Arrange tool' })).toHaveAttribute('aria-pressed', 'true')
}

test('text runs on into another box, and comes back when the box is taken away', async ({ page }) => {
  const size = await newDesign(page, 400, 300)
  await writeStory(page, size)
  await expect.poll(() => hasInk(page, size, 200, 0, 200, 300)).toBe(false)

  await textPanel(page).getByRole('button', { name: 'Continue in another box' }).click()
  // The new box is beside the first one, picked, and holds the rest of the story.
  expect(await layerNames(page)).toHaveLength(2)
  await expect(textPanel(page).getByRole('note')).toContainText('Box 2 of 2')
  await expect.poll(() => hasInk(page, size, 200, 0, 200, 300)).toBe(true)
  // The first box kept only its top half.
  await expect.poll(() => hasInk(page, size, 0, 200, 190, 100)).toBe(false)

  // The two boxes look the same: a new size changes both.
  await textPanel(page).getByLabel('Text size in pixels').fill('12')
  await page.keyboard.press('Tab')
  await page.getByRole('button', { name: /^Layer: / }).last().click()
  await expect(textPanel(page).getByLabel('Text size in pixels')).toHaveValue('12')

  // Taking the second box away puts every word back in the first.
  await page.getByRole('button', { name: /^Layer: / }).first().click()
  await page.keyboard.press('Delete')
  expect(await layerNames(page)).toHaveLength(1)
  await expect(textPanel(page).getByRole('note')).toHaveCount(0)
  await expect.poll(() => hasInk(page, size, 200, 0, 200, 300)).toBe(false)

  // Undo brings the second box back.
  await page.keyboard.press('Control+z')
  expect(await layerNames(page)).toHaveLength(2)
})

test('typing in the first box pushes words on into the next one', async ({ page }) => {
  const size = await newDesign(page, 400, 300)
  await writeStory(page, size)
  await textPanel(page).getByRole('button', { name: 'Continue in another box' }).click()
  await expect.poll(() => hasInk(page, size, 200, 0, 200, 300)).toBe(true)
  const lastName = (await layerNames(page))[0]

  // Pick the first box and type more words at its start.
  const first = await screenPoint(page, size, 40, 30)
  await page.mouse.dblclick(first.x, first.y)
  await expect(page.getByRole('textbox', { name: 'Type your text' })).toBeFocused()
  await page.keyboard.press('Control+Home')
  await page.keyboard.type('Long long ago, ')
  await page.keyboard.press('Escape')
  // The story still starts in box one and runs on, so the second box now starts further on.
  expect(await layerNames(page)).toHaveLength(2)
  expect((await layerNames(page))[0]).not.toBe(lastName)
})

test('Hebrew runs on into a box on its left, like newspaper columns', async ({ page }) => {
  const size = await newDesign(page, 400, 300)
  await page.keyboard.press('t')
  await drag(page, size, [
    [220, 20],
    [380, 40],
  ])
  await page.keyboard.type('היה היה פעם סירה קטנה ששטה כל בוקר על פני האגם הכחול והשקט כדי להביא לחם וחלב לכפר שעל החוף השני')
  await page.keyboard.press('Escape')
  await expect.poll(() => hasInk(page, size, 0, 0, 200, 300)).toBe(false)
  await textPanel(page).getByRole('button', { name: 'Continue in another box' }).click()
  await expect.poll(() => hasInk(page, size, 0, 0, 200, 300)).toBe(true)
  // What's left of the first box keeps the beginning: its bottom is now free.
  await expect.poll(() => hasInk(page, size, 210, 220, 190, 80)).toBe(false)
})

const pageButtons = (page: Page) => page.getByRole('navigation', { name: 'Pages' }).getByRole('button', { name: /^Page \d+$/ })

test('a long text goes on over as many new pages as it needs, and keeps running through them', async ({ page }) => {
  const size = await newDesign(page, 400, 300)
  await page.keyboard.press('t')
  await drag(page, size, [
    [40, 40],
    [360, 60],
  ])
  const words = Array.from({ length: 220 }, (_, i) => `word${i + 1}`).join(' ')
  await page.keyboard.insertText(words)
  await page.keyboard.press('Escape')
  await expect(pageButtons(page)).toHaveCount(0)
  await textPanel(page).getByRole('button', { name: 'Go on over new pages' }).click()
  const count = await pageButtons(page).count()
  expect(count).toBeGreaterThan(3)
  await expect(page.getByText(`Added ${count - 1} pages.`)).toBeVisible()
  await expect(textPanel(page).getByRole('note')).toContainText(`Box 1 of ${count}`)
  await expect(textPanel(page).getByRole('button', { name: 'Go on over new pages' })).toHaveCount(0)
  // The first page keeps its bottom margin; the next has words from its top margin on.
  expect(await hasInk(page, size, 40, 262, 320, 38)).toBe(false)

  // Every word is in the story once, whichever box shows it.
  await page.keyboard.press('ControlOrMeta+f')
  const find = page.getByRole('dialog', { name: 'Find and change words' })
  await find.getByLabel('Find', { exact: true }).fill('word220')
  await expect(find).toContainText(`page ${count}`)
  await page.keyboard.press('Escape')

  // Taking a page away gives its words to the other pages.
  await pageButtons(page).nth(1).click()
  await page.getByRole('navigation', { name: 'Pages' }).getByRole('button', { name: 'Page options' }).click()
  await page.getByRole('menuitem', { name: 'Delete this page' }).click()
  await expect(pageButtons(page)).toHaveCount(count - 1)
  await page.getByRole('button', { name: /^Layer: / }).click()
  await expect(textPanel(page).getByRole('note')).toContainText(`Box 2 of ${count - 1}`)

  // One step back for the page, one for all the new pages.
  await page.keyboard.press('ControlOrMeta+z')
  await expect(pageButtons(page)).toHaveCount(count)
  await page.keyboard.press('ControlOrMeta+z')
  await expect(pageButtons(page)).toHaveCount(0)
})

test('a numbered list that runs on into another box keeps counting there', async ({ page }) => {
  const size = await newDesign(page, 400, 300)
  await page.keyboard.press('t')
  await drag(page, size, [
    [20, 20],
    [180, 40],
  ])
  await page.keyboard.insertText(Array.from({ length: 6 }, (_, i) => `point ${i + 1}`).join('\n'))
  await textPanel(page).getByRole('radiogroup', { name: 'List' }).getByRole('radio', { name: 'Numbers' }).click()
  await page.keyboard.press('Escape')
  await textPanel(page).getByRole('button', { name: 'Continue in another box' }).click()
  await expect(textPanel(page).getByRole('note')).toContainText('Box 2 of 2')

  // Typing in the second box shows the numbers it has on the page.
  await page.keyboard.press('Enter')
  const editor = page.getByRole('textbox', { name: 'Type your text' })
  const first = Number((await editor.innerText()).match(/point (\d)/)![1])
  expect(first).toBeGreaterThan(1)
  await expect(page.locator('[data-markers] > span').first()).toHaveText(`${first}.`)
})
