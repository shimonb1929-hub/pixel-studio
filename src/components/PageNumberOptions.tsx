import { firstNumber } from '../editor/pageNumbers.ts'
import type { NoteOf, PageNumbering } from '../editor/types.ts'
import { t } from '../i18n/i18n.ts'
import { Tooltip } from './Tooltip.tsx'

function Switch({ label, help, on, onChange }: { label: string; help: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <Tooltip title={label} description={help} className="flex">
      <label className="flex min-h-8 cursor-pointer items-center gap-2 text-[12px] text-ink">
        <input type="checkbox" checked={on} onChange={(event) => onChange(event.target.checked)} className="h-4 w-4 shrink-0" />
        {label}
      </label>
    </Tooltip>
  )
}

// How page numbers count, shown while a page number is picked. Whatever is chosen here changes the
// numbers on every page.
export function PageNumberOptions({ numbering, onChange }: { numbering: PageNumbering; onChange: (patch: Partial<PageNumbering>, mergeKey?: string) => void }) {
  const ways: { value: 'digits' | 'letters' | 'roman'; shows: string; label: string; help: string }[] = [
    { value: 'digits', shows: '1 2 3', label: t('Numbers'), help: t('Counts 1, 2, 3.') },
    { value: 'letters', shows: 'א ב ג', label: t('Hebrew letters'), help: t('Counts with letters, like the pages of a sefer.') },
    { value: 'roman', shows: 'i ii iii', label: t('Roman numbers'), help: t('Counts i, ii, iii, like the first pages of many books.') },
  ]
  const way = numbering.count ?? 'digits'
  const field = 'h-8 rounded-lg border border-line bg-surface px-2 text-[12px] text-ink outline-none focus:border-accent'
  return (
    <section aria-label={t('Page numbers')} className="mb-4 flex flex-col gap-2 border-b border-line pb-3">
      <div role="radiogroup" aria-label={t('Count with')} className="flex gap-0.5 rounded-[10px] border border-line bg-subtle p-0.5">
        {ways.map((choice) => (
          <Tooltip key={choice.value} title={choice.label} description={choice.help} className="flex flex-1">
            <button
              type="button"
              role="radio"
              aria-checked={way === choice.value}
              aria-label={choice.label}
              onClick={() => onChange({ count: choice.value === 'digits' ? undefined : choice.value })}
              className={`h-8 flex-1 rounded-lg px-1.5 text-[12px] font-medium transition-colors ${way === choice.value ? 'bg-surface text-ink shadow-sm' : 'text-ink-2 hover:text-ink'}`}
            >
              {choice.shows}
            </button>
          </Tooltip>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Tooltip title={t('Start at')} description={t('The first number shown. The pages after it count on from there.')} className="flex">
          <label className="flex items-center gap-2 text-[12px] text-ink">
            {t('Start at')}
            <input
              type="number"
              min={0}
              max={9999}
              value={firstNumber(numbering)}
              onChange={(event) => {
                const start = Math.round(Number(event.target.value))
                if (event.target.value !== '' && start >= 0 && start <= 9999) onChange({ start }, 'start')
              }}
              className={`${field} w-16 tabular-nums`}
            />
          </label>
        </Tooltip>
        <Tooltip title={t('Words before it')} description={t('Words shown before the number on every page, like the word “Page”.')} className="flex">
          <label className="flex items-center gap-2 text-[12px] text-ink">
            {t('Words before it')}
            <input type="text" dir="auto" maxLength={60} value={numbering.before ?? ''} onChange={(event) => onChange({ before: event.target.value || undefined }, 'before')} className={`${field} w-24`} />
          </label>
        </Tooltip>
      </div>
      <Switch label={t('No number on the first page')} help={t('Good when the first page is a cover.')} on={!!numbering.skipFirst} onChange={(on) => onChange({ skipFirst: on || undefined })} />
      <Switch label={t('Show how many pages there are')} help={t('Shows the last number too, like 3 / 12.')} on={!!numbering.total} onChange={(on) => onChange({ total: on || undefined })} />
    </section>
  )
}

// How the notes at the bottom of the pages count, shown while one of them is picked. Whatever is
// chosen changes all of them.
export function NoteOptions({ note, onChange }: { note: NoteOf; onChange: (patch: Partial<NoteOf>) => void }) {
  const ways = [
    { letters: false, shows: '1 2 3', label: t('Numbers'), help: t('Counts 1, 2, 3.') },
    { letters: true, shows: 'א ב ג', label: t('Hebrew letters'), help: t('Counts with letters, like the notes of a sefer.') },
  ]
  return (
    <section aria-label={t('Notes at the bottom')} className="mb-4 flex flex-col gap-2 border-b border-line pb-3">
      <div role="radiogroup" aria-label={t('Count with')} className="flex gap-0.5 rounded-[10px] border border-line bg-subtle p-0.5">
        {ways.map((choice) => (
          <Tooltip key={choice.shows} title={choice.label} description={choice.help} className="flex flex-1">
            <button
              type="button"
              role="radio"
              aria-checked={!!note.letters === choice.letters}
              aria-label={choice.label}
              onClick={() => onChange({ letters: choice.letters || undefined })}
              className={`h-8 flex-1 rounded-lg px-1.5 text-[12px] font-medium transition-colors ${!!note.letters === choice.letters ? 'bg-surface text-ink shadow-sm' : 'text-ink-2 hover:text-ink'}`}
            >
              {choice.shows}
            </button>
          </Tooltip>
        ))}
      </div>
      <Switch label={t('Line above the notes')} help={t('A thin line between the words of the page and its notes.')} on={!note.noLine} onChange={(on) => onChange({ noLine: !on || undefined })} />
    </section>
  )
}
