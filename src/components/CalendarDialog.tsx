import { useEffect, useMemo, useState } from 'react'
import { calendarMonth, dayNumber, monthOf, yearFrom, type CalendarMonth, type HolidayPlace, type MonthKind } from '../editor/calendar.ts'
import { calendarArea, loadCalendarFonts, monthLayers, yearLayers, type CalendarLook } from '../editor/calendarLayers.ts'
import { calendarWords, hebrewLetters, monthNames, readsRtl } from '../editor/calendarWords.ts'
import type { EditorDocument, TextStyle } from '../editor/types.ts'
import { useFontsVersion } from '../hooks/useFontsVersion.ts'
import { LANGUAGES, language, live, msg, t, type Language } from '../i18n/i18n.ts'
import { ChoiceGroup, Dialog, Field } from './Dialog.tsx'
import { LayersPreview } from './LayersPreview.tsx'
import { inputClass } from './ui.tsx'

// One month, a year with a page for each month, or a year on one page.
export type CalendarSpread = 'month' | 'pages' | 'year'

export interface CalendarPlan {
  spread: CalendarSpread
  months: CalendarMonth[]
  look: CalendarLook
}

interface CalendarDialogProps {
  doc: EditorDocument
  style: TextStyle
  onMake: (plan: CalendarPlan) => void
  onClose: () => void
}

const SPREADS: { value: CalendarSpread; label: string; description: string }[] = live([
  { value: 'month', label: msg('One month'), description: msg('One month, as big as the page.') },
  { value: 'pages', label: msg('A page for each month'), description: msg('A whole year from the month you choose, every month on a page of its own.') },
  { value: 'year', label: msg('A year on one page'), description: msg('All the months of a year, small, side by side on one page.') },
])

const KINDS: { value: MonthKind; label: string; description: string }[] = live([
  { value: 'civil', label: msg('Everyday months'), description: msg('January, February, March…') },
  { value: 'hebrew', label: msg('Hebrew months'), description: msg('Tishrei, Cheshvan, Kislev… with the days in Hebrew letters.') },
])

const HOLIDAYS: { value: HolidayPlace | 'none'; label: string; description: string }[] = live([
  { value: 'none', label: msg('None'), description: msg('Only the dates.') },
  { value: 'away', label: msg('Outside Israel'), description: msg('Yomim tovim, fasts and Rosh Chodesh, with the second days of Yom Tov.') },
  { value: 'israel', label: msg('In Israel'), description: msg('Yomim tovim, fasts and Rosh Chodesh, as in Israel.') },
])

function today(): number {
  const now = new Date()
  return dayNumber(now.getFullYear(), now.getMonth(), now.getDate())
}

const PREVIEW = 320

