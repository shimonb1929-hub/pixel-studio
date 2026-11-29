import { ChevronLeft, ChevronRight, FileSpreadsheet } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { drawLayer } from '../editor/compose.ts'
import { getContext2d } from '../editor/document.ts'
import { firstLineIsTitles, guessColumns, listLines, listTexts, pageForLine, readList, type ListChoices } from '../editor/fromList.ts'
import { paintPage } from '../editor/gradient.ts'
import { allPages, pageIndex } from '../editor/pages.ts'
import type { EditorDocument } from '../editor/types.ts'
import { Dialog, Field } from './Dialog.tsx'
import { Tooltip } from './Tooltip.tsx'
import { Button, inputClass } from './ui.tsx'
import { t } from '../i18n/i18n.ts'

const PREVIEW_WIDTH = 300
const PREVIEW_HEIGHT = 190
// More than this many designs at once gets slow in a browser.
export const MAX_LIST_DESIGNS = 500

// One finished design, drawn small: the user's own page with one line's words in it.
function LinePreview({ doc, line, choices, titleRow }: { doc: EditorDocument; line: string[]; choices: ListChoices; titleRow: string[] | null }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { width, height } = doc
  // The preview is drawn again only when the choices really change.
  const choicesKey = JSON.stringify(choices)
  const scale = Math.min(PREVIEW_WIDTH / width, PREVIEW_HEIGHT / height)
  const shownWidth = Math.max(1, Math.round(width * scale))
  const shownHeight = Math.max(1, Math.round(height * scale))

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const dpr = window.devicePixelRatio || 1
    canvas.width = Math.round(shownWidth * dpr)
    canvas.height = Math.round(shownHeight * dpr)
    const ctx = getContext2d(canvas)
    ctx.imageSmoothingQuality = 'high'
    const s = canvas.width / width
    ctx.setTransform(s, 0, 0, s, 0, 0)
    const page = pageForLine(allPages(doc)[pageIndex(doc)], listTexts(doc), JSON.parse(choicesKey) as ListChoices, titleRow, line)
    const shown = { ...doc, layers: page.layers }
    paintPage(ctx, shown, width, height, undefined, '#ffffff')
    for (const layer of shown.layers) {
      if (!layer.visible || layer.opacity <= 0) continue
      ctx.globalAlpha = layer.opacity
      drawLayer(ctx, shown, layer)
    }
  }, [doc, line, choicesKey, titleRow, width, height, shownWidth, shownHeight])

  return <canvas ref={ref} data-list-preview aria-hidden className="mx-auto block rounded-[3px] ring-1 ring-line" style={{ width: shownWidth, height: shownHeight }} />
}

interface FromListDialogProps {
  doc: EditorDocument
  // The text picked when the window opened, which takes the list's words first.
  pickedId: string
  onMake: (list: { text: string; csv: boolean }, choices: ListChoices) => void
  onClose: () => void
}

