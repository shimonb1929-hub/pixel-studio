import type { Page } from '@playwright/test'
import { addPlainPhoto, designPixel, drag, expectColor, expectDesignSize, INK, newDesign, WHITE } from './helpers.ts'
import { expect, test } from './setup.ts'

// Photos, shapes and drawings with several looks at once: faded, mirrored, round, turned, cut. The
// pictures here are plain blocks of color drawn in code.

// Runs a check in the page with the editor's own code. `kit` has the things most checks start from.
async function withKit(page: Page) {
  await page.evaluate(async () => {
    const { createCanvas, layerFromCanvas } = await import('/src/editor/document.ts')
    const { flattenDocument } = await import('/src/editor/compose.ts')
    // Four blocks: red, green, blue and yellow.
    const blocks = () => {
      const canvas = createCanvas(200, 100)
      const ctx = canvas.getContext('2d')!
      ;['#ff0000', '#00ff00', '#0000ff', '#ffff00'].forEach((color, i) => {
        ctx.fillStyle = color
        ctx.fillRect((i % 2) * 100, i < 2 ? 0 : 50, 100, 50)
      })
      return canvas
    }
    const box = (extra: object) => ({ cx: 200, cy: 150, width: 200, height: 100, rotation: 0, ...extra })
    const look = (layers: object[], width = 400, height = 300) => {
      const canvas = flattenDocument({ id: 'd', name: 'd', width, height, background: '#ffffff', layers, activeLayerId: '', selection: null } as never)
      return canvas.getContext('2d')!.getImageData(0, 0, width, height)
    }
    const kit = {
      blocks,
      look,
      photo: (extra: object = {}, looks: object = {}) => ({ ...layerFromCanvas('p', blocks()), box: box(extra), ...looks }),
      shape: (extra: object = {}, looks: object = {}) => ({ id: 's', kind: 'shape', name: 's', visible: true, opacity: 1, locked: false, adjust: null, box: box(extra), geometry: { type: 'rectangle', corners: 0, sides: 4, arrow: false }, fill: { kind: 'color', color: '#ff0000' }, outline: null, ...looks }),
      doc: (layers: object[]) => ({ id: 'd', name: 'd', width: 400, height: 300, background: '#ffffff', layers, activeLayerId: 's', selection: null }),
      at: (image: ImageData, x: number, y: number) => [...image.data.slice((y * image.width + x) * 4, (y * image.width + x) * 4 + 3)],
      // How many pixels look different.
      different: (a: ImageData, b: ImageData, tolerance = 50) => {
        let count = 0
        for (let i = 0; i < a.data.length; i += 4) if ([0, 1, 2].some((k) => Math.abs(a.data[i + k] - b.data[i + k]) > tolerance)) count++
        return count
      },
    }
    ;(window as unknown as { kit: unknown }).kit = kit
  })
}

type Kit = any

test('a mirrored photo with a faded side keeps that side faded when another photo takes its place', async ({ page }) => {
  await withKit(page)
  const sides = await page.evaluate(async () => {
    const { kit } = window as unknown as { kit: Kit }
    const { swapPhoto } = await import('/src/editor/cropPhoto.ts')
    const { addFade } = await import('/src/editor/hide.ts')
    const photo = kit.photo({ width: -200 })
    const faded = { ...photo, hide: addFade(photo, 'left') }
    return [faded, swapPhoto(faded, kit.blocks(), 'new')].map((layer) => {
      const image = kit.look([layer])
      return [kit.at(image, 103, 120), kit.at(image, 297, 120)].map((color) => Math.min(...color) > 200)
    })
  })
  // The photo is mirrored, so its left is on the right here.
  expect(sides).toEqual([[false, true], [false, true]])
})

