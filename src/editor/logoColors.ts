import { hexToHsv, hexToRgb, hsvToHex, normalizeHex, rgbToHex } from './color.ts'
import { rgbToLab, shapeColorMap, type PaletteColor } from './palette.ts'
import { live, msg } from '../i18n/i18n.ts'

// Changing all the colors of a logo at once (pro: Recolor Artwork): colors that go well together,
// the logo's own colors in other places, or all of them slid along together.

export interface ColorSet {
  id: string
  name: string
  colors: string[]
}

export const COLOR_SETS: ColorSet[] = live([
  { id: 'ocean', name: msg('Ocean'), colors: ['#0b2545', '#13718f', '#3fb8c5', '#d9f2f2'] },
  { id: 'sunset', name: msg('Sunset'), colors: ['#4a1942', '#c8385a', '#f58549', '#ffe2b8'] },
  { id: 'forest', name: msg('Forest'), colors: ['#1b3a2b', '#3c7a4b', '#9cc069', '#eef3d8'] },
  { id: 'berry', name: msg('Berry'), colors: ['#3b0d3a', '#8e2a75', '#e07bb0', '#fbe6f0'] },
  { id: 'royal', name: msg('Royal'), colors: ['#1c2250', '#3d4fb0', '#d4a72c', '#f7edcf'] },
  { id: 'earth', name: msg('Earth'), colors: ['#3b2a20', '#8a5a3b', '#cf9d62', '#f3e6d3'] },
  { id: 'fire', name: msg('Fire'), colors: ['#2b0f0e', '#b3261e', '#f2811d', '#ffd166'] },
  { id: 'stone', name: msg('Stone'), colors: ['#1f2429', '#56616b', '#a3adb5', '#eceff1'] },
])

export interface ColorChange {
  // What each color of the logo was changed to by hand, by a set or by mixing.
  map: Record<string, string>
  // All of them along the rainbow (-1 to 1: all the way round), stronger or paler, lighter or darker.
  hue: number
  strength: number
  light: number
}

export const NO_COLOR_CHANGE: ColorChange = { map: {}, hue: 0, strength: 0, light: 0 }

// White and black belong to nearly every logo and stay what they are in a set.
const plain = (hex: string) => {
  const { s, v } = hexToHsv(hex)
  return v < 0.12 || (s < 0.06 && v > 0.95)
}

function asPalette(hex: string): PaletteColor {
  const { L, a, b } = rgbToLab(hexToRgb(hex))
  return { hex, share: 0, lightness: L, chroma: Math.hypot(a, b) }
}

export function fromSet(colors: string[], set: ColorSet): Record<string, string> {
  const own = colors.filter((c) => !plain(c))
  // A single color takes the set's clearest one, instead of its darkest or palest.
  if (own.length === 1) return { [own[0]]: set.colors[1] }
  return Object.fromEntries(shapeColorMap(own, set.colors.map(asPalette)))
}

// The logo's own colors, each moved on to the next place.
export function mixed(colors: string[], now: Record<string, string>): Record<string, string> {
  const at = colors.map((c) => now[c] ?? c)
  return Object.fromEntries(colors.map((c, i) => [c, at[(i + 1) % at.length]]))
}

function slide(hex: string, change: ColorChange): string {
  if (!change.hue && !change.strength && !change.light) return hex
  const own = normalizeHex(hex.slice(0, 7))
  if (!own) return hex
  const { h, s, v } = hexToHsv(own)
  // Grays stay gray: there is no color in them to make stronger.
  const stronger = change.strength > 0 ? (s > 0.02 ? s + (1 - s) * change.strength : s) : s * (1 + change.strength)
  const turned = hexToRgb(hsvToHex({ h: (h + change.hue * 180 + 360) % 360, s: stronger, v }))
  const to = change.light > 0 ? 255 : 0
  const amount = Math.abs(change.light) * 0.85
  return rgbToHex({ r: turned.r + (to - turned.r) * amount, g: turned.g + (to - turned.g) * amount, b: turned.b + (to - turned.b) * amount })
}

// What each of the colors turns into.
export function changedColors(colors: string[], change: ColorChange): Map<string, string> {
  return new Map(colors.map((c) => [c, slide(change.map[c] ?? c, change)]))
}
