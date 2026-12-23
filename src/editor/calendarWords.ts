import type { Language } from '../i18n/i18n.ts'
import { hebrewNumber } from '../text/layout.ts'
import { hebrewDay, hebrewYear, type CalendarMonth, type HebrewMonthName, type Holiday } from './calendar.ts'

// What calendars say, in each language. They go onto the design, so they follow the calendar's own
// language, which can be another one than the app's.

interface Words {
  // From Sunday: whole names, and short ones for narrow columns.
  days: string[]
  short: string[]
  tiny: string[]
  months: string[]
  hebrewMonths: Record<HebrewMonthName, string>
  holidays: Record<Holiday, string>
}

const HOLIDAYS_HE: Record<Holiday, string> = {
  'rosh-chodesh': 'ראש חודש', 'erev-rosh-hashanah': 'ערב ראש השנה', 'rosh-hashanah': 'ראש השנה', gedaliah: 'צום גדליה', 'erev-yom-kippur': 'ערב יום כיפור', 'yom-kippur': 'יום כיפור',
  'erev-sukkos': 'ערב סוכות', sukkos: 'סוכות', 'chol-hamoed': 'חול המועד', 'hoshana-rabbah': 'הושענא רבה', 'shemini-atzeres': 'שמיני עצרת', 'simchas-torah': 'שמחת תורה',
  chanukah: 'חנוכה', 'asarah-bteves': 'עשרה בטבת', 'tu-bshvat': 'ט״ו בשבט', 'taanis-esther': 'תענית אסתר', purim: 'פורים', 'shushan-purim': 'שושן פורים',
  'erev-pesach': 'ערב פסח', pesach: 'פסח', 'pesach-sheni': 'פסח שני', 'lag-baomer': 'ל״ג בעומר', 'erev-shavuos': 'ערב שבועות', shavuos: 'שבועות', 'shivah-asar': 'שבעה עשר בתמוז', 'tishah-bav': 'תשעה באב',
}

const HEBREW_MONTHS_HE: Record<HebrewMonthName, string> = {
  tishrei: 'תשרי', cheshvan: 'חשון', kislev: 'כסלו', teves: 'טבת', shvat: 'שבט', adar: 'אדר', adar1: 'אדר א׳', adar2: 'אדר ב׳',
  nisan: 'ניסן', iyar: 'אייר', sivan: 'סיון', tammuz: 'תמוז', av: 'אב', elul: 'אלול',
}

