import { describe, expect, it } from 'vitest'
import { escape } from './svgExport'

describe('words in an SVG file', () => {
  it('leaves out the hidden marks that would keep the file from opening', () => {
    expect(escape('one\u000btwo\u000c\u0003three\ufffe')).toBe('onetwothree')
    expect(escape('half \ud83d of a letter')).toBe('half  of a letter')
  })
  it('keeps every real letter, new lines and smileys', () => {
    expect(escape('שלום\tab\n<\u{1F600}> & "x"')).toBe('שלום\tab\n&lt;\u{1F600}&gt; &amp; &quot;x&quot;')
  })
})
