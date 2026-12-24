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
  await timelineBar(page).getByRole('button', { name: /^Kept/ }).click()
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

test('objects: add a drawing from the library, make it travel, and add a ready scene', async ({ page }) => {
  await newDesign(page, 320, 180)
  await page.getByRole('button', { name: 'Video', exact: true }).click()

  await timelineBar(page).getByRole('button', { name: 'Add an object' }).click()
  const library = page.getByRole('dialog', { name: 'Objects and icons' })
  await expect(library).toBeVisible()
  await library.getByRole('searchbox', { name: 'Find an object' }).fill('car')
  await library.getByRole('button', { name: 'Car', exact: true }).click()
  await expect(library).toHaveCount(0)
  await expect(timelineBar(page).getByRole('button', { name: /^Car/ })).toBeVisible()

  // Nothing of people is in the library.
  await timelineBar(page).getByRole('button', { name: 'Add an object' }).click()
  for (const word of ['person', 'user', 'baby', 'hand', 'face', 'smile', 'eye']) {
    await library.getByRole('searchbox', { name: 'Find an object' }).fill(word)
    await expect(library).toContainText('Nothing found')
  }
  await library.getByRole('button', { name: 'Close' }).click()

  // The car drives across the page, facing the way it goes.
  const travels = panel(page).getByRole('group', { name: 'Travels' })
  await travels.getByRole('button', { name: 'Across', exact: true }).click()
  await expect(travels.getByRole('button', { name: 'Across', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await panel(page).getByRole('radio', { name: 'Going left' }).click()
  await panel(page).getByRole('checkbox', { name: 'Face the way it goes' }).check()
  await expect(panel(page).getByRole('radio', { name: 'Going left' })).toHaveAttribute('aria-checked', 'true')

  // A ready countdown comes after this scene, with its moves set.
  await timelineBar(page).getByRole('button', { name: 'Ready scenes' }).click()
  await timelineBar(page).getByRole('menuitem', { name: /Countdown/ }).click()
  await expect(timelineBar(page).getByRole('button', { name: 'Scene 2' })).toHaveAttribute('aria-current', 'true')
  await expect(timelineBar(page).getByRole('slider', { name: 'When “3” shows' })).toBeVisible()
  await expect(timelineBar(page).getByRole('slider', { name: 'When “Go!” shows' })).toBeVisible()

  // Kept with the design.
  await expect(page.locator('header').getByText(/^(Saving…|Saved|Not saved)$/)).toHaveText('Saved')
  await page.reload()
  await page.getByRole('button', { name: 'Open My design 1' }).click()
  await timelineBar(page).getByRole('button', { name: 'Scene 1' }).click()
  await timelineBar(page).getByRole('button', { name: /^Car/ }).click()
  await expect(panel(page).getByRole('group', { name: 'Travels' }).getByRole('button', { name: 'Across', exact: true })).toHaveAttribute('aria-pressed', 'true')
})

test('a talking character: pick him, he takes the voice, change his look, and he is kept', async ({ page }) => {
  await newDesign(page, 320, 180)
  await page.getByRole('button', { name: 'Video', exact: true }).click()

  const chooser = page.waitForEvent('filechooser')
  await sounds(page).getByRole('button', { name: 'Voice', exact: true }).click()
  await (await chooser).setFiles({ name: 'hello-voice.wav', mimeType: 'audio/wav', buffer: await readFile('e2e/files/hello-voice.wav') })
  await expect(sounds(page).getByRole('list', { name: 'Sounds' })).toContainText('hello-voice')

  await timelineBar(page).getByRole('button', { name: 'Add a character' }).click()
  const picker = page.getByRole('dialog', { name: 'Add a character' })
  await expect(picker.getByRole('button')).toHaveCount(11)
  await picker.getByRole('button', { name: 'Chassid with a shtreimel', exact: true }).click()
  await expect(picker).toHaveCount(0)
  await expect(timelineBar(page).getByRole('button', { name: /^Chassid with a shtreimel/ })).toBeVisible()

  // He speaks with the voice already added.
  const character = page.getByRole('region', { name: 'Character' })
  await expect(character.getByRole('combobox', { name: 'His voice' })).toHaveValue(/.+/)
  await expect(character.getByRole('combobox', { name: 'His voice' }).locator('option:checked')).toHaveText('hello-voice')
  await character.getByRole('combobox', { name: 'Beard' }).selectOption({ label: 'Long beard' })
  await character.getByRole('combobox', { name: 'On his head' }).selectOption({ label: 'Black hat' })
  await character.getByRole('button', { name: 'Glasses' }).click()
  await expect(character.getByRole('button', { name: 'Glasses' })).toHaveAttribute('aria-pressed', 'true')

  // Kept with the design.
  await expect(page.locator('header').getByText(/^(Saving…|Saved|Not saved)$/)).toHaveText('Saved')
  await page.reload()
  await page.getByRole('button', { name: 'Open My design 1' }).click()
  await timelineBar(page).getByRole('button', { name: /^Chassid with a shtreimel/ }).click()
  await expect(character.getByRole('combobox', { name: 'Beard' })).toHaveValue('long')
  await expect(character.getByRole('combobox', { name: 'On his head' })).toHaveValue('black-hat')
  await expect(character.getByRole('combobox', { name: 'His voice' }).locator('option:checked')).toHaveText('hello-voice')
})

test('men’s voices through our own site: he says typed words, the words show, and a voice changes', async ({ page }) => {
  const wav = await readFile('e2e/files/hello-voice.wav')
  const asked: string[] = []
  const spoken: unknown[] = []
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url())
    asked.push(url.pathname)
    if (url.pathname === '/api/voices') return route.fulfill({ json: { voices: [{ id: 'Voice123456', name: 'Liam', age: 'young', accent: 'american' }] } })
    if (url.pathname === '/api/speak') {
      spoken.push(route.request().postDataJSON())
      const chars = [...'Shalom friends']
      return route.fulfill({ json: { audio: wav.toString('base64'), letters: { chars, starts: chars.map((_, i) => i * 0.05), ends: chars.map((_, i) => i * 0.05 + 0.04) } } })
    }
    if (url.pathname === '/api/change-voice') return route.fulfill({ body: wav, contentType: 'audio/mpeg' })
    return route.fulfill({ status: 404, json: { error: 'not-found' } })
  })
  await newDesign(page, 320, 180)
  await page.getByRole('button', { name: 'Video', exact: true }).click()
  await timelineBar(page).getByRole('button', { name: 'Add a character' }).click()
  await page.getByRole('dialog', { name: 'Add a character' }).getByRole('button', { name: 'Grandfather' }).click()

  const character = page.getByRole('region', { name: 'Character' })
  await character.getByRole('button', { name: 'Men’s voices' }).click()
  await expect(character.getByRole('combobox', { name: 'Man’s voice' })).toHaveValue('Voice123456')
  await character.getByRole('textbox', { name: 'Words he says' }).fill('Shalom friends')
  await character.getByRole('button', { name: 'Say it', exact: true }).click()
  await expect(character.getByRole('combobox', { name: 'His voice' }).locator('option:checked')).toHaveText('Shalom friends')
  // The words are shown on the video, each in time.
  await expect(sounds(page).getByRole('checkbox', { name: 'Show the words' })).toBeChecked()

  // Another line, said happily, waits its turn; then the first one is said again another way.
  await character.getByRole('textbox', { name: 'Words he says' }).fill('Shalom friends')
  await character.getByRole('combobox', { name: 'He says it' }).selectOption({ label: 'Happily' })
  await character.getByRole('button', { name: 'Say it', exact: true }).click()
  const lines = character.getByRole('list', { name: 'What he says' })
  await expect(lines.getByRole('listitem')).toHaveCount(2)
  await lines.getByRole('button', { name: 'Take out “Shalom friends”' }).last().click()
  await expect(lines).toHaveCount(0)
  await character.getByRole('button', { name: 'Say it instead' }).click()
  await character.getByRole('button', { name: 'Say it', exact: true }).click()
  await expect(character.getByRole('button', { name: 'Say more after' })).toHaveAttribute('aria-pressed', 'true')
  await expect(lines).toHaveCount(0)

  // He walks in and nods.
  await character.getByRole('button', { name: 'Walks in from the left' }).click()
  await expect(character.getByRole('button', { name: 'Walks in from the left' })).toHaveAttribute('aria-pressed', 'true')
  await character.getByRole('button', { name: 'Nods yes' }).click()
  await expect(character.getByRole('button', { name: 'Nods yes' })).toHaveAttribute('aria-pressed', 'true')

  // The voice said again in another man's voice.
  await character.getByRole('button', { name: 'Change to this voice' }).click()
  await expect(character.getByRole('combobox', { name: 'His voice' }).locator('option:checked')).toHaveText('Shalom friends (Liam)')

  // A face for when he is quiet.
  await character.getByRole('button', { name: 'Happy' }).click()
  await expect(character.getByRole('button', { name: 'Happy' })).toHaveAttribute('aria-pressed', 'true')
  expect(asked).toEqual(['/api/voices', '/api/speak', '/api/speak', '/api/speak', '/api/change-voice'])
  const plain = { text: 'Shalom friends', voice: 'Voice123456' }
  expect(spoken).toEqual([plain, { ...plain, feeling: 'happy' }, { ...plain, feeling: 'happy' }])
})

