import { readFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { newDesign } from './helpers.ts'
import { expect, test } from './setup.ts'

// What is drawn and heard at a moment of a video, checked straight from the parts that draw and mix it.

const colorsClip = async () => (await readFile('e2e/files/colors-clip.webm')).toString('base64')

test('cutting a clip’s scene in two changes nothing that is seen or heard', async ({ page }) => {
  const result = await page.evaluate(async (base64) => {
    const load = (path: string) => import(/* @vite-ignore */ path)
    const { createBlankDocument } = await load('/src/editor/document.ts')
    const { cutScene, scenesFromMedia } = await load('/src/video/scenes.ts')
    const { clipsReady, readVideo } = await load('/src/video/clipFrames.ts')
    const { drawVideoFrame } = await load('/src/video/frame.ts')
    const { clipSounds, withClip } = await load('/src/video/clips.ts')
    const { mixSound } = await load('/src/video/audio.ts')
    const { videoLength, withScene } = await load('/src/video/motion.ts')
    const { allPages } = await load('/src/editor/pages.ts')
    const data = new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: 'video/webm' })
    const { picture, duration, sound } = await readVideo(data)
    const whole = scenesFromMedia(createBlankDocument('Test', 320, 180, 'white'), [{ name: 'colors', canvas: picture, video: { data, duration, sound } }])
    const middle = async (doc: unknown, time: number) => {
      const canvas = document.createElement('canvas')
      canvas.width = 320
      canvas.height = 180
      const ctx = canvas.getContext('2d')!
      await clipsReady('test', doc, time)
      drawVideoFrame(ctx, doc, time, undefined, 'test')
      const [r, g, b] = ctx.getImageData(160, 90, 1, 1).data
      return r > 150 ? 'red' : b > 150 ? 'blue' : g > 100 ? 'green' : 'none'
    }
    const seen = async (doc: unknown, times: number[]) => {
      const colors: string[] = []
      for (const time of times) colors.push(await middle(doc, time))
      return colors
    }
    const heard = async (doc: { video?: { sounds?: unknown[] } }): Promise<Float32Array> => (await mixSound(doc.video?.sounds ?? [], videoLength(doc), 48000, clipSounds(doc))).getChannelData(0)
    const furthest = (a: Float32Array, b: Float32Array) => a.reduce((most, v, i) => Math.max(most, Math.abs(v - b[i])), 0)

    const cut = cutScene(whole, 1.5)
    // The same clip again and again, faster, in a scene that is longer than it.
    let looped = { ...whole, layers: whole.layers.map((layer: { clip?: unknown }) => (layer.clip ? withClip(layer, { again: true, speed: 1.5 }) : layer)) }
    looped = withScene(looped, allPages(looped)[0].id, { seconds: 7 })
    const slow = { ...whole, layers: whole.layers.map((layer: { clip?: unknown }) => (layer.clip ? withClip(layer, { speed: 0.75 }) : layer)) }
    const times = [0.3, 1.2, 1.45, 1.55, 1.9, 2.4]
    const long = [0.3, 1, 1.7, 2.5, 2.7, 3.1, 4.5, 6.2]
    return {
      whole: await seen(whole, times),
      cut: await seen(cut, times),
      looped: await seen(looped, long),
      loopedCut: await seen(cutScene(looped, 2.6), long),
      scenes: allPages(cut).length,
      loud: furthest(await heard(whole), new Float32Array(48000 * 3)),
      apart: furthest(await heard(whole), await heard(cut)),
      loopedApart: furthest(await heard(looped), await heard(cutScene(looped, 2.6))),
      slowApart: furthest(await heard(slow), await heard(cutScene(slow, 1.3))),
      // A clip that stands still at its end has no sound left to play.
      quiet: clipSounds(cutScene(withScene(whole, allPages(whole)[0].id, { seconds: 6 }), 4)).length,
    }
  }, await colorsClip())
  expect(result.scenes).toBe(2)
  expect(result.whole).toEqual(['red', 'green', 'green', 'green', 'green', 'blue'])
  expect(result.cut).toEqual(result.whole)
  expect(new Set(result.looped).size).toBe(3)
  expect(result.loopedCut).toEqual(result.looped)
  expect(result.loud).toBeGreaterThan(0.05)
  expect(result.apart).toBeLessThan(0.02)
  expect(result.loopedApart).toBeLessThan(0.02)
  expect(result.slowApart).toBeLessThan(0.02)
  expect(result.quiet).toBe(1)
})

