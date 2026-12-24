import { addPlainPhoto, menuChoice, newDesign } from './helpers.ts'
import { expect, test } from './setup.ts'

// Only what helps right now is on the screen, and the everyday things are the easy ones to find.

test('the menu is one short list, and each topic holds a short list too', async ({ page }) => {
  await newDesign(page)
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  const menu = page.getByRole('menu', { name: 'Menu', exact: true })
  expect(await menu.getByRole('menuitem').count()).toBeLessThanOrEqual(16)
  const topics = menu.locator('[data-topic]')
  for (let i = 0; i < (await topics.count()); i++) {
    await topics.nth(i).click()
    const topic = menu.getByRole('menu')
    const count = await topic.getByRole('menuitem').count()
    expect(count, `${await topic.getAttribute('aria-label')}`).toBeGreaterThan(1)
    expect(count, `${await topic.getAttribute('aria-label')}`).toBeLessThanOrEqual(18)
  }
})

test('a picked photo shows big buttons for it, and no colors that would do nothing', async ({ page }) => {
  await newDesign(page)
  await page.keyboard.press('v')
  await expect(page.getByRole('region', { name: 'Color', exact: true })).toBeVisible()
  await addPlainPhoto(page, 'sky', 200, 150, '#3b82f6')
  const panel = page.getByRole('region', { name: 'Photo', exact: true })
  await expect(panel.getByRole('button', { name: 'Remove background' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Color', exact: true })).toHaveCount(0)
  await expect(panel.getByRole('button', { name: 'Clean up a scan' })).toHaveCount(0)
  await panel.getByRole('button', { name: 'More for photos' }).click()
  await expect(panel.getByRole('button', { name: 'Clean up a scan' })).toBeVisible()
  await panel.getByRole('button', { name: 'Light and colors' }).click()
  await expect(page.getByRole('button', { name: 'Adjust tool' })).toHaveAttribute('aria-pressed', 'true')
})

test('the Color panel steps aside for tools that use no color, and comes back', async ({ page }) => {
  await newDesign(page)
  const color = page.getByRole('region', { name: 'Color', exact: true })
  await expect(color).toBeVisible()
  for (const key of ['e', 'c', 'h']) {
    await page.keyboard.press(key)
    await expect(color).toHaveCount(0)
  }
  await page.keyboard.press('b')
  await expect(color).toBeVisible()
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('words, photos and shapes are in reach without sliding, and menu topics have a way back', async ({ page }) => {
    await newDesign(page, 300, 300)
    await page.getByRole('navigation', { name: 'Tools' }).evaluate((nav) => (nav.scrollLeft = 0))
    for (const name of ['Arrange tool', 'Text tool', 'Add a photo', 'Shapes tool']) {
      const box = (await page.getByRole('navigation', { name: 'Tools' }).getByRole('button', { name }).boundingBox())!
      expect(box.x + box.width, name).toBeLessThanOrEqual(390)
    }
    await expect(await menuChoice(page, 'Add a table')).toBeVisible()
    await page.getByRole('menuitem', { name: 'Back to the menu' }).click()
    await expect(page.getByRole('menuitem', { name: 'New design…' })).toBeVisible()
    await expect(page.getByRole('menuitem', { name: 'Add a table' })).toHaveCount(0)
  })
})
