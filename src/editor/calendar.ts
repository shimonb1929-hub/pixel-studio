// Months for calendars: the everyday months, and the Hebrew ones, with the days of the Jewish year.
// Days are counted as whole days since January 1, 1970, so no time zone ever moves a date.

export type HebrewMonthName = 'tishrei' | 'cheshvan' | 'kislev' | 'teves' | 'shvat' | 'adar' | 'adar1' | 'adar2' | 'nisan' | 'iyar' | 'sivan' | 'tammuz' | 'av' | 'elul'

export interface HebrewMonth {
  year: number
  month: HebrewMonthName
  // Its first day, and how many days it has.
  start: number
  length: number
}

export interface HebrewDay {
  year: number
  month: HebrewMonthName
  day: number
}

// Elsewhere each holiday has its second day; in Israel most have one.
export type HolidayPlace = 'away' | 'israel'

export type Holiday =
  | 'rosh-chodesh' | 'erev-rosh-hashanah' | 'rosh-hashanah' | 'gedaliah' | 'erev-yom-kippur' | 'yom-kippur' | 'erev-sukkos' | 'sukkos' | 'chol-hamoed'
  | 'hoshana-rabbah' | 'shemini-atzeres' | 'simchas-torah' | 'chanukah' | 'asarah-bteves' | 'tu-bshvat' | 'taanis-esther' | 'purim' | 'shushan-purim'
  | 'erev-pesach' | 'pesach' | 'pesach-sheni' | 'lag-baomer' | 'erev-shavuos' | 'shavuos' | 'shivah-asar' | 'tishah-bav'

const DAY = 86_400_000
// The day before the count of Hebrew years starts, seen from 1970.
const EPOCH = -1373427 - 719163

export function dayNumber(year: number, month: number, day: number): number {
  const date = new Date(0)
  // setUTCFullYear reads years before 100 as they are.
  date.setUTCFullYear(year, month, day)
  return Math.round(date.getTime() / DAY)
}

export function civilDay(day: number): { year: number; month: number; day: number } {
  const date = new Date(day * DAY)
  return { year: date.getUTCFullYear(), month: date.getUTCMonth(), day: date.getUTCDate() }
}

// 0 is Sunday, 6 is Shabbos.
export function weekday(day: number): number {
  return (((day + 4) % 7) + 7) % 7
}

export function isLeapYear(year: number): boolean {
  return (7 * year + 1) % 19 < 7
}

// When the molad of Tishrei falls, in days, with the first of the postponements.
function molad(year: number): number {
  const months = Math.floor((235 * year - 234) / 19)
  const parts = 12084 + 13753 * months
  const day = 29 * months + Math.floor(parts / 25920)
  return (3 * (day + 1)) % 7 < 3 ? day + 1 : day
}

// The first day of a Hebrew year.
function newYear(year: number): number {
  const [before, now, after] = [molad(year - 1), molad(year), molad(year + 1)]
  return EPOCH + now + (after - now === 356 ? 2 : now - before === 382 ? 1 : 0)
}

const years = new Map<number, HebrewMonth[]>()

// The months of a Hebrew year, from Tishrei to Elul: twelve, or thirteen in a leap year.
export function hebrewYear(year: number): HebrewMonth[] {
  const kept = years.get(year)
  if (kept) return kept
  let start = newYear(year)
  const days = newYear(year + 1) - start
  const long = days % 10 === 5
  const short = days % 10 === 3
  const lengths: [HebrewMonthName, number][] = [
    ['tishrei', 30], ['cheshvan', long ? 30 : 29], ['kislev', short ? 29 : 30], ['teves', 29], ['shvat', 30],
    ...((isLeapYear(year) ? [['adar1', 30], ['adar2', 29]] : [['adar', 29]]) as [HebrewMonthName, number][]),
    ['nisan', 30], ['iyar', 29], ['sivan', 30], ['tammuz', 29], ['av', 30], ['elul', 29],
  ]
  const months = lengths.map(([month, length]) => {
    const made = { year, month, start, length }
    start += length
    return made
  })
  years.set(year, months)
  return months
}

export function hebrewDay(day: number): HebrewDay {
  // Close, then stepped to the right year.
  let year = Math.floor((day - EPOCH) / 365.25)
  while (newYear(year + 1) <= day) year++
  while (newYear(year) > day) year--
  const month = hebrewYear(year).find((m) => day < m.start + m.length)!
  return { year, month: month.month, day: day - month.start + 1 }
}

