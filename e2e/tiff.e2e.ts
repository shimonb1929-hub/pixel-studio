import { designPixel, expectColor, expectDesignSize, WHITE } from './helpers.ts'
import { expect, test } from './setup.ts'

// A scan of two pages as a fax machine makes it: 400 dots across and 150 lines that are twice as
// tall. The left half of the first page is black, and the right half of the second. Made in code
// with plain boxes, so it is not a picture of anything.
const SCAN = Buffer.from(
  'SUkqADYAAAArzDJF/////////////////////////////////////////////////8AEAEAADAAAAQMAAQAAAJABAAABAQMAAQAAAJYAAAACAQMAAQAAAAEAAAADAQMAAQAAAAQAAAAGAQMAAQAAAAEAAAARAQQAAQAAAAgAAAAWAQMAAQAAAJYAAAAXAQQAAQAAAC0AAAAaAQUAAQAAAMwAAAAbAQUAAQAAANQAAAAcAQMAAQAAAAEAAAAoAQMAAQAAAAIAAAAoAQAAyAAAAAEAAABkAAAAAQAAAAAAAABJSSoASAAAACahki//////////////////////////////////////////////////////////////////////////+ACACAAMAAABAwABAAAAkAEAAAEBAwABAAAAlgAAAAIBAwABAAAAAQAAAAMBAwABAAAABAAAAAYBAwABAAAAAQAAABEBBAABAAAA6AAAABYBAwABAAAAlgAAABcBBAABAAAAPwAAABoBBQABAAAAvgEAABsBBQABAAAAxgEAABwBAwABAAAAAQAAACgBAwABAAAAAgAAAAAAAADIAAAAAQAAAGQAAAABAAAAAAA=',
  'base64',
)
const BLACK: [number, number, number] = [0, 0, 0]

// A tiny picture with plain numbers in it: red, stored lying on its side (turn 6).
function redTiff(): Buffer {
  const [width, height] = [300, 200]
  const tags: [number, number, number][] = [[256, 3, width], [257, 3, height], [258, 3, 8], [259, 3, 1], [262, 3, 2], [273, 4, 200], [274, 3, 6], [277, 3, 3], [278, 3, height], [279, 4, width * height * 3]]
  const file = Buffer.alloc(200 + width * height * 3)
  file.write('II*\0', 'latin1')
  file.writeUInt32LE(8, 4)
  file.writeUInt16LE(tags.length, 8)
  tags.forEach(([id, kind, value], i) => {
    const at = 10 + i * 12
    file.writeUInt16LE(id, at)
    file.writeUInt16LE(kind, at + 2)
    file.writeUInt32LE(1, at + 4)
    file.writeUInt32LE(value, at + 8)
  })
  // The top half of what is stored is red, the rest blue.
  for (let i = 0; i < width * height; i++) file[200 + i * 3 + (i < (width * height) / 2 ? 0 : 2)] = 200
  return file
}

test('a scan with two pages opens as two pages, with its true shape', async ({ page }) => {
  await page.locator('input[type=file]').setInputFiles({ name: 'scan.tif', mimeType: 'application/octet-stream', buffer: SCAN })
  await expectDesignSize(page, 400, 300)
  const size = { width: 400, height: 300 }
  await page.keyboard.press('ControlOrMeta+Alt+0')
  await expect(page.getByRole('button', { name: 'Zoom level' })).toHaveText('100%')
  expectColor(await designPixel(page, size, 100, 280), BLACK)
  expectColor(await designPixel(page, size, 300, 280), WHITE)
  await page.getByRole('button', { name: /^Page 2/ }).first().click()
  await expect.poll(async () => (await designPixel(page, size, 300, 150)).slice(0, 3)).toEqual(BLACK)
  expectColor(await designPixel(page, size, 100, 150), WHITE)
})

test('a TIFF picture opens the right way up, and a broken one explains itself', async ({ page }) => {
  const input = page.locator('input[type=file]')
  await input.setInputFiles({ name: 'photo.tiff', mimeType: 'image/tiff', buffer: redTiff() })
  await expectDesignSize(page, 200, 300)
  const size = { width: 200, height: 300 }
  await page.keyboard.press('ControlOrMeta+Alt+0')
  await expect(page.getByRole('button', { name: 'Zoom level' })).toHaveText('100%')
  expectColor(await designPixel(page, size, 150, 150), [200, 0, 0])
  expectColor(await designPixel(page, size, 50, 150), [0, 0, 200])

  await input.setInputFiles({ name: 'broken.tif', mimeType: 'image/tiff', buffer: Buffer.concat([redTiff().subarray(0, 60), Buffer.alloc(300)]) })
  await expect(page.getByRole('alert')).toContainText("This file couldn't be opened")
})
