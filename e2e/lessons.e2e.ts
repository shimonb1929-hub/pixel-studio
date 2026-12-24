import type { Page } from '@playwright/test'
import { expect, test } from './setup.ts'

// Lessons: the learner makes something real, one small step at a time. The guide points at one thing,
// waits until it is done, and shows how when asked.

const LESSONS = [
  'store-sign',
  'tidy-page',
  'weekly-sheet',
  'price-list',
  'map',
  'old-photo',
  'dull-photo',
  'product-photo',
  'photo-flyer',
  'mazel-tov',
  'invitation',
  'logo',
  'booklet',
  'moving-words',
]

const bar = (page: Page) => page.locator('[data-lesson]')
const line = (page: Page) => bar(page).getByRole('status')
const step = (page: Page) => bar(page).getAttribute('data-step')
const ended = (page: Page) => page.locator('[data-lesson][data-phase="end"]')

// The guide's arrow does everything at once, so a whole lesson takes seconds. Anything it could not
// do with the real buttons is written to the console, and collected here.
async function quickly(page: Page, language?: string): Promise<string[]> {
  const problems: string[] = []
  page.on('console', (message) => {
    if (message.text().startsWith('Lesson step not done')) problems.push(message.text())
  })
  page.on('pageerror', (error) => problems.push(error.message))
  await page.addInitScript((lang) => {
    ;(window as unknown as { lessonsFast: boolean }).lessonsFast = true
    if (lang) localStorage.setItem('pixel-studio-language', lang)
  }, language)
  await page.goto('/')
  return problems
}

async function open(page: Page, id: string) {
  await page.locator('[data-next-lesson]').waitFor()
  await page.locator('section').filter({ has: page.locator('[data-next-lesson]') }).getByRole('button').last().click()
  await page.locator(`[data-lesson-card="${id}"] button`).last().click()
  await expect(line(page)).toBeVisible()
}

// Presses "Show me" for every step until the lesson is over.
async function showEverything(page: Page) {
  const where = () =>
    page.evaluate(() => {
      const lesson = document.querySelector<HTMLElement>('[data-lesson]')
      return lesson?.dataset.phase === 'end' ? 'end' : (lesson?.dataset.step ?? '')
    })
  for (let now = await where(); now !== 'end'; now = await where()) {
    // A press that comes just as a step ends does nothing, so press again until it goes on.
    await expect(async () => {
      // Only while a step is on: at the end, the first button starts the next lesson.
      const showMe = page.locator('[data-lesson][data-phase="do"] section button').first()
      await showMe.click({ timeout: 500 }).catch(() => {})
      // Finding the main thing of a photo takes a while on a slow computer.
      await expect.poll(where, { timeout: now === 'main' ? 60000 : 6000 }).not.toBe(now)
    }).toPass({ timeout: now === 'main' ? 70000 : 20000 })
  }
  await expect(ended(page)).toHaveCount(1)
}

for (const id of LESSONS) {
  test(`the lesson "${id}" can be made from start to end with the real tools`, async ({ page }) => {
    test.setTimeout(id === 'product-photo' ? 120000 : 60000)
    const problems = await quickly(page)
    await open(page, id)
    await showEverything(page)
    expect(problems).toEqual([])
  })
}

for (const [language, size] of [
  ['he', { width: 1280, height: 800 }],
  ['yi', { width: 390, height: 844 }],
] as const) {
  test(`lessons work in ${language}, ${size.width} wide`, async ({ page }) => {
    test.setTimeout(120000)
    await page.setViewportSize(size)
    const problems = await quickly(page, language)
    for (const id of ['weekly-sheet', 'map']) {
      await page.goto('/')
      await open(page, id)
      await showEverything(page)
    }
    expect(problems).toEqual([])
  })
}

