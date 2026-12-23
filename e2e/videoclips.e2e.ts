import { readFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { drag, newDesign } from './helpers.ts'
import { expect, test } from './setup.ts'

// Your own video clips in the video studio. The test clip is 3 seconds of plain color with a tone:
// red for a second, then green, then blue.

const CLIP = { name: 'colors.webm', mimeType: 'video/webm', path: 'e2e/files/colors-clip.webm' }
const clip = async () => ({ name: CLIP.name, mimeType: CLIP.mimeType, buffer: await readFile(CLIP.path) })

const timelineBar = (page: Page) => page.getByRole('region', { name: 'Timeline' })
const clipPanel = (page: Page) => page.getByRole('region', { name: 'Video clip' })
const scenes = (page: Page) => timelineBar(page).getByRole('button', { name: /^Scene \d+$/ })
const sceneChange = (page: Page) => videoPanel(page).getByRole('group', { name: 'Scene change' })
const videoPanel = (page: Page) => page.getByRole('region', { name: 'Video', exact: true })

// The main color in the middle of a canvas: red, green, blue or none of them.
async function colorOf(page: Page, name: string): Promise<string> {
  return page.getByLabel(name).evaluate((c: HTMLCanvasElement) => {
    const [r, g, b] = c.getContext('2d')!.getImageData(Math.round(c.width / 2), Math.round(c.height / 2), 1, 1).data
    if (r > 150 && g < 90 && b < 90) return 'red'
    if (g > 110 && r < 90 && b < 110) return 'green'
    if (b > 150 && r < 90 && g < 110) return 'blue'
    return `${r},${g},${b}`
  })
}

// A sound file with a plain tone, some seconds long.
function tone(seconds: number): Buffer {
  const rate = 16000
  const count = Math.round(seconds * rate)
  const file = Buffer.alloc(44 + count * 2)
  file.write('RIFF', 0)
  file.writeUInt32LE(36 + count * 2, 4)
  file.write('WAVEfmt ', 8)
  file.writeUInt32LE(16, 16)
  file.writeUInt16LE(1, 20)
  file.writeUInt16LE(1, 22)
  file.writeUInt32LE(rate, 24)
  file.writeUInt32LE(rate * 2, 28)
  file.writeUInt16LE(2, 32)
  file.writeUInt16LE(16, 34)
  file.write('data', 36)
  file.writeUInt32LE(count * 2, 40)
  for (let i = 0; i < count; i++) file.writeInt16LE(Math.round(Math.sin((i / rate) * 440 * Math.PI * 2) * 8000), 44 + i * 2)
  return file
}

// Sets a slider that shows moments, in seconds.
async function slideTo(page: Page, name: string, value: number) {
  await page.getByRole('slider', { name, exact: true }).fill(String(value))
}

async function addClips(page: Page, files: { name: string; mimeType: string; buffer: Buffer }[]) {
  const chooser = page.waitForEvent('filechooser')
  await timelineBar(page).getByRole('button', { name: 'Photos and clips' }).click()
  await (await chooser).setFiles(files)
}

async function openVideoStudio(page: Page) {
  await newDesign(page, 320, 180)
  await page.getByRole('button', { name: 'Video', exact: true }).click()
  await expect(timelineBar(page)).toBeVisible()
}

test('a clip becomes a scene as long as it is, is cut in two, trimmed, slowed down and downloaded', async ({ page }) => {
  test.setTimeout(120_000)
  await openVideoStudio(page)
  await addClips(page, [await clip()])
  await expect(clipPanel(page)).toBeVisible()
  // The empty scene was used, and lasts as long as the clip.
  await expect(scenes(page)).toHaveCount(1)
  await expect(timelineBar(page)).toContainText('0:03')

  // Any moment of it can be looked at.
  for (const [moment, color] of [[0.5, 'red'], [2.5, 'blue'], [1.5, 'green']] as const) {
    await slideTo(page, 'Moment of the scene', moment)
    await expect.poll(() => colorOf(page, 'Preview of this scene, playing')).toBe(color)
  }

  // Cut at one second: the second scene starts green, and the first is only red.
  await slideTo(page, 'Moment of the scene', 1)
  await videoPanel(page).getByRole('button', { name: 'Cut the scene here' }).click()
  await expect(scenes(page)).toHaveCount(2)
  await expect(timelineBar(page)).toContainText('0:03')
  await slideTo(page, 'Moment of the scene', 0.1)
  await expect.poll(() => colorOf(page, 'Preview of this scene, playing')).toBe('green')
  await scenes(page).first().click()
  await slideTo(page, 'Moment of the scene', 0.9)
  await expect.poll(() => colorOf(page, 'Preview of this scene, playing')).toBe('red')

  // Without the first part, the video is two seconds.
  await timelineBar(page).getByRole('button', { name: 'More for this scene' }).click()
  await page.getByRole('menuitem', { name: 'Delete this scene' }).click()
  await expect(scenes(page)).toHaveCount(1)
  await expect(timelineBar(page)).toContainText('0:02')
  await slideTo(page, 'Moment of the scene', 0.5)
  await expect.poll(() => colorOf(page, 'Preview of this scene, playing')).toBe('green')

  // Half speed makes it twice as long.
  await page.getByRole('list', { name: 'Layer list' }).getByRole('button', { name: /^Layer: colors/ }).click()
  const speed = clipPanel(page).getByRole('slider', { name: 'How fast it plays' })
  await speed.fill('250')
  await expect(speed).toHaveAttribute('aria-valuetext', '0.5×')
  await clipPanel(page).getByRole('button', { name: 'Make the scene as long as the clip' }).click()
  await expect(timelineBar(page)).toContainText('0:04')
  await slideTo(page, 'Moment of the scene', 1.5)
  await expect.poll(() => colorOf(page, 'Preview of this scene, playing')).toBe('green')

  // The download plays the same clip, with its sound.
  await page.getByRole('region', { name: 'Video', exact: true }).getByRole('button', { name: 'Download video' }).click()
  const player = page.getByRole('dialog', { name: 'Play the video' })
  await player.getByRole('radio', { name: '24' }).click()
  const download = page.waitForEvent('download', { timeout: 90_000 })
  await player.getByRole('button', { name: 'Make the video' }).click()
  const bytes = await readFile(await (await download).path())
  await player.getByRole('button', { name: 'Close' }).click()

  // Opened as a new video, the made file is green, then blue, four seconds long.
  await addClips(page, [{ name: 'made.webm', mimeType: bytes.subarray(4, 8).toString() === 'ftyp' ? 'video/mp4' : 'video/webm', buffer: bytes }])
  await expect(scenes(page)).toHaveCount(2)
  await expect(clipPanel(page)).toContainText('made')
  await expect(clipPanel(page).getByRole('slider', { name: 'How loud' })).toBeVisible()
  await slideTo(page, 'Moment of the scene', 1)
  await expect.poll(() => colorOf(page, 'Preview of this scene, playing')).toBe('green')
  await slideTo(page, 'Moment of the scene', 3)
  await expect.poll(() => colorOf(page, 'Preview of this scene, playing')).toBe('blue')
})

test('clips are kept with the design, in the browser and in its project file', async ({ page }) => {
  test.setTimeout(90_000)
  await openVideoStudio(page)
  await addClips(page, [await clip()])
  await expect(clipPanel(page)).toBeVisible()
  await expect(page.locator('header').getByText(/^(Saving…|Saved|Not saved)$/)).toHaveText('Saved')
  await page.reload()
  await page.getByRole('button', { name: 'Open My design 1' }).click()
  await slideTo(page, 'Moment of the scene', 2.5)
  await expect.poll(() => colorOf(page, 'Preview of this scene, playing')).toBe('blue')

  // The project file holds the clip, so it opens on any computer.
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Download project…' }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('dialog').getByRole('button', { name: /^Download/ }).click()
  const file = await readFile(await (await download).path())
  expect(file.length).toBeGreaterThan((await clip()).buffer.length)
  // Opened where this browser's own copy of the clip isn't known: a fresh page with nothing kept.
  await page.evaluate(() => new Promise((done) => (indexedDB.deleteDatabase('pixel-studio-clips').onblocked = done)))
  await page.goto('/')
  await page.locator('input[type=file]').first().setInputFiles({ name: 'clip.pixel', mimeType: '', buffer: file })
  await slideTo(page, 'Moment of the scene', 1.5)
  await expect.poll(() => colorOf(page, 'Preview of this scene, playing')).toBe('green')
})

test('a slideshow in one step, one scene change for all, and dragging scenes around', async ({ page }) => {
  await openVideoStudio(page)
  const photo = async (color: string) =>
    Buffer.from(
      await page.evaluate(async (color) => {
        const c = document.createElement('canvas')
        c.width = 320
        c.height = 180
        const x = c.getContext('2d')!
        x.fillStyle = color
        x.fillRect(0, 0, 320, 180)
        const blob = await new Promise<Blob>((done) => c.toBlob((b) => done(b!), 'image/png'))
        return Array.from(new Uint8Array(await blob.arrayBuffer()))
      }, color),
    )
  await addClips(page, [
    { name: 'one.png', mimeType: 'image/png', buffer: await photo('#e02020') },
    { name: 'two.png', mimeType: 'image/png', buffer: await photo('#20a040') },
    { name: 'three.png', mimeType: 'image/png', buffer: await photo('#2040e0') },
  ])
  await expect(scenes(page)).toHaveCount(3)
  await expect(timelineBar(page)).toContainText('0:12')
  await slideTo(page, 'Moment of the scene', 2)
  await expect.poll(() => colorOf(page, 'Preview of this scene, playing')).toBe('red')

  // The last scene is dragged to the front.
  const last = (await scenes(page).nth(2).boundingBox())!
  const first = (await scenes(page).nth(0).boundingBox())!
  await page.mouse.move(last.x + last.width / 2, last.y + 20)
  await page.mouse.down()
  await page.mouse.move(first.x + 40, first.y + 20, { steps: 6 })
  await page.mouse.move(first.x + 4, first.y + 20, { steps: 2 })
  await page.mouse.up()
  await scenes(page).nth(0).click()
  await slideTo(page, 'Moment of the scene', 2)
  await expect.poll(() => colorOf(page, 'Preview of this scene, playing')).toBe('blue')

  // Colors and words are reached without leaving the video studio.
  await page.getByRole('radio', { name: 'How it looks' }).click()
  await expect(videoPanel(page)).toHaveCount(0)
  await page.getByRole('radio', { name: 'Moves and sound' }).click()
  await expect(videoPanel(page)).toBeVisible()

  // One scene's change goes before every scene.
  await scenes(page).nth(1).click()
  await sceneChange(page).getByRole('button', { name: 'Circle', exact: true }).click()
  await videoPanel(page).getByRole('button', { name: 'Use it before every scene' }).click()
  await scenes(page).nth(2).click()
  await expect(sceneChange(page).getByRole('button', { name: 'Circle', exact: true })).toHaveAttribute('aria-pressed', 'true')

  // Deleting a scene shortens the video.
  await timelineBar(page).getByRole('button', { name: 'More for this scene' }).click()
  await page.getByRole('menuitem', { name: 'Delete this scene' }).click()
  await expect(scenes(page)).toHaveCount(2)
  await expect(timelineBar(page)).toContainText('0:08')
})

test('things glide to their new places from one scene to the next', async ({ page }) => {
  const size = await newDesign(page, 320, 180)
  await page.keyboard.press('u')
  await page.getByRole('radio', { name: 'Rectangle', exact: true }).click()
  await drag(page, size, [[20, 70], [60, 110]])
  await page.getByRole('button', { name: 'Video', exact: true }).click()
  await timelineBar(page).getByRole('button', { name: 'More for this scene' }).click()
  await page.getByRole('menuitem', { name: 'Copy this scene' }).click()
  await expect(scenes(page)).toHaveCount(2)
  // In the second scene it stands 200 further to the right.
  await page.getByRole('list', { name: 'Layer list' }).getByRole('button', { name: /^Layer: Rectangle/ }).click()
  for (let i = 0; i < 20; i++) await page.keyboard.press('Shift+ArrowRight')
  await videoPanel(page).getByRole('button', { name: 'Scene 2' }).click()
  await sceneChange(page).getByRole('button', { name: 'Glide', exact: true }).click()

  // Where the shape is, as a share of the width of the picture.
  const middle = () =>
    page.getByLabel('Preview of this scene, playing').evaluate((c: HTMLCanvasElement) => {
      const { data } = c.getContext('2d')!.getImageData(0, Math.round(c.height / 2), c.width, 1)
      const found: number[] = []
      for (let x = 0; x < c.width; x++) if (data[x * 4] + data[x * 4 + 1] + data[x * 4 + 2] < 600) found.push(x)
      return found.length ? Math.round((((found[0] + found[found.length - 1]) / 2) / c.width) * 320) : -1
    })
  await slideTo(page, 'Moment of the scene', 0)
  await expect.poll(middle).toBeLessThan(45)
  await slideTo(page, 'Moment of the scene', 0.4)
  await expect.poll(middle).toBeGreaterThan(125)
  expect(await middle()).toBeLessThan(155)
  await slideTo(page, 'Moment of the scene', 1)
  await expect.poll(middle).toBeGreaterThan(235)
})

test('music that repeats, a sound cut in two, and a GIF, a sound file and a picture to download', async ({ page }) => {
  test.setTimeout(90_000)
  await openVideoStudio(page)
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('region', { name: 'Sound and words' }).getByRole('button', { name: 'Music', exact: true }).click()
  await (await chooser).setFiles({ name: 'beat.wav', mimeType: 'audio/wav', buffer: tone(1.5) })
  const sounds = page.getByRole('region', { name: 'Sound and words' })
  const bar = timelineBar(page).getByRole('slider', { name: 'When “beat” plays' })
  await expect(bar).toHaveAttribute('aria-valuetext', '0:00')
  const track = async () => (await bar.first().boundingBox())!.width
  const once = await track()
  await sounds.getByRole('checkbox', { name: 'Play it again and again' }).check()
  // The video is 4 seconds long, and the music now fills it.
  await expect.poll(track).toBeGreaterThan(once * 2.4)

  await sounds.getByRole('button', { name: 'Cut it in two' }).click()
  await sounds.getByRole('group', { name: 'Cut it in two' }).getByRole('button', { name: 'Cut here' }).click()
  await expect(bar).toHaveCount(2)
  await expect(bar.nth(1)).toHaveAttribute('aria-valuetext', '0:02')
  // The end of the first piece is dragged in.
  const first = (await bar.first().boundingBox())!
  await page.mouse.move(first.x + first.width - 3, first.y + first.height / 2)
  await page.mouse.down()
  await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2, { steps: 4 })
  await page.mouse.up()
  await expect.poll(track).toBeLessThan(first.width * 0.6)

  await videoPanel(page).getByRole('button', { name: 'Download video' }).click()
  const player = page.getByRole('dialog', { name: 'Play the video' })
  const made = async (what: string) => {
    await player.getByRole('radio', { name: what }).click()
    const download = page.waitForEvent('download')
    await player.getByRole('button', { name: 'Make and download it' }).click()
    const file = await download
    return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) }
  }
  const picture = await made('This moment')
  expect(picture.name).toMatch(/\.png$/)
  expect(picture.bytes.subarray(1, 4).toString()).toBe('PNG')
  const gif = await made('Moving picture')
  expect(gif.name).toMatch(/\.gif$/)
  expect(gif.bytes.subarray(0, 6).toString()).toBe('GIF89a')
  await player.getByRole('button', { name: 'Download video' }).click()
  const sound = await made('Only the sound')
  expect(sound.name).toMatch(/\.(m4a|wav)$/)
  expect(sound.bytes.length).toBeGreaterThan(1000)
})
