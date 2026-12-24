import { expect, type Locator, type Page } from '@playwright/test'

export interface Size {
  width: number
  height: number
}

// A small design opens at 100%, centered, which makes screen and design positions easy to match.
export async function newDesign(page: Page, width = 400, height = 300): Promise<Size> {
  await page.getByRole('button', { name: /Custom size/ }).click()
  const dialog = page.getByRole('dialog', { name: 'New design' })
  await dialog.getByLabel('Width in pixels').fill(String(width))
  await dialog.getByLabel('Height in pixels').fill(String(height))
  await dialog.getByRole('button', { name: 'Create design' }).click()
  await expectDesignSize(page, width, height)
  await expect(page.getByRole('button', { name: 'Zoom level' })).toHaveText('100%')
  // A new design starts on Arrange, but most tests paint right away.
  await page.getByRole('button', { name: 'Brush tool' }).click()
  return { width, height }
}

// The design's size, read from the canvas's own label (tool settings can show sizes too).
export async function expectDesignSize(page: Page, width: number, height: number) {
  await expect(page.getByRole('main').locator('canvas[aria-label]:not([data-preview])')).toHaveAttribute('aria-label', new RegExp(`, ${width} by ${height} pixels$`))
}

// Where a point of the design is on the screen.
export async function screenPoint(page: Page, size: Size, x: number, y: number) {
  const area = await page.evaluate(() => {
    const main = document.querySelector('main')!
    const rect = main.getBoundingClientRect()
    return { left: rect.left + main.clientLeft, top: rect.top + main.clientTop, width: main.clientWidth, height: main.clientHeight }
  })
  return { x: area.left + (area.width - size.width) / 2 + x, y: area.top + (area.height - size.height) / 2 + y }
}

export async function drag(page: Page, size: Size, points: [number, number][]) {
  const start = await screenPoint(page, size, ...points[0])
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  for (const [x, y] of points.slice(1)) {
    const next = await screenPoint(page, size, x, y)
    await page.mouse.move(next.x, next.y, { steps: 12 })
  }
  await page.mouse.up()
}

// Where to take hold of the bottom right corner of something tiny. It has a frame of at least 36 pixels
// on screen, with the handles on that. `gap` is how far that is from its own corner.
export function tinyCorner(x: number, y: number, width: number, height: number): { at: [number, number]; pullTo: (x: number, y: number) => [number, number] } {
  const gap = [Math.max(0, (36 - width) / 2), Math.max(0, (36 - height) / 2)]
  return { at: [x + gap[0], y + gap[1]], pullTo: (tx, ty) => [tx + gap[0], ty + gap[1]] }
}

export async function clickAt(page: Page, size: Size, x: number, y: number, modifiers: ('Shift' | 'Alt')[] = []) {
  const point = await screenPoint(page, size, x, y)
  for (const key of modifiers) await page.keyboard.down(key)
  await page.mouse.click(point.x, point.y)
  for (const key of modifiers) await page.keyboard.up(key)
}

// The color shown on screen at a point of the design (at 100% zoom).
// Waits for the screen to finish drawing first, so a design that was just opened or changed shows.
export function designPixel(page: Page, size: Size, x: number, y: number): Promise<number[]> {
  return page.evaluate(
    async ([w, h, px, py]) => {
      for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame)
      const main = document.querySelector('main')!
      const canvas = main.querySelector('canvas')!
      const dpr = devicePixelRatio
      const left = Math.round(((main.clientWidth - w) / 2) * dpr)
      const top = Math.round(((main.clientHeight - h) / 2) * dpr)
      return Array.from(canvas.getContext('2d')!.getImageData(left + Math.floor(px * dpr), top + Math.floor(py * dpr), 1, 1).data)
    },
    [size.width, size.height, x, y],
  )
}

export function expectColor(actual: number[], expected: [number, number, number], tolerance = 8) {
  for (let i = 0; i < 3; i++) expect(Math.abs(actual[i] - expected[i]), `channel ${i} of ${actual}`).toBeLessThanOrEqual(tolerance)
}

export const WHITE: [number, number, number] = [255, 255, 255]
export const INK: [number, number, number] = [27, 29, 35]