const timeline = (page: Page) => page.getByRole('region', { name: 'Timeline' })

test('keys pressed while the video plays never change the design under it', async ({ page }) => {
  await newDesign(page, 320, 180)
  await page.getByRole('button', { name: 'Video', exact: true }).click()
  const chooser = page.waitForEvent('filechooser')
  await timeline(page).getByRole('button', { name: 'Photos and clips' }).click()
  await (await chooser).setFiles({ name: 'colors.webm', mimeType: 'video/webm', buffer: Buffer.from(await colorsClip(), 'base64') })
  const thing = timeline(page).getByRole('button', { name: /^colors/ })
  await expect(thing).toBeVisible()
  await timeline(page).getByRole('button', { name: 'Play', exact: true }).click()
  const player = page.getByRole('dialog', { name: 'Play the video' })
  await expect(player).toBeVisible()
  await page.keyboard.press('Delete')
  await page.keyboard.press('Control+j')
  await player.getByRole('button', { name: 'Close' }).click()
  await expect(thing).toHaveCount(1)
})

test('the arrow keys move when a thing shows', async ({ page }) => {
  await newDesign(page, 320, 180)
  await page.getByRole('button', { name: 'Video', exact: true }).click()
  const chooser = page.waitForEvent('filechooser')
  await timeline(page).getByRole('button', { name: 'Photos and clips' }).click()
  await (await chooser).setFiles({ name: 'colors.webm', mimeType: 'video/webm', buffer: Buffer.from(await colorsClip(), 'base64') })
  const bar = timeline(page).getByRole('slider', { name: /^When “colors” shows/ })
  await expect(bar).toHaveAttribute('aria-valuenow', '0')
  // Made to end sooner, it has room to come in later.
  const box = (await bar.boundingBox())!
  await page.mouse.move(box.x + box.width - 3, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 })
  await page.mouse.up()
  await expect(bar).toHaveAttribute('aria-valuenow', '0')
  await bar.focus()
  await page.keyboard.press('ArrowRight')
  await expect(bar).not.toHaveAttribute('aria-valuenow', '0')
})

test('a talking character shown big still moves his mouth', async ({ page }) => {
  const moved = await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ path)
    const { createBlankDocument } = await load('/src/editor/document.ts')
    const { CHARACTER_PRESETS } = await load('/src/video/character.ts')
    const { characterLayer } = await load('/src/video/characters.ts')
    const { drawVideoFrame } = await load('/src/video/frame.ts')
    const doc = createBlankDocument('Test', 320, 180, 'white')
    // A second with his mouth wide open, then a second with it closed.
    const voice = { id: 'v', name: 'Voice', kind: 'voice', data: new Blob(['x']), duration: 2, start: 0, from: 0, length: null, volume: 1, fadeIn: 0, fadeOut: 0, lips: 'o'.repeat(30) + 'r'.repeat(30) }
    const him = characterLayer(CHARACTER_PRESETS.teacher, 'Teacher', { width: 320, height: 180 }, 'v')
    const big = { ...him, box: { ...him.box, width: him.box.width * 4, height: him.box.height * 4, cy: 90 + him.box.height * 1.2 } }
    const pixels = (time: number) => {
      const canvas = document.createElement('canvas')
      canvas.width = 1280
      canvas.height = 720
      const ctx = canvas.getContext('2d')!
      drawVideoFrame(ctx, { ...doc, layers: [big], video: { scenes: {}, sounds: [voice] } }, time)
      return ctx.getImageData(0, 0, 1280, 720).data
    }
    const open = pixels(0.5)
    const closed = pixels(1.5)
    let count = 0
    for (let i = 0; i < open.length; i += 4) if (Math.abs(open[i] - closed[i]) + Math.abs(open[i + 1] - closed[i + 1]) > 40) count++
    return count
  })
  expect(moved).toBeGreaterThan(500)
})
