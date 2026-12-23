import { loadFont, nearestWeight } from '../text/fonts.ts'
import type { Language } from '../i18n/i18n.ts'
import { fitText } from '../text/textLayer.ts'
import { civilDay, hebrewDay, holidaysOn, isYomTov, weekday, weeksOf, type CalendarMonth, type HolidayPlace } from './calendar.ts'
import { calendarWords, hebrewLetters, monthTitle, otherMonths, readsRtl } from './calendarWords.ts'
import { createId } from './document.ts'
import type { Rect } from './geometry.ts'
import { newTable, TABLE_STRIPES, withRowHeight } from './table.ts'
import type { Layer, TableLayer, TextLayer, TextStyle } from './types.ts'

// A calendar made of ordinary things: a heading and a table, which can be typed in, colored and
// moved like any other.

export interface CalendarLook {
  language: Language
  // The day weeks start on: 0 is Sunday, 1 Monday.
  firstWeekday: 0 | 1
  // The dates of the other calendar too, beside each day and under the month's name.
  bothDates: boolean
  // The days of the Jewish year, as in Israel or everywhere else. Null: none.
  holidays: HolidayPlace | null
}

// The soft color of days of rest.
const REST_COLOR = '#fff3d6'
// The space around a calendar on its page, and between small months, as shares of the page's shorter side.
const MARGIN = 0.05

// Letters of every kind a calendar uses, so their fonts are there before it is measured.
export function loadCalendarFonts(style: TextStyle): Promise<unknown> {
  return Promise.all([400, 700].map((weight) => loadFont({ ...style, weight: nearestWeight(style.font, weight) }, 'Aé0א')))
}

function heading(words: string, style: TextStyle, middle: number, top: number, width: number, rtl: boolean): TextLayer {
  const make = (size: number): TextLayer =>
    fitText({
      id: createId('layer'),
      kind: 'text',
      name: words,
      visible: true,
      opacity: 1,
      locked: false,
      adjust: null,
      box: { cx: middle, cy: top, width: 1, height: 1, rotation: 0 },
      text: words,
      style: { ...style, size, align: 'center', direction: rtl ? 'rtl' : 'ltr' },
      wrap: false,
    })
  const full = make(style.size)
  // Long names get smaller, so they fit the calendar's width.
  const layer = full.box.width > width ? make(Math.max(1, (style.size * width) / full.box.width)) : full
  return { ...layer, box: { ...layer.box, cx: middle, cy: top + layer.box.height / 2 } }
}

// What a day's box says: its date, the other calendar's date, and what day it is.
function dayWords(day: number, month: CalendarMonth, look: CalendarLook, first: boolean): string {
  const words = calendarWords(look.language)
  const civil = civilDay(day)
  const hebrew = hebrewDay(day)
  const own = month.kind === 'civil' ? String(civil.day) : hebrewLetters(hebrew.day)
  let line = own
  if (look.bothDates) {
    // Where a month starts, its name is there too.
    const other =
      month.kind === 'civil'
        ? hebrewLetters(hebrew.day) + (hebrew.day === 1 || first ? ` ${calendarWords('he').hebrewMonths[hebrew.month]}` : '')
        : civil.day === 1 || first ? (readsRtl(look.language) ? `${civil.day} ${words.months[civil.month]}` : `${words.months[civil.month].slice(0, 3)} ${civil.day}`) : String(civil.day)
    line = `${own} · ${other}`
  }
  const days = look.holidays ? holidaysOn(day, look.holidays).map((h) => words.holidays[h]) : []
  return [line, ...days].join('\n')
}

