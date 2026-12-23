import type { Page } from '@playwright/test'
import { newDesign, screenPoint, type Size } from './helpers.ts'
import { expect, test } from './setup.ts'

const typing = (page: Page) => page.locator('[role="textbox"][contenteditable]')
const addNote = (page: Page) => page.getByRole('button', { name: 'Add a note', exact: true }).click()

async function doubleClick(page: Page, size: Size, x: number, y: number) {
  const at = await screenPoint(page, size, x, y)
  await page.mouse.dblclick(at.x, at.y)
}

test('a note goes to the bottom of the page, and the notes count by themselves', async ({ page }) => {
  const size = await newDesign(page, 800, 600)
  await page.keyboard.press('t')
  const from = await screenPoint(page, size, 60, 40)
  const to = await screenPoint(page, size, 740, 90)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 4 })
  await page.mouse.up()
  await page.keyboard.type('One two')
  await addNote(page)
  // Typing goes on in the note, which starts with its number.
  await expect(typing(page)).toHaveText('1 ')
  await page.keyboard.type('About two')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Layer: About two' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Notes at the bottom' })).toBeVisible()

  // Words typed after the number are ordinary words.
  await doubleClick(page, size, 80, 65)
  await expect(typing(page)).toHaveText('One two1')
  await page.keyboard.press('Control+End')
  await page.keyboard.type(' three')
  // A note before the first one makes that one the second.
  await page.keyboard.press('Control+Home')
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight')
  await addNote(page)
  await expect(typing(page)).toHaveText('1 ')
  await page.keyboard.type('About one')
  await page.keyboard.press('Escape')
  await doubleClick(page, size, 80, 65)
  await expect(typing(page)).toHaveText('One1 two2 three')
  await page.keyboard.press('Escape')

  // Letters instead of numbers, for all of them.
  await page.getByRole('button', { name: 'Layer: About two' }).click()
  await page.getByRole('radio', { name: 'Hebrew letters' }).click()
  await doubleClick(page, size, 80, 65)
  await expect(typing(page)).toHaveText('Oneא twoב three')
  await page.keyboard.press('Escape')

  // Deleting a note takes its number away too, and the rest count again.
  await page.getByRole('button', { name: 'Layer: About one' }).click()
  await page.keyboard.press('Delete')
  await doubleClick(page, size, 80, 65)
  await expect(typing(page)).toHaveText('One twoא three')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Control+z')
  await doubleClick(page, size, 80, 65)
  await expect(typing(page)).toHaveText('Oneא twoב three')
  await page.keyboard.press('Escape')

  // An empty note goes away again with its number.
  await doubleClick(page, size, 80, 65)
  await page.keyboard.press('Control+End')
  await addNote(page)
  await expect(typing(page)).toHaveText('ג ')
  await page.keyboard.press('Escape')
  await doubleClick(page, size, 80, 65)
  await expect(typing(page)).toHaveText('Oneא twoב three')
  await page.keyboard.press('Escape')

  // It all comes back after closing.
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: /My design 1/ }).first().click()
  await expect(page.getByRole('button', { name: 'Layer: About one' })).toBeVisible()
  await page.keyboard.press('v')
  await doubleClick(page, size, 80, 65)
  await expect(typing(page)).toHaveText('Oneא twoב three')
})

test('notes of a long text stay on the page of their numbers and never lie over the words', async ({ page }) => {
  // The parts that count and place the notes, on a story over several pages.
  const result = await page.evaluate(async () => {
    const at = (path: string) => import(/* @vite-ignore */ path)
    const { createBlankDocument } = await at('/src/editor/document.ts')
    const { fillPages } = await at('/src/text/fillPages.ts')
    const { fitText, textLayout } = await at('/src/text/textLayer.ts')
    const { settleText } = await at('/src/text/wrapAround.ts')
    const { addNote, noteRuns } = await at('/src/text/notes.ts')
    const { allPages, goToPage } = await at('/src/editor/pages.ts')
    const { newDefaults } = await at('/src/text/presets.ts').then((m: Record<string, unknown>) => ({ newDefaults: m.DEFAULT_TEXT_STYLE ?? m.TEXT_DEFAULTS }))
    const style = { font: 'inter', weight: 400, italic: false, color: '#1b1d23', align: 'auto', direction: 'auto', letterSpacing: 0, lineHeight: 1.3, ...(newDefaults as object), size: 16 }
    const text = Array.from({ length: 60 }, (_, i) => `Paragraph ${i + 1} has a few words in it, enough to go on over the end of a line, and then a few more.`).join('\n')
    const box = { cx: 200, cy: 100, width: 320, height: 100, rotation: 0 }
    const base = createBlankDocument('Book', 400, 500, 'white')
    const layer = fitText({ id: 'story', kind: 'text', name: 'Story', visible: true, opacity: 1, locked: false, adjust: null, box, text, style, wrap: true })
    layer.box = { ...layer.box, cy: 40 + layer.box.height / 2 }
    let doc = fillPages({ ...base, layers: [layer], activeLayerId: 'story' }, 'story')!.doc
    const pagesBefore = allPages(doc).length
    for (let page = 0; page < pagesBefore; page++) {
      for (const share of [0.2, 0.55, 0.97]) {
        doc = goToPage(doc, page)
        const here = doc.layers.find((l: { kind: string; flow?: unknown }) => l.kind === 'text' && l.flow)
        if (!here?.text) continue
        doc = settleText(addNote(doc, here.id, Math.max(1, Math.floor(here.text.length * share)), 'Note')!.doc)
      }
    }
    const pages = allPages(doc)
    const numbers: string[] = []
    const problems: string[] = []
    let notes = 0
    let after = 0
    pages.forEach((p: { layers: { kind: string; noteOf?: { id: string }; flow?: unknown; text: string; spans?: unknown[]; box: { cy: number; height: number } }[] }, i: number) => {
      const own = p.layers.filter((l) => l.noteOf)
      notes += own.length
      const top = Math.min(...own.map((l) => l.box.cy - l.box.height / 2))
      for (const l of p.layers.filter((l) => l.flow)) {
        for (const run of noteRuns(l.spans)) {
          numbers.push(l.text.slice(run.start, run.end))
          const on = pages.findIndex((q: typeof p) => q.layers.some((n) => n.noteOf?.id === run.id))
          if (on !== i) after++
          if (on !== i && on !== i + 1) problems.push(`note ${numbers.at(-1)} is on page ${on + 1}, its number on ${i + 1}`)
        }
        const lines = textLayout(l).lines as { top: number; height: number }[]
        const last = l.box.cy - l.box.height / 2 + Math.max(...lines.map((line) => line.top + line.height))
        if (i < pages.length - 1 && last > top + 1) problems.push(`words over the notes on page ${i + 1}: ${last} > ${top}`)
      }
      for (const n of own) if (n.box.cy + n.box.height / 2 > 500) problems.push(`a note off page ${i + 1}`)
    })
    // Working it all out again changes nothing.
    const again = settleText(doc)
    const same = JSON.stringify(allPages(again).map((p: { layers: unknown[] }) => p.layers)) === JSON.stringify(pages.map((p: { layers: unknown[] }) => p.layers))
    return { pagesBefore, numbers, notes, problems, after, same }
  })
  expect(result.pagesBefore).toBeGreaterThan(3)
  expect(result.notes).toBe(result.numbers.length)
  expect(result.numbers).toEqual(result.numbers.map((_, i) => String(i + 1)))
  expect(result.problems).toEqual([])
  expect(result.after).toBeLessThan(result.notes / 3)
  expect(result.same).toBe(true)
})
