import type { Page } from '@playwright/test'
import { addPlainPhoto, clickAt, designPixel, drag, expectColor, expectPickedSize, fromMenu, menuChoice, newDesign, screenPoint, type Size } from './helpers.ts'
import { expect, test } from './setup.ts'

// What is open over the design (a menu, a window, a card trying something out) keeps its own keys, and
// nothing that was being tried out gets lost on the way to something else.

const BLUE: [number, number, number] = [59, 91, 253]

const layerNames = (page: Page) => page.getByRole('list', { name: 'Layer list' }).getByRole('button', { name: /^Layer: / }).allTextContents()
const undo = (page: Page) => page.getByRole('button', { name: 'Undo', exact: true })
const color = (page: Page) => page.getByRole('region', { name: 'Color', exact: true })
const copies = (page: Page) => page.getByRole('region', { name: 'Make copies' })
const typingBox = (page: Page) => page.getByRole('textbox', { name: 'Type your text' })

async function rectangle(page: Page, size: Size, from: [number, number], to: [number, number]) {
  await page.keyboard.press('u')
  await drag(page, size, [from, to])
}

async function words(page: Page, size: Size, x: number, y: number) {
  await page.keyboard.press('t')
  await clickAt(page, size, x, y)
  await page.keyboard.type('Hello')
  await page.keyboard.press('Escape')
  await page.keyboard.press('v')
}

// On a phone the Layers list isn't there to wait for.
async function addPhoto(page: Page) {
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 80
    canvas.getContext('2d')!.fillRect(0, 0, 80, 80)
    return canvas.toDataURL().split(',')[1]
  })
  const chooser = page.waitForEvent('filechooser')
  await fromMenu(page, 'Add a photo…')
  await (await chooser).setFiles({ name: 'dark.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') })
  await expect(page.getByRole('group', { name: 'Panels' }).getByRole('button', { name: 'Photo' })).toBeVisible()
}

async function search(page: Page, name: string) {
  await page.keyboard.press('Control+k')
  await page.getByRole('combobox', { name: 'What do you want to do?' }).fill(name)
  await page.keyboard.press('Enter')
}

async function rightClick(page: Page, size: Size, x: number, y: number) {
  const at = await screenPoint(page, size, x, y)
  await page.mouse.click(at.x, at.y, { button: 'right' })
}

test('keys pressed in an open menu never change the design behind it', async ({ page }) => {
  const size = await newDesign(page)
  await rectangle(page, size, [100, 100], [160, 160])

  await rightClick(page, size, 130, 130)
  const short = page.getByRole('menu', { name: 'Things you can do' })
  await expect(short).toBeVisible()
  for (const key of ['ArrowRight', 'ArrowRight', 'Delete', 'b']) await page.keyboard.press(key)
  await expect(short).toBeVisible()
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  for (const key of ['ArrowRight', 'Delete', 'Backspace', 'b']) await page.keyboard.press(key)
  await page.keyboard.press('Escape')

  expect(await layerNames(page)).toEqual(['Rectangle 1'])
  await expect(page.getByRole('button', { name: 'Arrange tool' })).toHaveAttribute('aria-pressed', 'true')
  // It never moved.
  expectColor(await designPixel(page, size, 101, 130), BLUE)
  await expectPickedSize(page, 60, 60)
})

