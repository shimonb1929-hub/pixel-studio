import { clickAt, designPixel, drag, expectColor, INK, newDesign, WHITE, pickBrush } from './helpers.ts'
import { expect, test } from './setup.ts'

test('the brush paints, and undo and redo take it back and forth', async ({ page }) => {
  const size = await newDesign(page)
  const undo = page.getByRole('button', { name: 'Undo', exact: true })
  await undo.hover()
  await expect(page.getByRole('tooltip')).toContainText('Nothing to undo yet.')

  await drag(page, size, [
    [50, 150],
    [350, 150],
  ])
  expectColor(await designPixel(page, size, 200, 150), INK)
  // Steady hand smooths the line, but it still reaches the end.
  expectColor(await designPixel(page, size, 347, 150), INK, 40)

  await undo.hover()
  await expect(page.getByRole('tooltip')).toContainText('Undo brush stroke')
  await page.keyboard.press('Control+z')
  expectColor(await designPixel(page, size, 200, 150), WHITE)
  await page.keyboard.press('Control+Shift+z')
  expectColor(await designPixel(page, size, 200, 150), INK)
  await undo.click()
  expectColor(await designPixel(page, size, 200, 150), WHITE)
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  expectColor(await designPixel(page, size, 200, 150), INK)
})

test('the eraser rubs out paint but leaves the paper underneath', async ({ page }) => {
  const size = await newDesign(page)
  await drag(page, size, [
    [50, 150],
    [350, 150],
  ])
  await page.keyboard.press('e')
  await expect(page.getByRole('button', { name: 'Eraser tool' })).toHaveAttribute('aria-pressed', 'true')
  await drag(page, size, [
    [200, 60],
    [200, 240],
  ])
  expectColor(await designPixel(page, size, 200, 150), WHITE)
  expectColor(await designPixel(page, size, 100, 150), INK)
})

test('Shift + click draws a straight line from the last point', async ({ page }) => {
  const size = await newDesign(page)
  await clickAt(page, size, 50, 50)
  await clickAt(page, size, 350, 250, ['Shift'])
  expectColor(await designPixel(page, size, 200, 150), INK)
  await page.getByRole('button', { name: 'Undo', exact: true }).hover()
  await expect(page.getByRole('tooltip')).toContainText('Undo straight line')
})

test('Marker paint is see-through and stays even where one stroke crosses itself', async ({ page }) => {
  const size = await newDesign(page)
  await pickBrush(page, 'Marker')
  await expect(page.getByLabel('Strength', { exact: true })).toHaveAttribute('aria-valuetext', '70%')
  // Right, then back left over the same path, in one stroke.
  await drag(page, size, [
    [60, 150],
    [340, 150],
    [100, 150],
  ])
  const once = await designPixel(page, size, 200, 150)
  // 70% ink over white paper.
  expectColor(once, [96, 97, 101], 10)
  // A second stroke over it does get darker, like a real marker.
  await drag(page, size, [
    [60, 150],
    [340, 150],
  ])
  expect((await designPixel(page, size, 200, 150))[0]).toBeLessThan(once[0] - 20)
})

test('colors come from swatches, color codes and the design itself', async ({ page }) => {
  const size = await newDesign(page)
  const code = page.getByLabel('Color code')

  await page.getByRole('button', { name: 'Red', exact: true }).click()
  await expect(code).toHaveValue('EF4444')
  await drag(page, size, [
    [50, 80],
    [350, 80],
  ])
  expectColor(await designPixel(page, size, 200, 80), [239, 68, 68])

  await code.fill('00ff00')
  await code.press('Enter')
  await drag(page, size, [
    [50, 220],
    [350, 220],
  ])
  expectColor(await designPixel(page, size, 200, 220), [0, 255, 0])

  // Hold Alt with the brush to pick a color without switching tools.
  await clickAt(page, size, 200, 80, ['Alt'])
  await expect(code).toHaveValue('EF4444')
  await expect(page.getByRole('button', { name: 'Brush tool' })).toHaveAttribute('aria-pressed', 'true')

  // The Color picker tool hands you back to the brush after picking.
  await page.keyboard.press('i')
  await expect(page.getByRole('status')).toContainText('Click anywhere')
  await clickAt(page, size, 200, 220)
  await expect(code).toHaveValue('00FF00')
  await expect(page.getByRole('button', { name: 'Brush tool' })).toHaveAttribute('aria-pressed', 'true')

  // Colors you painted with show up under Recently used.
  await expect(page.getByRole('button', { name: 'Recent color' })).toHaveCount(2)

  // A bad color code is ignored.
  await code.fill('banana')
  await code.press('Enter')
  await expect(code).toHaveValue('00FF00')
})

