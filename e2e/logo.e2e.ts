import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { clickAt, designPixel, drag, expectColor, inkIn, newDesign, WHITE, type Size } from './helpers.ts'
import { expect, test } from './setup.ts'

// Working on a whole logo at once: bending it, giving it a side, changing all its colors, and saving
// every file a shop asks for.

const BLUE: [number, number, number] = [59, 91, 253]

// A square with a word below it, both picked.
async function smallLogo(page: Page): Promise<Size> {
  const size = await newDesign(page, 600, 400)
  await page.keyboard.press('u')
  await page.getByRole('radio', { name: 'Rectangle' }).click()
  await drag(page, size, [[200, 60], [400, 180]])
  await page.keyboard.press('t')
  await clickAt(page, size, 200, 250)
  await page.keyboard.type('LOGO שלום')
  await page.keyboard.press('Escape')
  await page.keyboard.press('v')
  await clickAt(page, size, 300, 120)
  await page.keyboard.press('Control+a')
  return size
}

const logoMenu = async (page: Page, name: string) => {
  await page.getByRole('toolbar').getByRole('button', { name: 'Logo', exact: true }).click()
  await page.getByRole('menuitem', { name }).click()
}

test('3D side goes behind the logo, words and all, and is one step to undo', async ({ page }) => {
  const size = await smallLogo(page)
  expectColor(await designPixel(page, size, 406, 186), WHITE)
  await logoMenu(page, '3D side')
  const card = page.getByRole('region', { name: '3D side' })
  await expect(card).toBeVisible()
  await card.getByLabel('Side color').fill('#ff0000')
  await expect.poll(async () => (await designPixel(page, size, 406, 186)).slice(0, 3)).toEqual([255, 0, 0])
  expectColor(await designPixel(page, size, 300, 120), BLUE)
  await page.keyboard.press('Enter')
  await expect(card).toHaveCount(0)
  await expect.poll(async () => (await designPixel(page, size, 406, 186)).slice(0, 3)).toEqual([255, 0, 0])
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await designPixel(page, size, 406, 186)).slice(0, 3)).toEqual([...WHITE])
})

test('bend together: the square and the word bend as one, and Esc leaves them alone', async ({ page }) => {
  const size = await smallLogo(page)
  await logoMenu(page, 'Bend together')
  const card = page.getByRole('region', { name: 'Bend together' })
  await expect(card).toBeVisible()
  // An arch: the corner of the square comes down and empties its old place.
  await expect.poll(async () => (await designPixel(page, size, 203, 63)).slice(0, 3)).toEqual([...WHITE])
  await page.keyboard.press('Escape')
  await expect(card).toHaveCount(0)
  await expect.poll(async () => (await designPixel(page, size, 203, 63))[2]).toBeGreaterThan(240)
  expectColor(await designPixel(page, size, 203, 63), BLUE)
  expect(await inkIn(page, size, 200, 220, 300, 80)).toBeGreaterThan(50)
})

test('change all colors: a ready set, one color by hand, and starting over', async ({ page }) => {
  const size = await smallLogo(page)
  await logoMenu(page, 'Change all colors')
  const card = page.getByRole('region', { name: 'Change all colors' })
  await expect(card.locator('input[type="color"]')).toHaveCount(2)
  await card.getByRole('button', { name: 'Forest' }).click()
  await expect.poll(async () => (await designPixel(page, size, 300, 120))[2]).toBeLessThan(120)
  await card.getByRole('button', { name: 'Start over' }).click()
  await expect.poll(async () => (await designPixel(page, size, 300, 120))[2]).toBeGreaterThan(240)
  for (const dot of await card.locator('input[type="color"]').all()) await dot.fill('#00aa00')
  await expect.poll(async () => (await designPixel(page, size, 300, 120)).slice(0, 3)).toEqual([0, 170, 0])
  await card.getByRole('button', { name: 'Apply' }).click()
  await expect(card).toHaveCount(0)
  await expect.poll(async () => (await designPixel(page, size, 300, 120)).slice(0, 3)).toEqual([0, 170, 0])
})

