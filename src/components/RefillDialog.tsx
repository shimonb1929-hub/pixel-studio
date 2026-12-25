import { BookmarkPlus, Pin } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { allPages, pageDocuments, pageOfLayer } from '../editor/pages.ts'
import type { EditorDocument, TextSpan } from '../editor/types.ts'
import { useFontsVersion } from '../hooks/useFontsVersion.ts'
import { pastedWords, putWords, type PastedWords } from '../text/pastedWords.ts'
import { nextNumber, refill, refillFields, type RefillChoices, type RefillField, type RefillWords } from '../text/refill.ts'
import { editSpans } from '../text/spans.ts'
import { ChoiceGroup, Dialog, Field } from './Dialog.tsx'
import { DesignPreview } from './LayoutsDialog.tsx'
import { PageArrows } from './PageArrows.tsx'
import { Tooltip } from './Tooltip.tsx'
import { Button, inputClass } from './ui.tsx'
import { t } from '../i18n/i18n.ts'

export type RefillInto = 'new' | 'this'

interface RefillDialogProps {
  doc: EditorDocument
  // Whether a new design is most likely wanted (this one was filled in before).
  into: RefillInto
  // A name for a new design that no kept one has.
  newName: string
  onFill: (into: RefillInto, choices: RefillChoices, name: string) => void
  // Keeps the design as it is now as one of the user's own layouts.
  onKeepLayout: () => void
  onClose: () => void
}

// The page a field is on, small, with the new words in it.
function Preview({ doc, pages, shown, onShow }: { doc: EditorDocument; pages: number; shown: number; onShow: (page: number) => void }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <DesignPreview doc={doc} maxWidth={300} maxHeight={390} label={t('How page {number} will look', { number: shown + 1 })} />
      {pages > 1 && (
        <PageArrows shown={shown} count={pages} onShow={onShow}>
          {t('Page {number} of {count}', { number: shown + 1, count: pages })}
        </PageArrows>
      )}
    </div>
  )
}

function rowsFor(field: RefillField, text: string): number {
  if (field.kind === 'story') return 9
  const lines = text.split('\n').reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / 48)), 0)
  return Math.min(6, Math.max(1, lines))
}

interface WordsBoxProps {
  id: string
  label: string
  field: RefillField
  words: RefillWords
  autoFocus: boolean
  onChange: (words: RefillWords) => void
  onFocus: () => void
}

// The words of one text. Coming into it picks all of them, so pasting puts new ones in their place;
// bold words copied from Word stay bold.
function WordsBox({ id, label, field, words, autoFocus, onChange, onFocus }: WordsBoxProps) {
  // What is being put in right now: words with looks from the clipboard, or anything over all the old words.
  const pasting = useRef<{ start: number; end: number; words: PastedWords } | null>(null)
  const overAll = useRef(false)

  function change(text: string) {
    const paste = pasting.current
    const all = overAll.current
    pasting.current = null
    overAll.current = false
    let next: { text: string; spans?: TextSpan[] } = { text }
    if (paste) next = putWords(all ? { text: '', style: field.style } : { ...words, style: field.style }, all ? 0 : paste.start, all ? 0 : paste.end, paste.words)
    else if (!all) next = { text, spans: editSpans(words.spans, field.style, words.text, text) }
    onChange({ text: next.text, ...(next.spans ? { spans: next.spans } : {}) })
  }

  return (
    <textarea
      id={id}
      aria-label={label}
      dir="auto"
      data-autofocus={autoFocus || undefined}
      rows={rowsFor(field, words.text)}
      value={words.text}
      placeholder={field.sample ? t('Type or paste your words here') : undefined}
      className={`${inputClass} block h-auto resize-y py-2 leading-relaxed`}
      onFocus={(e) => {
        e.currentTarget.select()
        onFocus()
      }}
      onBeforeInput={(e) => {
        const { selectionStart, selectionEnd, value } = e.currentTarget
        overAll.current = selectionStart === 0 && selectionEnd === value.length
      }}
      onPaste={(e) => {
        const { selectionStart, selectionEnd, value } = e.currentTarget
        overAll.current = selectionStart === 0 && selectionEnd === value.length
        const plain = e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n')
        const found = pastedWords(e.clipboardData.getData('text/html'), plain, field.style)
        pasting.current = found && { start: selectionStart, end: selectionEnd, words: found }
      }}
      onChange={(e) => change(e.target.value)}
    />
  )
}

function CellsBox({ label, cells, onChange, onFocus }: { label: string; cells: string[][]; onChange: (cells: string[][]) => void; onFocus: () => void }) {
  return (
    <div role="group" aria-label={label} className="max-h-72 space-y-1 overflow-y-auto" onFocus={onFocus}>
      {cells.map((row, r) => (
        <div key={r} className="flex gap-1">
          {row.map((cell, c) => (
            <input
              key={c}
              dir="auto"
              aria-label={t('Row {row}, column {column}', { row: r + 1, column: c + 1 })}
              className={`${inputClass} min-w-0 flex-1 px-2`}
              value={cell}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => onChange(cells.map((old, i) => (i === r ? old.map((words, j) => (j === c ? e.target.value : words)) : old)))}
            />
          ))}
        </div>
      ))}
    </div>
  )
}