test('cutting, erasing and joining keep a shape’s photo, faded side and bend where they were', async ({ page }) => {
  await withKit(page)
  const results = await page.evaluate(async () => {
    const { kit } = window as unknown as { kit: Kit }
    const { cutDesign, eraseOnShape } = await import('/src/editor/cutActions.ts')
    const { combinePaths } = await import('/src/editor/combine.ts')
    const { shapeWithPaths } = await import('/src/editor/cutPaths.ts')
    const { addFade } = await import('/src/editor/hide.ts')
    const out: Record<string, number> = {}
    const fill = { kind: 'photo', canvas: kit.blocks(), zoom: 1.3, x: 0.4, y: -0.7 }
    const things: Record<string, Kit> = {
      photo: kit.shape({}, { fill }),
      mirrored: kit.shape({ width: -200, rotation: 0.7 }, { fill }),
      bent: kit.shape({}, { geometry: { type: 'rectangle', corners: 0, sides: 4, arrow: false, warp: { kind: 'arch', amount: 0.8 } } }),
    }
    const plain = kit.shape()
    things.faded = { ...plain, hide: addFade(plain, 'left') }
    for (const [name, shape] of Object.entries(things)) {
      const before = kit.look([shape])
      const cut = cutDesign(kit.doc([shape]), { x: 190, y: 5 }, { x: 215, y: 295 }, false, 1) as Kit
      out[`${name} cut in ${cut.doc.layers.length}`] = kit.different(before, kit.look(cut.doc.layers))
      // Rubbing out only the right end leaves the rest as it was.
      const rubbed = eraseOnShape(kit.doc([shape]), shape.id, [{ x: 330, y: 20 }, { x: 330, y: 280 }], 40) as Kit
      const after = kit.look((rubbed.doc ?? kit.doc([shape])).layers)
      let moved = 0
      for (let y = 0; y < 300; y++) for (let x = 0; x < 280; x++) if (kit.at(before, x, y).some((v: number, i: number) => Math.abs(v - kit.at(after, x, y)[i]) > 50)) moved++
      out[`${name} rubbed`] = moved
      const small = kit.shape({ width: 10, height: 10 })
      const joined = shapeWithPaths(shape, combinePaths([shape, small], 'join'), 'j', 'j')
      out[`${name} joined`] = kit.different(before, kit.look([joined]))
    }
    return out
  })
  // Only soft edges along a cut may differ a little.
  for (const [name, count] of Object.entries(results)) expect(count, name).toBeLessThan(150)
  expect(Object.keys(results).filter((name) => name.endsWith('cut in 2'))).toHaveLength(4)
})

test('a round or faded photo that fills the page stays round or faded when it is made straight', async ({ page }) => {
  await withKit(page)
  const spots = await page.evaluate(async () => {
    const { kit } = window as unknown as { kit: Kit }
    const { straightenLayer } = await import('/src/editor/smartPhoto.ts')
    const { addFade } = await import('/src/editor/hide.ts')
    const page = { width: 400, height: 300 }
    const full = kit.photo(page)
    const round = kit.look([straightenLayer({ ...full, round: 0.3 }, 8, page)])
    const faded = kit.look([straightenLayer({ ...full, hide: addFade(full, 'left') }, 8, page)])
    return { corner: kit.at(round, 6, 6), edge: kit.at(faded, 2, 150) }
  })
  expectColor(spots.corner, WHITE)
  expect(Math.min(...spots.edge)).toBeGreaterThan(245)
})

test('a mirrored, colorless photo put inside a shape looks the same in there', async ({ page }) => {
  await withKit(page)
  const results = await page.evaluate(async () => {
    const { kit } = window as unknown as { kit: Kit }
    const { photoToPutInside } = await import('/src/editor/smartPhoto.ts')
    const { photoWhereItWas, withPhoto } = await import('/src/editor/photoFill.ts')
    const { NO_ADJUSTMENTS } = await import('/src/editor/adjust.ts')
    return [
      [kit.photo({ width: -200 }), kit.shape()],
      [kit.photo({ height: -100 }), kit.shape({ width: -200 })],
      [kit.photo({}, { adjust: { ...NO_ADJUSTMENTS, saturation: -1 } }), kit.shape()],
    ].map(([photo, shape]) => {
      const inside = photoToPutInside(kit.doc([photo]), photo, shape)
      return kit.different(kit.look([photo]), kit.look([withPhoto(shape, photoWhereItWas(shape, inside.canvas, inside.middle, inside.width, inside.height))]))
    })
  })
  for (const count of results) expect(count).toBeLessThan(20)
})

