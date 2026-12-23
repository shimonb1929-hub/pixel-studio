import { cornerNode, type ShapePath } from './path.ts'
import type { Point } from './types.ts'

// QR codes and barcodes, as plain shapes that stay sharp at any size. The squares and bars that
// touch are joined into whole outlines, so no hairlines show between them when printed.

export type CodeKind = 'qr' | 'bars'

// The dark squares of a QR code. It mends itself when up to a quarter of it is dirty or covered.
export async function qrGrid(text: string): Promise<boolean[][]> {
  const { default: qrcode } = await import('qrcode-generator')
  // Hebrew and Yiddish go in as UTF-8, which every phone reads.
  qrcode.stringToBytes = (s) => [...new TextEncoder().encode(s)]
  const make = (level: 'Q' | 'M' | 'L') => {
    const code = qrcode(0, level)
    code.addData(text)
    code.make()
    const size = code.getModuleCount()
    return Array.from({ length: size }, (_, row) => Array.from({ length: size }, (_, column) => code.isDark(row, column)))
  }
  // Long words make a very fine code; then a little less mending keeps the squares bigger.
  const bytes = new TextEncoder().encode(text).length
  return make(bytes <= 120 ? 'Q' : bytes <= 600 ? 'M' : 'L')
}

// The most a QR code can hold.
export const MAX_QR_BYTES = 2900

// The outlines around the dark squares of a grid, corners only, in squares from the top left.
export function gridOutlines(grid: boolean[][]): Point[][] {
  const height = grid.length
  const width = grid[0]?.length ?? 0
  const dark = (x: number, y: number) => y >= 0 && y < height && x >= 0 && x < width && grid[y][x]
  // Every edge between dark and light, going around with the dark on its right.
  const edges = new Map<string, Point[]>()
  const add = (x1: number, y1: number, x2: number, y2: number) => {
    const key = `${x1},${y1}`
    const list = edges.get(key)
    if (list) list.push({ x: x2, y: y2 })
    else edges.set(key, [{ x: x2, y: y2 }])
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!dark(x, y)) continue
      if (!dark(x, y - 1)) add(x, y, x + 1, y)
      if (!dark(x + 1, y)) add(x + 1, y, x + 1, y + 1)
      if (!dark(x, y + 1)) add(x + 1, y + 1, x, y + 1)
      if (!dark(x - 1, y)) add(x, y + 1, x, y)
    }
  }
  const outlines: Point[][] = []
  for (const [key, first] of edges) {
    while (first.length) {
      const [sx, sy] = key.split(',').map(Number)
      const start = { x: sx, y: sy }
      const points: Point[] = []
      let from = start
      let direction: Point | null = null
      for (;;) {
        const options: Point[] = edges.get(`${from.x},${from.y}`)!
        // Where two squares touch only at a corner, turning right keeps each one an outline of its own.
        let pick = 0
        if (direction && options.length > 1) {
          const right = { x: -direction.y, y: direction.x }
          pick = Math.max(0, options.findIndex((o) => Math.sign(o.x - from.x) === right.x && Math.sign(o.y - from.y) === right.y))
        }
        const [to] = options.splice(pick, 1)
        const next: Point = { x: Math.sign(to.x - from.x), y: Math.sign(to.y - from.y) }
        if (!direction || next.x !== direction.x || next.y !== direction.y) points.push(from)
        direction = next
        from = to
        if (from.x === start.x && from.y === start.y) break
      }
      // The start may lie in the middle of a straight side.
      const last = points[points.length - 1]
      if (points.length > 2 && ((last.x === points[0].x && points[0].x === points[1].x) || (last.y === points[0].y && points[0].y === points[1].y))) points.shift()
      outlines.push(points)
    }
  }
  return outlines
}

// Outlines as closed paths, moved and sized by `place`.
export function outlinePaths(outlines: Point[][], place: (p: Point) => Point): ShapePath[] {
  return outlines.map((points) => ({ closed: true, nodes: points.map((p) => cornerNode(place(p))) }))
}

