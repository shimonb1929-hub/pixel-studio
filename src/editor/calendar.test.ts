import { describe, expect, it } from 'vitest'
import { calendarMonth, dayNumber, hebrewDay, hebrewYear, holidaysOn, isLeapYear, weekday, weeksOf, yearFrom, type Holiday } from './calendar.ts'

const NAMES: Record<string, string> = {
  Tishri: 'tishrei', Heshvan: 'cheshvan', Kislev: 'kislev', Tevet: 'teves', Shevat: 'shvat', 'Adar I': 'adar1', Adar: 'adar', 'Adar II': 'adar2',
  Nisan: 'nisan', Iyar: 'iyar', Sivan: 'sivan', Tamuz: 'tammuz', Av: 'av', Elul: 'elul',
}

// Every day of a year with a holiday, as month/day.
function days(year: number, holiday: Holiday, place: 'away' | 'israel' = 'away'): string[] {
  const found: string[] = []
  for (let day = dayNumber(year, 0, 1); day < dayNumber(year + 1, 0, 1); day++) {
    if (holidaysOn(day, place).includes(holiday)) {
      const date = new Date(day * 86_400_000)
      found.push(`${date.getUTCMonth() + 1}/${date.getUTCDate()}`)
    }
  }
  return found
}

describe('Hebrew dates', () => {
  it('agrees with the browser’s own Hebrew calendar on every day for two hundred years', () => {
    const format = new Intl.DateTimeFormat('en-u-ca-hebrew', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    for (let day = dayNumber(1900, 0, 1); day < dayNumber(2100, 0, 1); day += 1) {
      const parts = Object.fromEntries(format.formatToParts(new Date(day * 86_400_000)).map((p) => [p.type, p.value]))
      const { year, month, day: d } = hebrewDay(day)
      if (String(d) !== parts.day || String(year) !== parts.year || month !== NAMES[parts.month]) throw new Error(`${new Date(day * 86_400_000).toISOString()}: ${d} ${month} ${year}, not ${JSON.stringify(parts)}`)
    }
  })

  it('knows leap years', () => {
    expect([5784, 5785, 5786, 5787, 5790].map(isLeapYear)).toEqual([true, false, false, true, true])
    expect(hebrewYear(5787)).toHaveLength(13)
  })
})

describe('the days of the Jewish year', () => {
  it('falls where the calendar for 2026 and 2027 has them', () => {
    expect(days(2026, 'rosh-hashanah')).toEqual(['9/12', '9/13'])
    expect(days(2026, 'yom-kippur')).toEqual(['9/21'])
    expect(days(2026, 'sukkos')).toEqual(['9/26', '9/27'])
    expect(days(2026, 'chol-hamoed')).toEqual(['4/4', '4/5', '4/6', '4/7', '9/28', '9/29', '9/30', '10/1'])
    expect(days(2026, 'hoshana-rabbah')).toEqual(['10/2'])
    expect(days(2026, 'simchas-torah')).toEqual(['10/4'])
    expect(days(2026, 'pesach')).toEqual(['4/2', '4/3', '4/8', '4/9'])
    expect(days(2026, 'shavuos')).toEqual(['5/22', '5/23'])
    expect(days(2026, 'purim')).toEqual(['3/3'])
    // In a leap year Purim is in the second Adar.
    expect(days(2027, 'purim')).toEqual(['3/23'])
    expect(days(2026, 'chanukah')).toEqual(['12/5', '12/6', '12/7', '12/8', '12/9', '12/10', '12/11', '12/12'])
  })

  it('has one day of most holidays in Israel', () => {
    expect(days(2026, 'pesach', 'israel')).toEqual(['4/2', '4/8'])
    expect(days(2026, 'shavuos', 'israel')).toEqual(['5/22'])
    expect(days(2026, 'simchas-torah', 'israel')).toEqual(['10/3'])
    expect(days(2026, 'rosh-hashanah', 'israel')).toEqual(['9/12', '9/13'])
  })

  it('moves fasts off Shabbos', () => {
    // The 9th of Av 5782 was Shabbos, August 6, 2022; the fast was on Sunday.
    expect(days(2022, 'tishah-bav')).toEqual(['8/7'])
    expect(days(2022, 'shivah-asar')).toEqual(['7/17'])
    // The 13th of Adar II 5784 was Shabbos, March 23, 2024; the fast was on Thursday.
    expect(days(2024, 'taanis-esther')).toEqual(['3/21'])
    for (let year = 1950; year < 2100; year++) {
      expect(days(year, 'tishah-bav')).toHaveLength(1)
      expect(days(year, 'taanis-esther')).toHaveLength(1)
      expect(days(year, 'gedaliah')).toHaveLength(1)
    }
  }, 60_000)

  it('has eight days of Chanukah whatever the length of Kislev', () => {
    for (let year = 5700; year < 5850; year++) {
      const start = hebrewYear(year).find((m) => m.month === 'kislev')!.start + 24
      const lit = Array.from({ length: 14 }, (_, i) => start - 3 + i).filter((day) => holidaysOn(day, 'away').includes('chanukah'))
      expect(lit).toEqual(Array.from({ length: 8 }, (_, i) => start + i))
    }
  })
})

describe('months for a calendar', () => {
  it('lays a month out in weeks', () => {
    // February 2026 starts on Sunday and has exactly four weeks.
    expect(weeksOf(calendarMonth('civil', 2026, 1))).toHaveLength(4)
    const august = weeksOf(calendarMonth('civil', 2026, 7))
    expect(august).toHaveLength(6)
    expect(august[0].slice(0, 6)).toEqual([null, null, null, null, null, null])
    expect(weekday(august[0][6]!)).toBe(6)
    // Starting on Monday, a Saturday is the sixth day.
    expect(weeksOf(calendarMonth('civil', 2026, 7), 1)[0][5]).toBe(dayNumber(2026, 7, 1))
  })

  it('makes a whole year from any month, thirteen in a Hebrew leap year', () => {
    expect(yearFrom(calendarMonth('civil', 2026, 11)).map((m) => `${m.year}-${m.index}`)).toEqual(['2026-11', ...Array.from({ length: 11 }, (_, i) => `2027-${i}`)])
    expect(yearFrom(calendarMonth('hebrew', 5786, 0))).toHaveLength(12)
    expect(yearFrom(calendarMonth('hebrew', 5787, 0))).toHaveLength(13)
    expect(yearFrom(calendarMonth('hebrew', 5787, 5)).length).toBe(13)
    expect(yearFrom(calendarMonth('hebrew', 5787, 6)).length).toBe(12)
  })
})
