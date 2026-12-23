import type { Page } from '@playwright/test'
import { addPlainPhoto, clickAt, designPixel, drag, expectColor, INK, newDesign, screenPoint, WHITE, type Size } from './helpers.ts'
import { expect, test } from './setup.ts'

const BLUE: [number, number, number] = [59, 91, 253]

const toolbar = (page: Page) => page.getByRole('toolbar', { name: 'Adjust settings' })
const undoTip = async (page: Page) => {
  await page.getByRole('button', { name: 'Undo', exact: true }).hover()
  return page.getByRole('tooltip')
}

// The preview can lag a moment behind a slider, so pixels are checked until they settle.
async function expectPixel(page: Page, size: Size, x: number, y: number, check: (rgba: number[]) => boolean, what: string) {
  await expect.poll(async () => check(await designPixel(page, size, x, y)), { message: what }).toBe(true)
}

const isGray = (rgba: number[]) => Math.abs(rgba[0] - rgba[1]) <= 3 && Math.abs(rgba[1] - rgba[2]) <= 3
const isColor = (color: [number, number, number], tolerance = 8) => (rgba: number[]) => color.every((c, i) => Math.abs(rgba[i] - c) <= tolerance)

// A design whose drawing layer is filled with blue.
async function blueDesign(page: Page): Promise<Size> {
  const size = await newDesign(page)
  await page.getByRole('button', { name: 'Blue', exact: true }).click()
  await page.keyboard.press('Alt+Backspace')
  expectColor(await designPixel(page, size, 200, 150), BLUE)
  return size
}

test('a look shows first; Apply keeps it, Esc and undo take it back', async ({ page }) => {
  const size = await blueDesign(page)
  await page.getByRole('button', { name: 'Adjust tool' }).click()
  await expect(toolbar(page)).toContainText('Changes “Drawing 1”')
  await expect(toolbar(page).getByRole('button', { name: 'Apply' })).toHaveAttribute('aria-disabled', 'true')

  const mono = page.getByRole('radio', { name: 'Black & white' })
  await mono.click()
  await expect(mono).toHaveAttribute('aria-checked', 'true')
  await expectPixel(page, size, 200, 150, isGray, 'black and white preview')
  // Nothing is kept yet: Esc puts it back.
  await expect(await undoTip(page)).toContainText('Undo adjustments')
  await page.keyboard.press('Escape')
  await expectPixel(page, size, 200, 150, isColor(BLUE), 'back to blue')
  await expect(page.getByRole('radio', { name: 'Original' })).toHaveAttribute('aria-checked', 'true')

  await mono.click()
  await expectPixel(page, size, 200, 150, isGray, 'black and white again')
  await page.keyboard.press('Enter')
  await expect(await undoTip(page)).toContainText('Undo black & white look')
  // The layer keeps the look as a setting, so the panel still shows it.
  await expect(mono).toHaveAttribute('aria-checked', 'true')
  await expect(toolbar(page).getByRole('button', { name: 'Apply' })).toHaveAttribute('aria-disabled', 'true')
  expect(isGray(await designPixel(page, size, 200, 150))).toBe(true)
  await page.keyboard.press('Control+z')
  await expectPixel(page, size, 200, 150, isColor(BLUE), 'undo brings blue back')
  await expect(page.getByRole('radio', { name: 'Original' })).toHaveAttribute('aria-checked', 'true')
})

