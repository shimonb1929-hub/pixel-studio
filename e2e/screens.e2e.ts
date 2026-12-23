import type { Locator, Page } from '@playwright/test'
import { expect, test } from './setup.ts'

async function startDesign(page: Page) {
  await page.getByRole('button', { name: /Custom size/ }).click()
  const dialog = page.getByRole('dialog', { name: 'New design' })
  await dialog.getByLabel('Width in pixels').fill('800')
  await dialog.getByLabel('Height in pixels').fill('600')
  await dialog.getByRole('button', { name: 'Create design' }).click()
  await page.getByRole('button', { name: 'Add words' }).click()
  await page.keyboard.press('Escape')
}

// Nothing sticks out past the sides of the window, so the page never slides sideways.
async function expectNoSideways(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  for (const name of ['Tools', 'Menu', 'Undo', 'Download']) {
    const box = (await page.getByRole(name === 'Tools' ? 'navigation' : 'button', { name, exact: true }).first().boundingBox())!
    expect(box.x, name).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width, name).toBeLessThanOrEqual(page.viewportSize()!.width)
  }
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('the tools sit in a row along the bottom, and the panels slide up when asked', async ({ page }) => {
    await startDesign(page)
    await expectNoSideways(page)
    const tools = (await page.getByRole('navigation', { name: 'Tools' }).boundingBox())!
    const design = (await page.getByRole('main').boundingBox())!
    expect(tools.y).toBeGreaterThan(design.y + design.height - 1)

    // Closed at first, so the whole design shows; a button named after what's picked opens its settings.
    await expect(page.getByRole('complementary', { name: 'Panels' })).toHaveCount(0)
    const buttons = page.getByRole('group', { name: 'Panels' })
    await buttons.getByRole('button', { name: 'Text' }).click()
    const sheet = page.getByRole('complementary', { name: 'Panels' })
    await expect(sheet.getByRole('tab', { name: 'Text' })).toHaveAttribute('aria-selected', 'true')
    await expect(sheet.getByText('Boldness')).toBeVisible()
    const box = (await sheet.boundingBox())!
    expect(box.y + box.height).toBeCloseTo(844, 0)

    // The Layers tab shows the list; Close puts it all away.
    await sheet.getByRole('tab', { name: 'Layers' }).click()
    await expect(sheet.getByRole('list', { name: 'Layer list' }).getByRole('button', { name: 'Layer: Your heading' })).toBeVisible()
    await sheet.getByRole('button', { name: 'Close panels' }).click()
    await expect(sheet).toHaveCount(0)
    await expect(buttons).toBeVisible()
  })
})

test.describe('on an upright tablet', () => {
  test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true })

  test('the panels open from the side, over the design', async ({ page }) => {
    await startDesign(page)
    await expectNoSideways(page)
    await page.getByRole('group', { name: 'Panels' }).getByRole('button', { name: 'Layers' }).click()
    const sheet = page.getByRole('complementary', { name: 'Panels' })
    const box = (await sheet.boundingBox())!
    expect(box.x + box.width).toBeGreaterThan(800)
    expect(box.width).toBeLessThan(340)
    await expect(sheet.getByRole('button', { name: 'Layer: Your heading' })).toBeVisible()
    // Picking the page from the list turns the first tab into the page's settings.
    await sheet.getByRole('button', { name: 'Page', exact: true }).click()
    await expect(sheet.getByRole('tab', { name: 'Page' })).toBeVisible()
  })
})

test.describe('on a laptop', () => {
  test.use({ viewport: { width: 1366, height: 768 } })

  test('the panels stay beside the design, and the bar between them makes room for Layers', async ({ page }) => {
    await startDesign(page)
    await expectNoSideways(page)
    await expect(page.getByRole('group', { name: 'Panels' })).toHaveCount(0)
    const list = page.getByRole('list', { name: 'Layer list' })
    const before = (await list.boundingBox())!.height
    const bar = (await page.getByRole('separator', { name: 'Make room' }).boundingBox())!
    await page.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2)
    await page.mouse.down()
    await page.mouse.move(bar.x + bar.width / 2, bar.y - 200, { steps: 6 })
    await page.mouse.up()
    expect((await list.boundingBox())!.height).toBeGreaterThan(before + 100)
    // Moved all the way down, Layers still keeps its buttons on the screen.
    const bar2 = (await page.getByRole('separator', { name: 'Make room' }).boundingBox())!
    await page.mouse.move(bar2.x + bar2.width / 2, bar2.y + bar2.height / 2)
    await page.mouse.down()
    await page.mouse.move(bar2.x + bar2.width / 2, 760, { steps: 6 })
    await page.mouse.up()
    const trash = (await page.getByRole('button', { name: 'Delete layer' }).boundingBox())!
    expect(trash.y + trash.height).toBeLessThanOrEqual(768)
    await expect(list.getByRole('button', { name: 'Layer: Your heading' })).toBeVisible()
    // Kept for next time; a double-click puts it back.
    const kept = () => page.evaluate(() => localStorage.getItem('pixel-studio-panel-split'))
    expect(Number(await kept())).toBeGreaterThan(0.15)
    await page.getByRole('separator', { name: 'Make room' }).dblclick()
    await expect.poll(async () => (await list.boundingBox())!.height).toBeLessThan(before + 20)
    expect(await kept()).toBeNull()
  })
})

