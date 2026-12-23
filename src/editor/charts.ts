import { hasRtlLetters } from '../text/layout.ts'

// Charts from typed names and numbers: where every bar, slice, line and word goes. Everything is
// worked out here as plain drawing steps, in design pixels; made.ts turns them into shapes and
// words that can be colored and changed like any other.

export type ChartType = 'columns' | 'bars' | 'line' | 'pie' | 'ring'

export interface ChartSpec {
  type: ChartType
  // Rows of cells as typed: a name, then a number for each thing compared.
  cells: string[][]
  // What each column of numbers is, when several are compared.
  titles: string[]
  // Writes each number on the chart.
  numbers: boolean
  // Lines across, with a scale at the side.
  scale: boolean
  // The color of each bar set or slice, once they've been changed.
  colors?: string[]
  // Bars and dots given a color of their own, by "set:row".
  own?: Record<string, string>
}

export const CHART_COLORS = ['#3b5bfd', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#06b6d4', '#ea580c', '#84cc16', '#64748b', '#0f766e']
export const MAX_CHART_ROWS = 40
export const MAX_CHART_COLUMNS = 6

// The number in what was typed: "$1,200", "45%", "1.200,50" and "(30)" (less than nothing) all count.
export function readNumber(typed: string): number | null {
  const text = typed.trim()
  const found = /\d[\d.,\s'’]*/.exec(text)
  if (!found) return /^[.,]\d+$/.test(text) ? Number(text.replace(',', '.')) : null
  let digits = found[0].replace(/[\s'’]/g, '').replace(/[.,]+$/, '')
  const dot = digits.lastIndexOf('.')
  const comma = digits.lastIndexOf(',')
  if (dot !== -1 && comma !== -1) {
    // The last of the two is where the parts of one begin.
    const thousands = dot > comma ? ',' : '.'
    digits = digits.replaceAll(thousands, '').replace(',', '.')
  } else if (comma !== -1) {
    digits = /^\d{1,3}(,\d{3})+$/.test(digits) ? digits.replaceAll(',', '') : digits.replace(',', '.')
  } else if (/^\d{1,3}(\.\d{3}){2,}$/.test(digits)) digits = digits.replaceAll('.', '')
  const before = text.slice(0, found.index)
  const value = Number(/[.,]$/.test(before) ? `0.${digits}` : digits)
  if (!Number.isFinite(value)) return null
  return /[-−–]\s*\D*$/.test(before) || /^\(.*\)$/.test(text) ? -value : value
}

export interface ChartData {
  names: string[]
  // For each column of numbers: its title, the numbers (null where nothing was typed) and the words typed.
  series: { title: string; values: (number | null)[]; typed: string[] }[]
}

// Only rows with something in them, and only columns with a number somewhere.
export function chartData(spec: ChartSpec): ChartData {
  const rows = spec.cells.filter((row) => row.some((cell) => cell.trim()))
  const columns = Math.max(0, ...rows.map((row) => row.length)) - 1
  const series = Array.from({ length: Math.max(0, columns) }, (_, c) => ({
    title: spec.titles[c]?.trim() ?? '',
    values: rows.map((row) => readNumber(row[c + 1] ?? '')),
    typed: rows.map((row) => (row[c + 1] ?? '').trim()),
  })).filter((s) => s.values.some((v) => v !== null))
  return { names: rows.map((row) => (row[0] ?? '').trim()), series }
}

export type ChartPart =
  // `color` counts into the chart's colors.
  | { kind: 'bar'; name: string; color: number; own: string; x: number; y: number; width: number; height: number }
  | { kind: 'area'; name: string; color: number; d: string }
  | { kind: 'path'; name: string; color: number; points: { x: number; y: number }[]; thickness: number }
  | { kind: 'dot'; name: string; color: number; own?: string; x: number; y: number; r: number }
  // A line of the scale, and the line everything stands on.
  | { kind: 'rule'; x1: number; y1: number; x2: number; y2: number; strong: boolean }
  // Words around a point: across from it as `at` says, and down from it from their middle, or from
  // their top when they may take several lines.
  | { kind: 'words'; text: string; x: number; y: number; at: 'left' | 'center' | 'right'; size: number; bold: boolean; wrap?: number; on?: number }

export type MeasureWords = (text: string, size: number, bold: boolean, wrap?: number) => { width: number; height: number }

interface Rect {
  x: number
  y: number
  width: number
  height: number
}

// Round steps for a scale: 1, 2 or 5 and noughts, about `count` of them.
export function scaleSteps(min: number, max: number, count = 4): number[] {
  const low = Math.min(0, min)
  const high = Math.max(0, max)
  const span = high - low || 1
  const rough = span / count
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= rough * 0.999)!
  const first = Math.floor(low / step + 1e-9)
  const last = Math.ceil(high / step - 1e-9)
  return Array.from({ length: Math.max(1, last - first) + 1 }, (_, i) => Number(((first + i) * step).toPrecision(12)))
}

function isRtlChart(data: ChartData): boolean {
  const words = [...data.names, ...data.series.map((s) => s.title)].filter((w) => /\p{L}/u.test(w))
  return words.filter(hasRtlLetters).length * 2 > words.length
}

// How the scale says a number, with the same sign ($, %, ₪) the typed numbers have.
function scaleWords(value: number, typed: string[]): string {
  const signs = typed.filter(Boolean).map((text) => /^\s*[-−(]?\s*([^\d\s.,()-]*)\s*[\d.,\s]*([^\d\s.,()]*)/.exec(text) ?? ['', '', ''])
  const same = (i: number) => (signs.length > 0 && signs.every((s) => s[i] === signs[0][i]) && signs[0][i].length <= 3 ? signs[0][i] : '')
  const amount = Math.abs(value).toLocaleString('en-US', { maximumFractionDigits: 6 })
  return `${value < 0 ? '−' : ''}${same(1)}${amount}${same(2)}`
}

// Everything in a chart, back to front, filling `rect`.
export function planChart(spec: ChartSpec, rect: Rect, measure: MeasureWords): ChartPart[] {
  const data = chartData(spec)
  if (data.names.length === 0 || data.series.length === 0) return []
  const rtl = isRtlChart(data)
  const size = Math.max(6, Math.min(rect.width * 0.036, rect.height * 0.05))
  if (spec.type === 'pie' || spec.type === 'ring') return planPie(spec, data, rect, size, rtl, measure)
  const parts: ChartPart[] = []
  let room = rect
  if (data.series.length > 1) {
    const keys = planKeys(data.series.map((s, i) => ({ text: s.title || String(i + 1), color: i })), rect, size, rtl, measure)
    parts.push(...keys.parts)
    room = { ...rect, height: rect.height - keys.height - size * 0.9 }
  }
  return [...parts, ...(spec.type === 'bars' ? planLying(spec, data, room, size, rtl, measure) : planStanding(spec, data, room, size, rtl, measure))]
}

// Names with their colors, in rows along the bottom.
function planKeys(keys: { text: string; color: number }[], rect: Rect, size: number, rtl: boolean, measure: MeasureWords): { parts: ChartPart[]; height: number } {
  const dot = size * 0.4
  const between = size * 1.8
  const rows: { items: { text: string; color: number; width: number }[]; width: number }[] = []
  for (const key of keys) {
    const width = dot * 2 + size * 0.5 + measure(key.text, size, false).width
    const row = rows[rows.length - 1]
    if (row && row.width + between + width <= rect.width) {
      row.items.push({ ...key, width })
      row.width += between + width
    } else rows.push({ items: [{ ...key, width }], width })
  }
  const line = size * 1.6
  const height = rows.length * line
  const parts: ChartPart[] = []
  rows.forEach((row, r) => {
    const y = rect.y + rect.height - height + (r + 0.5) * line
    let along = (rect.width - row.width) / 2
    for (const item of row.items) {
      const place = (at: number) => (rtl ? rect.x + rect.width - at : rect.x + at)
      parts.push({ kind: 'dot', name: item.text, color: item.color, x: place(along + dot), y, r: dot })
      parts.push({ kind: 'words', text: item.text, x: place(along + dot * 2 + size * 0.5), y, at: rtl ? 'right' : 'left', size, bold: false })
      along += item.width + between
    }
  })
  return { parts, height }
}

// Bars standing up, or lines, with the names below.
function planStanding(spec: ChartSpec, data: ChartData, rect: Rect, size: number, rtl: boolean, measure: MeasureWords): ChartPart[] {
  const parts: ChartPart[] = []
  const all = data.series.flatMap((s) => s.values.filter((v) => v !== null))
  const typed = data.series.flatMap((s) => s.typed)
  const steps = scaleSteps(Math.min(...all), Math.max(...all))
  // Without the scale, the tallest bar reaches the top.
  const high = spec.scale ? steps[steps.length - 1] : Math.max(0, ...all) || (Math.min(...all) < 0 ? 0 : 1)
  const low = spec.scale ? steps[0] : Math.min(0, ...all)
  const side = spec.scale ? Math.max(...steps.map((s) => measure(scaleWords(s, typed), size, false).width)) + size * 0.7 : 0
  const count = data.names.length
  const slot = (rect.width - side) / count
  // Names take several lines when they're wider than their bars, and get smaller only if a word doesn't fit.
  const longest = Math.max(1, ...data.names.flatMap((n) => n.split(/\s+/)).map((w) => measure(w, size, false).width))
  const nameSize = Math.max(size * 0.5, Math.min(size, (size * slot * 0.94) / longest))
  const nameWrap = (name: string) => (measure(name, nameSize, false).width > slot * 0.94 ? slot * 0.94 : undefined)
  const nameHeight = Math.max(0, ...data.names.map((n) => (n ? measure(n, nameSize, false, nameWrap(n)).height : 0)))
  const numberRoom = spec.numbers ? size * (spec.type === 'line' ? 1.8 : 1.5) : size * (spec.scale ? 0.6 : 0.3)
  const top = rect.y + (spec.numbers || spec.scale ? numberRoom : 0)
  const bottom = rect.y + rect.height - nameHeight - size * 0.6 - (spec.numbers && low < 0 ? size * 1.4 : 0)
  const y = (value: number) => bottom - ((value - low) / (high - low || 1)) * (bottom - top)
  const left = rtl ? rect.x : rect.x + side
  const right = left + rect.width - side
  const middle = (i: number) => (rtl ? right - (i + 0.5) * slot : left + (i + 0.5) * slot)

  if (spec.scale) {
    for (const step of steps) {
      if (step !== 0) parts.push({ kind: 'rule', x1: left, y1: y(step), x2: right, y2: y(step), strong: false })
      parts.push({ kind: 'words', text: scaleWords(step, typed), x: rtl ? right + size * 0.7 : left - size * 0.7, y: y(step), at: rtl ? 'left' : 'right', size, bold: false })
    }
  }
  const several = data.series.length
  if (spec.type === 'line') {
    data.series.forEach((series, s) => {
      // An empty spot breaks the line.
      let run: { x: number; y: number }[] = []
      const thickness = Math.max(1, size * 0.22)
      const end = () => {
        if (run.length > 1) parts.push({ kind: 'path', name: series.title, color: s, points: run, thickness })
        run = []
      }
      series.values.forEach((value, i) => (value === null ? end() : run.push({ x: middle(i), y: y(value) })))
      end()
      series.values.forEach((value, i) => value !== null && parts.push({ kind: 'dot', name: data.names[i], color: s, own: `${s}:${i}`, x: middle(i), y: y(value), r: size * 0.32 }))
    })
  } else {
    const width = (slot * (several > 1 ? 0.8 : 0.64)) / several
    data.names.forEach((name, i) => {
      data.series.forEach((series, s) => {
        const value = series.values[i]
        if (value === null) return
        const from = middle(i) + ((rtl ? several - 1 - s : s) - several / 2) * width
        const gap = several > 1 ? width * 0.06 : 0
        parts.push({ kind: 'bar', name, color: s, own: `${s}:${i}`, x: from + gap, y: Math.min(y(value), y(0)), width: width - 2 * gap, height: Math.max(0.5, Math.abs(y(value) - y(0))) })
      })
    })
  }
  parts.push({ kind: 'rule', x1: left, y1: y(0), x2: right, y2: y(0), strong: true })
  if (spec.numbers) {
    const wide = spec.type === 'line' ? slot : (slot * (several > 1 ? 0.8 : 1)) / several
    const widest = Math.max(1, ...typed.map((t) => measure(t, size, true).width))
    const numberSize = Math.max(size * 0.5, Math.min(size, (size * wide * 0.98) / widest))
    const barWidth = (slot * (several > 1 ? 0.8 : 0.64)) / several
    data.series.forEach((series, s) =>
      series.values.forEach((value, i) => {
        if (value === null) return
        const x = spec.type === 'line' ? middle(i) : middle(i) + ((rtl ? several - 1 - s : s) - (several - 1) / 2) * barWidth
        const off = numberSize * (spec.type === 'line' ? 1.05 : 0.8)
        parts.push({ kind: 'words', text: series.typed[i], x, y: value < 0 && spec.type !== 'line' ? y(value) + off : y(value) - off, at: 'center', size: numberSize, bold: true })
      }),
    )
  }
  data.names.forEach((name, i) => {
    if (!name) return
    const wrap = nameWrap(name)
    parts.push({ kind: 'words', text: name, x: middle(i), y: rect.y + rect.height - nameHeight, at: 'center', size: nameSize, bold: false, wrap: wrap ?? 0 })
  })
  return parts
}

// Bars lying down, with the names beside them: best for long names.
function planLying(spec: ChartSpec, data: ChartData, rect: Rect, size: number, rtl: boolean, measure: MeasureWords): ChartPart[] {
  const parts: ChartPart[] = []
  const all = data.series.flatMap((s) => s.values.filter((v) => v !== null))
  const typed = data.series.flatMap((s) => s.typed)
  const several = data.series.length
  const steps = scaleSteps(Math.min(...all), Math.max(...all))
  const high = spec.scale ? steps[steps.length - 1] : Math.max(0, ...all) || (Math.min(...all) < 0 ? 0 : 1)
  const low = spec.scale ? steps[0] : Math.min(0, ...all)
  const below = spec.scale ? size * 1.7 : 0
  const slot = (rect.height - below) / data.names.length
  const nameSize = Math.min(size, slot * 0.75)
  const widest = Math.max(0, ...data.names.map((n) => measure(n, nameSize, false).width))
  const nameRoom = Math.min(widest, rect.width * 0.38)
  const fit = widest > 0 ? Math.max(0.5, Math.min(1, nameRoom / widest)) : 1
  const thick = (slot * (several > 1 ? 0.82 : 0.66)) / several
  const numberSize = Math.min(size, thick * 0.95)
  const numberRoom = spec.numbers ? Math.max(...typed.map((t) => measure(t, numberSize, true).width)) + size * 0.8 : spec.scale ? size : 0
  const start = nameRoom + size * 0.7 + (low < 0 ? numberRoom : 0)
  const length = rect.width - start - numberRoom
  // Along the bars from the names' side.
  const place = (at: number) => (rtl ? rect.x + rect.width - at : rect.x + at)
  const along = (value: number) => start + ((value - low) / (high - low || 1)) * length
  const down = (i: number) => rect.y + (i + 0.5) * slot
  if (spec.scale) {
    for (const step of steps) {
      if (step !== 0) parts.push({ kind: 'rule', x1: place(along(step)), y1: rect.y, x2: place(along(step)), y2: rect.y + rect.height - below, strong: false })
      parts.push({ kind: 'words', text: scaleWords(step, typed), x: place(along(step)), y: rect.y + rect.height - size * 0.65, at: 'center', size: size * 0.9, bold: false })
    }
  }
  data.names.forEach((name, i) => {
    data.series.forEach((series, s) => {
      const value = series.values[i]
      if (value === null) return
      const y = down(i) + (s - several / 2) * thick
      const gap = several > 1 ? thick * 0.06 : 0
      const a = place(along(0))
      const b = place(along(value))
      parts.push({ kind: 'bar', name, color: s, own: `${s}:${i}`, x: Math.min(a, b), y: y + gap, width: Math.max(0.5, Math.abs(b - a)), height: thick - 2 * gap })
      if (spec.numbers) {
        const away = value < 0 ? -1 : 1
        const x = place(along(value) + away * size * 0.4)
        parts.push({ kind: 'words', text: series.typed[i], x, y: y + thick / 2, at: (away > 0) === rtl ? 'right' : 'left', size: numberSize, bold: true })
      }
    })
    if (name) parts.push({ kind: 'words', text: name, x: place(nameRoom), y: down(i), at: rtl ? 'left' : 'right', size: nameSize * fit, bold: false })
  })
  parts.push({ kind: 'rule', x1: place(along(0)), y1: rect.y, x2: place(along(0)), y2: rect.y + rect.height - below, strong: true })
  return parts
}

// Slices of a circle, or of a ring, with the names beside it. Only the first column of numbers
// counts, and only what's more than nothing.
function planPie(spec: ChartSpec, data: ChartData, rect: Rect, size: number, rtl: boolean, measure: MeasureWords): ChartPart[] {
  const parts: ChartPart[] = []
  const { values, typed } = data.series[0]
  const slices = data.names.map((name, i) => ({ name, value: values[i] ?? 0, typed: typed[i], color: i })).filter((s) => s.value > 0)
  const total = slices.reduce((sum, s) => sum + s.value, 0)
  if (!total) return []
  const share = (value: number) => `${Math.round((value / total) * 100)}%`
  // Numbers typed as percents that make a whole already say the share.
  const percents = slices.every((s) => s.typed.includes('%'))
  const names = slices.map((s) => (spec.numbers && !percents ? [s.name, s.typed].filter(Boolean).join(s.name ? ': ' : '') : s.name))
  const named = names.some(Boolean)
  const nameSize = Math.min(size * 1.05, rect.height / (slices.length * 1.7))
  const widest = Math.max(0, ...names.map((n) => measure(n, nameSize, false).width))
  const namesRoom = named ? Math.min(rect.width * 0.5, widest + nameSize * 1.4) : 0
  const gap = named ? size * 1.5 : 0
  const r = Math.max(4, Math.min((rect.width - namesRoom - gap) / 2, rect.height / 2))
  // The circle and its names together, in the middle.
  const spare = (rect.width - 2 * r - gap - namesRoom) / 2
  const place = (at: number) => (rtl ? rect.x + rect.width - at : rect.x + at)
  const cx = place(spare + r)
  const cy = rect.y + rect.height / 2
  const hole = spec.type === 'ring' ? r * 0.58 : 0
  const n = (v: number) => String(Math.round(v * 1000) / 1000)
  let turn = -Math.PI / 2
  const labels: ChartPart[] = []
  for (const slice of slices) {
    const angle = (slice.value / total) * Math.PI * 2
    const at = (a: number, radius: number) => `${n(cx + Math.cos(a) * radius)} ${n(cy + Math.sin(a) * radius)}`
    // Several arcs, each less than a half turn, also draw a slice that is the whole circle.
    const pieces = Math.max(1, Math.ceil(angle / 2))
    const arc = (from: number, to: number, radius: number) => {
      let d = ''
      for (let i = 1; i <= pieces; i++) d += `A${n(radius)} ${n(radius)} 0 0 ${to > from ? 1 : 0} ${at(from + ((to - from) * i) / pieces, radius)}`
      return d
    }
    const end = turn + angle
    const whole = slices.length === 1
    const d = hole
      ? `M${at(turn, r)}${arc(turn, end, r)}${whole ? `ZM${at(end, hole)}` : `L${at(end, hole)}`}${arc(end, turn, hole)}Z`
      : `M${whole ? at(turn, r) : `${n(cx)} ${n(cy)}L${at(turn, r)}`}${arc(turn, end, r)}Z`
    parts.push({ kind: 'area', name: slice.name || share(slice.value), color: slice.color, d })
    // The share, written on slices big enough for it.
    const inner = hole ? (r + hole) / 2 : r * 0.66
    const text = percents ? slice.typed : share(slice.value)
    const wide = hole ? r - hole : r * 0.6
    const textSize = Math.min(size, (size * wide * 0.85) / Math.max(1, measure(text, size, true).width))
    if (spec.numbers && angle * inner > textSize * 2.1) {
      const mid = whole && !hole ? { x: cx, y: cy } : { x: cx + Math.cos(turn + angle / 2) * inner, y: cy + Math.sin(turn + angle / 2) * inner }
      labels.push({ kind: 'words', text, ...mid, at: 'center', size: textSize, bold: true, on: slice.color })
    }
    turn = end
  }
  parts.push(...labels)
  if (named) {
    const line = nameSize * 1.7
    const fit = Math.max(0.5, Math.min(1, (namesRoom - nameSize * 1.4) / Math.max(1, widest)))
    slices.forEach((slice, i) => {
      if (!names[i]) return
      const y = cy + (i - (slices.length - 1) / 2) * line
      const at = spare + 2 * r + gap
      parts.push({ kind: 'dot', name: slice.name, color: slice.color, x: place(at + nameSize * 0.45), y, r: nameSize * 0.42 })
      parts.push({ kind: 'words', text: names[i], x: place(at + nameSize * 1.4), y, at: rtl ? 'right' : 'left', size: nameSize * fit, bold: false })
    })
  }
  return parts
}