test('adjustments stay changeable: come back any time to change or remove them', async ({ page }) => {
  const size = await blueDesign(page)
  await page.getByRole('button', { name: 'Adjust tool' }).click()
  await page.getByRole('radio', { name: 'Black & white' }).click()
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Brush tool' }).click()
  // Painting on top later still gets the look, because it is a setting of the layer.
  await page.getByRole('button', { name: 'Red', exact: true }).click()
  await drag(page, size, [
    [20, 40],
    [380, 40],
  ])
  expect(isGray(await designPixel(page, size, 200, 40))).toBe(true)

  // The layer shows that it is adjusted; clicking that opens its adjustments again.
  const badge = page.getByRole('button', { name: 'Change adjustments of Drawing 1' })
  await badge.hover()
  await expect(page.getByRole('tooltip')).toContainText('Black & white')
  await badge.click()
  await expect(page.getByRole('button', { name: 'Adjust tool' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('radio', { name: 'Black & white' })).toHaveAttribute('aria-checked', 'true')

  await page.getByRole('radio', { name: 'Original' }).click()
  await page.keyboard.press('Enter')
  await expect(await undoTip(page)).toContainText('Undo remove adjustments')
  await expectPixel(page, size, 200, 150, isColor(BLUE), 'the blue is back')
  await expectPixel(page, size, 200, 40, (rgba) => rgba[0] > 200 && rgba[1] < 120, 'and the red line is red')
  await expect(badge).toHaveCount(0)
})

test('press and hold to compare with how it was', async ({ page }) => {
  const size = await blueDesign(page)
  await page.getByRole('button', { name: 'Adjust tool' }).click()
  await page.getByRole('radio', { name: 'Black & white' }).click()
  await expectPixel(page, size, 200, 150, isGray, 'preview')

  const point = await screenPoint(page, size, 100, 100)
  await page.mouse.move(point.x, point.y)
  await page.mouse.down()
  await expectPixel(page, size, 200, 150, isColor(BLUE), 'holding on the design shows the original')
  await page.mouse.up()
  await expectPixel(page, size, 200, 150, isGray, 'letting go shows the preview again')

  await toolbar(page).getByRole('button', { name: 'Hold to compare' }).hover()
  await page.mouse.down()
  await expectPixel(page, size, 200, 150, isColor(BLUE), 'holding the button shows the original')
  await page.mouse.up()
  await expectPixel(page, size, 200, 150, isGray, 'and back')
})

test('sliders explain themselves, and switching tools keeps the change', async ({ page }) => {
  const size = await blueDesign(page)
  await page.getByRole('button', { name: 'Adjust tool' }).click()
  const brightness = page.getByRole('slider', { name: 'Brightness' })
  await brightness.focus()
  for (let i = 0; i < 3; i++) await brightness.press('Shift+ArrowRight')
  await expect(brightness).toHaveAttribute('aria-valuetext', '+30')
  await brightness.hover()
  await expect(page.getByRole('tooltip')).toContainText('Lighter.')
  await expectPixel(page, size, 200, 150, (rgba) => rgba[0] > BLUE[0] + 20 && rgba[1] > BLUE[1] + 20, 'lighter')

  await page.getByRole('button', { name: 'Brush tool' }).click()
  await expect(await undoTip(page)).toContainText('Undo brightness')
  const kept = await designPixel(page, size, 200, 150)
  expect(kept[0]).toBeGreaterThan(BLUE[0] + 20)
})

test('blur softens a line, and a full picture keeps solid edges', async ({ page }) => {
  const size = await newDesign(page)
  await drag(page, size, [
    [20, 150],
    [380, 150],
  ])
  expectColor(await designPixel(page, size, 200, 150), INK)
  await page.getByRole('button', { name: 'Adjust tool' }).click()
  const blur = page.getByRole('slider', { name: 'Blur' })
  await blur.focus()
  for (let i = 0; i < 5; i++) await blur.press('Shift+ArrowRight')
  await expect(blur).toHaveAttribute('aria-valuetext', '50')
  await page.keyboard.press('Enter')
  await expect(await undoTip(page)).toContainText('Undo blur')
  const middle = await designPixel(page, size, 200, 150)
  const beside = await designPixel(page, size, 200, 158)
  expect(middle[0], 'the line is softer').toBeGreaterThan(INK[0] + 30)
  expect(beside[0], 'and spreads out').toBeLessThan(250)

  // A drawing that fills the whole design, blurred all over, stays solid right into its corners.
  await page.getByRole('button', { name: 'New layer', exact: true }).click()
  await page.getByRole('button', { name: 'Brush tool' }).click()
  await page.getByRole('button', { name: 'Blue', exact: true }).click()
  await page.keyboard.press('Alt+Backspace')
  await page.getByRole('button', { name: 'Adjust tool' }).click()
  await blur.focus()
  for (let i = 0; i < 10; i++) await blur.press('Shift+ArrowRight')
  await page.keyboard.press('Enter')
  await expect(await undoTip(page)).toContainText('Undo blur')
  for (const [x, y] of [[1, 1], [398, 298]]) expectColor(await designPixel(page, size, x, y), BLUE, 2)
})

test('with a selection, only the selected part changes', async ({ page }) => {
  const size = await blueDesign(page)
  await page.getByRole('button', { name: 'Select tool' }).click()
  await drag(page, size, [
    [0, 0],
    [200, 300],
  ])
  await page.getByRole('button', { name: 'Adjust tool' }).click()
  await expect(toolbar(page)).toContainText('Changes the selected part of “Drawing 1”')
  await expect(page.getByRole('status').filter({ hasText: 'Only the selected area changes.' })).toBeVisible()
  await page.getByRole('radio', { name: 'Black & white' }).click()
  await page.keyboard.press('Enter')
  await expect(await undoTip(page)).toContainText('Undo black & white look')
  expect(isGray(await designPixel(page, size, 100, 150))).toBe(true)
  expectColor(await designPixel(page, size, 300, 150), BLUE)
})

test('Adjust starts on something you can see, and explains when there is nothing', async ({ page }) => {
  const size = await newDesign(page)
  // An empty page has nothing to adjust.
  await page.getByRole('button', { name: 'Adjust tool' }).click()
  await expect(toolbar(page)).toContainText('Pick something on your design to adjust it')

  // With the page picked, Adjust picks the top thing that has something on it.
  await page.getByRole('button', { name: 'Brush tool' }).click()
  await drag(page, size, [
    [20, 150],
    [380, 150],
  ])
  await page.getByRole('button', { name: 'Page', exact: true }).click()
  await page.getByRole('button', { name: 'Adjust tool' }).click()
  await expect(toolbar(page)).toContainText('Changes “Drawing 1”')

  await page.getByRole('button', { name: 'Hide Drawing 1' }).click()
  await expect(toolbar(page)).toContainText('“Drawing 1” is hidden')
  await expect(page.getByRole('region', { name: 'Adjust' })).toContainText('is hidden')
  await page.getByRole('button', { name: 'Show Drawing 1' }).click()

  await page.getByRole('button', { name: 'New layer', exact: true }).click()
  await expect(toolbar(page)).toContainText('There is nothing on “Drawing 2” to adjust yet.')
  await clickAt(page, size, 200, 100)
  expectColor(await designPixel(page, size, 200, 100), WHITE)
})

test('adding a photo while a look is only shown leaves the new photo as it is', async ({ page }) => {
  const size = await blueDesign(page)
  await page.getByRole('button', { name: 'Adjust tool' }).click()
  await page.getByRole('radio', { name: 'Black & white' }).click()
  await addPlainPhoto(page, 'plain', 100, 50, 'rgb(59, 91, 253)')
  await expectPixel(page, size, 200, 150, isColor(BLUE), 'the new photo keeps its colors')
  await expectPixel(page, size, 20, 20, isGray, 'the look was kept on the drawing')
  await expect(await undoTip(page)).toContainText('Undo add photo')
})

test('search finds looks from everyday words', async ({ page }) => {
  const size = await blueDesign(page)
  await page.keyboard.press('Control+k')
  const search = page.getByRole('combobox', { name: 'What do you want to do?' })
  await search.fill('sepia')
  await expect(page.locator('#palette-results').getByRole('option').first()).toContainText('Old photo look')
  await search.press('Enter')
  await expect(page.getByRole('button', { name: 'Adjust tool' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('radio', { name: 'Old photo' })).toHaveAttribute('aria-checked', 'true')
  await expectPixel(page, size, 200, 150, (rgba) => rgba[0] > rgba[1] && rgba[1] > rgba[2], 'brownish')

  await page.keyboard.press('Control+k')
  await search.fill('blur')
  // Blur the background starts with the word, so it comes first; the Adjust tool is close behind.
  const results = page.locator('#palette-results').getByRole('option')
  await expect(results.first()).toContainText('Blur the background')
  await expect(results.filter({ hasText: 'Adjust tool' })).toHaveCount(1)
  expect(await results.evaluateAll((items) => items.findIndex((item) => item.textContent?.includes('Adjust tool')))).toBeLessThan(4)
})

test('adjust settings fit on common laptop screens', async ({ page }) => {
  await blueDesign(page)
  await page.getByRole('button', { name: 'Adjust tool' }).click()
  await page.getByRole('radio', { name: 'Warm' }).click()
  for (const width of [1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 760 })
    const bar = toolbar(page)
    const { scroll, client } = await bar.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }))
    expect(scroll, `Adjust settings at ${width}px wide`).toBeLessThanOrEqual(client)
    await expect(page.getByRole('region', { name: 'Adjust' }).getByRole('slider', { name: 'Sharpen' })).toBeAttached()
  }
})

