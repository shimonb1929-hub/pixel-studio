import { describe, expect, it } from 'vitest'
import { isWordFile, readWord, type WordBlock } from './docx.ts'
import { makeZip, readZip } from './zip.ts'

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'

async function word(body: string, more: Record<string, string> = {}) {
  const files = { 'document.xml': `<?xml version="1.0"?><w:document ${W}><w:body>${body}</w:body></w:document>`, ...more }
  const zip = makeZip(Object.entries(files).map(([name, text]) => ({ name: `word/${name}`, data: new TextEncoder().encode(text) })))
  const read = (await readZip(zip))!
  expect(isWordFile(read)).toBe(true)
  return readWord(read)
}

const p = (text: string, about = '', look = '') => `<w:p>${about && `<w:pPr>${about}</w:pPr>`}<w:r>${look && `<w:rPr>${look}</w:rPr>`}<w:t xml:space="preserve">${text}</w:t></w:r></w:p>`
const words = (block: WordBlock) => (block.kind === 'text' ? block.runs.map((r) => r.text).join('') : null)

const STYLES = `<w:styles ${W}>
  <w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Georgia" w:cs="David"/><w:sz w:val="22"/><w:szCs w:val="28"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="360" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
  <w:style w:type="paragraph" w:styleId="Heading1"><w:basedOn w:val="Normal"/><w:pPr><w:jc w:val="center"/></w:pPr><w:rPr><w:b/><w:color w:val="1F4E79"/><w:sz w:val="44"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Small"><w:basedOn w:val="Heading1"/><w:rPr><w:b w:val="0"/><w:sz w:val="30"/></w:rPr></w:style>
</w:styles>`

