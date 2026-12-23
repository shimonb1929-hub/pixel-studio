import { Check, LayoutDashboard, RefreshCw, X } from 'lucide-react'
import type { CollageKind, CollageLayout } from '../editor/collage.ts'
import { MAX_GAP } from '../hooks/useCollage.ts'
import { t } from '../i18n/i18n.ts'
import { Tooltip } from './Tooltip.tsx'
import { Button, Slider } from './ui.tsx'

export interface CollagePanelState {
  layouts: CollageLayout[]
  kind: CollageKind
  onKind: (kind: CollageKind) => void
  // The space between photos, as a share of the page's shorter side.
  gap: number
  onGap: (gap: number) => void
  // On the whole page, or where the photos are now.
  whole: boolean
  onWhole: (whole: boolean) => void
  onMix: () => void
  count: number
  apply: () => void
  cancel: () => void
}

const NAMES: Record<CollageKind, { name: () => string; description: () => string }> = {
  rows: { name: () => t('Rows'), description: () => t('Rows of photos that keep nearly their own shape.') },
  columns: { name: () => t('Columns'), description: () => t('Columns of photos that keep nearly their own shape.') },
  even: { name: () => t('All the same size'), description: () => t('Every photo the same size.') },
  'big-first': { name: () => t('One big beside'), description: () => t('One big photo with the others beside it. Change places puts another photo in the big place.') },
  'big-top': { name: () => t('One big on top'), description: () => t('One big photo with the others under it. Change places puts another photo in the big place.') },
}

// The layout drawn as plain boxes.
function Diagram({ layout }: { layout: CollageLayout }) {
  const left = Math.min(...layout.cells.map((c) => c.x))
  const top = Math.min(...layout.cells.map((c) => c.y))
  const width = Math.max(...layout.cells.map((c) => c.x + c.width)) - left
  const height = Math.max(...layout.cells.map((c) => c.y + c.height)) - top
  const edge = Math.max(width, height) * 0.02
  return (
    <svg viewBox={`${left} ${top} ${width} ${height}`} className="h-8 w-10" aria-hidden>
      {layout.cells.map((c, i) => (
        <rect key={i} x={c.x + edge / 2} y={c.y + edge / 2} width={Math.max(1, c.width - edge)} height={Math.max(1, c.height - edge)} rx={edge} fill="currentColor" />
      ))}
    </svg>
  )
}

// The small card beside the design while a collage is shown: which layout, the space between, and
// Apply or Cancel.
export function CollagePanel({ state }: { state: CollagePanelState }) {
  return (
    <section
      aria-label={t('Photo collage')}
      onKeyDown={(event) => event.key !== 'Enter' && event.key !== 'Escape' && event.stopPropagation()}
      className="absolute bottom-20 end-3 z-10 flex w-[320px] max-w-[calc(100%-1.5rem)] flex-col gap-3 rounded-card border border-line bg-surface/95 p-4 shadow-card backdrop-blur"
    >
      <Tooltip title={t('Photo collage')} description={t('Lays the picked photos out neatly together, each cropped around its main thing. Afterwards each photo can still be moved, cropped another way or swapped.')}>
        <h2 className="flex cursor-help items-center gap-1.5 text-[14px] font-semibold text-ink">
          <LayoutDashboard size={15} className="text-accent" aria-hidden />
          {t('Photo collage')}
        </h2>
      </Tooltip>
      <div role="radiogroup" aria-label={t('Layout')} className="flex flex-wrap gap-1.5">
        {state.layouts.map((layout) => {
          const { name, description } = NAMES[layout.kind]
          const on = layout.kind === state.kind
          return (
            <Tooltip key={layout.kind} title={name()} description={description()} className="flex">
              <button
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={name()}
                onClick={() => state.onKind(layout.kind)}
                className={`rounded-lg border p-1 transition-colors ${on ? 'border-accent bg-accent-soft text-accent' : 'border-line text-ink-3 hover:bg-subtle hover:text-ink-2'}`}
              >
                <Diagram layout={layout} />
              </button>
            </Tooltip>
          )
        })}
      </div>
      <Slider
        label={t('Space between')}
        help={t('How much room there is between the photos. All the way down puts them edge to edge.')}
        value={state.gap / MAX_GAP}
        display={`${Math.round((state.gap / MAX_GAP) * 100)}%`}
        pro="Gutter"
        onChange={(p) => state.onGap(p * MAX_GAP)}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="secondary" className="h-8 px-3 text-[13px]" onClick={state.onMix} tip={{ title: t('Change places'), description: t('Each photo moves on to the next place.') }}>
          <RefreshCw size={14} />
          {t('Change places')}
        </Button>
        <label className="flex cursor-pointer items-center gap-2 text-[13px] text-ink-2">
          <input type="checkbox" checked={state.whole} onChange={(event) => state.onWhole(event.target.checked)} className="h-4 w-4" />
          {t('Fill the page')}
        </label>
      </div>
      <p role="status" className="text-[13px] leading-snug text-ink-2">
        {t('{count} photos. Nothing changes until you press Apply.', { count: state.count })}
      </p>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" className="h-8 px-3 text-[13px]" onClick={state.cancel} tip={{ title: t('Cancel'), description: t('Leave the photos where they were.'), shortcut: 'Esc' }}>
          <X size={14} />
          {t('Cancel')}
        </Button>
        <Button variant="primary" className="h-8 px-3 text-[13px]" onClick={state.apply} tip={{ title: t('Apply'), description: t('Keep the photos laid out like this.'), shortcut: 'Enter' }}>
          <Check size={14} />
          {t('Apply')}
        </Button>
      </div>
    </section>
  )
}
