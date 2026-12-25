import type { Page } from '@playwright/test'
import { fromMenu, newDesign } from './helpers.ts'
import { expect, test } from './setup.ts'

const pages = (page: Page) => page.getByRole('navigation', { name: 'Pages' }).getByRole('button', { name: /^Page \d+$/ })
const layers = (page: Page) => page.getByRole('list', { name: 'Layer list' }).getByRole('button', { name: /^Layer: / })
const fill = (page: Page) => page.getByRole('dialog', { name: 'Fill in the words' })
const ideas = (page: Page) => page.getByRole('dialog', { name: 'Booklet or sheet' })

const lines = (words: string, count: number) => Array.from({ length: count }, (_, i) => `${i + 1}. ${words}`).join('\n')
const NEWS = 'There is news from town this week, and here is all that people should know about it.'

async function newBooklet(page: Page, idea = 'Two columns', more?: () => Promise<void>) {
  await page.getByRole('button', { name: /^Booklet or sheet/ }).click()
  await ideas(page).getByRole('radio', { name: idea }).click()
  await more?.()
  await ideas(page).getByRole('button', { name: 'Use this layout' }).click()
  await expect(ideas(page)).toHaveCount(0)
}

async function openFill(page: Page) {
  await page.getByRole('navigation', { name: 'Pages' }).getByRole('button', { name: 'Fill in the words' }).click()
  await expect(fill(page)).toBeVisible()
}

test('a weekly booklet: pick an idea, fill it in, and make the next one with new words', async ({ page }) => {
  await newBooklet(page)
  await expect(pages(page)).toHaveCount(4)

  await openFill(page)
  // The places wait empty for the real words.
  await expect(fill(page).getByRole('textbox', { name: 'Main title' })).toHaveValue('')
  await fill(page).getByRole('textbox', { name: 'Main title' }).fill('Town News, Issue 12')
  await fill(page).getByRole('textbox', { name: 'Long text' }).fill(lines(NEWS, 60))
  await fill(page).getByRole('button', { name: 'Put them in' }).click()
  await expect(page.getByText('The words are in.')).toBeVisible()
  await expect(pages(page)).toHaveCount(4)

  // One undo takes all the words out again, and redo puts them back.
  await page.keyboard.press('Control+z')
  await openFill(page)
  await expect(fill(page).getByRole('textbox', { name: 'Main title' })).toHaveValue('')
  await page.keyboard.press('Escape')
  await expect(fill(page)).toHaveCount(0)
  await page.getByRole('button', { name: /^Redo/ }).click()

  // Next week: a new one counts on by itself, and far fewer words need fewer pages.
  await openFill(page)
  await expect(fill(page).getByRole('radio', { name: 'A new one' })).toBeChecked()
  await expect(fill(page).getByRole('textbox', { name: 'Main title' })).toHaveValue('Town News, Issue 13')
  await fill(page).getByRole('textbox', { name: 'Long text' }).fill(lines(NEWS, 5))
  await fill(page).getByRole('radio', { name: 'Fit the pages' }).click()
  await expect(fill(page).getByRole('status')).toContainText('3 pages aren’t needed and go.')
  await fill(page).getByRole('button', { name: 'Make the new one' }).click()
  await expect(page.getByText('“Booklet 2” is ready.')).toBeVisible()
  await expect(pages(page)).toHaveCount(0)

  // Both are kept, and the next one can start right from the first screen.
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  await page.reload()
  const mine = page.getByRole('region', { name: 'Your designs' })
  await expect(mine.getByRole('button', { name: /^Open Booklet/ })).toHaveCount(2)
  await mine.getByRole('button', { name: 'Open Booklet', exact: true }).click()
  await expect(pages(page)).toHaveCount(4)
  await openFill(page)
  await expect(fill(page).getByRole('textbox', { name: 'Long text' })).toHaveValue(lines(NEWS, 60))
})

test('more words than fit get more pages, with the same columns and page numbers', async ({ page }) => {
  await newBooklet(page, 'Like a newspaper')
  await openFill(page)
  await fill(page).getByRole('textbox', { name: 'Long text' }).fill(lines(NEWS, 400))
  await expect(fill(page).getByRole('status')).toContainText('pages are added')
  await fill(page).getByRole('button', { name: 'Put them in' }).click()
  await expect.poll(() => pages(page).count()).toBeGreaterThan(5)
  await pages(page).nth(4).click()
  await expect(layers(page).filter({ hasText: 'Page number' })).toHaveCount(1)
  await expect(layers(page)).toHaveCount(4)
})

test('a Yiddish booklet reads from the right, also when it was planned from the left', async ({ page }) => {
  await newBooklet(page, 'Like a newspaper')
  await openFill(page)
  await fill(page).getByRole('textbox', { name: 'Long text' }).fill(lines('דא קומען אריין די נייעס פון די וואך, מיט 25 נומערן אינמיטן.', 90))
  await fill(page).getByRole('button', { name: 'Put them in' }).click()
  await expect(page.getByText('The words are in.')).toBeVisible()
  // The first box is now the one on the right: its words start with number 1.
  const main = (await page.getByRole('main').boundingBox())!
  await page.mouse.click(main.x + main.width / 2 + 95, main.y + main.height / 2 + 20)
  await expect(page.getByRole('region', { name: 'Text' }).getByRole('note')).toContainText('Box 1 of')
})

test('typing over sample words on the page puts the real ones in their place', async ({ page }) => {
  await newBooklet(page, 'Like a book')
  const main = (await page.getByRole('main').boundingBox())!
  await page.mouse.dblclick(main.x + main.width / 2, main.y + main.height / 2)
  await expect(page.getByRole('textbox', { name: 'Type your text' })).toBeFocused()
  await page.keyboard.insertText('My own words')
  await page.keyboard.press('Escape')
  await openFill(page)
  await expect(fill(page).getByRole('textbox', { name: 'Long text' })).toHaveValue('My own words')
})

test('a layout kept as mine asks for new words when it is used', async ({ page }) => {
  await newBooklet(page, 'A box at the bottom')
  await openFill(page)
  await fill(page).getByRole('button', { name: 'Keep as my layout' }).click()
  await expect(page.getByText(/is saved as your layout/)).toBeVisible()
  await page.keyboard.press('Escape')
  await fromMenu(page, 'Ready layouts')
  const all = page.getByRole('dialog', { name: 'Ready layouts' })
  await all.getByRole('tab', { name: 'Mine' }).click()
  await all.getByRole('button', { name: 'Use this layout' }).click()
  await expect(fill(page).getByLabel('Words at the bottom', { exact: true })).toHaveValue('')
})

test('an idea can go on an empty page of the open design, and one undo takes it off', async ({ page }) => {
  await newDesign(page, 300, 400)
  await fromMenu(page, 'Booklet or sheet…')
  await expect(ideas(page).getByRole('radio', { name: 'This design' })).toBeChecked()
  await ideas(page).getByRole('radio', { name: 'Boxes' }).click()
  await ideas(page).getByRole('radio', { name: '2', exact: true }).click()
  await ideas(page).getByRole('button', { name: 'Use this layout' }).click()
  await expect(pages(page)).toHaveCount(2)
  await page.keyboard.press('Control+z')
  await expect(pages(page)).toHaveCount(0)
})
