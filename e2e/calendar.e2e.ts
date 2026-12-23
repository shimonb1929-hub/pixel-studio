import type { Page } from '@playwright/test'
import { newDesign, screenPoint } from './helpers.ts'
import { expect, test } from './setup.ts'

async function openCalendar(page: Page) {
  await page.keyboard.press('t')
  await page.getByRole('toolbar').getByRole('button', { name: 'Calendar' }).click()
  return page.getByRole('dialog', { name: 'Add a calendar' })
}

test('a month with Hebrew dates and holidays goes on the page, and a day can be written in', async ({ page }) => {
  const size = await newDesign(page, 800, 600)
  const dialog = await openCalendar(page)
  await dialog.getByLabel('Year', { exact: true }).fill('2026')
  await dialog.getByLabel('Month', { exact: true }).selectOption({ label: 'September' })
  await dialog.getByText('Hebrew dates too').click()
  await dialog.getByRole('radiogroup', { name: 'Jewish holidays' }).getByRole('radio', { name: 'Outside Israel' }).click()
  await dialog.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(page.getByRole('toolbar')).toContainText('September 2026')

  // A double-click on the first day, Tuesday, September 1, writes in it.
  const day = await screenPoint(page, size, 294, 165)
  await page.mouse.dblclick(day.x, day.y)
  const typing = page.locator('[role="textbox"][contenteditable]')
  await expect(typing).toContainText('1 · י״ט אלול')
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Trip')
  await page.keyboard.press('Escape')

  // Rows can be made taller, with the words where you like.
  const table = page.getByRole('region', { name: 'Table', exact: true })
  await expect(table.getByRole('radio', { name: 'Words at the top' })).toBeChecked()
  await table.getByRole('radio', { name: 'Words at the bottom' }).click()
  await expect(table.getByRole('radio', { name: 'Words at the bottom' })).toBeChecked()
  await table.getByRole('slider', { name: 'Row height' }).press('Home')
  await expect(table.getByRole('radio', { name: 'Words at the bottom' })).toHaveCount(0)
})

test('a Hebrew leap year makes thirteen pages, taken back with one undo', async ({ page }) => {
  await newDesign(page, 800, 600)
  const dialog = await openCalendar(page)
  await dialog.getByRole('radio', { name: 'A page for each month' }).click()
  await dialog.getByRole('radio', { name: 'Hebrew months' }).click()
  await dialog.getByLabel('Year', { exact: true }).fill('5787')
  await dialog.getByLabel('First month', { exact: true }).selectOption({ label: 'Tishrei' })
  await expect(dialog).toContainText('the first of 13 pages')
  await dialog.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(page.getByText('The calendar has 13 pages.')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Page \d+$/ })).toHaveCount(13)
  await expect(page.getByRole('toolbar')).toContainText('Tishrei 5787')
  await page.getByRole('button', { name: 'Page 13', exact: true }).click()
  await expect(page.getByRole('button', { name: /Layer: Elul 5787/ }).first()).toBeVisible()
  await page.keyboard.press('Control+z')
  await expect(page.getByRole('button', { name: 'Page 13', exact: true })).toHaveCount(0)
})