// Opens a 300 × 200 photo with a yellowish cast: dark on the left, bright on the right.
async function castPhoto(page: Page): Promise<Size> {
  const base64 = await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(300, 200)
    const g = canvas.getContext('2d')!
    g.fillStyle = 'rgb(40, 38, 22)'
    g.fillRect(0, 0, 150, 200)
    g.fillStyle = 'rgb(200, 192, 150)'
    g.fillRect(150, 0, 150, 200)
    const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer())
    let binary = ''
    for (const byte of bytes) binary += String.fromCharCode(byte)
    return btoa(binary)
  })
  await page.locator('input[type=file]').setInputFiles({ name: 'cast.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') })
  await expect(page.getByText('300 × 200 px')).toBeVisible()
  return { width: 300, height: 200 }
}

const panel = (page: Page) => page.getByRole('region', { name: 'Adjust' })

test('Fix light and Fix colors set the sliders for you, to fine-tune after', async ({ page }) => {
  const size = await castPhoto(page)
  await page.getByRole('button', { name: 'Adjust tool' }).click()
  const before = await designPixel(page, size, 225, 100)

  await panel(page).getByRole('button', { name: 'Fix colors' }).click()
  await expect(panel(page).getByRole('slider', { name: 'Warmth' })).toHaveAttribute('aria-valuetext', /^−/)
  await expectPixel(page, size, 225, 100, (rgba) => Math.abs(rgba[0] - rgba[2]) < Math.abs(before[0] - before[2]) / 2, 'whites look whiter')

  await panel(page).getByRole('button', { name: 'Fix light' }).click()
  await expect(panel(page).getByRole('slider', { name: 'Dark parts' })).toHaveAttribute('aria-valuetext', /^\+/)
  await expectPixel(page, size, 40, 100, (rgba) => rgba[1] > 50, 'the dark half opens up')
  // Fixing the light keeps the fixed colors.
  await expect(panel(page).getByRole('slider', { name: 'Warmth' })).toHaveAttribute('aria-valuetext', /^−/)
  await page.keyboard.press('Enter')
  await expect(await undoTip(page)).toContainText('Undo adjust colors')
})