// ---- Barcodes ----

// Which bars are dark, one after another, and the words that go below them.
export interface BarPattern {
  bars: boolean[]
  words: string
}

const EAN_LEFT = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011']
const EAN_PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL']
const flip = (bits: string) => [...bits].map((b) => (b === '1' ? '0' : '1')).join('')
const mirror = (bits: string) => [...bits].reverse().join('')

// The last digit of a product number, worked out from the others.
export function eanCheckDigit(digits: string): number {
  // Counted from the end, every other digit counts three times.
  const sum = [...digits].reverse().reduce((total, digit, i) => total + Number(digit) * (i % 2 === 0 ? 3 : 1), 0)
  return (10 - (sum % 10)) % 10
}

function ean13(digits: string): string {
  const parity = EAN_PARITY[Number(digits[0])]
  const left = [...digits.slice(1, 7)].map((d, i) => (parity[i] === 'L' ? EAN_LEFT[Number(d)] : mirror(flip(EAN_LEFT[Number(d)])))).join('')
  const right = [...digits.slice(7)].map((d) => flip(EAN_LEFT[Number(d)])).join('')
  return `101${left}01010${right}101`
}

// Code 128: each sign is three bars and three gaps, these wide.
const CODE_128 =
  '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112'.split(' ')
const START_B = 104
const START_C = 105
const TO_C = 99
const TO_B = 100
const STOP = 106

export function code128Values(text: string): number[] {
  const values: number[] = []
  let pairs = false
  let i = 0
  const digitsAt = (at: number) => /^\d*/.exec(text.slice(at))![0].length
  while (i < text.length) {
    const run = digitsAt(i)
    // Digits go two at a time when there are enough of them to be worth switching.
    const worth: boolean = run >= 4 && (run % 2 === 0 || pairs)
    if (values.length === 0) {
      pairs = worth || (run === text.length && run === 2)
      values.push(pairs ? START_C : START_B)
    } else if (!pairs && worth) {
      pairs = true
      values.push(TO_C)
    } else if (pairs && run < 2) {
      pairs = false
      values.push(TO_B)
    }
    if (pairs) {
      values.push(Number(text.slice(i, i + 2)))
      i += 2
    } else values.push(text.charCodeAt(i++) - 32)
  }
  const check = values.reduce((sum, value, at) => sum + value * Math.max(1, at), 0) % 103
  return [...values, check, STOP]
}

function code128(text: string): string {
  return code128Values(text)
    .map((value) => [...CODE_128[value]].map((wide, i) => (i % 2 === 0 ? '1' : '0').repeat(Number(wide))).join(''))
    .join('')
}

// A product number (12 or 13 digits, or 11 or 12 without the last one, which is then added) makes
// the barcode shops use; anything else in English letters, digits and signs makes a general one
// for stock, tickets and packages. Null when it can't be a barcode.
export function barPattern(typed: string): BarPattern | null {
  const text = typed.trim()
  if (!text || text.length > 80) return null
  const digits = text.replace(/[\s-]/g, '')
  let bits: string | null = null
  let words = text
  if (/^\d{12,13}$/.test(digits)) {
    // 12 digits are a UPC when the last one fits, and otherwise an EAN missing its last one.
    const upc = digits.length === 12 && eanCheckDigit(digits.slice(0, 11)) === Number(digits[11])
    const whole = digits.length === 13 ? digits : upc ? `0${digits}` : `${digits}${eanCheckDigit(digits)}`
    if (eanCheckDigit(whole.slice(0, 12)) === Number(whole[12])) {
      bits = ean13(whole)
      words = upc ? `${digits[0]} ${digits.slice(1, 6)} ${digits.slice(6, 11)} ${digits[11]}` : `${whole[0]} ${whole.slice(1, 7)} ${whole.slice(7)}`
    }
  }
  if (!bits) {
    if (!/^[\x20-\x7e]+$/.test(text)) return null
    bits = code128(text)
  }
  return { bars: [...bits].map((b) => b === '1'), words }
}