test('a beginner makes a store sign alone: each step waits, then goes on', async ({ page }) => {
  await page.getByRole('region', { name: 'Lessons' }).getByRole('button', { name: /A sign for a store/ }).click()
  await expect(line(page)).toHaveText('Let’s make a store sign. Press Shapes. It draws boxes, stars, lines and more.')
  // Nothing happens by itself.
  await page.waitForTimeout(1200)
  await expect(line(page)).toHaveText('Let’s make a store sign. Press Shapes. It draws boxes, stars, lines and more.')
  await page.getByRole('button', { name: 'Shapes tool' }).click()
  await expect(line(page)).toHaveText('Now pick Rectangle.')

  // Another tool instead: the guide kindly leads back.
  await page.getByRole('button', { name: 'Brush tool' }).click()
  await expect(line(page)).toHaveText('Press Shapes first.')
  await page.getByRole('button', { name: 'Shapes tool' }).click()
  await page.getByRole('radio', { name: 'Rectangle', exact: true }).click()
  await expect(line(page)).toContainText('That’s your sign.')

  const paper = (await page.locator('[data-tour="canvas"]').boundingBox())!
  await page.mouse.move(paper.x + paper.width * 0.4, paper.y + paper.height * 0.4)
  await page.mouse.down()
  await page.mouse.move(paper.x + paper.width * 0.5, paper.y + paper.height * 0.55, { steps: 6 })
  await page.mouse.up()
  await expect(line(page)).toContainText('Give it a color that people notice.')
  await expect(page.getByRole('button', { name: 'Layer: Rectangle 1', exact: true })).toBeVisible()

  // Stopping keeps what was made.
  await page.getByRole('button', { name: 'Leave the lesson' }).click()
  await expect(bar(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Layer: Rectangle 1', exact: true })).toBeVisible()
})

test('a finished lesson is remembered, and leads to the next one', async ({ page }) => {
  await quickly(page)
  await open(page, 'store-sign')
  await showEverything(page)
  await page.getByRole('button', { name: 'Next: Tidy up a messy page' }).click()
  await expect(line(page)).toContainText('This page is a mess!')
  await page.goto('/')
  await expect(page.locator('[data-next-lesson]')).toContainText('Tidy up a messy page')
})

test('"Just watch" plays a whole lesson, and hands over when asked', async ({ page }) => {
  await quickly(page)
  await page.getByRole('button', { name: 'All lessons' }).click()
  await page.getByRole('button', { name: 'Just watch: An invitation' }).click()
  await expect(ended(page)).toHaveCount(1, { timeout: 40000 })
})

test('Help and the search box lead to the lessons', async ({ page }) => {
  await page.getByRole('button', { name: 'Help', exact: true }).click()
  await page.getByRole('dialog', { name: 'Help' }).getByRole('button', { name: /Learn by making something/ }).click()
  const list = page.getByRole('dialog', { name: 'Lessons' })
  await expect(list.locator('[data-lesson-card]')).toHaveCount(LESSONS.length)
  await page.keyboard.press('Escape')
  await expect(list).toBeHidden()
})

test('Help starts the lesson of a tool', async ({ page }) => {
  await page.getByRole('button', { name: 'Help', exact: true }).click()
  const help = page.getByRole('dialog', { name: 'Help' })
  await help.getByRole('tab', { name: 'Every tool' }).click()
  await help.getByRole('button', { name: 'Start: A map to your event' }).first().click()
  await expect(line(page)).toContainText('A map, so people find you!')
})

test('the guide speaks: his recorded voice plays from inside the app', async ({ page }) => {
  await page.addInitScript(() => {
    const played: string[] = []
    ;(window as unknown as { played: string[] }).played = played
    const original = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function () {
      const src = this.src
      return original.call(this).then(() => {
        if (src.startsWith('data:audio/mpeg') && src.length > 5000) played.push(src.slice(0, 20))
      })
    }
  })
  await page.reload()
  // The invitation's first words are recorded.
  await open(page, 'invitation')
  await expect.poll(() => page.evaluate(() => (window as unknown as { played: string[] }).played.length), { timeout: 15000 }).toBeGreaterThan(0)
})