test('light curve, one color and dark corners show live and stay changeable', async ({ page }) => {
  const size = await blueDesign(page)
  await page.getByRole('button', { name: 'Adjust tool' }).click()

  // Change one color: taking the strength out of blue leaves gray.
  await panel(page).getByRole('button', { name: 'Change one color' }).click()
  await panel(page).getByRole('radiogroup', { name: 'Which color' }).getByRole('radio', { name: 'Blue' }).click()
  const colorful = panel(page).getByRole('slider', { name: 'How colorful' })
  await colorful.focus()
  for (let i = 0; i < 10; i++) await colorful.press('Shift+ArrowLeft')
  await expect(colorful).toHaveAttribute('aria-valuetext', '−100')
  await expectPixel(page, size, 200, 150, (rgba) => Math.max(...rgba.slice(0, 3)) - Math.min(...rgba.slice(0, 3)) < 40, 'blue turns gray')

  // The light curve: lifting the darkest point makes everything lighter.
  await panel(page).getByRole('button', { name: 'Light curve' }).click()
  const darkest = panel(page).getByRole('slider', { name: 'Point 1' })
  const gray = await designPixel(page, size, 200, 150)
  await darkest.focus()
  for (let i = 0; i < 4; i++) await darkest.press('Shift+ArrowUp')
  await expect(darkest).toHaveAttribute('aria-valuetext', 'Tone 0% becomes 40%')
  await expectPixel(page, size, 200, 150, (rgba) => rgba[1] > gray[1] + 20, 'lighter')

  // Dark corners leave the middle as it is.
  const corners = panel(page).getByRole('slider', { name: 'Dark corners' })
  const middle = await designPixel(page, size, 200, 150)
  await corners.focus()
  for (let i = 0; i < 8; i++) await corners.press('Shift+ArrowRight')
  await expectPixel(page, size, 2, 2, (rgba) => rgba[1] < middle[1] - 40, 'darker corner')
  expectColor(await designPixel(page, size, 200, 150), middle.slice(0, 3) as [number, number, number], 4)

  await toolbar(page).getByRole('button', { name: 'Apply' }).click()
  await expect(await undoTip(page)).toContainText('Undo adjust colors')
  // Coming back shows the same settings, ready to change.
  await page.getByRole('button', { name: 'Brush tool' }).click()
  await page.getByRole('button', { name: 'Change adjustments of Drawing 1' }).click()
  await expect(panel(page).getByRole('slider', { name: 'Dark corners' })).toHaveAttribute('aria-valuetext', '+80')
  await expect(panel(page).getByRole('slider', { name: 'Point 1' })).toHaveAttribute('aria-valuetext', 'Tone 0% becomes 40%')
})

