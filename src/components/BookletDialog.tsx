import { useEffect, useMemo, useState } from 'react'
import { createBlankDocument } from '../editor/document.ts'
import { goToPage, pageDocuments } from '../editor/pages.ts'
import { DEFAULT_PPI } from '../editor/units.ts'
import type { EditorDocument, TextStyle } from '../editor/types.ts'
import { useFontsVersion } from '../hooks/useFontsVersion.ts'
import { isRtl, live, msg, t } from '../i18n/i18n.ts'
import { makePages, PAGE_IDEAS, placePage, planOf, readingSize, type PageChoice, type PageIdea, type PageNames, type PageWords } from '../text/pageIdeas.ts'
import { ChoiceGroup, Dialog, Field } from './Dialog.tsx'
import { DesignPreview } from './LayoutsDialog.tsx'
import { PageArrows } from './PageArrows.tsx'
import { Tooltip } from './Tooltip.tsx'
import { inputClass } from './ui.tsx'

type SizeId = 'half-letter' | 'a5' | 'letter' | 'a4'

const SIZES: { id: SizeId; name: string; width: number; height: number }[] = live([
  { id: 'half-letter', name: msg('Booklet: Letter paper folded in half'), width: 1650, height: 2550 },
  { id: 'a5', name: msg('Booklet: A4 paper folded in half'), width: 1748, height: 2480 },
  { id: 'letter', name: msg('Full Letter page'), width: 2550, height: 3300 },
  { id: 'a4', name: msg('Full A4 page'), width: 2480, height: 3508 },
])

const COLUMN_COUNTS = ['1', '2', '3', '4'] as const
const PAGE_COUNTS = ['1', '2', '4', '8', '12', '16'] as const

// Sample words in the way of reading that was chosen, also when the app is in another language.
function sampleWords(rtl: boolean): PageWords {
  if (rtl === isRtl()) return { title: t('Title'), long: t('Your long text goes here, and runs on by itself from box to box and from page to page.'), short: t('Other words go here.'), header: t('Name of the booklet') }
  return rtl
    ? { title: 'כותרת', long: 'הטקסט הארוך שלך נכנס כאן, וממשיך לבד מתיבה לתיבה ומעמוד לעמוד.', short: 'מילים אחרות נכנסות כאן.', header: 'שם החוברת' }
    : { title: 'Title', long: 'Your long text goes here, and runs on by itself from box to box and from page to page.', short: 'Other words go here.', header: 'Name of the booklet' }
}

const pageNames = (): PageNames => ({
  title: t('Main title'),
  long: t('Long text'),
  side: t('Words on the side'),
  foot: t('Words at the bottom'),
  box: t('Box'),
  frame: t('Frame'),
  photo: t('Room for a photo'),
  header: t('Name at the top'),
  number: t('Page number'),
})

// Two pages of an idea, drawn from plain lines and boxes.
function IdeaDrawing({ idea, columns, rtl }: { idea: PageIdea; columns: number; rtl: boolean }) {
  const size = { width: 60, height: 84, margin: 7, gap: 3.5 }
  const drawn = (index: number, x: number) => {
    const page = placePage(planOf(idea, index), size, columns, index, { double: true, rtl })
    const lines = (f: { x: number; y: number; width: number; height: number }, key: string) =>
      Array.from({ length: Math.max(1, Math.floor(f.height / 4.5)) }, (_, i) => <line key={`${key}${i}`} x1={f.x} x2={f.x + f.width} y1={f.y + 2 + i * 4.5} y2={f.y + 2 + i * 4.5} strokeWidth={1.2} className="stroke-ink-3/60" />)
    const title = page.title
    return (
      <g key={index} transform={`translate(${x} 1)`}>
        <rect width={size.width} height={size.height} rx={2} className="fill-surface stroke-ink-3/50" strokeWidth={1} />
        {title && <rect x={title.x + title.width * 0.12} width={title.width * 0.76} y={title.y + title.height / 2 - 3} height={6} rx={1.5} className="fill-accent" />}
        {page.photo && <rect x={page.photo.x} y={page.photo.y} width={page.photo.width} height={page.photo.height} rx={1.5} className="fill-ink-3/30" />}
        {page.columns.map((f, i) => lines(f, `c${i}`))}
        {page.side && lines(page.side, 's')}
        {[...(page.boxes ?? []), ...(page.foot ? [page.foot] : [])].map((f, i) => (
          <rect key={i} x={f.x} y={f.y} width={f.width} height={f.height} rx={1.5} fill="none" strokeWidth={1.2} className="stroke-ink-3" />
        ))}
      </g>
    )
  }
  const pages = idea.second ? [1, 2] : [0, 1]
  return (
    <svg viewBox="0 0 126 86" className="h-auto w-full" aria-hidden>
      {(rtl ? [...pages].reverse() : pages).map((index, i) => drawn(index, 1 + i * 63))}
    </svg>
  )
}