describe('reading a Word document', () => {
  it('reads words with the looks of their styles, and their own on top', async () => {
    const file = await word(
      p('Title', '<w:pStyle w:val="Heading1"/>') + p('Under it', '<w:pStyle w:val="Small"/>') + `<w:p><w:r><w:t xml:space="preserve">Bread &amp; </w:t></w:r><w:r><w:rPr><w:i/><w:u w:val="single"/></w:rPr><w:t>milk</w:t></w:r><w:r><w:rPr><w:vanish/></w:rPr><w:t>secret</w:t></w:r></w:p>`,
      { 'styles.xml': STYLES },
    )
    expect(file.blocks.map(words)).toEqual(['Title\nUnder it\nBread & milk'])
    const [block] = file.blocks
    const looks = block.kind === 'text' ? block.runs.map((r) => r.look) : []
    expect(looks[0]).toMatchObject({ font: 'Georgia', size: 22, bold: true, color: '#1f4e79', align: 'center' })
    expect(looks[1]).toMatchObject({ size: 15, bold: false, color: '#1f4e79', align: 'center' })
    expect(looks[2]).toMatchObject({ size: 11, bold: false, italic: false, color: '#000000', align: 'auto' })
    expect(looks[3]).toMatchObject({ italic: true, underline: true })
    expect(file.lineHeight).toBeCloseTo(1.8)
    expect(file.paragraphSpace).toBe(8)
  })

  it('keeps the color behind words and how far paragraphs are moved in', async () => {
    const file = await word(
      p('One', '<w:ind w:firstLine="480"/>', '<w:highlight w:val="yellow"/>') + p('Two', '<w:ind w:left="960" w:hanging="480"/>', '<w:shd w:val="clear" w:fill="CCE5FF"/>') + p('Three', '<w:ind w:left="480"/>', '<w:shd w:val="clear" w:fill="auto"/>'),
    )
    const [block] = file.blocks
    const looks = block.kind === 'text' ? block.runs.map((r) => r.look) : []
    expect(looks.map((l) => [l.highlight, l.stepIn, l.firstLine])).toEqual([
      ['#ffff00', 0, 24],
      ['#cce5ff', 24, -24],
      [null, 24, 0],
    ])
  })

  it('gives Hebrew letters their own font, size and boldness, and knows which side is which', async () => {
    const file = await word(
      p('שלום', '<w:bidi/><w:jc w:val="left"/>', '<w:b/><w:rtl/>') + p('עולם', '<w:bidi/><w:jc w:val="right"/>', '<w:bCs/><w:rtl/>') + p('Hello', '<w:jc w:val="right"/>'),
      { 'styles.xml': STYLES },
    )
    const [block] = file.blocks
    const looks = block.kind === 'text' ? block.runs.map((r) => r.look) : []
    expect(looks).toHaveLength(3)
    expect(looks[0]).toMatchObject({ font: 'David', size: 14, bold: false, align: 'auto' })
    expect(looks[1]).toMatchObject({ font: 'David', size: 14, bold: true, align: 'left' })
    expect(looks[2]).toMatchObject({ font: 'Georgia', size: 11, align: 'right' })
  })

  it('reads lists as lists, and writes out the markers our lists do not have', async () => {
    const list = (n: number, level = 0) => `<w:numPr><w:ilvl w:val="${level}"/><w:numId w:val="${n}"/></w:numPr>`
    const level = (i: number, kind: string, text: string) => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${kind}"/><w:lvlText w:val="${text}"/></w:lvl>`
    const numbering = `<w:numbering ${W}><w:abstractNum w:abstractNumId="7">${level(0, 'decimal', '%1.')}${level(1, 'lowerLetter', '%1%2)')}</w:abstractNum><w:abstractNum w:abstractNumId="8">${level(0, 'bullet', '')}</w:abstractNum><w:abstractNum w:abstractNumId="9">${level(0, 'hebrew1', '%1.')}</w:abstractNum>
      <w:num w:numId="1"><w:abstractNumId w:val="7"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="8"/></w:num><w:num w:numId="3"><w:abstractNumId w:val="9"/></w:num></w:numbering>`
    const file = await word(p('One', list(1)) + p('Inside', list(1, 1)) + p('Two', list(1)) + p('Again', list(1, 1)) + p('Dot', list(2)) + p('אחד', list(3)) + p('שתיים', list(3)), { 'numbering.xml': numbering })
    expect(words(file.blocks[0])).toBe('One\n\u20031a) Inside\nTwo\n\u20032a) Again\nDot\nאחד\nשתיים')
    const looks = file.blocks[0].kind === 'text' ? file.blocks[0].runs.map((r) => [r.look.list, r.look.countOn]) : []
    expect(looks).toEqual([['number', false], [null, false], ['number', true], [null, false], ['bullet', false], ['letter', false]])
  })

  it('keeps the line after a note at the end of a paragraph apart from its number', async () => {
    const file = await word(`<w:p><w:r><w:t>First.</w:t></w:r><w:r><w:footnoteReference w:id="1"/></w:r></w:p>` + p('Second.'), { 'footnotes.xml': `<w:footnotes ${W}><w:footnote w:id="1">${p('Source')}</w:footnote></w:footnotes>` })
    expect(words(file.blocks[0])).toBe('First.1\nSecond.')
    const runs = file.blocks[0].kind === 'text' ? file.blocks[0].runs : []
    expect(runs.filter((r) => r.look.note).map((r) => r.text)).toEqual(['1'])
    expect(runs.find((r) => r.text.includes('Second'))!.look.raise).toBeNull()
  })

  it('keeps tables in their place, with joined cells, colors and a heading row', async () => {
    const cell = (text: string, about = '', look = '') => `<w:tc><w:tcPr>${about}</w:tcPr>${p(text, '', look)}</w:tc>`
    const table = `<w:tbl><w:tblPr><w:bidiVisual/></w:tblPr><w:tblGrid><w:gridCol w:w="2000"/><w:gridCol w:w="1000"/><w:gridCol w:w="1000"/></w:tblGrid>
      <w:tr>${cell('Day', '', '<w:b/>')}${cell('Bread', '<w:gridSpan w:val="2"/>', '<w:b/>')}</w:tr>
      <w:tr>${cell('Sunday', '<w:vMerge w:val="restart"/>')}${cell('5', '<w:shd w:val="clear" w:fill="FFEEAA"/>')}${cell('6')}</w:tr>
      <w:tr>${cell('', '<w:vMerge/>')}${cell('7')}${cell('8')}</w:tr></w:tbl>`
    const file = await word(p('Before') + table + p('After'))
    expect(file.blocks.map((b) => b.kind)).toEqual(['text', 'table', 'text'])
    expect(file.blocks[1]).toMatchObject({
      cells: [['Day', 'Bread', ''], ['Sunday', '5', '6'], ['', '7', '8']],
      widths: [100, 50, 50],
      joined: [{ row: 0, column: 1, rows: 1, columns: 2 }, { row: 1, column: 0, rows: 2, columns: 1 }],
      header: true,
      rtl: true,
    })
    expect(file.blocks[1].kind === 'table' && file.blocks[1].colors[1]).toEqual([null, '#ffeeaa', null])
  })

  it('reads page breaks, pictures, notes and the page, and leaves out what was taken away', async () => {
    const picture = `<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:drawing><inline><extent cx="1270000" cy="635000"/><blip r:embed="rId5"/></inline></w:drawing></w:r></w:p>`
    const chart = `<w:p><w:r><w:drawing><inline><extent cx="1270000" cy="635000"/></inline></w:drawing></w:r></w:p>`
    const file = await word(
      `<w:p><w:r><w:t>Old mill</w:t></w:r><w:r><w:footnoteReference w:id="2"/></w:r><w:del><w:r><w:delText>gone</w:delText></w:r></w:del></w:p>${picture}${chart}<w:p><w:r><w:br w:type="page"/><w:t>Next page</w:t></w:r></w:p>
       <w:p><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText>REF x</w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>shown</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>
       <w:sectPr><w:pgSz w:w="8400" w:h="11900"/><w:pgMar w:top="720" w:right="1000" w:bottom="720" w:left="1000"/><w:cols w:num="2" w:space="400"/></w:sectPr>`,
      {
        '_rels/document.xml.rels': '<Relationships><Relationship Id="rId5" Target="media/image1.png"/></Relationships>',
        'footnotes.xml': `<w:footnotes ${W}><w:footnote w:type="separator" w:id="0"><w:p/></w:footnote><w:footnote w:id="2">${p(' Built long ago.')}</w:footnote></w:footnotes>`,
        'footer1.xml': `<w:ftr ${W}><w:p><w:r><w:instrText> PAGE </w:instrText></w:r></w:p></w:ftr>`,
      },
    )
    expect(file.blocks.map((b) => b.kind)).toEqual(['text', 'picture', 'page', 'text'])
    expect(words(file.blocks[0])).toBe('Old mill1')
    expect(file.blocks[1]).toMatchObject({ file: 'word/media/image1.png', width: 100, height: 50, align: 'center' })
    expect(words(file.blocks[3])).toBe('Next page\nshown')
    const [note] = file.notes
    expect(note.runs.map((r) => r.text).join('')).toBe('Built long ago.')
    expect(file.blocks[0].kind === 'text' && file.blocks[0].runs.map((r) => [r.text, r.look.note, r.look.raise])).toEqual([['Old mill', undefined, null], ['1', note.id, 'up']])
    expect(file.leftOut).toBe(1)
    expect(file.pageNumbers).toBe(true)
    expect(file.page).toEqual({ width: 420, height: 595, top: 36, right: 50, bottom: 36, left: 50, columns: 2, gap: 20 })
  })

  it('puts notes meant for the end after everything, counting their own way next to the others', async () => {
    const mark = (kind: string, id: number) => `<w:r><w:${kind}Reference w:id="${id}"/></w:r>`
    const file = await word(
      `<w:p><w:r><w:t>אחד</w:t></w:r>${mark('footnote', 2)}<w:r><w:t>שנים</w:t></w:r>${mark('endnote', 2)}</w:p><w:tbl><w:tblGrid><w:gridCol w:w="2000"/></w:tblGrid><w:tr><w:tc><w:p><w:r><w:t>Cell</w:t></w:r>${mark('footnote', 3)}</w:p></w:tc></w:tr></w:tbl>`,
      {
        'settings.xml': `<w:settings ${W}><w:footnotePr><w:numFmt w:val="hebrew1"/></w:footnotePr></w:settings>`,
        'footnotes.xml': `<w:footnotes ${W}><w:footnote w:id="2">${p('Under')}${p('Two lines')}</w:footnote><w:footnote w:id="3">${p('From a cell')}</w:footnote></w:footnotes>`,
        'endnotes.xml': `<w:endnotes ${W}><w:endnote w:id="2">${p('Last')}</w:endnote></w:endnotes>`,
      },
    )
    expect(file.noteLetters).toBe(true)
    expect(words(file.blocks[0])).toBe('אחדאשניםi')
    expect(file.notes.map((n) => n.runs.map((r) => r.text).join(''))).toEqual(['Under\nTwo lines'])
    expect(file.blocks[1].kind === 'table' && file.blocks[1].cells).toEqual([['Cellii']])
    expect(words(file.blocks[2])?.trim()).toBe('i Last\nii From a cell')
  })

  it('says when a file is not a zip file at all', async () => {
    expect(await readZip(new Blob(['just some words']))).toBe(null)
  })
})