test('creative looks: two colors, fewer colors, flip colors, speed blur and focus strip', async ({ page }) => {
  const size = await blueDesign(page)
  // A red band, so speed blur and the focus strip have an edge to work on.
  await page.getByRole('button', { name: 'Red', exact: true }).click()
  await page.keyboard.press('b')
  await drag(page, size, [
    [200, 20],
    [200, 280],
  ])
  await page.getByRole('button', { name: 'Adjust tool' }).click()
  await page.getByRole('button', { name: 'Creative looks' }).click()

  // Flip colors: blue turns to its opposite, yellow.
  await page.getByRole('checkbox', { name: 'Flip colors' }).check()
  await expectPixel(page, size, 60, 150, isColor([255 - BLUE[0], 255 - BLUE[1], 255 - BLUE[2]]), 'opposite of blue')
  await page.getByRole('checkbox', { name: 'Flip colors' }).uncheck()
  await expectPixel(page, size, 60, 150, isColor(BLUE), 'blue again')

  // A two-color photo from a ready-made pair: black and white.
  await page.getByRole('radio', { name: 'Color pair' }).nth(3).click()
  await expectPixel(page, size, 60, 150, (p) => isGray(p) || Math.abs(p[0] - p[2]) < 25, 'between the two colors')

  // The Two-tone look, then Poster.
  await page.getByRole('radio', { name: 'Two-tone' }).click()
  await expect(page.getByRole('radio', { name: 'Two-tone' })).toHaveAttribute('aria-checked', 'true')
  await page.getByRole('radio', { name: 'Poster' }).click()
  await expect(page.getByRole('radio', { name: 'Poster' })).toHaveAttribute('aria-checked', 'true')
  await page.getByRole('radio', { name: 'Original' }).click()

  // Speed blur across smears the red band sideways, not up and down.
  const before = await designPixel(page, size, 214, 150)
  await page.getByRole('slider', { name: 'Speed blur' }).fill('600')
  await expectPixel(page, size, 214, 150, (p) => p[0] > before[0] + 20, 'red smeared sideways')
  await expect(page.getByRole('slider', { name: 'Streak direction' })).toBeVisible()
  // Up and down is not smeared: the top of the band stays blue above it.
  await expectPixel(page, size, 60, 150, isColor(BLUE), 'blue away from the band')
  await page.keyboard.press('Enter')
  await expect(await undoTip(page)).toContainText('Undo speed blur')
})