test('words flowing around a round photo come in close where its corners are cut off', async ({ page }) => {
  await withKit(page)
  const left = await page.evaluate(async () => {
    const { kit } = window as unknown as { kit: Kit }
    const { wrapOutlines } = await import('/src/text/wrapAround.ts')
    const circle = kit.photo({ width: 100 }, { round: 1, textWrap: { mode: 'shape', gap: 0 } })
    const { outlines } = wrapOutlines(circle)!
    // The circle's top is in the middle, not all along the top of the photo.
    const top = outlines.flat().filter((p) => p.y < 105)
    return { from: Math.min(...top.map((p) => p.x)), to: Math.max(...top.map((p) => p.x)) }
  })
  expect(left.from).toBeGreaterThan(170)
  expect(left.to).toBeLessThan(230)
})

test('what is painted on a round photo is all still there after resizing the design', async ({ page }) => {
  const size = await newDesign(page)
  await addPlainPhoto(page, 'red', 200, 100, '#ff0000')
  await page.keyboard.press('Control+k')
  await page.keyboard.type('corner radius')
  await page.getByRole('option', { name: /Round the corners of the photo/ }).first().click()
  await expect.poll(async () => (await designPixel(page, size, 101, 101)).slice(0, 3)).toEqual(WHITE)
  await page.getByRole('button', { name: 'Brush tool' }).click()
  // Out to the corner of the page.
  await drag(page, size, [
    [200, 150],
    [40, 40],
    [4, 4],
    [1, 1],
  ])
  await expect.poll(async () => (await designPixel(page, size, 2, 2)).slice(0, 3)).toEqual(INK)
  await page.keyboard.press('Control+k')
  await page.getByRole('combobox', { name: 'What do you want to do?' }).fill('resize design')
  await page.getByRole('combobox', { name: 'What do you want to do?' }).press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Resize design' })
  await dialog.getByLabel('New width in pixels').fill('800')
  await dialog.getByRole('button', { name: 'Resize' }).click()
  await expectDesignSize(page, 800, 600)
  await page.keyboard.press('Control+Alt+0')
  expectColor(await designPixel(page, { width: 800, height: 600 }, 4, 4), INK)
})

// Little drawings the way logo makers and icon sets write them.
const DRAWINGS: Record<string, string> = {
  'arcs written close together': '<path d="M9 9a5 5 0 1010 0 5 5 0 10-10 0z"/>',
  'flat ends and sharp corners': '<path d="M4 4H20V20" fill="none" stroke="#000" stroke-width="3"/>',
  'round ends': '<path d="M4 4H20V20" fill="none" stroke="#000" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  'dashes': '<path d="M2 12H22" stroke="#000" stroke-width="1" stroke-dasharray="3 2"/>',
  'a filled open line': '<polyline points="4,4 20,4 20,20" fill="#f00"/>',
  'a filled open line with an outline': '<path d="M4 4L20 4L20 20" fill="#f00" stroke="#00f" stroke-width="2"/>',
  'outlines over each other': '<path d="M2 2h12v12h-12zM8 8h12v12h-12z"/>',
  'a hole': '<path d="M2 2h20v20h-20zM8 8v8h8v-8z"/>',
  'a see-through outline': '<rect x="4" y="4" width="16" height="10" fill="#f00" stroke="#000" stroke-width="3" stroke-opacity=".2"/>',
  'an outline that never gets thicker': '<rect x="4" y="4" width="16" height="10" fill="none" stroke="#000" stroke-width="20" vector-effect="non-scaling-stroke"/>',
}

test('drawings come in as shapes that look the way the browser shows them', async ({ page }) => {
  await withKit(page)
  const results = await page.evaluate(async (drawings) => {
    const { kit } = window as unknown as { kit: Kit }
    const { svgToShapes } = await import('/src/editor/svgImport.ts')
    const out: Record<string, number> = {}
    for (const [name, inside] of Object.entries(drawings)) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="1000" height="1000">${inside}</svg>`
      const picture = new Image()
      picture.src = `data:image/svg+xml,${encodeURIComponent(svg)}`
      await picture.decode()
      const canvas = new OffscreenCanvas(1000, 1000)
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, 1000, 1000)
      ctx.drawImage(picture, 0, 0, 1000, 1000)
      const read = await svgToShapes(svg, { id: 'g', name: 'g' })
      out[name] = read ? kit.different(ctx.getImageData(0, 0, 1000, 1000), kit.look(read.shapes, 1000, 1000), 60) : -1
    }
    return out
  }, DRAWINGS)
  for (const [name, count] of Object.entries(results)) {
    expect(count, name).toBeGreaterThanOrEqual(0)
    expect(count, name).toBeLessThan(100)
  }
})