// Choose a month, and see its calendar right away. It is made of a heading and a table, so everything
// on it can be changed afterwards.
export function CalendarDialog({ doc, style: asked, onMake, onClose }: CalendarDialogProps) {
  // It doesn't change while the window is open.
  const [style] = useState(asked)
  const [spread, setSpread] = useState<CalendarSpread>('month')
  const [first, setFirst] = useState(() => monthOf('civil', today()))
  const [typedYear, setTypedYear] = useState<string | null>(null)
  const [lang, setLang] = useState<Language>(language)
  const [monday, setMonday] = useState(false)
  const [bothDates, setBothDates] = useState(() => readsRtl(language()))
  const [holidays, setHolidays] = useState<HolidayPlace | 'none'>('none')
  const fontsVersion = useFontsVersion()
  useEffect(() => void loadCalendarFonts(style), [style])

  const { kind, year, index, start } = first
  const setKind = (next: MonthKind) => {
    // The same time of year in the other calendar.
    setFirst(monthOf(next, start + (next === 'hebrew' ? 0 : 14)))
    setTypedYear(null)
  }
  const plan = useMemo((): CalendarPlan => {
    const month = calendarMonth(kind, year, index)
    return {
      spread,
      months: spread === 'month' ? [month] : yearFrom(month),
      look: { language: lang, firstWeekday: monday ? 1 : 0, bothDates: bothDates && spread !== 'year', holidays: holidays === 'none' ? null : holidays },
    }
  }, [kind, year, index, spread, lang, monday, bothDates, holidays])
  const page = useMemo(() => ({ x: 0, y: 0, width: doc.width, height: doc.height }), [doc.width, doc.height])
  const layers = useMemo(
    () => (plan.spread === 'year' ? yearLayers(plan.months, plan.look, page, style).flat() : monthLayers(plan.months[0], plan.look, calendarArea(page), style)),
    // fontsVersion: words measure differently once their font has loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [plan, page, style, fontsVersion],
  )
  const [low, high] = kind === 'civil' ? [1900, 2200] : [5660, 5960]
  const wrongYear = typedYear !== null && !(Number(typedYear) >= low && Number(typedYear) <= high)

  return (
    <Dialog title={t('Add a calendar')} submitLabel={t('Add')} submitDisabled={wrongYear} onSubmit={() => onMake(plan)} onClose={onClose}>
      <ChoiceGroup name={t('How much')} value={spread} options={SPREADS} onChange={setSpread} />
      <ChoiceGroup name={t('Which months')} value={kind} options={KINDS} onChange={setKind} />
      <div className="grid grid-cols-[1fr_7rem_1fr] gap-3">
        <Field label={spread === 'month' ? t('Month') : t('First month')} htmlFor="calendar-month" help={spread === 'month' ? t('The month to make.') : t('The month the year starts with.')}>
          <select id="calendar-month" className={inputClass} value={index} onChange={(e) => setFirst(calendarMonth(kind, year, Number(e.target.value)))}>
            {monthNames(kind, year, language()).map((name, i) => (
              <option key={name} value={i}>
                {name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('Year')} htmlFor="calendar-year" help={kind === 'civil' ? t('Like 2027.') : t('Like 5787.')} note={wrongYear ? <span className="text-danger">{t('From {from} to {to}.', { from: low, to: high })}</span> : kind === 'hebrew' ? hebrewLetters(year) : undefined}>
          <input
            id="calendar-year"
            inputMode="numeric"
            value={typedYear ?? String(year)}
            onChange={(e) => {
              const text = e.target.value.replace(/\D/g, '').slice(0, 4)
              setTypedYear(text)
              if (Number(text) >= low && Number(text) <= high) setFirst(calendarMonth(kind, Number(text), index))
            }}
            onBlur={() => !wrongYear && setTypedYear(null)}
            className={inputClass}
          />
        </Field>
        <Field label={t('Its language')} htmlFor="calendar-language" help={t('The language of the names of months and days on the calendar.')}>
          <select id="calendar-language" className={inputClass} value={lang} onChange={(e) => setLang(e.target.value as Language)}>
            {LANGUAGES.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-ink-2">
        {spread !== 'year' && (
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" checked={bothDates} onChange={(e) => setBothDates(e.target.checked)} className="h-4 w-4" />
            {kind === 'civil' ? t('Hebrew dates too') : t('Everyday dates too')}
          </label>
        )}
        <label className="flex cursor-pointer items-center gap-2">
          <input type="checkbox" checked={monday} onChange={(e) => setMonday(e.target.checked)} className="h-4 w-4" />
          {t('Weeks start on {day}', { day: calendarWords(language()).days[1] })}
        </label>
      </div>
      <Field label={t('Jewish holidays')} help={t('Writes yomim tovim, fasts and Rosh Chodesh on their days, and gives days of Yom Tov a soft color.')}>
        <ChoiceGroup name={t('Jewish holidays')} value={holidays} options={HOLIDAYS} onChange={setHolidays} />
      </Field>
      <LayersPreview doc={doc} layers={layers} area={page} width={Math.min(PREVIEW, (300 * doc.width) / doc.height)} label={t('How the calendar will look')} />
      <p className="text-xs leading-relaxed text-ink-2">
        {spread === 'pages' ? t('This is the first of {count} pages. Double-click a day afterwards to write in it.', { count: plan.months.length }) : t('Double-click a day afterwards to write in it.')}
      </p>
    </Dialog>
  )
}