// Make one for each: the page made again for every line of a list, like name tags or
// certificates, each with its own words. A preview shows each one before anything is made.
export function FromListDialog({ doc, pickedId, onMake, onClose }: FromListDialogProps) {
  const texts = useMemo(() => listTexts(doc), [doc])
  const [text, setText] = useState('')
  const [csv, setCsv] = useState(false)
  const table = useMemo(() => readList(text, csv), [text, csv])
  const guessedTitles = useMemo(() => firstLineIsTitles(table, texts), [table, texts])
  const [titlesChoice, setTitlesChoice] = useState<boolean | null>(null)
  const titles = titlesChoice ?? guessedTitles
  const guessed = useMemo(() => guessColumns(table, texts, titles, pickedId), [table, texts, titles, pickedId])
  // Columns the user picked themselves, by text; the rest follow the guess.
  const [own, setOwn] = useState<Record<string, number>>({})
  const columns = texts.map((l, i) => own[l.id] ?? guessed[i])
  const [shrink, setShrink] = useState(true)
  const choices: ListChoices = { columns, titles, shrink }
  const lines = useMemo(() => listLines(table, titles), [table, titles])
  const [shownIndex, setShownIndex] = useState(0)
  const shown = Math.min(shownIndex, Math.max(0, lines.length - 1))
  const fileRef = useRef<HTMLInputElement>(null)

  const columnName = (c: number) => {
    const first = table.rows[0]?.[c] ?? ''
    return titles ? first || t('Column {number}', { number: c + 1 }) : t('Column {number} ({example})', { number: c + 1, example: first.slice(0, 24) })
  }

  const problem =
    texts.length === 0
      ? t('Add some words to the page first: the words from the list go into them.')
      : lines.length === 0
        ? t('Type or paste the list first.')
        : lines.length > MAX_LIST_DESIGNS
          ? t('That is more than {max} lines. Make them in a few smaller lists.', { max: MAX_LIST_DESIGNS })
          : columns.every((c) => c < 0) && !titles
            ? t('Pick which words change.')
            : null

  async function openFile(file: File) {
    setText(await file.text())
    setCsv(true)
    setTitlesChoice(null)
    setOwn({})
  }

  return (
    <Dialog
      title={t('Make one for each')}
      subtitle={t('The page is made again for every line of a list, each with its own words. Great for name tags, certificates, place cards and invitations.')}
      submitLabel={lines.length > 1 ? t('Make {count} designs', { count: lines.length }) : t('Make it')}
      submitDisabled={!!problem}
      onSubmit={() => onMake({ text, csv }, choices)}
      onClose={onClose}
    >
      <Field
        label={t('The list')}
        htmlFor="from-list-text"
        help={t('One line for each design. To change more than one text, copy the columns straight from a spreadsheet, or open its CSV file.')}
        note={
          lines.length > 0
            ? t('{count} lines, so {count} designs.', { count: lines.length })
            : t('Type one name on each line, or paste columns from a spreadsheet.')
        }
      >
        <textarea
          id="from-list-text"
          data-autofocus
          dir="auto"
          rows={5}
          className={`${inputClass} h-auto py-2 leading-relaxed`}
          placeholder={t('Moshe Cohen\nSarah Levi\nDovid Klein')}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setCsv(false)
          }}
        />
        <div className="mt-2 flex items-center gap-2">
          <Tooltip title={t('Open a list file')} description={t('A list saved from a spreadsheet as a CSV or text file.')}>
            <Button variant="ghost" className="h-8 gap-1.5 px-2.5 text-[13px]" onClick={() => fileRef.current?.click()}>
              <FileSpreadsheet size={15} aria-hidden />
              {t('Open a list file…')}
            </Button>
          </Tooltip>
          <input
            ref={fileRef}
            type="file"
            hidden
            accept=".csv,.txt,.tsv,text/csv,text/plain"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void openFile(file)
            }}
          />
        </div>
      </Field>

      {table.rows.length > 1 && (
        <label className="flex cursor-pointer items-start gap-2.5">
          <input type="checkbox" checked={titles} onChange={(e) => setTitlesChoice(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <span className="block text-[13px] font-medium text-ink">{t('The first line names the columns')}</span>
            <span className="block text-xs leading-relaxed text-ink-2">
              {t('Like “Name” and “Date”. It isn’t made into a design. A text with {Name} in it gets the name put in its place.')}
            </span>
          </span>
        </label>
      )}

      {texts.length > 0 && table.columns > 0 && (
        <Field label={t('Words that change')} help={t('Which words on the page each part of the list goes into. The others stay as they are on every design.')}>
          <div className="space-y-2">
            {texts.map((l, i) => (
              <div key={l.id} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-[13px] text-ink" dir="auto" title={l.text}>
                  {l.text.split('\n')[0] || t('Text')}
                </span>
                <div className="w-44 flex-none">
                  <select
                    aria-label={t('What goes into “{words}”', { words: l.text.split('\n')[0].slice(0, 30) })}
                    className={inputClass}
                    value={columns[i]}
                    onChange={(e) => setOwn((o) => ({ ...o, [l.id]: Number(e.target.value) }))}
                  >
                    <option value={-1}>{t('Stays the same')}</option>
                    {Array.from({ length: table.columns }, (_, c) => (
                      <option key={c} value={c}>
                        {columnName(c)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
          </div>
        </Field>
      )}

      {lines.length > 0 && texts.length > 0 && (
        <div>
          <LinePreview doc={doc} line={lines[shown]} choices={choices} titleRow={titles ? table.rows[0] : null} />
          <div className="mt-2 flex items-center justify-center gap-2 text-[13px] text-ink-2">
            <Button variant="ghost" className="h-8 w-8 p-0" aria-label={t('Show the one before')} disabled={shown === 0} onClick={() => setShownIndex(shown - 1)}>
              <ChevronLeft size={16} className="rtl:rotate-180" aria-hidden />
            </Button>
            <span className="tabular-nums">{t('{number} of {count}', { number: shown + 1, count: lines.length })}</span>
            <Button variant="ghost" className="h-8 w-8 p-0" aria-label={t('Show the next one')} disabled={shown >= lines.length - 1} onClick={() => setShownIndex(shown + 1)}>
              <ChevronRight size={16} className="rtl:rotate-180" aria-hidden />
            </Button>
          </div>
        </div>
      )}

      <label className="flex cursor-pointer items-start gap-2.5">
        <input type="checkbox" checked={shrink} onChange={(e) => setShrink(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          <span className="block text-[13px] font-medium text-ink">{t('Make long words fit')}</span>
          <span className="block text-xs leading-relaxed text-ink-2">{t('A long name gets a little smaller, so it fits where the words were.')}</span>
        </span>
      </label>

      {problem ? (
        <p className="text-xs leading-relaxed text-ink-2">{problem}</p>
      ) : (
        <p className="text-xs leading-relaxed text-ink-2">{t('They open as a new design with one page each, ready to print or download. This design stays as it is.')}</p>
      )}
    </Dialog>
  )
}
