import type { Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { newDesign } from './helpers.ts'
import { expect, test } from './setup.ts'

const words = (lang: string): Record<string, string> => JSON.parse(readFileSync(`src/i18n/messages/${lang}.json`, 'utf8'))

// The picker is called "Language: English", in whatever language is showing.
const PICKER = new RegExp(`^(${['Language', ...['he', 'yi', 'es', 'fr'].map((lang) => words(lang)['Language'])].join('|')}): `)

async function pickLanguage(page: Page, name: string) {
  await page.getByRole('button', { name: PICKER }).click()
  await page.getByRole('menuitemradio', { name }).click()
}

test('Hebrew turns the whole app right to left, and stays picked', async ({ page }) => {
  const he = words('he')
  await newDesign(page)
  await pickLanguage(page, 'עברית')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.locator('html')).toHaveAttribute('lang', 'he')
  await expect(page.getByRole('button', { name: he['{tool} tool'].replace('{tool}', he['Arrange']) })).toBeVisible()
  // The tool bar sits on the right side in a right-to-left layout.
  const dock = await page.getByRole('button', { name: he['{tool} tool'].replace('{tool}', he['Brush']) }).boundingBox()
  const width = page.viewportSize()!.width
  expect(dock!.x).toBeGreaterThan(width / 2)

  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await pickLanguage(page, 'English')
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
  await expect(page.getByRole('heading', { name: 'What are you making today?' })).toBeVisible()
})

for (const [lang, name] of [['yi', 'אידיש'], ['es', 'Español'], ['fr', 'Français']] as const) {
  test(`${name} can be picked and the tools are named in it`, async ({ page }) => {
    const list = words(lang)
    await newDesign(page)
    await pickLanguage(page, name)
    await expect(page.locator('html')).toHaveAttribute('lang', lang)
    await expect(page.getByRole('button', { name: list['{tool} tool'].replace('{tool}', list['Curve']) })).toBeVisible()
  })
}

test('a file that cannot be opened is explained in Hebrew too', async ({ page }) => {
  await newDesign(page)
  await pickLanguage(page, 'עברית')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') })
  await expect(page.getByRole('alert')).toContainText('אינו תמונה או פרויקט של Pixel Studio')
  await expect(page.getByRole('alert')).toContainText('notes.txt')
})

test('in Hebrew, left stays on the left, arrow keys go the way they point, and new layers are named in Hebrew', async ({ page }) => {
  const he = words('he')
  await newDesign(page)
  await pickLanguage(page, 'עברית')

  // The brushes: the next one is on the left.
  await page.getByRole('button', { name: he['Brushes: {brush}'].split('{')[0] }).click()
  const brushes = page.getByRole('radiogroup', { name: he['Ready-made brushes'] }).getByRole('radio')
  await brushes.nth(1).focus()
  const before = (await brushes.nth(1).boundingBox())!
  await page.keyboard.press('ArrowLeft')
  const after = await page.evaluate(() => document.activeElement!.getBoundingClientRect().x)
  expect(after).toBeLessThan(before.x)
  await page.keyboard.press('Escape')

  // A new layer, and lining it up with the page.
  await page.getByRole('button', { name: he['New layer'] }).first().click()
  const layers = page.getByRole('list', { name: he['Layer list'] })
  await expect(layers).toContainText(`${he['Drawing']} 1`)

  // The way words line up: left is on the left.
  await page.keyboard.press('t')
  const choice = (name: string) => page.getByRole('radio', { name: he[name], exact: true })
  const [left, right] = [(await choice('Line up left').boundingBox())!, (await choice('Line up right').boundingBox())!]
  expect(left.x).toBeLessThan(right.x)
})