test('Enter and Space choose from the Menu, also with words picked', async ({ page }) => {
  const size = await newDesign(page)
  await words(page, size, 100, 100)
  for (const key of ['Enter', 'Space']) {
    await page.getByRole('button', { name: 'Menu', exact: true }).click()
    await page.keyboard.press(key)
    // The first choice, and not typing in the picked words.
    await expect(page.getByRole('dialog', { name: 'New design' })).toBeVisible()
    await expect(typingBox(page)).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
})

test('keys pressed in a window never change the design behind it', async ({ page }) => {
  await newDesign(page)
  await addPlainPhoto(page, 'sky', 100, 100, '#ef4444')
  await fromMenu(page, /^Turn into shapes/)
  const dialog = page.getByRole('dialog', { name: 'Turn into shapes' })
  await dialog.getByRole('heading').click()
  await page.keyboard.press('Delete')
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  expect(await layerNames(page)).toEqual(['sky'])
})

test('a key that does something closes the right-click menu', async ({ page }) => {
  const size = await newDesign(page)
  await rectangle(page, size, [100, 100], [160, 160])
  await rightClick(page, size, 130, 130)
  await page.keyboard.press('Control+x')
  await expect(page.getByRole('menu')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Layer: Rectangle 1' })).toHaveCount(0)
})

test('the Menu starts from its first list again after a click elsewhere', async ({ page }) => {
  await newDesign(page)
  await menuChoice(page, 'Add a table')
  await page.mouse.click(700, 850)
  await expect(page.getByRole('menu')).toHaveCount(0)
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await expect(page.locator('[data-topic][aria-expanded="true"]')).toHaveCount(0)
})

test.describe('in a low window', () => {
  test.use({ viewport: { width: 1300, height: 480 } })

  test('the wheel scrolls the right-click menu instead of closing it', async ({ page }) => {
    const size = await newDesign(page, 300, 200)
    await rectangle(page, size, [20, 20], [160, 160])
    await rightClick(page, size, 40, 40)
    const menu = page.getByRole('menu')
    const box = (await menu.boundingBox())!
    await page.mouse.move(box.x + 40, box.y + 60)
    await page.mouse.wheel(0, 200)
    await expect.poll(() => menu.evaluate((element) => element.scrollTop)).toBeGreaterThan(0)
    // Turned over the design, it closes as before.
    await page.mouse.move(box.x > 500 ? 200 : 900, 300)
    await page.mouse.wheel(0, 50)
    await expect(menu).toHaveCount(0)
  })
})

test('Esc and Enter on the copies card do just that', async ({ page }) => {
  const size = await newDesign(page)
  await rectangle(page, size, [20, 20], [60, 60])
  await rectangle(page, size, [100, 20], [140, 60])
  await page.keyboard.press('Control+a')
  await fromMenu(page, /^Make copies/)
  await expect(copies(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(copies(page)).toHaveCount(0)
  // Both are still picked.
  await expect(page.getByRole('button', { name: /^Layer: Rectangle/, pressed: true })).toHaveCount(2)

  await words(page, size, 100, 200)
  await fromMenu(page, /^Make copies/)
  await expect(copies(page)).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(copies(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Kept together:/ })).toHaveCount(1)
  await expect(typingBox(page)).toHaveCount(0)
})

test('copies being shown are kept when something else is picked, or when they are dragged', async ({ page }) => {
  const size = await newDesign(page)
  await rectangle(page, size, [20, 20], [60, 60])
  await rectangle(page, size, [300, 220], [340, 260])
  await page.keyboard.press('v')
  await clickAt(page, size, 40, 40)
  await fromMenu(page, /^Make copies/)
  // A click on one of the copies changes nothing yet.
  await clickAt(page, size, 80, 40)
  await expect(copies(page)).toBeVisible()
  await clickAt(page, size, 320, 240)
  await expect(copies(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Kept together:/ })).toHaveCount(1)
  expectColor(await designPixel(page, size, 80, 40), BLUE)
  await expect(page.getByRole('button', { name: 'Layer: Rectangle 2' })).toHaveAttribute('aria-pressed', 'true')

  await page.keyboard.press('Control+z')
  await clickAt(page, size, 40, 40)
  await fromMenu(page, /^Make copies/)
  await page.keyboard.down('Control')
  await drag(page, size, [[80, 40], [80, 140]])
  await page.keyboard.up('Control')
  await expect(copies(page)).toHaveCount(0)
  // The original and its copies went along.
  expectColor(await designPixel(page, size, 40, 140), BLUE)
  expectColor(await designPixel(page, size, 80, 140), BLUE)
})

test('a collage being tried out is kept when another tool is taken', async ({ page }) => {
  await newDesign(page)
  await addPlainPhoto(page, 'a', 100, 100, '#ef4444')
  await addPlainPhoto(page, 'b', 100, 100, '#22c55e')
  await fromMenu(page, /^Photo collage/)
  const card = page.getByRole('region', { name: 'Photo collage' })
  await expect(card).toBeVisible()
  await page.keyboard.press('b')
  await expect(card).toHaveCount(0)
  await undo(page).hover()
  await expect(page.getByRole('tooltip')).toContainText('Undo photo collage')
  // One step, not two.
  await page.keyboard.press('Control+z')
  await undo(page).hover()
  await expect(page.getByRole('tooltip')).not.toContainText('Undo photo collage')
})

test('Undo is ready in the bar and the Menu while something is being tried out', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('p')
  await clickAt(page, size, 50, 50)
  await clickAt(page, size, 150, 50)
  await expect(undo(page)).not.toHaveAttribute('aria-disabled', 'true')
  await undo(page).click()
  await undo(page).click()

  await page.keyboard.press('c')
  await drag(page, size, [[400, 300], [300, 200]])
  const startOver = page.getByRole('toolbar').getByRole('button', { name: 'Start over' })
  await expect(startOver).not.toHaveAttribute('aria-disabled', 'true')
  await fromMenu(page, /^Undo/)
  await expect(startOver).toHaveAttribute('aria-disabled', 'true')
})

test('several picked things can go to the front while one of them is there already', async ({ page }) => {
  const size = await newDesign(page)
  for (const x of [20, 100, 200]) await rectangle(page, size, [x, 20], [x + 40, 60])
  await page.keyboard.press('v')
  await clickAt(page, size, 40, 40)
  await clickAt(page, size, 220, 40, ['Shift'])
  await page.getByRole('group', { name: 'Quick choices for what is picked' }).getByRole('button', { name: 'To front' }).click()
  expect(await layerNames(page)).toEqual(['Rectangle 3', 'Rectangle 1', 'Rectangle 2'])
  await expect(page.getByRole('group', { name: 'Quick choices for what is picked' }).getByRole('button', { name: 'To front' })).toHaveCount(0)
})

test('no colors that would do nothing: with several photos, or after changing a color everywhere', async ({ page }) => {
  const size = await newDesign(page)
  await addPlainPhoto(page, 'a', 60, 60, '#ef4444')
  await rectangle(page, size, [20, 20], [60, 60])
  await page.keyboard.press('v')
  await clickAt(page, size, 40, 40)
  await color(page).getByRole('button', { name: 'Keep this color' }).click()
  await color(page).getByRole('button', { name: /^Change it everywhere/ }).click()
  await clickAt(page, size, 200, 150)
  await expect(page.getByRole('button', { name: 'Layer: a' })).toHaveAttribute('aria-pressed', 'true')
  await expect(color(page)).toHaveCount(0)
  await addPlainPhoto(page, 'b', 60, 60, '#22c55e')
  await page.getByRole('button', { name: 'Layer: a' }).click({ modifiers: ['Shift'] })
  await expect(page.getByRole('button', { name: /^Layer: /, pressed: true })).toHaveCount(2)
  await expect(color(page)).toHaveCount(0)
})

test('in Hebrew, the arrow keys go the way they point in the round corners menu', async ({ page }) => {
  await newDesign(page)
  await addPlainPhoto(page, 'a', 100, 100, '#ef4444')
  await page.getByRole('button', { name: /^Language/ }).click()
  await page.getByRole('menuitemradio', { name: 'עברית' }).click()
  await page.getByRole('toolbar').getByRole('button', { name: 'פינות מעוגלות', exact: true }).click()
  const focused = page.locator('[role="menuitemradio"]:focus')
  const x = async () => (await focused.boundingBox())!.x
  for (let i = 0; i < 2; i++) {
    const before = await x()
    await page.keyboard.press('ArrowLeft')
    expect(await x()).toBeLessThan(before)
  }
})

test('a helper showing its result leaves Enter and Esc to the button or menu in use, and Undo takes back just that', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('u')
  // Alt places them freely, so they don't line up by themselves.
  await page.keyboard.down('Alt')
  await drag(page, size, [[40, 40], [240, 80]])
  await page.keyboard.up('Alt')
  await page.keyboard.press('u')
  await page.keyboard.down('Alt')
  await drag(page, size, [[42, 150], [122, 190]])
  await page.keyboard.up('Alt')
  await page.keyboard.press('v')
  const bar = page.getByRole('dialog', { name: 'Tidy the whole page' })
  const tidy = async () => {
    await search(page, 'Tidy the whole page')
    await expect(bar).toBeVisible()
  }
  await tidy()

  // Esc closes just the open menu.
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('menu')).toHaveCount(0)
  await expect(bar).toBeVisible()

  await page.keyboard.press('Control+z')
  await expect(bar).toHaveCount(0)
  expect(await layerNames(page)).toHaveLength(2)

  // Cancel reached with the keys cancels.
  await tidy()
  await page.keyboard.press('Tab')
  await bar.getByRole('button', { name: 'Cancel' }).focus()
  await page.keyboard.press('Enter')
  await expect(bar).toHaveCount(0)
  await undo(page).hover()
  await expect(page.getByRole('tooltip')).toContainText('Undo draw')
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('choices made in the panels open them', async ({ page }) => {
    const size = await newDesign(page, 300, 300)
    await rectangle(page, size, [20, 100], [120, 200])
    const sheet = page.getByRole('complementary', { name: 'Panels' })
    const close = () => sheet.getByRole('button', { name: 'Close panels' }).click()

    await fromMenu(page, /^Shadow, glow or outline/)
    await expect(sheet.getByRole('region', { name: 'Effects' })).toBeInViewport()
    await close()
    await fromMenu(page, 'Letters and signs')
    await expect(sheet.getByRole('region', { name: 'Letters and signs' })).toBeInViewport()
    await close()
    await fromMenu(page, 'Color the page')
    await expect(sheet.getByRole('tab', { name: 'Page' })).toBeVisible()
    await close()

    await addPhoto(page)
    await search(page, 'Clean grain')
    await expect(sheet.getByRole('tab', { name: 'Adjust' })).toBeVisible()
  })
})

