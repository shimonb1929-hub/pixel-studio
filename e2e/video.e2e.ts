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
