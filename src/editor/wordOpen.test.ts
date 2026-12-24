import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { stubLetters } from '../text/evenLetters.ts'
import { settleText } from '../text/wrapAround.ts'
import { allPages } from './pages.ts'
import { wordToDocument } from './wordOpen.ts'
import { makeZip, readZip } from './zip.ts'

beforeAll(stubLetters)
afterAll(() => vi.unstubAllGlobals())

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
const p = (text: string, look = '') => `<w:p><w:r><w:rPr>${look}</w:rPr><w:t>${text}</w:t></w:r></w:p>`

async function open(body: string) {
  // A page of 200 × 160 points with 20 all around.
  const section = '<w:sectPr><w:pgSz w:w="4000" w:h="3200"/><w:pgMar w:top="400" w:right="400" w:bottom="400" w:left="400"/></w:sectPr>'
  const zip = makeZip([{ name: 'word/document.xml', data: new TextEncoder().encode(`<w:document ${W}><w:body>${body}${section}</w:body></w:document>`) }])
  const { doc } = await wordToDocument(new File([], 'x.docx'), (await readZip(zip))!, () => Promise.reject(new Error('no pictures')))
  return allPages(settleText(doc))
}

it('a heading at the bottom of a page goes on to the next one, which still ends at its margin', async () => {
  const lines = (n: number, words: string) => Array.from({ length: n }, (_, i) => p(`${words} ${i}`)).join('')
  // However far down the page the heading falls.
  for (let before = 1; before < 12; before++) {
    const pages = await open(lines(before, 'Before') + p('Heading', '<w:b/><w:sz w:val="36"/>') + lines(30, 'After'))
    const shown = pages.map((page) => page.layers.map((l) => (l.kind === 'text' ? l.text : '')).join())
    expect(shown.join('\n').match(/Heading/g)).toHaveLength(1)
    expect(shown.some((words) => words.endsWith('Heading')), `heading after ${before}`).toBe(false)
    for (const { layers, height } of pages) for (const { box } of layers) if (box) expect(box.cy + Math.abs(box.height) / 2, `heading after ${before}`).toBeLessThanOrEqual(height * 0.875 + 1)
  }
})
