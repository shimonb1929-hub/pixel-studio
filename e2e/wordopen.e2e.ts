import type { Page } from '@playwright/test'
import { deflateRawSync } from 'node:zlib'
import { clickAt, expectDesignSize, newDesign } from './helpers.ts'
import { expect, test } from './setup.ts'

const pageButtons = (page: Page) => page.getByRole('navigation', { name: 'Pages' }).getByRole('button', { name: /^Page \d+$/ })
const layerNames = (page: Page) => page.getByRole('list', { name: 'Layer list' }).getByRole('button', { name: /^Layer: / }).allTextContents()
const textPanel = (page: Page) => page.getByRole('region', { name: 'Text' })

// A Word file made by hand: a zip file with packed files in it, as Word makes them.
function zip(files: Record<string, string>): Buffer {
  const parts: Buffer[] = []
  const list: Buffer[] = []
  let offset = 0
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text)
    const packed = deflateRawSync(data)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(8, 8)
    local.writeUInt16LE(name.length, 26)
    const entry = Buffer.alloc(46)
    entry.writeUInt32LE(0x02014b50, 0)
    entry.writeUInt16LE(8, 10)
    entry.writeUInt32LE(packed.length, 20)
    entry.writeUInt32LE(data.length, 24)
    entry.writeUInt16LE(name.length, 28)
    entry.writeUInt32LE(offset, 42)
    parts.push(local, Buffer.from(name), packed)
    list.push(entry, Buffer.from(name))
    offset += 30 + name.length + packed.length
  }
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(Object.keys(files).length, 10)
  end.writeUInt32LE(Buffer.concat(list).length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...parts, ...list, end])
}

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
const p = (text: string, about = '', look = '') => `<w:p><w:pPr>${about}</w:pPr><w:r><w:rPr>${look}</w:rPr><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`
// A page of 200 × 160 points with 20 all around.
const SECTION = '<w:sectPr><w:pgSz w:w="4000" w:h="3200"/><w:pgMar w:top="400" w:right="400" w:bottom="400" w:left="400"/></w:sectPr>'