test('brush presets, size keys and Reset', async ({ page }) => {
  await newDesign(page)
  const sizeSlider = page.getByLabel('Size', { exact: true })
  await expect(sizeSlider).toHaveAttribute('aria-valuetext', '10 px')
  await page.keyboard.press(']')
  await expect(sizeSlider).toHaveAttribute('aria-valuetext', '15 px')
  await expect(page.getByRole('button', { name: 'Reset' })).toBeVisible()
  await page.getByRole('button', { name: 'Reset' }).click()
  await expect(sizeSlider).toHaveAttribute('aria-valuetext', '10 px')
  await expect(page.getByRole('button', { name: 'Reset' })).toBeHidden()
  await page.keyboard.press('[')
  await expect(sizeSlider).toHaveAttribute('aria-valuetext', '9 px')

  await pickBrush(page, 'Pencil')
  await expect(sizeSlider).toHaveAttribute('aria-valuetext', '4 px')
  // Each brush in the panel explains itself.
  await page.getByRole('button', { name: 'Brushes: Pencil' }).click()
  await page.getByRole('dialog', { name: 'Brushes' }).getByRole('radio', { name: 'Splatter' }).hover()
  await expect(page.getByRole('tooltip')).toContainText('Flicks drops of paint')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Brushes' })).toBeHidden()
  // Esc puts the keyboard back on the Brushes button; move it off so its tip closes.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())

  // Sliders explain the current value while you use them.
  await page.getByLabel('Steady hand').hover()
  await expect(page.getByRole('tooltip')).toContainText('A little smoothing')
})

test('painting makes its own drawing; layers can be added, renamed, reordered, duplicated and deleted', async ({ page }) => {
  const size = await newDesign(page)
  const list = page.getByRole('list', { name: 'Layer list' })
  const names = () => list.getByRole('button', { name: /^Layer: / }).allTextContents()
  const layersPanel = page.getByRole('region', { name: 'Layers' })

  // A new design is an empty page; the first stroke makes a drawing, in the same undo step.
  expect(await names()).toEqual([])
  await drag(page, size, [
    [50, 100],
    [350, 100],
  ])
  expect(await names()).toEqual(['Drawing 1'])
  await page.keyboard.press('Control+z')
  expect(await names()).toEqual([])
  expectColor(await designPixel(page, size, 200, 100), WHITE)
  await page.keyboard.press('Control+y')
  expect(await names()).toEqual(['Drawing 1'])
  expectColor(await designPixel(page, size, 200, 100), INK)

  await page.getByRole('button', { name: 'New layer', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Layer: Drawing 2' })).toHaveAttribute('aria-pressed', 'true')
  expect(await names()).toEqual(['Drawing 2', 'Drawing 1'])

  await page.getByRole('button', { name: 'Red', exact: true }).click()
  await drag(page, size, [
    [50, 150],
    [350, 150],
  ])

  await page.getByRole('button', { name: 'Layer: Drawing 2' }).dblclick()
  await page.getByLabel('Layer name').fill('Sky')
  await page.getByLabel('Layer name').press('Enter')
  expect(await names()).toEqual(['Sky', 'Drawing 1'])

  await layersPanel.getByRole('button', { name: 'Send backward' }).click()
  expect(await names()).toEqual(['Drawing 1', 'Sky'])

  await page.getByRole('button', { name: 'Duplicate layer' }).click()
  expect(await names()).toEqual(['Drawing 1', 'Sky copy', 'Sky'])

  await page.getByRole('button', { name: 'Delete layer' }).click()
  await page.getByRole('button', { name: 'Delete layer' }).click()
  expect(await names()).toEqual(['Drawing 1'])
  expectColor(await designPixel(page, size, 200, 150), WHITE)

  // Undo brings back the deleted layers with their paint.
  await page.keyboard.press('Control+z')
  await page.keyboard.press('Control+z')
  expect(await names()).toEqual(['Drawing 1', 'Sky copy', 'Sky'])
  expectColor(await designPixel(page, size, 200, 150), [239, 68, 68])

  // Buttons that can't be used say why.
  await page.getByRole('button', { name: 'Layer: Sky', exact: true }).click()
  await layersPanel.getByRole('button', { name: 'Send backward' }).hover()
  await expect(page.getByRole('tooltip')).toContainText('already at the back')
})

test('painting on a hidden drawing explains what to do instead', async ({ page }) => {
  const size = await newDesign(page)
  await drag(page, size, [
    [50, 100],
    [350, 100],
  ])
  await page.getByRole('button', { name: 'Hide Drawing 1' }).click()
  await drag(page, size, [
    [50, 150],
    [350, 150],
  ])
  await expect(page.getByRole('alert')).toContainText('“Drawing 1” is hidden')
  await page.getByRole('button', { name: 'Show Drawing 1' }).click()
  expectColor(await designPixel(page, size, 200, 150), WHITE)
  expectColor(await designPixel(page, size, 200, 100), INK)
})

test('layer opacity fades a layer, and a whole slider drag is one undo step', async ({ page }) => {
  const size = await newDesign(page)
  await drag(page, size, [
    [50, 150],
    [350, 150],
  ])
  const opacity = page.getByLabel('How solid')
  await opacity.focus()
  for (let i = 0; i < 5; i++) await opacity.press('Shift+ArrowLeft')
  await expect(opacity).toHaveAttribute('aria-valuetext', '50%')
  const faded = await designPixel(page, size, 200, 150)
  expectColor(faded, [141, 142, 145], 10)

  // Shortcuts still work while the slider is focused.
  await page.keyboard.press('Control+z')
  await expect(opacity).toHaveAttribute('aria-valuetext', '100%')
  expectColor(await designPixel(page, size, 200, 150), INK)
})

test('search understands everyday words for the new actions', async ({ page }) => {
  const size = await newDesign(page)
  await drag(page, size, [
    [50, 150],
    [350, 150],
  ])
  await page.keyboard.press('Control+k')
  const search = page.getByRole('combobox', { name: 'What do you want to do?' })
  await search.fill('oops')
  await expect(page.locator('#palette-results').getByRole('option').first()).toContainText('Undo brush stroke')
  await search.press('Enter')
  expectColor(await designPixel(page, size, 200, 150), WHITE)

  await page.keyboard.press('Control+k')
  await search.fill('rubber')
  await expect(page.locator('#palette-results').getByRole('option').first()).toContainText('Eraser tool')
  await search.press('Enter')
  await expect(page.getByRole('button', { name: 'Eraser tool' })).toHaveAttribute('aria-pressed', 'true')
})

test('the brush settings fit on common laptop screens', async ({ page }) => {
  await page.getByRole('button', { name: /Square post/ }).click()
  for (const width of [1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 760 })
    for (const tool of ['Brush tool', 'Eraser tool']) {
      await page.getByRole('button', { name: tool }).click()
      const bar = page.getByRole('toolbar')
      const { scroll, client } = await bar.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }))
      expect(scroll, `${tool} settings at ${width}px wide`).toBeLessThanOrEqual(client)
    }
  }
})