// The special days of the Jewish year that fall on a day.
export function holidaysOn(day: number, place: HolidayPlace): Holiday[] {
  const { month, day: d } = hebrewDay(day)
  const shabbos = weekday(day) === 6
  const sunday = weekday(day) === 0
  const israel = place === 'israel'
  const found: Holiday[] = []
  const add = (when: boolean, holiday: Holiday) => {
    if (when) found.push(holiday)
  }
  switch (month) {
    case 'tishrei':
      add(d <= 2, 'rosh-hashanah')
      // A fast that falls on Shabbos moves to Sunday.
      add((d === 3 && !shabbos) || (d === 4 && sunday), 'gedaliah')
      add(d === 9, 'erev-yom-kippur')
      add(d === 10, 'yom-kippur')
      add(d === 14, 'erev-sukkos')
      add(d === 15 || (d === 16 && !israel), 'sukkos')
      add(d >= (israel ? 16 : 17) && d <= 20, 'chol-hamoed')
      add(d === 21, 'hoshana-rabbah')
      add(d === 22, 'shemini-atzeres')
      add(d === (israel ? 22 : 23), 'simchas-torah')
      break
    case 'kislev':
      add(d >= 25, 'chanukah')
      break
    case 'teves': {
      // Eight days, however long Kislev is.
      const kislev = hebrewDay(day - d).day
      add(d <= 8 - (kislev - 24), 'chanukah')
      add(d === 10, 'asarah-bteves')
      break
    }
    case 'shvat':
      add(d === 15, 'tu-bshvat')
      break
    case 'adar':
    case 'adar2':
      // Before Purim it moves to Thursday instead.
      add((d === 13 && !shabbos) || (d === 11 && weekday(day) === 4), 'taanis-esther')
      add(d === 14, 'purim')
      add(d === 15, 'shushan-purim')
      break
    case 'nisan': {
      const last = israel ? 21 : 22
      add(d === 14, 'erev-pesach')
      add(d === 15 || (d === 16 && !israel) || d === 21 || d === last, 'pesach')
      add(d >= (israel ? 16 : 17) && d <= 20, 'chol-hamoed')
      break
    }
    case 'iyar':
      add(d === 14, 'pesach-sheni')
      add(d === 18, 'lag-baomer')
      break
    case 'sivan':
      add(d === 5, 'erev-shavuos')
      add(d === 6 || (d === 7 && !israel), 'shavuos')
      break
    case 'tammuz':
      add((d === 17 && !shabbos) || (d === 18 && sunday), 'shivah-asar')
      break
    case 'av':
      add((d === 9 && !shabbos) || (d === 10 && sunday), 'tishah-bav')
      break
    case 'elul':
      add(d === 29, 'erev-rosh-hashanah')
      break
  }
  add(d === 30 || (d === 1 && month !== 'tishrei'), 'rosh-chodesh')
  return found
}

const REST: Holiday[] = ['rosh-hashanah', 'yom-kippur', 'sukkos', 'shemini-atzeres', 'simchas-torah', 'pesach', 'shavuos']

// Days of rest get a color of their own on a calendar.
export function isYomTov(holidays: Holiday[]): boolean {
  return holidays.some((h) => REST.includes(h))
}

export type MonthKind = 'civil' | 'hebrew'

// One month of a calendar: its first day and how many it has.
export interface CalendarMonth {
  kind: MonthKind
  year: number
  // For everyday months 0 to 11; for Hebrew ones its place in the year, from Tishrei.
  index: number
  start: number
  length: number
}

export function calendarMonth(kind: MonthKind, year: number, index: number): CalendarMonth {
  if (kind === 'hebrew') {
    const months = hebrewYear(year)
    const { start, length } = months[Math.min(index, months.length - 1)]
    return { kind, year, index: Math.min(index, months.length - 1), start, length }
  }
  const start = dayNumber(year, index, 1)
  return { kind, year, index, start, length: dayNumber(year, index + 1, 1) - start }
}

// The month a day is in.
export function monthOf(kind: MonthKind, day: number): CalendarMonth {
  if (kind === 'civil') {
    const { year, month } = civilDay(day)
    return calendarMonth(kind, year, month)
  }
  const { year, month } = hebrewDay(day)
  return calendarMonth(kind, year, hebrewYear(year).findIndex((m) => m.month === month))
}

// A whole year of months from the chosen one: up to the same month a year later, so a Hebrew leap
// year gets all thirteen.
export function yearFrom(first: CalendarMonth): CalendarMonth[] {
  const name = (m: CalendarMonth) => (m.kind === 'hebrew' ? hebrewYear(m.year)[m.index].month.replace(/\d/, '') : String(m.index))
  const months = [first]
  while (months.length < 13) {
    const last = months[months.length - 1]
    const next = monthOf(first.kind, last.start + last.length)
    if (months.length >= 12 && name(next) === name(first) && name(last) !== name(next)) break
    if (first.kind === 'civil' && months.length === 12) break
    months.push(next)
  }
  return months
}

// The weeks of a month: seven days each, with null before its first day and after its last.
export function weeksOf(month: CalendarMonth, firstWeekday = 0): (number | null)[][] {
  const lead = (weekday(month.start) - firstWeekday + 7) % 7
  const weeks: (number | null)[][] = []
  for (let at = -lead; at < month.length; at += 7) {
    weeks.push(Array.from({ length: 7 }, (_, i) => (at + i >= 0 && at + i < month.length ? month.start + at + i : null)))
  }
  return weeks
}
