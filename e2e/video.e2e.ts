import { readFile } from 'node:fs/promises'
import type { BrowserContext, Page } from '@playwright/test'
import { clickAt, newDesign, type Size } from './helpers.ts'
import { expect, test } from './setup.ts'

// The video studio: pages become scenes, things get moves, and the video plays and downloads as an
// MP4 made in the browser, with every outside site blocked (as NetFree would).

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

async function blockOutsideSites(context: BrowserContext) {
  const outside: string[] = []
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.protocol === 'data:' || url.protocol === 'blob:' || LOCAL_HOSTS.has(url.hostname)) return route.continue()
    outside.push(url.href)
    return route.abort('blockedbyclient')
  })
  return outside
}

const panel = (page: Page) => page.getByRole('region', { name: 'Video' })
const comesIn = (page: Page) => panel(page).getByRole('group', { name: 'Comes in' })
const timelineBar = (page: Page) => page.getByRole('region', { name: 'Timeline' })

async function typeTitle(page: Page, size: Size, words: string) {
  await page.keyboard.press('t')
  await clickAt(page, size, 120, 120)
  await expect(page.getByRole('textbox', { name: 'Type your text' })).toBeFocused()
  await page.keyboard.type(words)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('textbox', { name: 'Type your text' })).toHaveCount(0)
}

