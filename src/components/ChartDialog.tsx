import { ChartBarBig, ChartColumnBig, ChartLine, ChartPie, CircleDashed, Plus, X, type LucideIcon } from 'lucide-react'
import { useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import { chartData, MAX_CHART_COLUMNS, MAX_CHART_ROWS, type ChartSpec, type ChartType } from '../editor/charts.ts'
import type { Rect } from '../editor/geometry.ts'
import { chartLayers } from '../editor/made.ts'
import { readPastedRows } from '../editor/pastedRows.ts'
import type { EditorDocument, TextStyle } from '../editor/types.ts'
import { useFontsVersion } from '../hooks/useFontsVersion.ts'
import { live, msg, t } from '../i18n/i18n.ts'
import { Dialog, Field } from './Dialog.tsx'
import { LayersPreview } from './LayersPreview.tsx'
import { Tooltip } from './Tooltip.tsx'
import { Button, inputClass } from './ui.tsx'

const TYPES: { value: ChartType; icon: LucideIcon; label: string; description: string; pro: string }[] = live([
  { value: 'columns', icon: ChartColumnBig, label: msg('Standing bars'), description: msg('A bar for each name, as tall as its number. Good for comparing.'), pro: 'Column chart' },
  { value: 'bars', icon: ChartBarBig, label: msg('Lying bars'), description: msg('Bars that lie down, with room for long names beside them.'), pro: 'Bar chart' },
  { value: 'line', icon: ChartLine, label: msg('Going up and down'), description: msg('Dots joined by a line. Good for how something changes over time.'), pro: 'Line chart' },
  { value: 'pie', icon: ChartPie, label: msg('Slices'), description: msg('A circle cut into slices, to show the parts of a whole.'), pro: 'Pie chart' },
  { value: 'ring', icon: CircleDashed, label: msg('Ring'), description: msg('Slices of a ring, with an empty middle for a word or a number.'), pro: 'Donut chart' },
])

const PREVIEW_WIDTH = 340

interface ChartDialogProps {
  doc: EditorDocument
  // The chart being changed; missing for a new one.
  chart?: ChartSpec
  // Where it goes, or is now, on the page, and the font and color of its words.
  area: Rect
  style: TextStyle
  onMake: (spec: ChartSpec) => void
  onClose: () => void
}

function startingChart(): ChartSpec {
  return { type: 'columns', cells: [[t('First'), '30'], [t('Second'), '50'], [t('Third'), '20']], titles: [''], numbers: true, scale: false }
}

// Type names and numbers and see the chart right away. Rows copied from a spreadsheet paste right in.
export function ChartDialog({ doc, chart, area: { x, y, width, height }, style: asked, onMake, onClose }: ChartDialogProps) {
  const [spec, setSpec] = useState<ChartSpec>(() => chart ?? startingChart())
  const gridRef = useRef<HTMLDivElement>(null)
  const fontsVersion = useFontsVersion()
  const columns = spec.titles.length
  const round = spec.type === 'pie' || spec.type === 'ring'
  const area = useMemo(() => ({ x, y, width, height }), [x, y, width, height])
  // It doesn't change while the window is open.
  const [style] = useState(asked)
  const layers = useMemo(
    () => chartLayers(spec, area, style),
    // fontsVersion: words measure differently once their font has loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [spec, area, style, fontsVersion],
  )
  const data = chartData(spec)
  const wrong = spec.cells.some((row) => row.slice(1).some((cell) => cell.trim() && !/\d/.test(cell)))

  const setCell = (row: number, column: number, text: string) => setSpec((s) => ({ ...s, cells: s.cells.map((r, i) => (i === row ? r.map((c, j) => (j === column ? text : c)) : r)) }))
  const setTitle = (column: number, text: string) => setSpec((s) => ({ ...s, titles: s.titles.map((title, i) => (i === column ? text : title)) }))
  const addRow = () => setSpec((s) => (s.cells.length < MAX_CHART_ROWS ? { ...s, cells: [...s.cells, Array.from({ length: s.titles.length + 1 }, () => '')] } : s))
  const removeRow = (row: number) => setSpec((s) => ({ ...s, cells: s.cells.filter((_, i) => i !== row) }))
  const addColumn = () => setSpec((s) => ({ ...s, titles: [...s.titles, ''], cells: s.cells.map((row) => [...row, '']) }))
  const removeColumn = (column: number) => setSpec((s) => ({ ...s, titles: s.titles.filter((_, i) => i !== column), cells: s.cells.map((row) => row.filter((_, i) => i !== column + 1)) }))

  const focusCell = (row: number, column: number) =>
    window.setTimeout(() => gridRef.current?.querySelector<HTMLInputElement>(`[data-cell="${row}-${column}"]`)?.focus())

  // Enter goes down to the next row, and makes one after the last.
  function onCellKey(event: KeyboardEvent, row: number, column: number) {
    if (event.key === 'Enter' || event.key === 'ArrowDown') {
      event.preventDefault()
      if (row === spec.cells.length - 1 && event.key === 'Enter') addRow()
      focusCell(row + 1, column)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      focusCell(row - 1, column)
    }
  }

  function onCellPaste(event: ClipboardEvent, row: number, column: number) {
    const rows = readPastedRows(event.clipboardData.getData('text/plain'), event.clipboardData.getData('text/html'))
    if (!rows) return
    event.preventDefault()
    let body = rows
    // A first row without numbers says what each column is.
    const heading = column === 0 && rows.length > 1 && rows[0].slice(1).every((cell) => !/\d/.test(cell)) ? rows[0].slice(1) : null
    if (heading) body = rows.slice(1)
    setSpec((s) => {
      const width = Math.min(MAX_CHART_COLUMNS + 1, Math.max(s.titles.length + 1, column + rows[0].length))
      const height = Math.min(MAX_CHART_ROWS, Math.max(row === 0 && column === 0 ? 0 : s.cells.length, row + body.length))
      const cells = Array.from({ length: height }, (_, r) => Array.from({ length: width }, (_, c) => body[r - row]?.[c - column] ?? (row === 0 && column === 0 ? '' : (s.cells[r]?.[c] ?? ''))))
      return { ...s, cells, titles: Array.from({ length: width - 1 }, (_, c) => heading?.[c] ?? s.titles[c] ?? '') }
    })
  }

  const cellClass = `${inputClass} h-8 px-2 text-[13px]`
  return (
    <Dialog
      wide
      title={chart ? t('Change the chart') : t('Add a chart')}
      subtitle={t('Type names and numbers. You can also copy rows from a spreadsheet and paste them in.')}
      submitLabel={chart ? t('Change') : t('Add')}
      submitDisabled={layers.length === 0}
      onSubmit={() => onMake(spec)}
      onClose={onClose}
    >
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[340px_minmax(0,1fr)]">
        <div className="space-y-4">
          <LayersPreview doc={doc} layers={layers} area={area} width={PREVIEW_WIDTH} label={t('How the chart will look')} />
          <div role="radiogroup" aria-label={t('Kind of chart')} className="flex gap-1 rounded-[10px] border border-line bg-subtle p-1">
            {TYPES.map((type) => (
              <Tooltip key={type.value} title={type.label} description={type.description} pro={type.pro} className="flex flex-1">
                <button
                  type="button"
                  role="radio"
                  aria-checked={spec.type === type.value}
                  aria-label={type.label}
                  onClick={() => setSpec((s) => ({ ...s, type: type.value }))}
                  className={`flex h-9 flex-1 items-center justify-center rounded-md transition-colors ${spec.type === type.value ? 'bg-surface text-accent shadow-sm' : 'text-ink-2 hover:text-ink'}`}
                >
                  <type.icon size={18} />
                </button>
              </Tooltip>
            ))}
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-[13px]">
            <Tooltip title={t('Show the numbers')} description={t('Writes each number on the chart, just as you typed it.')} pro="Data labels">
              <label className="flex cursor-pointer items-center gap-2">
                <input type="checkbox" checked={spec.numbers} onChange={(e) => setSpec((s) => ({ ...s, numbers: e.target.checked }))} className="h-4 w-4" />
                {t('Show the numbers')}
              </label>
            </Tooltip>
            {!round && (
              <Tooltip title={t('Lines to measure by')} description={t('Thin lines behind the chart, with round numbers at the side.')} pro="Gridlines, Axis">
                <label className="flex cursor-pointer items-center gap-2">
                  <input type="checkbox" checked={spec.scale} onChange={(e) => setSpec((s) => ({ ...s, scale: e.target.checked }))} className="h-4 w-4" />
                  {t('Lines to measure by')}
                </label>
              </Tooltip>
            )}
          </div>
        </div>
        <Field
          label={t('Names and numbers')}
          help={t('A name and its number on each line. You can type signs too, like $20 or 45%. Enter goes to the next line.')}
          note={
            wrong ? <span className="text-danger">{t('Some boxes have words where a number should be, so they are left out.')}</span>
            : round && data.series.length > 1 ? t('Slices show only the first column of numbers.')
            : undefined
          }
        >
          <div ref={gridRef} className="max-h-[21rem] space-y-1.5 overflow-auto p-1">
            {columns > 1 && (
              <div className="flex items-center gap-1.5">
                <span className="w-28 shrink-0 text-[12px] text-ink-2 sm:w-36">{t('What each column is')}</span>
                {spec.titles.map((title, c) => (
                  <div key={c} className="relative min-w-20 flex-1">
                    <input aria-label={t('Name of column {number}', { number: c + 1 })} dir="auto" className={`${cellClass} pe-7 font-medium`} value={title} onChange={(e) => setTitle(c, e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()} />
                    <button type="button" aria-label={t('Take away column {number}', { number: c + 1 })} onClick={() => removeColumn(c)} className="absolute end-1 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-ink-3 hover:text-ink">
                      <X size={13} />
                    </button>
                  </div>
                ))}
                <span className="w-7 shrink-0" />
              </div>
            )}
            {spec.cells.map((row, r) => (
              <div key={r} className="flex items-center gap-1.5">
                {row.map((cell, c) => (
                  <input
                    key={c}
                    data-cell={`${r}-${c}`}
                    data-autofocus={r === 0 && c === 0 ? true : undefined}
                    aria-label={c === 0 ? t('Name {number}', { number: r + 1 }) : columns > 1 ? t('Number {number}, column {column}', { number: r + 1, column: c }) : t('Number {number}', { number: r + 1 })}
                    dir="auto"
                    className={`${cellClass} ${c === 0 ? 'max-w-28 shrink-0 sm:max-w-36' : 'min-w-20 flex-1 tabular-nums'} ${c > 0 && cell.trim() && !/\d/.test(cell) ? 'border-danger' : ''}`}
                    value={cell}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setCell(r, c, e.target.value)}
                    onKeyDown={(e) => onCellKey(e, r, c)}
                    onPaste={(e) => onCellPaste(e, r, c)}
                  />
                ))}
                <button
                  type="button"
                  aria-label={t('Take away line {number}', { number: r + 1 })}
                  disabled={spec.cells.length < 2}
                  onClick={() => removeRow(r)}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-3 hover:bg-subtle hover:text-ink disabled:opacity-0"
                >
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button className="h-8 px-3 text-[13px]" disabled={spec.cells.length >= MAX_CHART_ROWS} onClick={() => {
              addRow()
              focusCell(spec.cells.length, 0)
            }}>
              <Plus size={15} />
              {t('Another line')}
            </Button>
            {!round && (
              <Button
                className="h-8 px-3 text-[13px]"
                disabled={columns >= MAX_CHART_COLUMNS}
                onClick={addColumn}
                tip={{ title: t('Compare another'), description: t('Adds a second column of numbers, like this year beside last year. Each gets its own color.'), pro: 'Data series' }}
              >
                <Plus size={15} />
                {t('Compare another')}
              </Button>
            )}
          </div>
        </Field>
      </div>
    </Dialog>
  )
}