test.describe('on a short window', () => {
  test.use({ viewport: { width: 1280, height: 560 } })

  test('every tool fits beside the design, with no scrolling', async ({ page }) => {
    await startDesign(page)
    const tools = page.getByRole('navigation', { name: 'Tools' })
    await tools.getByRole('button', { name: 'More tools' }).click()
    await expect(tools.getByRole('button', { name: 'Fewer tools' })).toBeVisible()
    expect(await tools.evaluate((nav) => nav.scrollHeight <= nav.clientHeight + 1)).toBe(true)
    const box = (await tools.boundingBox())!
    for (const button of await tools.getByRole('button').all()) {
      const b = (await button.boundingBox())!
      expect(b.y + b.height).toBeLessThanOrEqual(box.y + box.height)
    }
  })
})

test.describe('turning a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  const canvas = (page: Page) => page.getByRole('button', { name: 'Zoom level' })

  test('the whole design stays in view on its side and back, and the panels fit', async ({ page }) => {
    await page.getByRole('button', { name: /Phone story/ }).tap()
    const upright = await canvas(page).textContent()
    await page.getByRole('button', { name: 'Add words' }).tap()
    await page.keyboard.press('Escape')
    await page.setViewportSize({ width: 844, height: 390 })
    await expect(canvas(page)).not.toHaveText(upright!)
    // Nothing of the list or its buttons is cut off at the bottom.
    await page.getByRole('group', { name: 'Panels' }).getByRole('button', { name: 'Layers' }).tap()
    const sheet = (await page.getByRole('complementary', { name: 'Panels' }).boundingBox())!
    const trash = (await page.getByRole('button', { name: 'Delete layer' }).boundingBox())!
    expect(trash.y + trash.height).toBeLessThanOrEqual(sheet.y + sheet.height)
    await page.getByRole('button', { name: 'Close panels' }).tap()
    // The hint sits beside the buttons that open the panels.
    const hint = (await page.getByRole('status').filter({ hasText: 'Arrange' }).boundingBox())!
    const buttons = (await page.getByRole('group', { name: 'Panels' }).boundingBox())!
    expect(hint.x + hint.width).toBeLessThanOrEqual(buttons.x)
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(canvas(page)).toHaveText(upright!)
  })
})

test.describe('on a small laptop', () => {
  test.use({ viewport: { width: 1280, height: 720 } })

  test('the search box never covers Undo and Redo', async ({ page }) => {
    await startDesign(page)
    const search = (await page.getByRole('button', { name: 'What do you want to do?' }).boundingBox())!
    const redo = (await page.getByRole('button', { name: 'Redo', exact: true }).boundingBox())!
    expect(redo.x + redo.width).toBeLessThanOrEqual(search.x)
  })
})

// Whole and pressable: inside the window, and nothing else on top of its middle.
async function expectReachable(page: Page, thing: Locator, name: string) {
  await thing.scrollIntoViewIfNeeded()
  const box = (await thing.boundingBox())!
  const { width, height } = page.viewportSize()!
  expect(box.x, `${name} left`).toBeGreaterThanOrEqual(0)
  expect(box.y, `${name} top`).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width, `${name} right`).toBeLessThanOrEqual(width)
  expect(box.y + box.height, `${name} bottom`).toBeLessThanOrEqual(height)
  await thing.tap({ trial: true, timeout: 3000 })
}

async function addPhoto(page: Page) {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 200
    canvas.height = 150
    canvas.getContext('2d')!.fillRect(50, 50, 80, 60)
    return canvas.toDataURL('image/png').split(',')[1]
  })
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Add a photo' }).first().click()
  await (await chooser).setFiles({ name: 'box.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') })
  await expect(page.getByRole('toolbar').getByRole('button', { name: 'Photo tools' })).toBeVisible()
}