async function openWord(page: Page, body: string, more: Record<string, string> = {}) {
  const buffer = zip({ ...more, 'word/document.xml': `<w:document ${W}><w:body>${body}${SECTION}</w:body></w:document>` })
  await page.locator('input[type=file]').setInputFiles({ name: 'My story.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer })
  // Drawn at print detail: 200 points is 833 pixels.
  await expectDesignSize(page, 833, 667)
  return { width: 833, height: 667 }
}

test('a Word document opens with its words running over its pages, and its table in place', async ({ page }) => {
  const sentence = 'The baker opened the window to let the smell of bread out. '
  const cell = (text: string) => `<w:tc>${p(text)}</w:tc>`
  const size = await openWord(
    page,
    p('Our Town', '<w:jc w:val="center"/>', '<w:b/><w:sz w:val="36"/>') +
      Array.from({ length: 6 }, () => p(sentence.repeat(3))).join('') +
      `<w:tbl><w:tblGrid><w:gridCol w:w="1600"/><w:gridCol w:w="1600"/></w:tblGrid><w:tr>${cell('Day')}${cell('Loaves')}</w:tr><w:tr>${cell('Sunday')}${cell('40')}</w:tr></w:tbl>` +
      p('After the table.'),
  )
  const count = await pageButtons(page).count()
  expect(count).toBeGreaterThan(1)
  await expect(page.getByRole('button', { name: 'My story', exact: true }).or(page.getByText('My story')).first()).toBeVisible()
  expect((await layerNames(page)).join()).toContain('Our Town')

  // The words can be changed right away; the title keeps its look.
  await clickAt(page, size, 416, 300)
  await expect(textPanel(page).getByRole('note')).toContainText('Box 1 of')
  await page.keyboard.press('Enter')
  const box = page.getByRole('textbox', { name: 'Type your text' })
  await expect(box).toContainText('The baker opened')
  await page.keyboard.press('ControlOrMeta+Home')
  await page.keyboard.type('In ')
  await expect(box).toContainText('In Our Town')
  await page.keyboard.press('Escape')

  // The table and what follows it are on the last page.
  await pageButtons(page).last().click()
  await expect.poll(() => layerNames(page).then((names) => names.join())).toContain('Table')
  expect((await layerNames(page)).join()).toContain('After the table.')
})

test('the notes of a Word document go to the bottom of the pages their numbers are on', async ({ page }) => {
  const sentence = 'The baker opened the window to let the smell of bread out. '
  const marked = (n: number) => `<w:p><w:r><w:t xml:space="preserve">Part ${n} ${sentence.repeat(3).trim()}</w:t></w:r><w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:footnoteReference w:id="${n}"/></w:r></w:p>`
  const notes = Array.from({ length: 6 }, (_, i) => `<w:footnote w:id="${i + 1}">${p(` Source ${i + 1}`, '', '<w:sz w:val="16"/>')}</w:footnote>`).join('')
  await openWord(page, Array.from({ length: 6 }, (_, i) => marked(i + 1)).join('') + p('The end.'), { 'word/footnotes.xml': `<w:footnotes ${W}>${notes}</w:footnotes>` })
  const count = await pageButtons(page).count()
  expect(count).toBeGreaterThan(2)
  const seen: string[] = []
  for (let i = 0; i < count; i++) {
    await pageButtons(page).nth(i).click()
    await expect(pageButtons(page).nth(i)).toHaveAttribute('aria-current', /.+/)
    const names = await layerNames(page)
    seen.push(...names.filter((n) => n.includes('Source')).sort())
  }
  expect(seen.map((n) => /Source \d/.exec(n)![0])).toEqual(['Source 1', 'Source 2', 'Source 3', 'Source 4', 'Source 5', 'Source 6'])
  // They are real notes: one can be opened, with its choices.
  await pageButtons(page).first().click()
  await page.getByRole('button', { name: /^Layer: Source/ }).first().click()
  await expect(page.getByRole('region', { name: 'Notes at the bottom' })).toBeVisible()
})

test('a Hebrew Word document reads from the right, on every page', async ({ page }) => {
  const words = 'בכל בוקר פתח האופה את החלון וריח הלחם מילא את הרחוב. '
  await openWord(page, Array.from({ length: 8 }, () => p(words.repeat(3), '<w:bidi/>', '<w:rtl/>')).join(''))
  expect(await pageButtons(page).count()).toBeGreaterThan(1)
  await pageButtons(page).nth(1).click()
  await page.getByRole('button', { name: /^Layer: / }).first().click()
  await expect(textPanel(page).getByRole('note')).toContainText('Box 2 of')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('textbox', { name: 'Type your text' })).toHaveCSS('direction', 'rtl')
})

test('a Word file from long ago says what to do', async ({ page }) => {
  await page.locator('input[type=file]').setInputFiles({ name: 'old.doc', mimeType: 'application/msword', buffer: Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]) })
  await expect(page.getByText('This is an older kind of Word file')).toBeVisible()
})

test('the pages of a Word document and a photo go after the open page, and one undo takes them away', async ({ page }) => {
  await newDesign(page)
  const document = zip({ 'word/document.xml': `<w:document ${W}><w:body>${p('First')}<w:p><w:r><w:br w:type="page"/></w:r></w:p>${p('Second')}${SECTION}</w:body></w:document>` })
  const photo = Buffer.from(
    await page.evaluate(() => {
      const canvas = Object.assign(window.document.createElement('canvas'), { width: 300, height: 200 })
      canvas.getContext('2d')!.fillRect(0, 0, 300, 200)
      return canvas.toDataURL('image/png').split(',')[1]
    }),
    'base64',
  )
  const pages = page.getByRole('navigation', { name: 'Pages' })
  const chooser = page.waitForEvent('filechooser')
  // With one page there is no page menu yet, so it's found by searching.
  await page.keyboard.press('Control+k')
  await page.keyboard.type('merge pdf')
  await page.getByRole('option', { name: /Add pages from a file/ }).first().click()
  await (await chooser).setFiles([
    { name: 'Letter.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: document },
    { name: 'photo.png', mimeType: 'image/png', buffer: photo },
  ])
  await expect(page.getByText('3 pages were added after this one.')).toBeVisible()
  await expect(pages.getByRole('button', { name: /^Page \d+$/ })).toHaveCount(4)
  await expect.poll(() => layerNames(page)).toEqual(['First'])
  await expectDesignSize(page, 833, 667)
  await page.keyboard.press('Control+z')
  await expect(pages.getByRole('button', { name: /^Page \d+$/ })).toHaveCount(0)
  await expect.poll(() => layerNames(page)).toEqual([])
})
