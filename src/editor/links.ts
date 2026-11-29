import { layerBounds } from './objects.ts'
import type { EditorDocument } from './types.ts'

// Links: a picture, shape or text that opens a web page (or writes an email) when it is clicked
// in a downloaded PDF or SVG.

// A typed address made ready to use: "example.com" opens https://example.com, and an email
// address writes an email. Null when it can't be an address.
export function cleanLink(typed: string): string | null {
  const text = typed.trim()
  if (!text || /\s/.test(text)) return null
  if (/^(https?:|mailto:|tel:)/i.test(text)) return text
  if (/^[^@/]+@[^@/]+\.[^@/]+$/.test(text)) return `mailto:${text}`
  if (/^\+?[\d\-().]{6,}$/.test(text)) return `tel:${text.replace(/[^\d+]/g, '')}`
  if (/^[\w-]+(\.[\w-]+)+([/?#].*)?$/.test(text)) return `https://${text}`
  return null
}

// How a link reads to people: without https:// or mailto: in front.
export function shownLink(link: string): string {
  return link.replace(/^(https?:\/\/|mailto:|tel:)/i, '')
}

export interface LinkArea {
  x: number
  y: number
  width: number
  height: number
  url: string
}

// Where each link is on a page, in design pixels from the top-left, for adding them to a PDF.
export function linkAreas(page: EditorDocument): LinkArea[] {
  return page.layers
    .filter((l) => l.visible && l.link)
    .map((l) => ({ ...layerBounds(l), url: l.link! }))
    .filter((a) => a.width > 0 && a.height > 0)
}
