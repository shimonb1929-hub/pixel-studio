import { describe, expect, it } from 'vitest'
import { cleanLink, shownLink } from './links.ts'

describe('links', () => {
  it('makes typed addresses ready to open', () => {
    expect(cleanLink('example.com')).toBe('https://example.com')
    expect(cleanLink(' https://shop.example.com/a?b=1 ')).toBe('https://shop.example.com/a?b=1')
    expect(cleanLink('moshe@example.com')).toBe('mailto:moshe@example.com')
    expect(cleanLink('+1 (718) 555-0100'.replace(/ /g, ''))).toBe('tel:+17185550100')
    expect(cleanLink('not a link')).toBeNull()
    expect(cleanLink('hello')).toBeNull()
  })

  it('shows links without their beginning', () => {
    expect(shownLink('https://example.com')).toBe('example.com')
    expect(shownLink('mailto:a@b.co')).toBe('a@b.co')
  })
})