test('the color picker takes the color you see: mixed colors and shadows too', async ({ page }) => {
  const size = await newDesign(page)
  const block = async (color: string, from: [number, number], to: [number, number]) => {
    await page.getByRole('button', { name: color, exact: true }).click()
    await page.keyboard.press('m')
    await drag(page, size, [from, to])
    await page.keyboard.press('Alt+Backspace')
    await page.keyboard.press('Control+d')
  }
  await block('Blue', [100, 100], [300, 200])
  await page.getByRole('button', { name: 'New layer' }).click()
  await block('Yellow', [150, 50], [250, 250])
  await page.keyboard.press('v')
  const effects = page.getByRole('region', { name: 'Effects' }).getByRole('button', { name: /^Effects:/ })
  if ((await effects.getAttribute('aria-expanded')) !== 'true') await effects.click()
  await page.getByLabel("Mix with what's below").selectOption('multiply')
  const pickAt = async (x: number, y: number) => {
    await page.keyboard.press('i')
    await clickAt(page, size, x, y)
    const seen = (await designPixel(page, size, x, y)).slice(0, 3)
    // A soft shadow is drawn finer on a sharp screen, so a spot in it may be a hair lighter or darker.
    const code = page.getByLabel('Color code')
    const apart = async () => {
      const hex = await code.inputValue()
      return Math.max(...seen.map((v, i) => Math.abs(v - parseInt(hex.slice(i * 2, i * 2 + 2), 16))))
    }
    await expect.poll(apart).toBeLessThanOrEqual(4)
    return code.inputValue()
  }
  // Yellow over blue looks dark; that is the color to get, not the yellow.
  expect(await pickAt(200, 150)).not.toBe('FACC15')
  await page.keyboard.press('v')
  await page.getByRole('radio', { name: 'Soft shadow' }).click()
  await expect.poll(async () => (await designPixel(page, size, 200, 254))[0]).toBeLessThan(240)
  expect(await pickAt(200, 254)).not.toBe('FFFFFF')
  await pickAt(200, 150)
})