test.describe('menus and cards on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('every brush can be reached', async ({ page }) => {
    await startDesign(page)
    await page.keyboard.press('b')
    await page.getByRole('button', { name: /^Brushes:/ }).tap()
    const brushes = page.getByRole('dialog', { name: 'Brushes' }).getByRole('radio')
    const count = await brushes.count()
    for (let i = 0; i < count; i++) await expectReachable(page, brushes.nth(i), `brush ${i + 1}`)
  })

  test('the buttons that open the panels do not lie on a card at the top', async ({ page }) => {
    await page.getByRole('button', { name: /Custom size/ }).tap()
    await page.getByRole('dialog').getByRole('button', { name: 'Create design' }).tap()
    await addPhoto(page)
    await page.getByRole('toolbar').getByRole('button', { name: 'Photo tools' }).tap()
    await page.getByRole('menuitem', { name: /^Clean up a scan/ }).tap()
    await expect(page.getByRole('button', { name: 'Apply' })).toBeVisible()
    await expect(page.getByRole('group', { name: 'Panels' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Cancel' }).tap()
    await expect(page.getByRole('group', { name: 'Panels' })).toBeVisible()
  })

  test('the page being worked on is in the row of pages', async ({ page }) => {
    await startDesign(page)
    const pages = page.getByRole('navigation', { name: 'Pages' })
    for (let i = 0; i < 6; i++) await pages.getByRole('button', { name: 'Add page' }).tap()
    const shown = async () => {
      const row = (await pages.getByRole('list').boundingBox())!
      const thumb = (await pages.locator('[aria-current="page"]').boundingBox())!
      return thumb.x >= row.x - 1 && thumb.x + thumb.width <= row.x + row.width + 1
    }
    await expect(pages.locator('[aria-current="page"]')).toHaveAccessibleName('Page 7')
    expect(await shown()).toBe(true)
    for (let i = 0; i < 6; i++) await page.keyboard.press('PageUp')
    await expect(pages.locator('[aria-current="page"]')).toHaveAccessibleName('Page 1')
    expect(await shown()).toBe(true)
  })

  test('tapping the empty end of a row in the layer list deletes and locks nothing', async ({ page }) => {
    await startDesign(page)
    await page.getByRole('group', { name: 'Panels' }).getByRole('button', { name: 'Layers' }).tap()
    const list = page.getByRole('list', { name: 'Layer list' })
    // The picked row shows its buttons.
    await expect(list.getByRole('button', { name: 'Lock Your heading' })).toHaveCSS('opacity', '1')
    const trash = (await list.getByRole('button', { name: 'Delete Your heading' }).boundingBox())!
    const lock = (await list.getByRole('button', { name: 'Lock Your heading' }).boundingBox())!
    await list.getByRole('button', { name: 'Page', exact: true }).tap()
    await expect(list.getByRole('button', { name: 'Lock Your heading' })).toHaveCSS('opacity', '0')
    for (const spot of [trash, lock]) await page.touchscreen.tap(spot.x + spot.width / 2, spot.y + spot.height / 2)
    await expect(list.getByRole('button', { name: 'Layer: Your heading' })).toBeVisible()
    await expect(list.getByRole('button', { name: 'Unlock Your heading' })).toHaveCount(0)
  })
})

test.describe('a message on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('leaves the tools in reach', async ({ page }) => {
    await startDesign(page)
    // Copy paint works on pictures, not on words, and says so.
    await page.keyboard.press('s')
    await page.getByRole('main').tap({ position: { x: 187, y: 320 } })
    await expect(page.getByRole('alert')).toBeVisible()
    for (const tool of ['Arrange tool', 'Shapes tool', 'Curve tool']) await expectReachable(page, page.getByRole('button', { name: tool }), tool)
  })
})

test.describe('on the smallest phones', () => {
  test.use({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true })

  test('no choice in a window sticks out of its box', async ({ page }) => {
    await page.getByRole('button', { name: /Custom size/ }).tap()
    const window = page.getByRole('dialog', { name: 'New design' })
    const inside = async (name: string) => {
      const box = (await page.getByRole('radiogroup', { name }).boundingBox())!
      for (const choice of await page.getByRole('radiogroup', { name }).getByRole('radio').all()) {
        const at = (await choice.boundingBox())!
        expect(at.x).toBeGreaterThanOrEqual(box.x)
        expect(at.x + at.width).toBeLessThanOrEqual(box.x + box.width)
      }
    }
    await inside('Measure in')
    await window.getByRole('button', { name: 'Create design' }).tap()
    await page.getByRole('button', { name: 'Download', exact: true }).tap()
    await inside('File type')
  })
})