const WORDS: Record<Language, Words> = {
  en: {
    days: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    short: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    tiny: ['S', 'M', 'T', 'W', 'T', 'F', 'S'],
    months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    hebrewMonths: {
      tishrei: 'Tishrei', cheshvan: 'Cheshvan', kislev: 'Kislev', teves: 'Teves', shvat: 'Shevat', adar: 'Adar', adar1: 'Adar I', adar2: 'Adar II',
      nisan: 'Nissan', iyar: 'Iyar', sivan: 'Sivan', tammuz: 'Tammuz', av: 'Av', elul: 'Elul',
    },
    holidays: {
      'rosh-chodesh': 'Rosh Chodesh', 'erev-rosh-hashanah': 'Erev Rosh Hashanah', 'rosh-hashanah': 'Rosh Hashanah', gedaliah: 'Fast of Gedaliah', 'erev-yom-kippur': 'Erev Yom Kippur', 'yom-kippur': 'Yom Kippur',
      'erev-sukkos': 'Erev Sukkos', sukkos: 'Sukkos', 'chol-hamoed': 'Chol Hamoed', 'hoshana-rabbah': 'Hoshana Rabbah', 'shemini-atzeres': 'Shemini Atzeres', 'simchas-torah': 'Simchas Torah',
      chanukah: 'Chanukah', 'asarah-bteves': 'Asarah B’Teves', 'tu-bshvat': 'Tu B’Shevat', 'taanis-esther': 'Taanis Esther', purim: 'Purim', 'shushan-purim': 'Shushan Purim',
      'erev-pesach': 'Erev Pesach', pesach: 'Pesach', 'pesach-sheni': 'Pesach Sheni', 'lag-baomer': 'Lag BaOmer', 'erev-shavuos': 'Erev Shavuos', shavuos: 'Shavuos', 'shivah-asar': '17th of Tammuz', 'tishah-bav': 'Tishah B’Av',
    },
  },
  he: {
    days: ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'],
    short: ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'שבת'],
    tiny: ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש'],
    months: ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'],
    hebrewMonths: HEBREW_MONTHS_HE,
    holidays: HOLIDAYS_HE,
  },
  yi: {
    days: ['זונטאג', 'מאנטאג', 'דינסטאג', 'מיטוואך', 'דאנערשטאג', 'פרייטאג', 'שבת'],
    short: ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'שבת'],
    tiny: ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש'],
    months: ['יאנואר', 'פעברואר', 'מערץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אויגוסט', 'סעפטעמבער', 'אקטאבער', 'נאוועמבער', 'דעצעמבער'],
    hebrewMonths: HEBREW_MONTHS_HE,
    holidays: { ...HOLIDAYS_HE, 'erev-yom-kippur': 'ערב יום כיפור', 'tu-bshvat': 'חמשה עשר בשבט' },
  },
  es: {
    days: ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'],
    short: ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'],
    tiny: ['D', 'L', 'M', 'X', 'J', 'V', 'S'],
    months: ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'],
    hebrewMonths: {
      tishrei: 'Tishrei', cheshvan: 'Jeshván', kislev: 'Kislev', teves: 'Tevet', shvat: 'Shevat', adar: 'Adar', adar1: 'Adar I', adar2: 'Adar II',
      nisan: 'Nisán', iyar: 'Iyar', sivan: 'Siván', tammuz: 'Tamuz', av: 'Av', elul: 'Elul',
    },
    holidays: {
      'rosh-chodesh': 'Rosh Jódesh', 'erev-rosh-hashanah': 'Víspera de Rosh Hashaná', 'rosh-hashanah': 'Rosh Hashaná', gedaliah: 'Ayuno de Guedaliá', 'erev-yom-kippur': 'Víspera de Yom Kipur', 'yom-kippur': 'Yom Kipur',
      'erev-sukkos': 'Víspera de Sucot', sukkos: 'Sucot', 'chol-hamoed': 'Jol Hamoed', 'hoshana-rabbah': 'Hoshaná Rabá', 'shemini-atzeres': 'Sheminí Atzéret', 'simchas-torah': 'Simjat Torá',
      chanukah: 'Janucá', 'asarah-bteves': '10 de Tevet', 'tu-bshvat': 'Tu Bishvat', 'taanis-esther': 'Ayuno de Ester', purim: 'Purim', 'shushan-purim': 'Shushán Purim',
      'erev-pesach': 'Víspera de Pésaj', pesach: 'Pésaj', 'pesach-sheni': 'Pésaj Shení', 'lag-baomer': 'Lag Baómer', 'erev-shavuos': 'Víspera de Shavuot', shavuos: 'Shavuot', 'shivah-asar': '17 de Tamuz', 'tishah-bav': 'Tishá Beav',
    },
  },
  fr: {
    days: ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'],
    short: ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'],
    tiny: ['D', 'L', 'M', 'M', 'J', 'V', 'S'],
    months: ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'],
    hebrewMonths: {
      tishrei: 'Tichri', cheshvan: 'Hechvan', kislev: 'Kislev', teves: 'Tevet', shvat: 'Chevat', adar: 'Adar', adar1: 'Adar I', adar2: 'Adar II',
      nisan: 'Nissan', iyar: 'Iyar', sivan: 'Sivan', tammuz: 'Tamouz', av: 'Av', elul: 'Eloul',
    },
    holidays: {
      'rosh-chodesh': 'Roch Hodech', 'erev-rosh-hashanah': 'Veille de Roch Hachana', 'rosh-hashanah': 'Roch Hachana', gedaliah: 'Jeûne de Guedalia', 'erev-yom-kippur': 'Veille de Yom Kippour', 'yom-kippur': 'Yom Kippour',
      'erev-sukkos': 'Veille de Souccot', sukkos: 'Souccot', 'chol-hamoed': 'Hol Hamoed', 'hoshana-rabbah': 'Hochaana Raba', 'shemini-atzeres': 'Chemini Atseret', 'simchas-torah': 'Simhat Torah',
      chanukah: 'Hanouka', 'asarah-bteves': '10 Tevet', 'tu-bshvat': 'Tou Bichvat', 'taanis-esther': 'Jeûne d’Esther', purim: 'Pourim', 'shushan-purim': 'Chouchan Pourim',
      'erev-pesach': 'Veille de Pessah', pesach: 'Pessah', 'pesach-sheni': 'Pessah Cheni', 'lag-baomer': 'Lag Baomer', 'erev-shavuos': 'Veille de Chavouot', shavuos: 'Chavouot', 'shivah-asar': '17 Tamouz', 'tishah-bav': 'Ticha Beav',
    },
  },
}

export function calendarWords(language: Language): Words {
  return WORDS[language]
}

export function readsRtl(language: Language): boolean {
  return language === 'he' || language === 'yi'
}

// A number in Hebrew letters with its marks: כ״ה, ה׳, תשפ״ז.
export function hebrewLetters(n: number): string {
  const letters = hebrewNumber(n % 1000)
  return letters.length > 1 ? `${letters.slice(0, -1)}״${letters.slice(-1)}` : `${letters}׳`
}

function hebrewYearSaid(year: number, language: Language): string {
  return readsRtl(language) ? hebrewLetters(year) : String(year)
}

// The names of everyday months and Hebrew ones, for choosing the first one.
export function monthNames(kind: CalendarMonth['kind'], year: number, language: Language): string[] {
  const words = WORDS[language]
  return kind === 'civil' ? words.months : hebrewYear(year).map((m) => words.hebrewMonths[m.month])
}

export function monthTitle(month: CalendarMonth, language: Language): string {
  const name = monthNames(month.kind, month.year, language)[month.index]
  return `${name} ${month.kind === 'civil' ? month.year : hebrewYearSaid(month.year, language)}`
}

// The months of the other calendar a month runs through: "Kislev – Teves 5787".
export function otherMonths(month: CalendarMonth, language: Language): string {
  const words = WORDS[language]
  const ends = [month.start, month.start + month.length - 1].map((day): [string, string] => {
    if (month.kind === 'civil') {
      const d = hebrewDay(day)
      return [words.hebrewMonths[d.month], hebrewYearSaid(d.year, language)]
    }
    const date = new Date(day * 86_400_000)
    return [words.months[date.getUTCMonth()], String(date.getUTCFullYear())]
  })
  const [[from, fromYear], [to, toYear]] = ends
  if (from === to) return `${to} ${toYear}`
  return fromYear === toYear ? `${from} – ${to} ${toYear}` : `${from} ${fromYear} – ${to} ${toYear}`
}
