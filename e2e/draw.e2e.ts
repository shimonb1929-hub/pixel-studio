import type { Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { designPixel, drag, expectColor, INK, newDesign, WHITE, type Size } from './helpers.ts'
import { expect, test } from './setup.ts'

const BLUE: [number, number, number] = [59, 91, 253]
const GREEN: [number, number, number] = [34, 197, 94]

const layerNames = (page: Page) => page.getByRole('list', { name: 'Layer list' }).getByRole('button', { name: /^Layer: / }).allTextContents()
const shapePanel = (page: Page) => page.getByRole('region', { name: 'Shape' })

async function undoLabel(page: Page) {
  await page.mouse.move(5, 5)
  await page.getByRole('button', { name: 'Undo', exact: true }).hover()
  return page.getByRole('tooltip').textContent()
}

// A wave drawn by hand from left to right across the middle of the design.
function wave(): [number, number][] {
  return Array.from({ length: 30 }, (_, i) => [40 + i * 11, 150 + Math.sin(i / 4.7) * 50] as [number, number])
}

// How many dark pixels a thin upright strip of the design has: the line's thickness there.
async function thicknessAt(page: Page, size: Size, x: number): Promise<number> {
  // Every spot at once: asking for them one by one takes most of a minute on a sharp screen.
  const spots = await Promise.all(Array.from({ length: 141 }, (_, i) => designPixel(page, size, x, 80 + i)))
  return spots.filter(([r, g, b]) => r + g + b < 380).length
}

test('Draw turns a hand-drawn line into a sharp line that can be changed afterwards', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('n')
  await expect(page.getByRole('button', { name: 'Draw tool' })).toHaveAttribute('aria-pressed', 'true')
  // Before drawing, the Shape panel sets up how new lines look.
  await expect(shapePanel(page)).toContainText('New shapes')
  await drag(page, size, wave())
  expect(await layerNames(page)).toEqual(['Drawing 1'])
  expect(await undoLabel(page)).toContain('Undo draw line')
  // The line runs through where the hand went, and nowhere else.
  expectColor(await designPixel(page, size, 40, 150), INK, 40)
  expectColor(await designPixel(page, size, 40, 60), WHITE)
  // It is a line, and stays picked so it can be changed at once.
  await expect(shapePanel(page)).toContainText('Drawing 1')
  await expect(shapePanel(page).getByRole('button', { name: 'Line color' })).toBeVisible()

  // Thick and thin: pointed makes the ends thin and the middle as thick as the line.
  await shapePanel(page).getByRole('slider', { name: 'Thickness' }).fill('600')
  const even = await thicknessAt(page, size, 60)
  await shapePanel(page).getByRole('radiogroup', { name: 'Thick and thin' }).getByRole('radio', { name: 'Pointed' }).click()
  expect(await undoLabel(page)).toContain('Undo thick and thin')
  const pointed = await thicknessAt(page, size, 60)
  expect(pointed).toBeLessThan(even)
  expect(await thicknessAt(page, size, 200)).toBeGreaterThan(pointed)

  // Its points can be moved like any curve.
  await page.getByRole('region', { name: 'Shape' }).getByRole('button', { name: 'Change its shape' }).click()
  await expect(shapePanel(page).getByRole('button', { name: 'Edit points' })).toBeVisible()
})

test('ending where you started draws a closed shape that can be filled', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('n')
  const loop = Array.from({ length: 41 }, (_, i) => {
    const a = (i / 40) * Math.PI * 2
    return [200 + Math.cos(a) * 90, 150 + Math.sin(a) * 90] as [number, number]
  })
  await drag(page, size, loop)
  expect(await layerNames(page)).toEqual(['Drawn shape 1'])
  // No fill yet: the middle stays white, the edge is drawn.
  expectColor(await designPixel(page, size, 200, 150), WHITE)
  expectColor(await designPixel(page, size, 290, 150), INK, 60)
  await expect(shapePanel(page).getByRole('button', { name: 'Fill color' })).toBeVisible()
})