test.describe('menus and cards on a phone on its side', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })

  test('everything in the photo menu can be reached', async ({ page }) => {
    await page.getByRole('button', { name: /Custom size/ }).tap()
    await page.getByRole('dialog').getByRole('button', { name: 'Create design' }).tap()
    await addPhoto(page)
    await page.getByRole('toolbar').getByRole('button', { name: 'Photo tools' }).tap()
    await expectReachable(page, page.getByRole('menuitem').last(), 'last photo tool')
  })

  test('so can the copies card, the page options and the bar for a selected part', async ({ page }) => {
    await startDesign(page)
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Control+k')
    await page.keyboard.insertText('Make copies')
    await page.keyboard.press('Enter')
    const card = page.getByRole('region', { name: 'Make copies' })
    await expectReachable(page, card.getByRole('radio', { name: 'Row' }), 'Row')
    await expectReachable(page, card.getByRole('button', { name: 'Apply' }), 'Apply')
    await card.getByRole('button', { name: 'Cancel' }).tap()

    await page.getByRole('button', { name: 'Add page' }).tap()
    await page.getByRole('button', { name: 'Page options' }).tap()
    await expectReachable(page, page.getByRole('menuitem', { name: 'Copy this page' }), 'Copy this page')
    await expectReachable(page, page.getByRole('menuitem', { name: 'Delete this page' }), 'Delete this page')
    await page.keyboard.press('Escape')

    await page.keyboard.press('m')
    const design = (await page.getByRole('main').boundingBox())!
    const middle = { x: design.x + design.width / 2, y: design.y + design.height / 2 }
    await page.mouse.move(middle.x - 40, middle.y - 20)
    await page.mouse.down()
    await page.mouse.move(middle.x + 40, middle.y + 20, { steps: 4 })
    await page.mouse.up()
    const bar = page.getByRole('group', { name: 'Part selected' })
    const barBox = (await bar.boundingBox())!
    const letGo = (await bar.getByRole('button', { name: 'Let go' }).boundingBox())!
    expect(letGo.x + letGo.width).toBeLessThanOrEqual(barBox.x + barBox.width)
    for (const name of ['Move', 'Delete selected area']) await expectReachable(page, page.getByRole('group', { name: 'What to do with it' }).getByRole('button', { name }), name)
  })
})

// Many phones on their side are narrower than a tablet.
for (const [width, height] of [[640, 360], [740, 360]]) {
  test.describe(`on a small phone on its side, ${width} wide`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true })

    test('the tools are at the side, and there is room for the design', async ({ page }) => {
      await startDesign(page)
      const tools = (await page.getByRole('navigation', { name: 'Tools' }).boundingBox())!
      const design = (await page.getByRole('main').boundingBox())!
      expect(tools.x + tools.width).toBeLessThanOrEqual(design.x)
      expect(design.height).toBeGreaterThan(200)
      // The search box and the Help button each have their own place in the top bar.
      const search = (await page.getByRole('button', { name: 'What do you want to do?' }).boundingBox())!
      const help = (await page.getByRole('button', { name: 'Help', exact: true }).boundingBox())!
      expect(search.x + search.width).toBeLessThanOrEqual(help.x)
      expect(parseFloat((await page.getByRole('button', { name: 'Zoom level' }).textContent())!)).toBeGreaterThan(10)
      await page.getByRole('group', { name: 'Panels' }).getByRole('button', { name: 'Layers' }).tap()
      await expectReachable(page, page.getByRole('button', { name: 'Delete layer' }), 'Delete layer')
      await page.getByRole('button', { name: 'Close panels' }).tap()
      // What can be done with a selected part is all in reach.
      await page.keyboard.press('m')
      const middle = { x: design.x + design.width / 2, y: design.y + design.height / 2 }
      await page.mouse.move(middle.x - 30, middle.y - 20)
      await page.mouse.down()
      await page.mouse.move(middle.x + 30, middle.y + 20, { steps: 4 })
      await page.mouse.up()
      const next = page.getByRole('group', { name: 'What to do with it' }).getByRole('button')
      await expect(next).toHaveCount(5)
      for (const [i, button] of (await next.all()).entries()) await expectReachable(page, button, `next step ${i + 1}`)
    })
  })
}