test('make a video: moves, a scene change, play, and an MP4 download with outside sites blocked', async ({ page, context }) => {
  test.setTimeout(90_000)
  const outside = await blockOutsideSites(context)
  const size = await newDesign(page, 320, 180)
  await typeTitle(page, size, 'Hello שלום')

  await page.getByRole('button', { name: 'Video', exact: true }).click()
  await expect(timelineBar(page)).toBeVisible()
  await expect(panel(page)).toContainText('Moves for')

  // Pointing at a move plays it in the preview before it is picked.
  await comesIn(page).getByRole('button', { name: 'Pop', exact: true }).click()
  await expect(comesIn(page).getByRole('button', { name: 'Pop', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(timelineBar(page).getByRole('slider', { name: /When “.*Hello/ })).toBeVisible()

  // A second scene, coming in with a circle.
  await timelineBar(page).getByRole('button', { name: 'Add a scene' }).click()
  await expect(timelineBar(page).getByRole('button', { name: 'Scene 2' })).toHaveAttribute('aria-current', 'true')
  await panel(page).getByRole('button', { name: 'Circle', exact: true }).click()
  await expect(panel(page).getByRole('button', { name: 'Circle', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(timelineBar(page)).toContainText('0:08')

  // Play shows the video big, moving.
  await timelineBar(page).getByRole('button', { name: 'Play', exact: true }).click()
  const player = page.getByRole('dialog', { name: 'Play the video' })
  await expect(player).toBeVisible()
  await expect(player.getByRole('slider', { name: 'Where in the video' })).not.toHaveValue('4')

  await player.getByRole('button', { name: 'Download video' }).click()
  const download = page.waitForEvent('download', { timeout: 60_000 })
  await player.getByRole('button', { name: 'Make the video' }).click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/\.(mp4|webm)$/)
  const bytes = await readFile(await file.path())
  expect(bytes.length).toBeGreaterThan(2000)
  if (file.suggestedFilename().endsWith('.mp4')) expect(bytes.subarray(4, 8).toString()).toBe('ftyp')
  expect(outside).toEqual([])

  await player.getByRole('button', { name: 'Close' }).click()
  await expect(player).toHaveCount(0)
  // Back to designing hides the video studio and keeps the scenes as pages.
  await page.getByRole('button', { name: 'Video', exact: true }).click()
  await expect(timelineBar(page)).toHaveCount(0)
  await expect(page.getByRole('navigation', { name: 'Pages' })).toBeVisible()
})

test('moves and scene lengths are kept when the design is opened again', async ({ page }) => {
  const size = await newDesign(page, 320, 180)
  await typeTitle(page, size, 'Kept')
  await page.getByRole('button', { name: 'Video', exact: true }).click()
  await comesIn(page).getByRole('button', { name: 'Rise', exact: true }).click()
  await expect(page.locator('header').getByText(/^(Saving…|Saved|Not saved)$/)).toHaveText('Saved')
  await page.reload()
  await page.getByRole('button', { name: 'Open My design 1' }).click()
  await page.getByRole('list', { name: 'Layer list' }).getByRole('button', { name: /^Layer: Kept/ }).click()
  await expect(comesIn(page).getByRole('button', { name: 'Rise', exact: true })).toHaveAttribute('aria-pressed', 'true')
})

const sounds = (page: Page) => page.getByRole('region', { name: 'Sound and words' })

test('a voice: words from speech on our own computer, words on the video, .srt, and sound in the MP4', async ({ page, context }) => {
  test.setTimeout(240_000)
  const outside = await blockOutsideSites(context)
  await newDesign(page, 320, 180)
  await page.getByRole('button', { name: 'Video', exact: true }).click()

  const chooser = page.waitForEvent('filechooser')
  await sounds(page).getByRole('button', { name: 'Voice', exact: true }).click()
  await (await chooser).setFiles({ name: 'hello-voice.wav', mimeType: 'audio/wav', buffer: await readFile('e2e/files/hello-voice.wav') })
  await expect(sounds(page).getByRole('list', { name: 'Sounds' })).toContainText('hello-voice')
  await expect(timelineBar(page).getByRole('slider', { name: /When “hello-voice” plays/ })).toBeVisible()

  // The words are found right here, with the listener from our own site.
  await sounds(page).getByRole('combobox', { name: 'Language spoken' }).selectOption('english')
  await sounds(page).getByRole('button', { name: 'Find the words' }).click()
  await expect(sounds(page).getByRole('textbox', { name: 'Word 1', exact: true })).toHaveValue(/hello/i, { timeout: 180_000 })
  await expect(sounds(page).getByRole('checkbox', { name: 'Show the words' })).toBeChecked()

  // Fixing a word changes it everywhere.
  await sounds(page).getByRole('textbox', { name: 'Word 1', exact: true }).fill('Shalom')
  await sounds(page).getByRole('textbox', { name: 'Word 1', exact: true }).press('Enter')
  await expect(sounds(page).getByRole('textbox', { name: 'Word 1', exact: true })).toHaveValue('Shalom')

  const srt = page.waitForEvent('download')
  await sounds(page).getByRole('button', { name: 'Download the words' }).click()
  const srtText = (await readFile(await (await srt).path())).toString()
  expect(srtText).toMatch(/^1\n00:00:00,\d{3} --> 00:00:0\d,\d{3}\nShalom/)

  await panel(page).getByRole('button', { name: 'Download video' }).click()
  const player = page.getByRole('dialog', { name: 'Play the video' })
  const download = page.waitForEvent('download', { timeout: 60_000 })
  await player.getByRole('button', { name: 'Make the video' }).click()
  const file = await download
  const bytes = await readFile(await file.path())
  // The sound is in the file: AAC in an MP4, or Opus.
  expect(bytes.includes('mp4a') || bytes.includes('Opus') || bytes.includes('A_OPUS')).toBe(true)
  expect(outside).toEqual([])
  await player.getByRole('button', { name: 'Close' }).click()

  // The voice and its words are kept with the design.
  await expect(page.locator('header').getByText(/^(Saving…|Saved|Not saved)$/)).toHaveText('Saved')
  await page.reload()
  await page.getByRole('button', { name: 'Open My design 1' }).click()
  await expect(sounds(page).getByRole('list', { name: 'Sounds' })).toContainText('hello-voice')
  await sounds(page).getByRole('button', { name: /hello-voice/ }).click()
  await expect(sounds(page).getByRole('textbox', { name: 'Word 1', exact: true })).toHaveValue('Shalom')
})