test('save logo files: color, black, white and one color, as lines and pictures, in one zip', async ({ page }) => {
  await smallLogo(page)
  await logoMenu(page, 'Save logo files')
  const dialog = page.getByRole('dialog', { name: 'Save logo files' })
  await dialog.getByLabel('File name').fill('My logo')
  await dialog.getByLabel('Pick the color').fill('#cc0000')
  const [file] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Save the files' }).click()])
  expect(file.suggestedFilename()).toBe('My logo.zip')
  const zip = readFileSync((await file.path())!).toString('latin1')
  for (const name of ['Full color/My logo full color.svg', 'Full color/My logo full color.pdf', 'Black/My logo black.png', 'White/My logo white.svg', 'One color/My logo one color.svg', 'Small icons/My logo 32.png']) expect(zip).toContain(name)
  // Lines only, with no fonts or pictures needed.
  expect(zip).toContain('fill="#cc0000"')
  expect(zip).not.toContain('<text')
  expect(zip).not.toContain('<image')
  await expect(dialog).toHaveCount(0)
})

test('a color fade in a print PDF is a real fade, not a picture, and looks like the design', async ({ page }) => {
  await newDesign(page, 200, 100)
  const result = await page.evaluate(async () => {
    const [{ exportDocument }, { pdfToDocument }, { flattenDocument }] = await Promise.all([import('/src/editor/io.ts'), import('/src/editor/pdfImport.ts'), import('/src/editor/compose.ts')])
    const shape = (id: string, type: 'linear' | 'radial', cx: number) => ({
      id, kind: 'shape', name: id, visible: true, opacity: 1, locked: false, adjust: null,
      box: { cx, cy: 50, width: 80, height: 60, rotation: 0.3 },
      geometry: { type: 'ellipse', corners: 0, sides: 5, arrow: false },
      fill: { kind: 'gradient', gradient: { type, angle: 30, stops: [{ at: 0, color: '#ffe066', opacity: 1 }, { at: 0.4, color: '#c05020', opacity: 1 }, { at: 1, color: '#103060', opacity: 1 }] } },
      outline: null,
    })
    const doc = { id: 'd', name: 'fade', width: 200, height: 100, background: '#ffffff', layers: [shape('a', 'linear', 50), shape('b', 'radial', 150)], activeLayerId: 'a', selection: null } as never
    const pdf = await exportDocument(doc, 'pdf', 1, { purpose: 'print', widthInches: 2, bleed: false, cropMarks: false })
    const text = new TextDecoder('latin1').decode(await pdf.arrayBuffer())
    const { doc: opened } = await pdfToDocument(new File([pdf], 'fade.pdf', { type: 'application/pdf' }))
    const read = (source: HTMLCanvasElement) => {
      const canvas = document.createElement('canvas')
      canvas.width = 200
      canvas.height = 100
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, 200, 100)
      ctx.drawImage(source, 0, 0, 200, 100)
      return ctx.getImageData(0, 0, 200, 100).data
    }
    const a = read(flattenDocument(doc))
    const b = read((opened.layers[0] as unknown as { canvas: HTMLCanvasElement }).canvas)
    let far = 0
    let off = 0
    for (let i = 0; i < a.length; i++) {
      off += Math.abs(a[i] - b[i])
      if (Math.abs(a[i] - b[i]) > 90) far++
    }
    return { pictures: text.includes('/Subtype /Image'), fades: text.split('/ShadingType').length - 1, off: off / a.length, far: far / a.length }
  })
  expect(result.pictures).toBe(false)
  expect(result.fades).toBe(2)
  // Print inks are a little different on screen, so only the look is compared.
  expect(result.off).toBeLessThan(14)
  expect(result.far).toBeLessThan(0.03)
})

test('a ready logo starts a logo of your own: words and shapes, picked and saved together', async ({ page }) => {
  await page.getByRole('button', { name: /All layouts/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Ready layouts' })
  await dialog.getByRole('tab', { name: 'Logos' }).click()
  await expect(dialog.getByRole('option')).toHaveCount(6)
  await dialog.getByRole('option', { name: 'Round badge' }).click()
  await dialog.getByRole('button', { name: 'Use this layout' }).click()
  await expect(dialog).toHaveCount(0)
  await page.keyboard.press('v')
  await page.keyboard.press('Control+a')
  await logoMenu(page, 'Save logo files')
  const files = page.getByRole('dialog', { name: 'Save logo files' })
  const save = files.getByRole('button', { name: 'Save the files' })
  await expect(save).not.toHaveAttribute('aria-disabled', 'true')
  const [file] = await Promise.all([page.waitForEvent('download'), save.click()])
  const zip = readFileSync((await file.path())!).toString('latin1')
  // The words are cut out of the badge, so the one-color logo is a single shape.
  expect(zip).toContain('fill="#000000"')
  expect(zip).not.toContain('<text')
})