export type BookletInto = 'new' | 'this'

export interface BookletPlan {
  into: BookletInto
  // The size of a new design.
  width: number
  height: number
  choice: PageChoice
  style: TextStyle
  words: PageWords
  names: PageNames
}

interface BookletDialogProps {
  // The open design, when there is one, and whether its open page is still empty.
  doc: EditorDocument | null
  free: boolean
  textStyle: TextStyle
  onMake: (plan: BookletPlan) => void
  onClose: () => void
}

export function BookletDialog({ doc, free, textStyle, onMake, onClose }: BookletDialogProps) {
  const [into, setInto] = useState<BookletInto>(doc && free ? 'this' : 'new')
  const [ideaId, setIdeaId] = useState(PAGE_IDEAS[1].id)
  const idea = PAGE_IDEAS.find((i) => i.id === ideaId)!
  const [columns, setColumns] = useState(idea.columns)
  const [pages, setPages] = useState<(typeof PAGE_COUNTS)[number]>('4')
  const [double, setDouble] = useState(true)
  const [rtl, setRtl] = useState(isRtl())
  const [numbers, setNumbers] = useState(true)
  const [header, setHeader] = useState(false)
  const [sizeId, setSizeId] = useState<SizeId>('half-letter')
  const [shownPage, setShownPage] = useState(0)
  const fonts = useFontsVersion()

  const count = Number(pages)
  const plan = useMemo((): BookletPlan => {
    const size = into === 'this' && doc ? doc : SIZES.find((s) => s.id === sizeId)!
    return {
      into,
      width: size.width,
      height: size.height,
      choice: { idea: ideaId, columns, pages: count, double, rtl, numbers, header },
      style: { ...textStyle, weight: 400, align: 'auto', direction: 'auto', lineHeight: 1.35, size: readingSize(into === 'this' && doc ? doc : { ...size, ppi: DEFAULT_PPI }) },
      words: sampleWords(rtl),
      names: pageNames(),
    }
  }, [into, doc, sizeId, ideaId, columns, count, double, rtl, numbers, header, textStyle])

  // Shown a moment after the last change, so many pages don't slow down the choosing.
  const make = () => {
    const small = { ...plan, choice: { ...plan.choice, pages: Math.min(count, 8) } }
    const blank = createBlankDocument('', plan.width, plan.height, 'white', DEFAULT_PPI)
    return goToPage(makePages(blank, small.choice, { ...small, free: true }), 0)
  }
  const [made, setMade] = useState(make)
  useEffect(() => {
    const timer = window.setTimeout(() => setMade(make()), 120)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, fonts])

  const all = useMemo(() => pageDocuments(made), [made])
  // Side by side: the first page alone, then 2 with 3, 4 with 5.
  const views = double ? [[0], ...Array.from({ length: Math.floor(all.length / 2) }, (_, i) => [1 + i * 2, 2 + i * 2].filter((n) => n < all.length))] : all.map((_, i) => [i])
  const shown = Math.min(shownPage, views.length - 1)
  const view = rtl ? [...views[shown]].reverse() : views[shown]

  return (
    <Dialog
      wide
      title={t('Booklet or sheet')}
      subtitle={t('Pick an idea to start from. Everything in it can be moved and changed afterwards, and it can be filled in again every week.')}
      submitLabel={t('Use this layout')}
      onSubmit={() => onMake(plan)}
      onClose={onClose}
    >
      <div className="flex flex-col gap-6 md:flex-row">
        <div className="min-w-0 flex-1 space-y-4">
          <div role="radiogroup" aria-label={t('Layout ideas')} className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {PAGE_IDEAS.map((one) => (
              <Tooltip key={one.id} title={one.name} description={one.description} className="flex">
                <button
                  type="button"
                  role="radio"
                  aria-checked={one.id === ideaId}
                  onClick={() => {
                    setIdeaId(one.id)
                    setColumns(one.columns)
                    // The first pages that show what the idea is about.
                    setShownPage(one.second && count > 1 ? 1 : 0)
                  }}
                  className={`flex w-full flex-col items-center gap-1.5 rounded-xl border p-2 text-[12px] font-medium transition-colors ${one.id === ideaId ? 'border-accent bg-accent-soft text-accent' : 'border-line text-ink-2 hover:border-accent/35 hover:text-ink'}`}
                >
                  <IdeaDrawing idea={one} columns={one.id === ideaId ? columns : one.columns} rtl={rtl} />
                  {one.name}
                </button>
              </Tooltip>
            ))}
          </div>
          {doc && (
            <Field label={t('Where to put it')} help={t('Make a separate design, or add these pages to the one you have open.')}>
              <ChoiceGroup<BookletInto>
                name={t('Where to put it')}
                value={into}
                onChange={setInto}
                options={[
                  { value: 'new', label: t('A new design'), description: t('Starts a new design. The one you have open is kept in Your designs.') },
                  { value: 'this', label: t('This design'), description: free ? t('Starts on the page you have open, in its size.') : t('Adds the pages after the one you have open, in the same size.') },
                ]}
              />
            </Field>
          )}
          {into === 'new' && (
            <Field label={t('Paper')} htmlFor="booklet-size" help={t('A folded booklet prints two pages on each side of the paper. Print both sides, fold it in the middle, and it’s a little book.')}>
              <select id="booklet-size" className={inputClass} value={sizeId} onChange={(e) => setSizeId(e.target.value as SizeId)}>
                {SIZES.map((size) => (
                  <option key={size.id} value={size.id}>
                    {size.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label={t('Number of pages')} help={t('You can add or take out pages later too. A folded booklet comes out best with 4, 8, 12 or 16 pages.')}>
            <ChoiceGroup<(typeof PAGE_COUNTS)[number]>
              name={t('Number of pages')}
              value={pages}
              onChange={setPages}
              options={PAGE_COUNTS.map((n) => ({ value: n, label: n, description: n === '1' ? t('Just one page.') : t('{count} pages.', { count: n }) }))}
            />
          </Field>
          {!idea.first.boxes && (
            <Field label={t('Columns')} help={t('Splits the space inside the margins into equal columns, like a newspaper or a menu.')}>
              <ChoiceGroup<(typeof COLUMN_COUNTS)[number]>
                name={t('Columns')}
                value={String(columns) as (typeof COLUMN_COUNTS)[number]}
                onChange={(value) => setColumns(Number(value))}
                options={COLUMN_COUNTS.map((n) => ({ value: n, label: n, description: n === '1' ? t('One wide column: no column lines.') : t('{count} columns side by side, for text and pictures that line up.', { count: n }) }))}
              />
            </Field>
          )}
        </div>
        <div className="shrink-0 md:w-[320px]">
          <div className="space-y-4 md:sticky md:top-4">
            <div className="flex flex-col items-center gap-2">
              <div dir="ltr" className="flex justify-center gap-px">
                {view.map((page) => (
                  <DesignPreview key={page} doc={all[page]} maxWidth={view.length > 1 ? 158 : 230} maxHeight={300} label={t('How page {number} will look', { number: page + 1 })} />
                ))}
              </div>
              {views.length > 1 && (
                <PageArrows shown={shown} count={views.length} onShow={setShownPage}>
                  {views[shown].length > 1 ? t('Pages {first} and {last}', { first: views[shown][0] + 1, last: views[shown][1] + 1 }) : t('Page {number}', { number: views[shown][0] + 1 })}
                </PageArrows>
              )}
            </div>
            <Field label={t('How you see the pages')} help={t('Only how they look on the screen while you design. You choose how to print when you download.')}>
              <ChoiceGroup<'double' | 'one'>
                name={t('How you see the pages')}
                value={double ? 'double' : 'one'}
                onChange={(value) => {
                  setDouble(value === 'double')
                  setShownPage(0)
                }}
                options={[
                  { value: 'double', label: t('Double pages'), description: t('Two pages side by side, like an open booklet, so you design both together. For paper printed on both sides.') },
                  { value: 'one', label: t('One by one'), description: t('Every page on its own, for a sheet or separate papers.') },
                ]}
              />
            </Field>
            <Field label={t('Which way it reads')} help={t('Decides which way the pages turn and which column comes first.')}>
              <ChoiceGroup<'ltr' | 'rtl'>
                name={t('Which way it reads')}
                value={rtl ? 'rtl' : 'ltr'}
                onChange={(value) => setRtl(value === 'rtl')}
                options={[
                  { value: 'ltr', label: t('From the left'), description: t('For English. The pages turn like in an English book, and the first column is on the left.') },
                  { value: 'rtl', label: t('From the right'), description: t('For Hebrew and Yiddish. The pages turn like in a Hebrew book, and the first column is on the right.') },
                ]}
              />
            </Field>
            <div className="space-y-2">
              {[
                { on: numbers, set: setNumbers, label: t('Page numbers') },
                { on: header, set: setHeader, label: t('Its name at the top of every page') },
              ].map(({ on, set, label }) => (
                <label key={label} className="flex cursor-pointer items-center gap-2.5 text-[13px] font-medium text-ink">
                  <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="h-4 w-4 shrink-0" />
                  {label}
                </label>
              ))}
            </div>
          </div>
        </div>
      </div>
    </Dialog>
  )
}