test('outlines sit inside or outside, and can be a gradient', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('u')
  await drag(page, size, [
    [100, 80],
    [300, 220],
  ])
  const panel = shapePanel(page)
  await panel.getByRole('button', { name: 'Outline color' }).click()
  await page.getByRole('button', { name: 'Green', exact: true }).click()
  await panel.getByRole('slider', { name: 'Outline width' }).fill('500')
  await panel.getByRole('button', { name: 'More' }).click()
  const sits = panel.getByRole('radiogroup', { name: 'Outline sits' })
  // Outside: the outline goes all around, covering none of the shape.
  await sits.getByRole('radio', { name: 'Outside' }).click()
  expectColor(await designPixel(page, size, 94, 150), GREEN, 30)
  expectColor(await designPixel(page, size, 104, 150), BLUE)
  // Inside: the shape keeps its size, and the outline covers its edge.
  await sits.getByRole('radio', { name: 'Inside' }).click()
  expectColor(await designPixel(page, size, 96, 150), WHITE)
  expectColor(await designPixel(page, size, 104, 150), GREEN, 30)
  expect(await undoLabel(page)).toContain('Undo outline sits')

  // A gradient along the outline.
  await panel.getByRole('radiogroup', { name: 'Outline color kind' }).getByRole('radio', { name: 'Gradient' }).click()
  expect(await undoLabel(page)).toContain('Undo outline gradient')
  await expect(panel.getByRole('radio', { name: 'Gradient' })).toHaveAttribute('aria-checked', 'true')

  // Corners can be sharp.
  await panel.getByRole('radiogroup', { name: 'Corner look' }).getByRole('radio', { name: 'Pointed' }).click()
  expect(await undoLabel(page)).toContain('Undo corner look')
})

// Draws an SVG file in the page, the way another program would show it, and reads its pixels.
function svgPixels(page: Page, svg: string, size: Size, points: [number, number][]): Promise<number[][]> {
  return page.evaluate(
    async ({ text, w, h, at }) => {
      const url = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }))
      const img = new Image()
      img.src = url
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, w, h)
      ctx.drawImage(img, 0, 0, w, h)
      URL.revokeObjectURL(url)
      return at.map(([x, y]) => Array.from(ctx.getImageData(x, y, 1, 1).data))
    },
    { text: svg, w: size.width, h: size.height, at: points },
  )
}

test('thick and thin lines and outside outlines stay sharp shapes in an SVG file, looking the same', async ({ page }) => {
  const size = await newDesign(page)
  await page.keyboard.press('u')
  await drag(page, size, [
    [60, 40],
    [200, 120],
  ])
  const panel = shapePanel(page)
  await panel.getByRole('button', { name: 'Outline color' }).click()
  await page.getByRole('button', { name: 'Green', exact: true }).click()
  await panel.getByRole('slider', { name: 'Outline width' }).fill('500')
  await panel.getByRole('button', { name: 'More' }).click()
  await panel.getByRole('radiogroup', { name: 'Outline sits' }).getByRole('radio', { name: 'Outside' }).click()

  await page.keyboard.press('n')
  await drag(page, size, wave().map(([x, y]) => [x, y + 60] as [number, number]))
  await panel.getByRole('slider', { name: 'Thickness' }).fill('600')
  await panel.getByRole('radiogroup', { name: 'Thick and thin' }).getByRole('radio', { name: 'Pointed' }).click()

  await page.getByRole('button', { name: /What do you want to do/ }).click()
  await page.getByRole('combobox', { name: 'What do you want to do?' }).fill('svg')
  await page.getByRole('combobox', { name: 'What do you want to do?' }).press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Download your design' })
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download' }).click()])
  const svg = readFileSync((await download.path())!, 'utf8')
  expect(svg).toContain('clipPath')
  expect(svg).not.toContain('<image')

  const points: [number, number][] = [
    [54, 80],
    [66, 80],
    [130, 37],
    [40, 210],
    [200, 210],
    [140, 260],
    [300, 150],
  ]
  const shown = await svgPixels(page, svg, size, points)
  for (const [i, [x, y]] of points.entries()) {
    const design = await designPixel(page, size, x, y)
    expect(Math.max(...[0, 1, 2].map((c) => Math.abs(shown[i][c] - design[c]))), `at ${x}, ${y}`).toBeLessThan(40)
  }
})