test('a look being tried stays when the layer is locked', async ({ page }) => {
  const size = await blueDesign(page)
  await page.getByRole('button', { name: 'Adjust tool' }).click()
  await page.getByRole('radio', { name: 'Black & white' }).click()
  await expectPixel(page, size, 200, 150, isGray, 'black and white preview')
  await page.getByRole('button', { name: 'Layer: Drawing 1' }).hover()
  await page.getByRole('button', { name: 'Lock Drawing 1' }).click()
  await expect(page.getByRole('button', { name: 'Unlock Drawing 1' })).toBeAttached()
  expect(isGray(await designPixel(page, size, 200, 150))).toBe(true)
  await expect(page.getByRole('radio', { name: 'Black & white' })).toHaveAttribute('aria-checked', 'true')
  // It is still there to be kept.
  await page.keyboard.press('Enter')
  await expect(await undoTip(page)).toContainText('Undo black & white look')
  expect(isGray(await designPixel(page, size, 200, 150))).toBe(true)
})

test('an adjusted picture stays adjusted while it is painted on or a part of it is moved', async ({ page }) => {
  const size = await blueDesign(page)
  await page.getByRole('button', { name: 'Adjust tool' }).click()
  await page.getByRole('radio', { name: 'Black & white' }).click()
  await page.keyboard.press('Enter')
  await expectPixel(page, size, 200, 150, isGray, 'black and white')

  await page.keyboard.press('b')
  const start = await screenPoint(page, size, 40, 30)
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(start.x + 60, start.y, { steps: 5 })
  // Still painting: the picture must not jump back to blue.
  expect(isGray(await designPixel(page, size, 200, 150))).toBe(true)
  await page.mouse.up()
  expect(isGray(await designPixel(page, size, 200, 150))).toBe(true)

  await page.keyboard.press('m')
  await drag(page, size, [
    [150, 100],
    [250, 200],
  ])
  await page.keyboard.press('v')
  const part = await screenPoint(page, size, 200, 150)
  await page.mouse.move(part.x, part.y)
  await page.mouse.down()
  await page.mouse.move(part.x + 40, part.y, { steps: 5 })
  expect(isGray(await designPixel(page, size, 270, 150))).toBe(true)
  expect(isGray(await designPixel(page, size, 130, 150))).toBe(true)
  await page.mouse.up()
})

test('adjusting a part of a faded drawing shows it just as it will be kept', async ({ page }) => {
  const size = await blueDesign(page)
  await page.keyboard.press('f')
  await page.getByRole('region', { name: 'Fade' }).getByRole('button', { name: 'Fade right' }).click()
  await page.keyboard.press('m')
  await drag(page, size, [
    [20, 20],
    [390, 290],
  ])
  const blueThere = await designPixel(page, size, 330, 150)
  expect(blueThere[0]).toBeGreaterThan(BLUE[0] + 40)
  await page.getByRole('button', { name: 'Adjust tool' }).click()
  await page.getByRole('radio', { name: 'Black & white' }).click()
  await expectPixel(page, size, 330, 150, isGray, 'black and white being tried')
  const tried = await designPixel(page, size, 330, 150)
  await page.keyboard.press('Enter')
  await expect(await undoTip(page)).toContainText('Undo black & white look')
  const kept = await designPixel(page, size, 330, 150)
  expect(Math.abs(tried[0] - kept[0])).toBeLessThan(4)
})
