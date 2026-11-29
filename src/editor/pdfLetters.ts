import type { Font } from 'fontkit'
import { fontInfo, fontStackIds, nearestWeight } from '../text/fonts.ts'
import type { FontFileInfo } from '../text/fontCatalog.ts'
import type { TextStyle } from './types.ts'
import { rangeHas, weightFits } from './svgExport.ts'

// Letters for the print-shop PDF, drawn from the outlines inside the font files, so they print as
// sharp as the font itself at any size. Each letter uses the first font of its font list that has
// it, as the browser does.

type FontKit = typeof import('fontkit')

let kit: Promise<FontKit> | null = null
function fontkit(): Promise<FontKit> {
  // Only loaded when a print-shop PDF is made.
  kit ??= import('fontkit')
  return kit
}

const files = new Map<string, Promise<Font | null>>()

function loadFile(url: string): Promise<Font | null> {
  let found = files.get(url)
  if (!found) {
    found = (async () => {
      try {
        const response = await fetch(new URL(url, document.baseURI))
        if (!response.ok) return null
        const bytes = new Uint8Array(await response.arrayBuffer())
        const made = (await fontkit()).create(bytes as unknown as Buffer)
        return 'layout' in made ? (made as Font) : null
      } catch {
        return null
      }
    })()
    files.set(url, found)
  }
  return found
}

function fileWeight(file: FontFileInfo): number {
  return Number(file.weight.split(/\s+/)[0])
}

// The font file for one look that has this letter, with the weight to draw it at.
interface Chosen {
  font: Font
  // Drawn slanted, or thicker, by hand, when the font has no italic or bold of its own (the
  // browser does the same).
  slant: boolean
  bolder: boolean
}

const chosenCache = new Map<string, Promise<Chosen | null>>()

async function choose(style: TextStyle, code: number): Promise<Chosen | null> {
  for (const id of fontStackIds(style.font)) {
    const info = fontInfo(id)
    if (!info) continue
    const weight = nearestWeight(id, style.weight)
    const wanted = style.italic ? 'italic' : 'normal'
    const inRange = info.files.filter((f) => rangeHas(f.unicodeRange, code))
    const styled = inRange.filter((f) => f.style === wanted)
    const pool = styled.length ? styled : inRange.filter((f) => f.style === 'normal')
    if (!pool.length) continue
    const file = pool.find((f) => weightFits(f.weight, weight)) ?? pool.reduce((best, f) => (Math.abs(fileWeight(f) - weight) < Math.abs(fileWeight(best) - weight) ? f : best))
    const font = await loadFile(file.url)
    if (!font || !font.hasGlyphForCodePoint(code)) continue
    const range = file.weight.split(/\s+/).map(Number)
    const variable = range.length > 1 && 'wght' in (font.variationAxes ?? {})
    const drawnWeight = variable ? Math.min(range[1], Math.max(range[0], weight)) : range[0]
    const shaped = variable ? font.getVariation({ wght: drawnWeight }) : font
    return { font: shaped, slant: style.italic && !styled.length, bolder: style.weight >= 600 && style.weight - drawnWeight >= 200 }
  }
  return null
}

function chooseCached(style: TextStyle, code: number): Promise<Chosen | null> {
  const key = `${style.font}|${style.weight}|${style.italic}|${code}`
  let found = chosenCache.get(key)
  if (!found) {
    found = choose(style, code)
    chosenCache.set(key, found)
  }
  return found
}

const n = (value: number) => String(Math.round(value * 1000) / 1000)

// The outline of one letter as PDF path commands, its left end of the baseline at 0, 0, in the
// design's own direction (y down), at the look's size. Null when no font has it.
export interface LetterOutline {
  path: string
  // Thicker by hand: the outline is also drawn around this wide.
  bolder: number
}

export async function letterOutline(text: string, style: TextStyle): Promise<LetterOutline | null> {
  const code = text.codePointAt(0)
  if (code === undefined) return null
  const chosen = await chooseCached(style, code)
  if (!chosen) return null
  const { font } = chosen
  const run = font.layout(text)
  const k = style.size / font.unitsPerEm
  // Slanted like the browser's own slant: about 14 degrees.
  const skew = chosen.slant ? Math.tan((14 * Math.PI) / 180) : 0
  let pen = 0
  let path = ''
  run.glyphs.forEach((glyph, i) => {
    const place = run.positions[i]
    const ox = pen + place.xOffset
    const oy = place.yOffset
    const point = (x: number, y: number) => {
      const fy = y + oy
      return `${n((ox + x + fy * skew) * k)} ${n(-fy * k)}`
    }
    let last: [number, number] = [0, 0]
    for (const command of glyph.path.commands) {
      const a = command.args
      if (command.command === 'moveTo') {
        path += `${point(a[0], a[1])} m `
        last = [a[0], a[1]]
      } else if (command.command === 'lineTo') {
        path += `${point(a[0], a[1])} l `
        last = [a[0], a[1]]
      } else if (command.command === 'quadraticCurveTo') {
        // A curve with one handle, as one with two.
        const [qx, qy, x, y] = a
        path += `${point(last[0] + ((qx - last[0]) * 2) / 3, last[1] + ((qy - last[1]) * 2) / 3)} ${point(x + ((qx - x) * 2) / 3, y + ((qy - y) * 2) / 3)} ${point(x, y)} c `
        last = [x, y]
      } else if (command.command === 'bezierCurveTo') {
        path += `${point(a[0], a[1])} ${point(a[2], a[3])} ${point(a[4], a[5])} c `
        last = [a[4], a[5]]
      } else if (command.command === 'closePath') {
        path += 'h '
      }
    }
    pen += place.xAdvance
  })
  return { path, bolder: chosen.bolder ? style.size * 0.04 : 0 }
}