test('Adjust goes to the part asked for once, not every time after', async ({ page }) => {
  await newDesign(page)
  await addPlainPhoto(page, 'a', 100, 100, '#ef4444')
  await search(page, 'Clean grain')
  const grain = page.locator('[data-part="denoise"]')
  await expect(grain.locator(':focus')).toHaveCount(1)
  await page.getByRole('button', { name: 'Arrange tool' }).click()
  await page.getByRole('button', { name: 'Adjust tool' }).click()
  await expect(grain).toBeAttached()
  await page.waitForTimeout(200)
  await expect(grain.locator(':focus')).toHaveCount(0)
})

test('a locked thing among several picked stays put and is not deleted', async ({ page }) => {
  const sheet = await newDesign(page)
  for (const x of [100, 200]) await rectangle(page, sheet, [x, 100], [x + 60, 160])
  await page.keyboard.press('v')
  await page.getByRole('button', { name: 'Lock Rectangle 1' }).click()
  await page.getByRole('button', { name: 'Layer: Rectangle 1' }).click()
  await page.getByRole('button', { name: 'Layer: Rectangle 2' }).click({ modifiers: ['Shift'] })
  const says = page.getByRole('alert').filter({ hasText: 'Something picked is locked. Unlock it first.' })

  await page.keyboard.press('ArrowRight')
  await expect(says).toBeVisible()
  await undo(page).hover()
  await expect(page.getByRole('tooltip')).not.toContainText(/move/i)

  await page.keyboard.press('Delete')
  await expect(says).toBeVisible()
  await expect(page.getByRole('button', { name: /^Layer: Rectangle/ })).toHaveCount(2)
})