function tableOf(month: CalendarMonth, look: CalendarLook, area: Rect, style: TextStyle, small: boolean): TableLayer {
  const words = calendarWords(look.language)
  const rtl = readsRtl(look.language)
  const weeks = weeksOf(month, look.firstWeekday)
  const cell = area.width / 7
  const order = Array.from({ length: 7 }, (_, i) => (i + look.firstWeekday) % 7)
  const size = Math.max(4, small ? Math.min(cell * 0.46, (area.height / (weeks.length + 1)) * 0.6) : Math.min(cell * 0.135, area.height * 0.03))
  const names = small ? words.tiny : Math.max(...words.days.map((d) => d.length)) * size * 0.62 < cell - size ? words.days : words.short
  const empty = newTable(weeks.length + 1, 7, { x: area.x + area.width / 2, y: area.y }, area.width, { ...style, size, lineHeight: small ? 1.1 : 1.3, direction: rtl ? 'rtl' : 'ltr' }, rtl, monthTitle(month, look.language))
  const rest: (string | null)[][] = [order.map(() => null), ...weeks.map((week) => week.map((day) => (day !== null && look.holidays && isYomTov(holidaysOn(day, look.holidays)) ? REST_COLOR : day !== null && !small && weekday(day) === 6 ? TABLE_STRIPES : null)))]
  const table: TableLayer = {
    ...empty,
    cells: [order.map((d) => names[d]), ...weeks.map((week) => week.map((day) => (day === null ? '' : small ? (month.kind === 'civil' ? String(civilDay(day).day) : hebrewLetters(hebrewDay(day).day).replace('׳', '')) : dayWords(day, month, look, day === month.start))))],
    align: empty.align.map(() => (small ? 'center' : rtl ? 'right' : 'left')),
    padding: small ? 0 : Math.round(size * 0.45 * 10) / 10,
    ...(small ? { lines: { ...empty.lines, kind: 'none' as const } } : { place: 'top' as const }),
    ...(rest.some((row) => row.some(Boolean)) ? { cellColors: rest } : {}),
  }
  // The weeks share what the names of the days leave.
  const top = size * table.style.lineHeight + 2 * table.padding
  const sized = withRowHeight(table, (area.height - top) / weeks.length)
  return { ...sized, box: { ...sized.box, cx: area.x + area.width / 2, cy: area.y + Math.abs(sized.box.height) / 2 } }
}

// One month filling an area: its name, the other calendar's months, and its days.
export function monthLayers(month: CalendarMonth, look: CalendarLook, area: Rect, style: TextStyle, small = false): Layer[] {
  const rtl = readsRtl(look.language)
  const side = Math.min(area.width, area.height)
  const titleSize = side * (small ? 0.1 : 0.075)
  const bold = { ...style, weight: nearestWeight(style.font, 700), lineHeight: 1.2 }
  const middle = area.x + area.width / 2
  const layers: Layer[] = [heading(monthTitle(month, look.language), { ...bold, size: titleSize }, middle, area.y, area.width, rtl)]
  let used = titleSize * 1.2
  if (look.bothDates && !small) {
    const size = titleSize * 0.42
    layers.push(heading(otherMonths(month, look.language), { ...style, size, lineHeight: 1.2, weight: nearestWeight(style.font, 400) }, middle, area.y + used, area.width, rtl))
    used += size * 1.2
  }
  used += titleSize * (small ? 0.2 : 0.35)
  layers.push(tableOf(month, look, { x: area.x, y: area.y + used, width: area.width, height: area.height - used }, style, small))
  return layers
}

export function calendarArea(page: { width: number; height: number }): Rect {
  const margin = Math.min(page.width, page.height) * MARGIN
  return { x: margin, y: margin, width: page.width - 2 * margin, height: page.height - 2 * margin }
}

// All the months of a year on one page, each with its own place. The first is where reading starts.
export function yearLayers(months: CalendarMonth[], look: CalendarLook, page: { width: number; height: number }, style: TextStyle): Layer[][] {
  const area = calendarArea(page)
  const columns = area.width > area.height * 1.15 ? (months.length > 12 ? 5 : 4) : 3
  const rows = Math.ceil(months.length / columns)
  const gap = Math.min(page.width, page.height) * MARGIN * 0.8
  const width = (area.width - gap * (columns - 1)) / columns
  const height = (area.height - gap * (rows - 1)) / rows
  const rtl = readsRtl(look.language)
  return months.map((month, i) => {
    const column = i % columns
    const x = area.x + (rtl ? columns - 1 - column : column) * (width + gap)
    return monthLayers(month, look, { x, y: area.y + Math.floor(i / columns) * (height + gap), width, height }, style, true)
  })
}