test('voice settings on this computer: a ready voice, listen, keep it, and undo', async ({ page, context }) => {
  const outside = await blockOutsideSites(context)
  await newDesign(page, 320, 180)
  await page.getByRole('button', { name: 'Video', exact: true }).click()
  const chooser = page.waitForEvent('filechooser')
  await sounds(page).getByRole('button', { name: 'Voice', exact: true }).click()
  await (await chooser).setFiles({ name: 'hello-voice.wav', mimeType: 'audio/wav', buffer: await readFile('e2e/files/hello-voice.wav') })
  await expect(sounds(page).getByRole('list', { name: 'Sounds' })).toContainText('hello-voice')

  await sounds(page).getByRole('button', { name: 'Change how it sounds' }).click()
  const changer = sounds(page).getByRole('group', { name: 'Change how it sounds' })
  await expect(changer.getByRole('button', { name: 'Keep this voice' })).toBeDisabled()
  await changer.getByRole('button', { name: 'Giant' }).click()
  await expect(changer.getByRole('slider', { name: 'How high' })).toHaveAttribute('aria-valuetext', '-8')
  await changer.getByRole('button', { name: 'Listen' }).click()
  await expect(changer.getByRole('button', { name: 'Stop' })).toBeVisible()
  await changer.getByRole('button', { name: 'Stop' }).click()
  await changer.getByRole('button', { name: 'Keep this voice' }).click()
  // Kept: the sliders go back to the middle, and Undo brings the first voice back.
  await expect(changer.getByRole('slider', { name: 'How high' })).toHaveAttribute('aria-valuetext', '0')
  await expect(page.getByRole('button', { name: /^Undo/ }).first()).toBeEnabled()
  expect(outside).toEqual([])
})

test('make a sound from words, through our own site, and nothing of people', async ({ page }) => {
  const wav = await readFile('e2e/files/hello-voice.wav')
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === '/api/sound-effect') {
      const asked = route.request().postDataJSON() as { text: string; seconds: number }
      expect(asked.text).not.toMatch(/woman/)
      return route.fulfill({ body: wav, contentType: 'audio/wav' })
    }
    return route.fulfill({ status: 404, json: { error: 'not-found' } })
  })
  await newDesign(page, 320, 180)
  await page.getByRole('button', { name: 'Video', exact: true }).click()
  await sounds(page).getByRole('button', { name: 'Make a sound' }).click()
  const maker = sounds(page).getByRole('group', { name: 'Make a sound' })
  await maker.getByRole('textbox', { name: 'What it sounds like' }).fill('a woman laughing')
  await maker.getByRole('button', { name: 'Make it' }).click()
  await expect(sounds(page).getByRole('alert')).toContainText('Only men’s and boys’ voices')
  await maker.getByRole('textbox', { name: 'What it sounds like' }).fill('rain on a window')
  await maker.getByRole('button', { name: 'Make it' }).click()
  await expect(sounds(page).getByRole('list', { name: 'Sounds' })).toContainText('rain on a window')
})
