import { usePointerSpot } from '../hooks/usePointerSpot.ts'
import { Brush, Copy, ImagePlus, Maximize2, Minus, Move, PaintBucket, Plus, Shapes, SlidersHorizontal, SquareMinus, SquarePlus, Trash2, Type, X, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { EditorDocument, ToolId } from '../editor/types.ts'
import { formatZoom } from '../editor/viewport.ts'
import { ALT_LABEL, shortcut } from '../keys.ts'
import { TOOLS } from '../tools.ts'
import { Tooltip, type TipContent } from './Tooltip.tsx'
import { t } from '../i18n/i18n.ts'
import { documentPpi, formatInUnit, useUnit } from '../editor/units.ts'
import { UnitPicker } from './UnitPicker.tsx'
import { unitShort } from './unitWords.ts'

const PILL = 'absolute z-10 items-center border border-line bg-surface/95 shadow-card backdrop-blur'

// Always says what the current tool will do, right where you're looking. `below` sits just under
// it (the bar that says something is selected). On a narrow screen it sits under the buttons that
// open the panels, or `beside` them where there is hardly any height. `hint` takes the place of the
// tool's own when it works another way.
export function ToolHint({ tool, hint, extra, below, panelButtons, lesson }: { tool: ToolId; hint?: string; extra?: string; below?: ReactNode; panelButtons?: 'above' | 'beside'; lesson?: boolean }) {
  const info = TOOLS.find((t) => t.id === tool)!
  const Icon = info.icon
  // During a lesson only what is under the hint shows, lower down, clear of the lesson's own words.
  if (lesson) return below ? <div className={`pointer-events-none absolute inset-x-3 z-10 flex flex-col items-center gap-2 ${panelButtons === 'above' ? 'top-[132px]' : 'top-[84px]'}`}>{below}</div> : null
  // Centered with auto margins rather than left: 50%, which would limit it to half the width.
  return (
    <div className={`pointer-events-none absolute inset-x-3 z-10 flex flex-col items-center gap-2 ${panelButtons === 'above' ? 'top-[60px]' : 'top-3'}`}>
      <div
        // Each tool says its own again.
        key={tool}
        role="status"
        // As tall as the buttons beside it, so what comes below is clear of them and can be as wide as it needs.
        className={`hint-leaves flex w-fit items-center gap-2 rounded-2xl border border-line bg-surface/95 px-3.5 py-1.5 text-xs leading-[18px] shadow-card backdrop-blur ${panelButtons === 'beside' ? 'min-h-12 max-w-[calc(100%-14.25rem)] self-start' : 'max-w-full'}`}
      >
        <Icon size={14} className="shrink-0 text-accent" />
        <span className="shrink-0 whitespace-nowrap font-semibold text-ink">{info.name}</span>
        {/* Wraps rather than cutting the end off, so the whole hint can always be read. */}
        <span className="line-clamp-2 text-ink-2">
          {hint ?? info.shortHint ?? info.hint}
          {extra && <span className="font-medium text-accent"> {extra}</span>}
        </span>
      </div>
      {below}
    </div>
  )
}

export interface SelectionBarProps {
  // Which way the next drag with Select changes the selection, if Select is the tool.
  adding: boolean
  takingAway: boolean
  onAdd: () => void
  onTakeAway: () => void
  onLetGo: () => void
  // What can be done with the selected part next, shown right under it while selecting.
  next?: SelectionNext
}

export interface SelectionNext {
  move: () => void
  adjust: () => void
  fill: () => void
  toNewLayer: () => void
  remove: () => void
}

// The next steps after selecting, so it's always clear what to do with the selected part.
function NextSteps({ next }: { next: SelectionNext }) {
  const adjust = TOOLS.find((tool) => tool.id === 'adjust')!
  const steps: { icon: LucideIcon; label: string; title: string; description: string; run: () => void }[] = [
    { icon: Move, label: t('Move'), title: t('Move'), description: t('Drag the selected part to a new place. You can also turn it or make it bigger from its corners.'), run: next.move },
    { icon: SlidersHorizontal, label: adjust.name, title: adjust.name, description: adjust.description, run: next.adjust },
    { icon: PaintBucket, label: t('Fill'), title: t('Fill with color'), description: t('Fill the selected area of the selected layer with your current color.'), run: next.fill },
    { icon: Copy, label: t('To new layer'), title: t('Copy to new layer'), description: t('Copy the selected part of the layer onto a new layer of its own, so you can move or change it separately.'), run: next.toNewLayer },
    { icon: Trash2, label: t('Delete'), title: t('Delete selected area'), description: t('Erase everything inside the selection on the selected layer.'), run: next.remove },
  ]
  return (
    <div
      role="group"
      aria-label={t('What to do with it')}
      className="pointer-events-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-0.5 rounded-2xl border border-line bg-surface/95 p-1 shadow-card backdrop-blur"
    >
      <span className="px-2 text-xs font-semibold text-ink-2">{t('Next:')}</span>
      {steps.map((step) => (
        <Tooltip key={step.title} side="bottom" title={step.title} description={step.description}>
          <button
            type="button"
            aria-label={step.title}
            onClick={step.run}
            className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium text-ink-2 transition-colors hover:bg-subtle hover:text-ink"
          >
            <step.icon size={15} />
            <span className="hidden sm:inline [@media(max-height:500px)]:hidden">{step.label}</span>
          </button>
        </Tooltip>
      ))}
    </div>
  )
}

// Shows while part of the design is selected, whatever the tool: says so, and offers the plain
// ways to change it or let go of it, so no one is ever stuck with a selection.
export function SelectionBar({ adding, takingAway, onAdd, onTakeAway, onLetGo, next }: SelectionBarProps) {
  const toggle = (on: boolean) =>
    `flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium transition-colors ${on ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-subtle hover:text-ink'}`
  return (
    <div className="flex max-w-full flex-col items-center gap-2">
      <div
        role="group"
        aria-label={t('Part selected')}
        className="pointer-events-auto flex w-fit max-w-full flex-wrap items-center gap-1 rounded-2xl border border-line bg-surface/95 py-1 ps-3 pe-1 shadow-card backdrop-blur"
      >
      <span className="me-1 flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-ink">
        <span aria-hidden className="h-3 w-3 shrink-0 rounded-[3px] border border-accent bg-accent/15" />
        {t('Part selected')}
      </span>
      <Tooltip side="bottom" title={t('Add more')} description={t('Drag (or click with Magic) over more of the design to add it to what is selected. Holding Shift does this too. Click again to stop adding.')}>
        <button type="button" aria-pressed={adding} aria-label={t('Add more')} onClick={onAdd} className={toggle(adding)}>
          <SquarePlus size={15} />
          <span className="hidden sm:inline [@media(max-height:500px)]:hidden">{t('Add more')}</span>
        </button>
      </Tooltip>
      <Tooltip side="bottom" title={t('Take away')} description={t('Drag (or click with Magic) over a part to take it out of what is selected. Holding {alt} does this too. Click again to stop taking away.', { alt: ALT_LABEL })}>
        <button type="button" aria-pressed={takingAway} aria-label={t('Take away')} onClick={onTakeAway} className={toggle(takingAway)}>
          <SquareMinus size={15} />
          <span className="hidden sm:inline [@media(max-height:500px)]:hidden">{t('Take away')}</span>
        </button>
      </Tooltip>
      <Tooltip side="bottom" title={t('Let go')} description={t('Stop selecting (Deselect), so the whole design can be changed again. Nothing in your design changes.')} shortcut="Esc">
        <button
          type="button"
          aria-label={t('Let go')}
          onClick={onLetGo}
          className="flex h-8 items-center gap-1.5 rounded-xl bg-accent px-3 text-[12px] font-semibold text-white transition-colors hover:bg-accent-hover"
        >
          <X size={15} />
          {t('Let go')}
        </button>
      </Tooltip>
      </div>
      {next && <NextSteps next={next} />}
    </div>
  )
}

function PillButton({ tip, onClick, className = '', children }: { tip: TipContent; onClick: () => void; className?: string; children: ReactNode }) {
  return (
    <Tooltip side="top" {...tip}>
      <button
        type="button"
        aria-label={tip.title}
        onClick={onClick}
        className={`flex h-8 items-center justify-center gap-1.5 rounded-lg text-[13px] font-medium transition-colors hover:bg-subtle hover:text-ink ${className}`}
      >
        {children}
      </button>
    </Tooltip>
  )
}

interface ZoomControlsProps {
  zoom: number
  onZoomIn: () => void
  onZoomOut: () => void
  onActualSize: () => void
  onFit: () => void
}

export function ZoomControls({ zoom, onZoomIn, onZoomOut, onActualSize, onFit }: ZoomControlsProps) {
  return (
    // On a phone or a tablet it sits at the start side, leaving room for the pages at the other end.
    <div className={`${PILL} bottom-3 start-3 low:bottom-2 low:start-2 flex gap-0.5 rounded-xl p-1 lg:start-auto lg:left-1/2 lg:-translate-x-1/2`}>
      <PillButton
        onClick={onZoomOut}
        className="w-8 text-ink-2"
        tip={{
          title: t('Zoom out'),
          shortcut: shortcut('mod', 'Minus'),
          description: t('See your design smaller, so more of it fits. Your design itself does not change.'),
        }}
      >
        <Minus size={16} />
      </PillButton>
      <PillButton
        onClick={onActualSize}
        className="w-[68px] tabular-nums text-ink"
        tip={{
          title: t('Zoom level'),
          shortcut: shortcut('mod', 'alt', '0'),
          description: t('How big your design looks on screen. 100% is its real size. Click to go back to 100%.'),
        }}
      >
        {formatZoom(zoom)}
      </PillButton>
      <PillButton
        onClick={onZoomIn}
        className="w-8 text-ink-2"
        tip={{
          title: t('Zoom in'),
          shortcut: shortcut('mod', 'Plus'),
          description: t('See your design bigger, to work on small details. Your design itself does not change.'),
        }}
      >
        <Plus size={16} />
      </PillButton>
      <div className="mx-1 h-5 w-px bg-line" />
      <PillButton
        onClick={onFit}
        className="px-2.5 text-ink-2"
        tip={{
          title: t('Fit on screen'),
          shortcut: shortcut('mod', '0'),
          description: t('Show your whole design, as big as fits in the window.'),
        }}
      >
        <Maximize2 size={14} />
        <span className="hidden md:inline low:hidden">{t('Fit')}</span>
      </PillButton>
    </div>
  )
}

export function DesignInfo({ doc }: { doc: EditorDocument }) {
  const cursor = usePointerSpot()
  const inside = cursor && cursor.x >= 0 && cursor.y >= 0 && cursor.x < doc.width && cursor.y < doc.height
  const [unit] = useUnit()
  const ppi = documentPpi(doc)
  const shown = (pixels: number) => formatInUnit(pixels, unit, ppi)
  const short = unitShort(unit)
  return (
    <div className={`${PILL} bottom-3 start-3 hidden gap-3 rounded-xl px-3 py-2 text-xs tabular-nums text-ink-2 xl:flex`}>
      <Tooltip
        side="top"
        title={t("Design size")}
        description={
          unit === 'px'
            ? t('How big your design really is, in pixels. Pixels are the tiny colored squares every digital picture is made of.')
            : t('How big your design will be on paper. It is {width} × {height} pixels, at {ppi} pixels per inch.', { width: doc.width, height: doc.height, ppi })
        }
      >
        <span dir="ltr" className="cursor-default">
          {shown(doc.width)} × {shown(doc.height)} {short}
        </span>
      </Tooltip>
      {/* The pointer position needs a wide screen; on a small laptop it would run into the zoom buttons. */}
      <span className="hidden h-3.5 w-px bg-line 2xl:block" />
      <Tooltip
        side="top"
        title={t("Pointer position")}
        description={t('Where your pointer is on the design, counted in {unit} from the top-left corner.', { unit: short })}
        className="hidden 2xl:inline-flex"
      >
        <span dir="ltr" className="min-w-24 cursor-default whitespace-pre">
          {inside ? `X ${shown(Math.floor(cursor.x))}   Y ${shown(Math.floor(cursor.y))}` : 'X –   Y –'}
        </span>
      </Tooltip>
      <span className="h-3.5 w-px bg-line" />
      <UnitPicker side="top" className="-my-1" />
    </div>
  )
}

interface StartHereProps {
  onAddWords: () => void
  onAddPhoto: () => void
  onAddShape: () => void
  onDraw: () => void
}

// While the page is still empty, the first steps sit right on it, so nobody has to wonder where to
// begin. They go away as soon as something is on the page.
export function StartHere({ onAddWords, onAddPhoto, onAddShape, onDraw }: StartHereProps) {
  const choices: { title: string; description: string; icon: LucideIcon; onClick: () => void }[] = [
    { title: t('Add words'), description: t('A heading in the middle of the page. Type to change the words.'), icon: Type, onClick: onAddWords },
    { title: t('Add a photo'), description: t('Pick a photo or picture from your computer to put on the page.'), icon: ImagePlus, onClick: onAddPhoto },
    { title: t('Add a shape'), description: t('Draw a rectangle, circle, star or arrow by dragging on the page.'), icon: Shapes, onClick: onAddShape },
    { title: t('Draw'), description: t('Draw and paint with a brush, like on paper.'), icon: Brush, onClick: onDraw },
  ]
  return (
    // Where there is hardly any height, it is flatter, between the panel buttons and the row of pages.
    <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-4 [@media(max-height:500px)]:pb-[84px] [@media(max-height:500px)]:pt-14">
      <div role="group" aria-label={t('Start here')} className="pointer-events-auto flex max-w-full flex-col items-center gap-3 rounded-2xl border border-line bg-surface/95 p-4 shadow-card backdrop-blur [@media(max-height:500px)]:gap-1 [@media(max-height:500px)]:p-2">
        <p className="text-[15px] font-semibold text-ink">{t('What goes on your page first?')}</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {choices.map(({ title, description, icon: Icon, onClick }) => (
            <Tooltip key={title} side="bottom" title={title} description={description}>
              <button
                type="button"
                onClick={onClick}
                className="flex h-[88px] w-[112px] flex-col items-center justify-center gap-2 rounded-xl [@media(max-height:500px)]:h-14 [@media(max-height:500px)]:gap-0.5 border border-line bg-surface text-[13px] font-medium text-ink transition-colors hover:border-accent hover:bg-accent-soft hover:text-accent"
              >
                <Icon size={26} strokeWidth={1.75} className="text-accent" />
                {title}
              </button>
            </Tooltip>
          ))}
        </div>
      </div>
    </div>
  )
}