// Fill in the words: every text of the design in one list, to type or paste this week's words over
// the last ones, with a preview of the page they go on. It fills in this design, or makes a new one
// like it and leaves this one as it was.
export function RefillDialog({ doc, into: startInto, newName, onFill, onKeepLayout, onClose }: RefillDialogProps) {
  const base = useId()
  const fields = useMemo(() => refillFields(doc), [doc])
  const [into, setInto] = useState<RefillInto>(startInto)
  const [ownName, setOwnName] = useState<string | null>(null)
  const name = ownName ?? newName
  // Only what was typed here; everything else shows the words that are there now.
  const [typed, setTyped] = useState<Record<string, RefillWords>>({})
  const [kept, setKept] = useState<Record<string, boolean>>({})
  const [pagesGrow, setPagesGrow] = useState(!!doc.refill?.pages)
  const [headings, setHeadings] = useState(true)
  const [focused, setFocused] = useState<string | null>(null)
  const [ownPage, setOwnPage] = useState<number | null>(null)
  const fonts = useFontsVersion()

  const keeps = (field: RefillField) => kept[field.id] ?? field.keep
  const wordsOf = (field: RefillField): RefillWords => {
    if (typed[field.id]) return typed[field.id]
    // Sample words don't show as words to change: the box waits empty for the real ones.
    if (field.sample) return { text: '' }
    const next = into === 'new' && field.kind === 'words' && !keeps(field) ? nextNumber(field.text) : field.text
    return { text: next, ...(field.spans ? { spans: next === field.text ? field.spans : editSpans(field.spans, field.style, field.text, next) } : {}), ...(field.cells ? { cells: field.cells } : {}) }
  }
  const choices: RefillChoices = {
    words: new Map(fields.filter((field) => !field.sample || typed[field.id]?.text).map((field) => [field.id, wordsOf(field)])),
    keep: new Map(Object.entries(kept)),
    pages: pagesGrow,
    headings,
  }

  // The preview follows a moment after the typing.
  const latest = useRef(choices)
  useEffect(() => {
    latest.current = choices
  })
  const [result, setResult] = useState(() => refill(doc, choices))
  useEffect(() => {
    const timer = window.setTimeout(() => setResult(refill(doc, latest.current)), 200)
    return () => window.clearTimeout(timer)
  }, [doc, typed, into, pagesGrow, headings, fonts])

  const count = allPages(result.doc).length
  const focusedPage = focused ? pageOfLayer(result.doc, focused) : 0
  const shown = Math.min(Math.max(0, ownPage ?? focusedPage), count - 1)
  const shownDoc = useMemo(() => pageDocuments(result.doc)[shown], [result, shown])

  const several = new Set(fields.map((f) => f.page)).size > 1
  const changing = fields.filter((f) => !keeps(f))
  const same = fields.filter(keeps)
  const stories = fields.some((f) => f.kind === 'story')
  const withHeading = fields.some((f) => f.heading && !keeps(f))

  const report = [
    result.added ? (result.added === 1 ? t('One page is added, so all the words fit.') : t('{count} pages are added, so all the words fit.', { count: result.added })) : '',
    result.removed ? (result.removed === 1 ? t('One page isn’t needed and goes.') : t('{count} pages aren’t needed and go.', { count: result.removed })) : '',
    result.smallest < 0.995 ? t('Some letters are smaller, so everything fits: {percent}% of their size.', { percent: Math.round(result.smallest * 100) }) : '',
    result.biggest > 1.005 ? t('Some letters are a little bigger, to fill the page.') : '',
  ].filter(Boolean)

  const waiting = fields.filter((f) => f.sample && !typed[f.id]?.text).length
  if (waiting && waiting < fields.length) report.push(waiting === 1 ? t('One box still shows sample words.') : t('{count} boxes still show sample words.', { count: waiting }))

  const labelOf = (field: RefillField) => field.name || (field.kind === 'story' ? t('Long text') : t('Words'))

  const row = (field: RefillField) => {
    const id = `${base}-${field.id}`
    const label = labelOf(field)
    const pinned = keeps(field)
    const focus = () => {
      setFocused(field.id)
      setOwnPage(null)
    }
    return (
      <div key={field.id}>
        <div className="mb-1 flex items-center justify-between gap-2">
          <label htmlFor={id} dir="auto" className="min-w-0 truncate text-[13px] font-medium text-ink">
            {label}
          </label>
          <Tooltip side="top" title={pinned ? t('This changes every time') : t('The same every time')} description={pinned ? t('Moves it back up to the words you fill in.') : t('Moves it down to the words that stay, so only what is new each time is in your way.')}>
            <button
              type="button"
              aria-pressed={pinned}
              aria-label={t('Keep “{name}” the same every time', { name: label })}
              onClick={() => setKept((k) => ({ ...k, [field.id]: !pinned }))}
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-subtle ${pinned ? 'text-accent' : 'text-ink-3 hover:text-ink'}`}
            >
              <Pin size={14} aria-hidden />
            </button>
          </Tooltip>
        </div>
        {field.kind === 'table' ? (
          <CellsBox label={label} cells={wordsOf(field).cells ?? []} onFocus={focus} onChange={(cells) => setTyped((all) => ({ ...all, [field.id]: { text: '', cells } }))} />
        ) : (
          <WordsBox id={id} label={label} field={field} words={wordsOf(field)} autoFocus={field === changing[0]} onFocus={focus} onChange={(words) => setTyped((all) => ({ ...all, [field.id]: words }))} />
        )}
      </div>
    )
  }

  return (
    <Dialog
      wide
      title={t('Fill in the words')}
      subtitle={t('All the words of your design in one place. Paste the new ones over the old, and the design stays the same.')}
      submitLabel={into === 'new' ? t('Make the new one') : t('Put them in')}
      submitDisabled={fields.length === 0}
      onSubmit={() => onFill(into, choices, name.trim() || newName)}
      onClose={onClose}
    >
      {fields.length === 0 ? (
        <p className="py-6 text-center text-[13px] text-ink-2">{t('There are no words in this design yet. Add some with Text first.')}</p>
      ) : (
        <div className="flex flex-col-reverse gap-6 md:flex-row">
          <div className="min-w-0 flex-1 space-y-4">
            <ChoiceGroup<RefillInto>
              name={t('Where the words go')}
              value={into}
              onChange={setInto}
              options={[
                { value: 'new', label: t('A new one'), description: t('Makes a new design just like this one, with the new words. This one stays as it is, so last week’s is never lost.') },
                { value: 'this', label: t('This one'), description: t('Puts the words into the design you have open.') },
              ]}
            />
            {into === 'new' && (
              <div>
                <label htmlFor={`${base}-name`} className="mb-1 block text-[13px] font-medium text-ink">
                  {t('Name of the new design')}
                </label>
                <input id={`${base}-name`} dir="auto" className={inputClass} value={name} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setOwnName(e.target.value)} />
              </div>
            )}
            {changing.map((field, i) => (
              <div key={field.id} className="space-y-3">
                {several && (i === 0 || changing[i - 1].page !== field.page) && <h3 className="border-t border-line pt-3 text-xs font-semibold text-ink-3">{t('Page {number}', { number: field.page + 1 })}</h3>}
                {row(field)}
              </div>
            ))}
            {same.length > 0 && (
              <details className="rounded-card border border-line px-3 py-2">
                <summary className="cursor-pointer text-[13px] font-medium text-ink-2">{t('The same every time ({count})', { count: same.length })}</summary>
                <div className="space-y-3 pb-1 pt-3">{same.map(row)}</div>
              </details>
            )}
          </div>
          <div className="shrink-0 space-y-4 md:w-[300px]">
            <div className="space-y-4 md:sticky md:top-4">
              <Preview doc={shownDoc} pages={count} shown={shown} onShow={setOwnPage} />
              <p role="status" className="text-center text-xs leading-relaxed text-ink-2">
                {report.join(' ') || t('Everything fits.')}
              </p>
              {stories && (
                <Field label={t('When there are more or fewer words')} help={t('A long text is shared out over its columns and pages by itself. Choose what happens when it’s longer or shorter than last time.')}>
                  <ChoiceGroup<'letters' | 'pages'>
                    name={t('When there are more or fewer words')}
                    value={pagesGrow ? 'pages' : 'letters'}
                    onChange={(value) => setPagesGrow(value === 'pages')}
                    options={[
                      { value: 'letters', label: t('Fit the letters'), description: t('The pages stay the same. The letters get a little smaller or bigger, so the words fill them. Far too many words still get more pages.') },
                      { value: 'pages', label: t('Fit the pages'), description: t('The letters stay the same. Pages are added or taken out, as many as the words need.') },
                    ]}
                  />
                </Field>
              )}
              <Button
                variant="ghost"
                className="h-9 w-full justify-center text-[13px]"
                onClick={onKeepLayout}
                tip={{ title: t('Keep as my layout'), description: t('Keeps the design you have open as a layout, so you can start new designs from it. Find it in Ready layouts, under Mine.') }}
              >
                <BookmarkPlus size={15} aria-hidden />
                {t('Keep as my layout')}
              </Button>
              {withHeading && (
                <label className="flex cursor-pointer items-start gap-2.5">
                  <input type="checkbox" checked={headings} onChange={(e) => setHeadings(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    <span className="block text-[13px] font-medium text-ink">{t('Short lines are headings')}</span>
                    <span className="block text-xs leading-relaxed text-ink-2">{t('A short line with more words under it gets the look your headings had.')}</span>
                  </span>
                </label>
              )}
            </div>
          </div>
        </div>
      )}
    </Dialog>
  )
}