// Picks a ready-made brush from the Brushes panel (the Brush tool must be on).
export async function pickBrush(page: Page, name: string) {
  await page.getByRole('button', { name: /^Brushes:/ }).click()
  await page.getByRole('dialog', { name: 'Brushes' }).getByRole('radio', { name, exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Brushes' })).toBeHidden()
}

// How many design pixels in a band are painted (not white), counting every 2 px.
export function paintedIn(page: Page, size: Size, band: { x: number; y: number; width: number; height: number }): Promise<number> {
  return page.evaluate(
    ([w, h, bx, by, bw, bh]) => {
      const main = document.querySelector('main')!
      const canvas = main.querySelector('canvas')!
      const dpr = devicePixelRatio
      const left = Math.round(((main.clientWidth - w) / 2) * dpr)
      const top = Math.round(((main.clientHeight - h) / 2) * dpr)
      const ctx = canvas.getContext('2d')!
      let count = 0
      for (let y = by; y < by + bh; y += 2) {
        for (let x = bx; x < bx + bw; x += 2) {
          const [r, g, b] = ctx.getImageData(left + Math.floor(x * dpr), top + Math.floor(y * dpr), 1, 1).data
          if (r + g + b < 600) count++
        }
      }
      return count
    },
    [size.width, size.height, band.x, band.y, band.width, band.height],
  )
}

// The size of what's picked, as the Arrange bar shows it.
export async function expectPickedSize(page: Page, width: number, height: number) {
  await expect(page.getByRole('toolbar').getByRole('button', { name: 'Size and place' })).toHaveText(`${width} × ${height} px`)
}

export async function expectPickedAngle(page: Page, degrees: number) {
  await expect(page.getByRole('toolbar')).toContainText(`${degrees}°`)
}

// The smart helpers for a picked photo live in the Arrange bar's Photo tools menu.
export async function photoTool(page: Page, name: string) {
  await page.getByRole('toolbar').getByRole('button', { name: 'Photo tools' }).click()
  await page.getByRole('menu', { name: 'Photo tools' }).getByRole('menuitem', { name }).click()
}

// How many ink pixels (dark) are in a part of the design.
export function inkIn(page: Page, size: Size, x: number, y: number, width: number, height: number): Promise<number> {
  return page.evaluate(
    ([w, h, rx, ry, rw, rh]) => {
      const main = document.querySelector('main')!
      const canvas = main.querySelector('canvas')!
      const dpr = devicePixelRatio
      const left = Math.round(((main.clientWidth - w) / 2) * dpr)
      const top = Math.round(((main.clientHeight - h) / 2) * dpr)
      const data = canvas.getContext('2d')!.getImageData(left + Math.round(rx * dpr), top + Math.round(ry * dpr), Math.round(rw * dpr), Math.round(rh * dpr)).data
      let ink = 0
      for (let i = 0; i < data.length; i += 4) if ((data[i] + data[i + 1] + data[i + 2]) / 3 < 100) ink++
      return ink
    },
    [size.width, size.height, x, y, width, height] as const,
  )
}

export async function shot(page: Page, size: Size, x: number, y: number, width: number, height: number): Promise<string> {
  const corner = await screenPoint(page, size, x, y)
  const png = await page.screenshot({ clip: { x: corner.x, y: corner.y, width, height } })
  return png.toString('base64')
}

// How many pixels are ink in the first picture, and how many differ clearly between the two.
export async function compareShots(page: Page, a: string, b: string) {
  return page.evaluate(
    async ([first, second]) => {
      const pixels = async (data: string) => {
        const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
        const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
        const ctx = canvas.getContext('2d')!
        ctx.drawImage(bitmap, 0, 0)
        return { data: ctx.getImageData(0, 0, bitmap.width, bitmap.height).data, width: bitmap.width, height: bitmap.height }
      }
      const [pa, pb] = await Promise.all([pixels(first), pixels(second)])
      const light = (p: Uint8ClampedArray, i: number) => (p[i] + p[i + 1] + p[i + 2]) / 3
      const slack = Math.round(devicePixelRatio) - 1
      let ink = 0
      let different = 0
      for (let y = 0; y < pa.height; y++) {
        for (let x = 0; x < pa.width; x++) {
          const i = (y * pa.width + x) * 4
          const value = light(pa.data, i)
          if (value < 128) ink++
          let matched = false
          for (let dy = -slack; dy <= slack && !matched; dy++) {
            for (let dx = -slack; dx <= slack && !matched; dx++) {
              const bx = x + dx
              const by = y + dy
              if (bx < 0 || by < 0 || bx >= pb.width || by >= pb.height) continue
              if (Math.abs(value - light(pb.data, (by * pb.width + bx) * 4)) <= 96) matched = true
            }
          }
          if (!matched) different++
        }
      }
      return { ink, different }
    },
    [a, b] as const,
  )
}

// Adds a photo of one plain color from the menu, on its own layer in the middle.
export async function addPlainPhoto(page: Page, name: string, width: number, height: number, color: string) {
  const base64 = await page.evaluate(
    async ([w, h, fill]) => {
      const canvas = new OffscreenCanvas(w as number, h as number)
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = fill as string
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer())
      return btoa(String.fromCharCode(...bytes))
    },
    [width, height, color],
  )
  const chooser = page.waitForEvent('filechooser')
  await fromMenu(page, 'Add a photo…')
  await (await chooser).setFiles({ name: `${name}.png`, mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') })
  await expect(page.getByRole('button', { name: `Layer: ${name}` })).toBeVisible()
}

// Finds a choice in the Menu, opening the topic it is in. Shows every choice of that topic if needed.
export async function menuChoice(page: Page, name: string | RegExp) {
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  const menu = page.getByRole('menu', { name: 'Menu', exact: true })
  const choice = menu.getByRole('menuitem', { name }).first()
  if (await choice.isVisible()) return choice
  const topics = menu.locator('[data-topic]')
  for (const every of [false, true]) {
    const names = await topics.evaluateAll((all) => all.map((topic) => (topic as HTMLElement).dataset.topic!))
    for (const topic of names) {
      // On a phone a topic takes the place of the list.
      const back = menu.getByRole('menuitem', { name: 'Back to the menu' })
      if (await back.isVisible()) await back.click()
      await menu.locator(`[data-topic="${topic}"]`).click()
      const all = menu.getByRole('menuitem', { name: /^Show every choice/ })
      if (every && (await all.isVisible())) await all.click()
      if (await choice.isVisible()) return choice
    }
  }
  throw new Error(`Nothing called ${name} in the Menu`)
}

export async function fromMenu(page: Page, name: string | RegExp) {
  await (await menuChoice(page, name)).click()
}

// Turning and mirroring what is picked, from the Arrange bar's menu.
export async function turnMenu(page: Page, name: string) {
  await page.getByRole('toolbar').getByRole('button', { name: 'Turn and flip' }).click()
  await page.getByRole('menu', { name: 'Turn and flip' }).getByRole('menuitem', { name }).click()
}

// The words in the typing box, with a line break wherever one shows.
export async function typedWords(box: Locator): Promise<string> {
  return box.evaluate((el) => {
    const copy = el.cloneNode(true) as HTMLElement
    for (const br of copy.querySelectorAll('br:not([data-end])')) br.replaceWith('\n')
    return copy.textContent ?? ''
  })
}
