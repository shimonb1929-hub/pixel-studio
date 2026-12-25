import { brushShapes, removeBrushShape, shapePreset, subscribeBrushShapes } from '../editor/brushShapes.ts'
import type { PushMode, PushSettings } from '../editor/push.ts'
import { Layers, X, Spline, CornerDownLeft, Undo2, AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalSpaceBetween, AlignStartHorizontal, AlignStartVertical, AlignVerticalSpaceBetween, BringToFront, Check, ChevronDown, ChevronLeft, ChevronRight, Circle, Contrast, Copy, Crosshair, Columns2, Combine, SquareSplitHorizontal, FlipHorizontal2, FlipVertical2, Group, Lasso, LayoutGrid, Link, LockOpen, Minus, Pentagon, Plus, RectangleHorizontal, RectangleVertical, RotateCcw, RotateCw, Scan, SendToBack, Square, SquareDashed, SquareMinus, SquarePlus, SquareRoundCorner, SquareSlash, Star, Trash2, ImageDown, WrapText, CircleOff, BetweenHorizontalStart, Shapes, Ungroup, Unlink, WandSparkles, Sparkles, SquaresExclude, SquaresIntersect, SquaresSubtract, SquaresUnite, Table2, ChartColumnBig, CalendarDays, QrCode, type LucideIcon, Droplet, Blend, Box, FolderDown, Hexagon, Palette, MapPin, Brush, Focus, Cloud, File, Image, Equal, MoveHorizontal, MoveVertical } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  BRUSH_PRESETS,
  describeOpacity,
  describeSize,
  describeSmoothing,
  describeSoftness,
  ERASER_PRESETS,
  sameSettings,
  sizeToSlider,
  sliderToSize,
  type BrushPreset,
  type BrushSettings,
  type CopyBrush,
} from '../editor/brushes.ts'
import type { BoxChange } from '../editor/arrange.ts'
import type { LineUpEdge } from '../editor/organize.ts'
import type { CombineMode } from '../editor/combine.ts'
import { signedDecimalInput, formatInUnit, pixelsToUnit, unitToPixels, useUnit, type Unit } from '../editor/units.ts'
import { MAX_LAYER_SIDE } from '../editor/document.ts'
import { UnitPicker } from './UnitPicker.tsx'
import { unitShort } from './unitWords.ts'
import { MAX_EDGE_CHANGE, type SelectionMode, type SelectionShape } from '../editor/selection.ts'
import type { MatchSide } from '../editor/matchSize.ts'
import { READY_SHAPES, readyShape, type ReadyShape } from '../editor/readyShapes.ts'
import type { ShapeType, TextWrap, TextWrapMode, ToolId } from '../editor/types.ts'
import { ALT_LABEL, arrowStep } from '../keys.ts'
import { TEXT_KINDS, type TextKind } from '../text/presets.ts'
import { toolInfo } from '../tools.ts'
import { StrokePreview } from './StrokePreview.tsx'
import { FadeBar } from './FadeOptions.tsx'
import type { HideBrush, HideMode } from '../editor/hide.ts'
import { BlurBackgroundBar } from './BlurBackgroundBar.tsx'
import type { BlurBackgroundControls } from '../ai/useBlurBackground.ts'
import { photoToolsFor, type PhotoTool } from './photoToolList.ts'
import { Tooltip } from './Tooltip.tsx'
import { Button, Slider } from './ui.tsx'
import { inSentence, live, msg, t } from '../i18n/i18n.ts'
import { useScrollRow } from '../hooks/useScrollRow.ts'

interface PaintOptionsProps {
  erasing: boolean
  settings: BrushSettings
  presetId: string | null
  color: string
  onChange: (settings: BrushSettings, presetId: string | null) => void
  // Makes a brush shape from what is picked. Missing when nothing is picked.
  onMakeBrush?: () => void
}

// Your own brush shapes as brushes, kept up to date.
function useOwnBrushes(): BrushPreset[] {
  const shapes = useSyncExternalStore(subscribeBrushShapes, brushShapes)
  return useMemo(() => shapes.map(shapePreset), [shapes])
}

function PaintOptions({ erasing, settings, presetId, color, onChange, onMakeBrush }: PaintOptionsProps) {
  const own = useOwnBrushes()
  const presets = erasing ? ERASER_PRESETS : [...BRUSH_PRESETS, ...own]
  const preset = presets.find((p) => p.id === presetId)
  const changed = preset !== undefined && !sameSettings(preset.settings, settings)
  const mode = erasing ? 'erase' : 'paint'
  const set = (patch: Partial<BrushSettings>) => onChange({ ...settings, ...patch }, presetId)

  return (
    <>
      {erasing ? (
        <div role="radiogroup" aria-label={t("Ready-made erasers")} className="flex shrink-0 gap-1">
          {presets.map((p) => (
            <PresetTile key={p.id} preset={p} chosen={p.id === presetId} color={color} mode={mode} onChoose={() => onChange(p.settings, p.id)} />
          ))}
        </div>
      ) : (
        <BrushPicker presetId={presetId} color={color} onChoose={(p) => onChange(p.settings, p.id)} onMakeBrush={onMakeBrush} />
      )}

      <div className="h-9 w-px shrink-0 bg-line" />

      <Tooltip
        title={erasing ? t('Your eraser') : t('Your brush')}
        description={t("A sample of how it works right now. It changes as you move the sliders.")}
      >
        <div className="hidden h-[42px] w-[104px] shrink-0 items-center justify-center rounded-lg border border-line bg-white xl:flex">
          <StrokePreview settings={settings} color={sampleColor(settings, color)} mode={mode} width={96} height={36} maxSize={26} />
        </div>
      </Tooltip>

      <Slider
        className="w-28 shrink-0 xl:w-32"
        label={t("Size")}
        help={t("How thick the line is.")}
        value={sizeToSlider(settings.size)}
        display={`${settings.size} px`}
        note={describeSize(settings.size)}
        onChange={(position) => set({ size: sliderToSize(position) })}
      />
      <Slider
        className="w-24 shrink-0 xl:w-32"
        label={t("Softness")}
        help={t("How blurry the edge of the line is.")}
        pro="Hardness (the other way round)"
        value={settings.softness}
        display={`${Math.round(settings.softness * 100)}%`}
        note={describeSoftness(settings.softness)}
        onChange={(position) => set({ softness: Math.round(position * 100) / 100 })}
      />
      <Slider
        className="w-24 shrink-0 xl:w-32"
        label={t('Strength')}
        pro="Opacity"
        help={erasing ? t('How much paint the eraser removes.') : t('How solid the paint is. Lower lets what is underneath show through.')}
        value={settings.opacity}
        display={`${Math.round(settings.opacity * 100)}%`}
        note={describeOpacity(settings.opacity, erasing)}
        onChange={(position) => set({ opacity: Math.max(0.01, Math.round(position * 100) / 100) })}
      />
      <Slider
        className="w-24 shrink-0 xl:w-32"
        label={t("Steady hand")}
        help={t("Smooths out shaky lines, so your drawing looks clean and confident.")}
        value={settings.smoothing}
        display={`${Math.round(settings.smoothing * 100)}%`}
        note={describeSmoothing(settings.smoothing)}
        onChange={(position) => set({ smoothing: Math.round(position * 100) / 100 })}
      />

      {changed && (
        <Button
          variant="ghost"
          className="h-8 shrink-0 px-2.5 text-[13px]"
          onClick={() => onChange(preset.settings, preset.id)}
          tip={{ title: t('Reset {brush}', { brush: preset.name }), description: t('Put the sliders back to how {brush} started.', { brush: preset.name }) }}
        >
          <RotateCcw size={14} />
          {t('Reset')}
        </Button>
      )}
    </>
  )
}

// Light-and-shade brushes don't paint the chosen color, so their samples show light or shade instead.
function sampleColor(settings: BrushSettings, color: string): string {
  return settings.light === 'lighten' ? '#fcd34d' : settings.light === 'darken' ? '#344054' : color
}

function PresetTile({ preset, chosen, color, mode, big, onChoose }: { preset: BrushPreset; chosen: boolean; color: string; mode: 'paint' | 'erase'; big?: boolean; onChoose: () => void }) {
  return (
    <Tooltip title={preset.name} description={preset.description}>
      <button
        type="button"
        role="radio"
        aria-checked={chosen}
        aria-label={preset.name}
        onClick={onChoose}
        className={`flex flex-col items-center justify-center gap-0.5 rounded-lg transition-colors ${big ? 'h-[66px] w-[104px]' : 'h-[50px] w-[68px] xl:w-[74px]'} ${
          chosen ? 'bg-accent-soft text-accent ring-1 ring-accent/30' : 'text-ink-2 hover:bg-subtle hover:text-ink'
        }`}
      >
        <StrokePreview settings={preset.settings} color={sampleColor(preset.settings, color)} mode={mode} width={big ? 92 : 58} height={big ? 38 : 24} maxSize={big ? 22 : 14} />
        <span className={`font-medium ${big ? 'text-[12px]' : 'text-[11px]'}`}>{preset.name}</span>
      </button>
    </Tooltip>
  )
}

// All the ready-made brushes, in a panel that opens from one button, so the bar stays short as
// more brushes are added.
function BrushPicker({ presetId, color, onChoose, onMakeBrush }: { presetId: string | null; color: string; onChoose: (preset: BrushPreset) => void; onMakeBrush?: () => void }) {
  const { open, setOpen, position, setPosition, buttonRef, menuRef } = useFloatingMenu('[role="radio"][aria-checked="true"]', '[role="radio"]')
  const own = useOwnBrushes()
  const current = [...BRUSH_PRESETS, ...own].find((p) => p.id === presetId)
  const groups = [
    { title: t('For drawing'), presets: BRUSH_PRESETS.filter((p) => !p.kind || p.kind === 'draw') },
    { title: t('Paint and effects'), presets: BRUSH_PRESETS.filter((p) => p.kind === 'paint') },
    { title: t('Light and shade on photos'), presets: BRUSH_PRESETS.filter((p) => p.kind === 'light') },
    { title: t('Your brush shapes'), presets: own, own: true },
  ]
  return (
    <>
      <Tooltip title={t("Brushes")} description={t("Pick a ready-made brush: pencil, pen, marker, oil paint, splatter, drips and more.")}>
        <button
          ref={buttonRef}
          type="button"
          aria-label={t('Brushes: {brush}', { brush: current?.name ?? t('your own') })}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => {
            setPosition(null)
            setOpen(!open)
          }}
          className={`flex h-[50px] shrink-0 items-center gap-1.5 rounded-lg px-2 transition-colors ${open ? 'bg-subtle text-ink' : 'text-ink-2 hover:bg-subtle hover:text-ink'}`}
        >
          <span className="flex flex-col items-center gap-0.5">
            {current ? <StrokePreview settings={current.settings} color={sampleColor(current.settings, color)} mode="paint" width={58} height={24} maxSize={14} /> : <span className="h-6" />}
            <span className="text-[11px] font-medium">{current?.name ?? t('Your brush')}</span>
          </span>
          <ChevronDown size={14} />
        </button>
      </Tooltip>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="dialog"
            aria-label={t("Brushes")}
            onKeyDown={(event) => {
              // Arrow keys move between the brushes.
              const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="radio"]') ?? [])
              const index = items.indexOf(document.activeElement as HTMLElement)
              const step = arrowStep(event.key)
              if (step === 0) return
              event.preventDefault()
              event.stopPropagation()
              items[(index + step + items.length) % items.length]?.focus()
            }}
            className="fixed z-40 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-2xl border border-line bg-surface p-3 shadow-float"
            style={menuPlace(position)}
          >
            <div role="radiogroup" aria-label={t("Ready-made brushes")}>
              {groups.map((group) => (
                <div key={group.title}>
                  <p className="px-1 pb-1.5 pt-1 text-[11px] font-semibold uppercase tracking-wider text-ink-3">{group.title}</p>
                  <div className="grid w-fit grid-cols-3 gap-1.5 pb-1.5 min-[600px]:grid-cols-5">
                    {group.presets.map((p) => (
                      <div key={p.id} className="relative">
                        <PresetTile
                          preset={p}
                          chosen={p.id === presetId}
                          color={color}
                          mode="paint"
                          big
                          onChoose={() => {
                            setOpen(false)
                            setPosition(null)
                            onChoose(p)
                            buttonRef.current?.focus()
                          }}
                        />
                        {group.own && (
                          <Tooltip title={t('Remove brush')} description={t('Takes this brush shape away. Nothing you painted with it changes.')} className="absolute end-0.5 top-0.5 flex">
                            <button
                              type="button"
                              aria-label={t('Remove {name}', { name: p.name })}
                              onClick={() => p.settings.stamp && removeBrushShape(p.settings.stamp)}
                              className="flex h-5 w-5 items-center justify-center rounded-md text-ink-3 hover:bg-surface hover:text-ink"
                            >
                              <X size={12} />
                            </button>
                          </Tooltip>
                        )}
                      </div>
                    ))}
                    {group.own && onMakeBrush && (
                      <Tooltip title={t('Make a brush')} description={t('Turns what is picked on your design (a star, a leaf you drew, a word) into a brush that paints a trail of it.')}>
                        <button
                          type="button"
                          onClick={() => {
                            setOpen(false)
                            setPosition(null)
                            onMakeBrush()
                          }}
                          className="flex h-[66px] w-[104px] flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-line text-[12px] font-medium text-ink-2 transition-colors hover:bg-subtle hover:text-ink"
                        >
                          <Plus size={16} />
                          {t('Make a brush')}
                        </button>
                      </Tooltip>
                    )}
                  </div>
                  {group.own && own.length === 0 && !onMakeBrush && (
                    <p className="max-w-[540px] px-1 pb-2 text-[12px] text-ink-2">{t('Pick something on your design with Arrange, then come back here to make a brush from it.')}</p>
                  )}
                </div>
              ))}
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}

interface Choice<T extends string> {
  value: T
  label: string
  icon: LucideIcon
  description: string
}

// `compact` names only the chosen one on smaller screens; the others show their icon, and their
// name on hover.
function Segmented<T extends string>({ label, value, choices, compact, onChange }: { label: string; value: T | null; choices: Choice<T>[]; compact?: boolean; onChange: (value: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex shrink-0 gap-0.5 rounded-[10px] border border-line bg-subtle p-0.5">
      {choices.map((choice) => (
        <Tooltip key={choice.value} title={choice.label} description={choice.description}>
          <button
            type="button"
            role="radio"
            aria-checked={value === choice.value}
            aria-label={choice.label}
            onClick={() => onChange(choice.value)}
            className={`flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium transition-colors ${
              value === choice.value ? 'bg-surface text-ink shadow-sm' : 'text-ink-2 hover:text-ink'
            }`}
          >
            <choice.icon size={15} strokeWidth={1.9} />
            <span className={compact && value !== choice.value ? 'hidden 2xl:inline' : undefined}>{choice.label}</span>
          </button>
        </Tooltip>
      ))}
    </div>
  )
}

const SHAPES: Choice<SelectionShape>[] = live([
  { value: 'rectangle', label: msg('Rectangle'), icon: Square, description: msg('Drag to select a rectangle. Hold Shift while dragging for a perfect square.') },
  { value: 'ellipse', label: msg('Oval'), icon: Circle, description: msg('Drag to select an oval. Hold Shift while dragging for a perfect circle.') },
  { value: 'freehand', label: msg('Freehand'), icon: Lasso, description: msg('Draw around any shape by hand. Let go to close it.') },
  {
    value: 'magic',
    label: msg('Magic'),
    icon: WandSparkles,
    description: msg('Click a thing (a person, an animal, a house, a tree) and it is selected for you, right to its edges. Or drag a box around it. The first time, it takes a moment to get ready.'),
  },
  {
    value: 'color',
    label: msg('Same color'),
    icon: Droplet,
    description: msg('Click a color, and everything of a similar color is selected: a blue sky, a white wall, a green background. Professionals call this the Magic wand.'),
  },
  {
    value: 'paint',
    label: msg('Paint over'),
    icon: Brush,
    description: msg('Paint over the part you want, and the selection spreads by itself to its edges. Paint again to add more. Zoom in to paint small parts.'),
  },
])

const MODES: Choice<SelectionMode>[] = live([
  { value: 'replace', label: msg('New'), icon: Square, description: msg('Each drag starts a fresh selection.') },
  { value: 'add', label: msg('Add'), icon: SquarePlus, description: msg('Each drag adds to what is already selected. Tip: holding Shift does this too.') },
  {
    value: 'subtract',
    label: msg('Take away'),
    icon: SquareMinus,
    get description() {
      return t('Each drag removes from what is already selected. Tip: holding {alt} does this too.', { alt: ALT_LABEL })
    },
  },
])

export interface ColorSelectControls {
  tolerance: number
  onToleranceChange: (tolerance: number) => void
  // Only the parts touching the clicked spot, or that color everywhere.
  touching: boolean
  onTouchingChange: (touching: boolean) => void
}

export interface EdgeControls {
  // The edge being tried out, or null when the edge isn't being changed.
  editing: { soften: number; grow: number } | null
  start: () => void
  change: (change: { soften?: number; grow?: number }) => void
  apply: () => void
  cancel: () => void
}

export interface CopyBarControls {
  brush: CopyBrush
  onBrushChange: (brush: CopyBrush) => void
  aligned: boolean
  onAlignedChange: (aligned: boolean) => void
  // A spot to copy from has been clicked.
  picked: boolean
  pickAgain: () => void
}

// A button that stays pressed while its setting is on.
function OnOff({ on, icon: Icon, label, description, onChange }: { on: boolean; icon: LucideIcon; label: string; description: string; onChange: (on: boolean) => void }) {
  return (
    <Tooltip title={label} description={description}>
      <button
        type="button"
        aria-pressed={on}
        aria-label={label}
        onClick={() => onChange(!on)}
        className={`flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium transition-colors ${
          on ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-subtle hover:text-ink'
        }`}
      >
        <Icon size={15} />
        <span className="hidden xl:inline">{label}</span>
      </button>
    </Tooltip>
  )
}

// The edge sliders move a pixel at a time with the arrow keys.
const SOFTEN_MAX = 100
const GROW_MAX = Math.min(100, MAX_EDGE_CHANGE)

function describeEdge(soften: number, grow: number): string {
  if (soften === 0 && grow === 0) return t('Move a slider to see the new edge. The parts left out are dimmed.')
  return t('The dimmed parts are left out. Press Apply to keep the new edge.')
}

// Changing the edge of the selection: softer (feather), bigger (expand) or smaller (contract),
// seen on the design before it's kept.
function EdgeOptions({ controls, editing }: { controls: EdgeControls; editing: { soften: number; grow: number } }) {
  const { soften, grow } = editing
  const notYet = soften === 0 && grow === 0 ? t('Move a slider first.') : undefined
  return (
    <>
      <Slider
        className="w-44 shrink-0"
        label={t('Soften edge (Feather)')}
        help={t('Makes the edge of the selection fade out gently, so what you paint, delete, move or change blends in without a hard line.')}
        value={soften / SOFTEN_MAX}
        step={1 / SOFTEN_MAX}
        display={`${soften} px`}
        onChange={(position) => controls.change({ soften: Math.round(position * SOFTEN_MAX) })}
      />
      <Slider
        className="w-48 shrink-0"
        label={t('Grow or shrink (Expand, Contract)')}
        help={t('Moves the edge of the selection outward to take in a little more, or inward to leave a little out. Good for catching a thin edge that was missed.')}
        value={(grow / GROW_MAX + 1) / 2}
        origin={0.5}
        step={1 / (GROW_MAX * 2)}
        display={`${grow > 0 ? '+' : ''}${grow} px`}
        onChange={(position) => controls.change({ grow: Math.round((position * 2 - 1) * GROW_MAX) })}
      />
      <Hint>{describeEdge(soften, grow)}</Hint>
      <Button variant="ghost" className="h-8 shrink-0 px-3 text-[13px]" onClick={controls.cancel} tip={{ title: t('Cancel'), shortcut: 'Esc', description: t('Keep the edge as it was.') }}>
        {t('Cancel')}
      </Button>
      <Button variant="primary" className="h-8 shrink-0 px-3.5 text-[13px]" disabled={!!notYet} onClick={controls.apply} tip={{ title: t('Apply'), shortcut: 'Enter', description: t('Keep the new edge. You can undo it.'), note: notYet }}>
        <Check size={15} />
        {t('Apply')}
      </Button>
    </>
  )
}

function describeColorReach(tolerance: number): string {
  if (tolerance < 0.02) return t('Only exactly the same color gets selected.')
  if (tolerance < 0.25) return t('Selects very similar colors. Good for flat areas and drawings.')
  if (tolerance < 0.6) return t('Selects somewhat similar colors too. Good for photos.')
  return t('Selects almost any color. Be careful, it may select a lot.')
}

function ColorSelectOptions({ controls, painting }: { controls: ColorSelectControls; painting: boolean }) {
  return (
    <>
      <Slider
        className="w-36 shrink-0"
        label={t('Similar colors')}
        help={t('How different a color can be and still get selected. Low picks only one exact color; high picks more. Professionals call this Tolerance.')}
        value={controls.tolerance}
        display={`${Math.round(controls.tolerance * 100)}%`}
        note={describeColorReach(controls.tolerance)}
        onChange={(position) => controls.onToleranceChange(Math.round(position * 100) / 100)}
      />
      {!painting && <OnOff
        on={controls.touching}
        icon={Link}
        label={t('Only touching')}
        description={t('When on, only the part connected to where you click is selected. When off, that color is selected everywhere on the design. Professionals call this Contiguous.')}
        onChange={controls.onTouchingChange}
      />}
    </>
  )
}

// Copy paint: the spot to copy from, the brush, and whether the copy follows along.
function CopyOptions({ controls }: { controls: CopyBarControls }) {
  const { brush } = controls
  return (
    <>
      <Slider
        className="w-32 shrink-0"
        label={t('Size')}
        help={t('How wide the brush is.')}
        note={describeSize(brush.size)}
        value={sizeToSlider(brush.size)}
        display={`${brush.size} px`}
        onChange={(position) => controls.onBrushChange({ ...brush, size: sliderToSize(position) })}
      />
      <Slider
        className="w-28 shrink-0"
        label={t('Softness')}
        help={t('How gently the copy fades into what is around it. Soft edges hide the join.')}
        note={describeSoftness(brush.softness)}
        value={brush.softness}
        display={`${Math.round(brush.softness * 100)}%`}
        onChange={(position) => controls.onBrushChange({ ...brush, softness: Math.round(position * 100) / 100 })}
      />
      <Slider
        className="w-28 shrink-0"
        label={t('Strength')}
        help={t('How fully the copy covers what is there. Lower lets some of the old picture show through, for a gentle blend.')}
        value={brush.opacity}
        display={`${Math.round(brush.opacity * 100)}%`}
        onChange={(position) => controls.onBrushChange({ ...brush, opacity: Math.max(0.01, Math.round(position * 100) / 100) })}
      />
      <Divider />
      <OnOff
        on={controls.aligned}
        icon={Link}
        label={t('Follow along (Aligned)')}
        description={t('When on, the copy keeps following your brush from one stroke to the next, as if the two were tied together. When off, every new stroke starts copying from the spot you picked.')}
        onChange={controls.onAlignedChange}
      />
      <BarButton
        icon={MapPin}
        label={t('New spot')}
        title={t('Copy from a new spot')}
        description={t('Pick another part of the photo to copy from: click it next. Tip: holding {alt} and clicking does this too.', { alt: ALT_LABEL })}
        disabledReason={controls.picked ? undefined : t('Click the part you want to copy first.')}
        onClick={controls.pickAgain}
      />
      <Hint>{controls.picked ? t('Paint where the copy should go. The cross shows what is being copied.') : t('Click the part of your photo you want to copy.')}</Hint>
    </>
  )
}

export interface SelectionCommands {
  hasSelection: boolean
  selectAll: () => void
  deselect: () => void
  invert: () => void
  mainThing: () => void
  sky: () => void
  fill: () => void
  remove: () => void
  toNewLayer: () => void
  center: () => void
}

// On or off: when the selected part of a picture is moved, AI fills the gap it leaves behind.
function FillGapToggle({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <Tooltip
      title={t('Fill the gap')}
      description={t('When on, moving the selected part of a photo fills the place it came from with what is around it, as if it was never there. When off, that place is left see-through.')}
    >
      <button
        type="button"
        aria-pressed={on}
        aria-label={t('Fill the gap')}
        onClick={() => onChange(!on)}
        className={`flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium transition-colors ${
          on ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-subtle hover:text-ink'
        }`}
      >
        <Sparkles size={15} />
        <span className="hidden xl:inline">{t('Fill the gap')}</span>
      </button>
    </Tooltip>
  )
}

// `roomy` buttons show their word only on very wide screens, where the bar has room for it.
function BarButton({
  icon: Icon,
  label,
  title,
  description,
  disabledReason,
  roomy,
  onClick,
}: {
  icon: LucideIcon
  label: string
  title?: string
  description: string
  disabledReason?: string
  roomy?: boolean
  onClick: () => void
}) {
  return (
    <Button
      variant="ghost"
      aria-label={title ?? label}
      className="h-8 shrink-0 px-2 text-[12px]"
      disabled={!!disabledReason}
      onClick={onClick}
      tip={{ title: title ?? label, description, note: disabledReason }}
    >
      <Icon size={15} />
      <span className={roomy ? 'hidden 2xl:inline' : 'hidden xl:inline'}>{label}</span>
    </Button>
  )
}

const Divider = () => <div className="h-9 w-px shrink-0 bg-line" />

function SelectOptions({
  shape,
  mode,
  commands,
  colorSelect,
  edge,
  onShapeChange,
  onModeChange,
}: {
  shape: SelectionShape
  mode: SelectionMode
  commands: SelectionCommands
  colorSelect: ColorSelectControls
  edge: EdgeControls
  onShapeChange: (shape: SelectionShape) => void
  onModeChange: (mode: SelectionMode) => void
}) {
  const nothing = commands.hasSelection ? undefined : t('Select an area first.')
  if (edge.editing) return <EdgeOptions controls={edge} editing={edge.editing} />
  return (
    <>
      <Segmented label={t("Shape")} value={shape} choices={SHAPES} compact onChange={onShapeChange} />
      {(shape === 'color' || shape === 'paint') && <ColorSelectOptions controls={colorSelect} painting={shape === 'paint'} />}
      <Segmented label={t("When you drag")} value={mode} choices={MODES} onChange={onModeChange} />
      <Divider />
      <div className="flex shrink-0 items-center">
        <BarButton icon={Focus} label={t('Main thing')} title={t('Select main thing')} description={t('AI finds what your design or photo is mostly of and selects it right to its edges. Press Swap after it to select the background.')} onClick={commands.mainThing} />
        <BarButton icon={Cloud} label={t('Sky')} title={t('Select the sky')} description={t('Finds the sky, clouds and all, and selects it, so you can change just the sky with Adjust. Press Swap after it to select everything but the sky.')} onClick={commands.sky} />
        <BarButton icon={SquareDashed} label={t("All")} title={t("Select all")} description={t("Select the whole design.")} onClick={commands.selectAll} />
        <BarButton icon={SquareSlash} roomy label={t("Let go")} description={t('Stop selecting (Deselect), so the whole design can be changed again. Nothing in your design changes.')} disabledReason={nothing} onClick={commands.deselect} />
        <BarButton icon={Contrast} label={t("Swap")} title={t("Select everything else")} description={t("Swap what is selected and what is not.")} onClick={commands.invert} />
        <BarButton
          icon={Blend}
          label={t('Edge')}
          title={t('Soften, grow or shrink the edge')}
          description={t('Make the edge of the selection soft so changes blend in (Feather), or move it out or in a little (Expand, Contract). You see the new edge before you keep it.')}
          disabledReason={nothing}
          onClick={edge.start}
        />
      </div>

    </>
  )
}

export interface ArrangeBarControls {
  // What the handles are on: a whole object, the selected part, several things picked together,
  // or one thing kept together. Null when nothing can be arranged.
  // Its size and top-left corner before turning, in pixels. `place` sets any of them, or the angle.
  target: {
    kind: 'object' | 'part' | 'many' | 'group'
    name: string
    width: number
    height: number
    x: number
    y: number
    angle: number
    place: (change: BoxChange) => void
  } | null
  // The design's pixels per inch, for showing sizes in inches, centimeters or millimeters.
  ppi: number
  // Why nothing can be arranged, in plain words.
  blocked: string | null
  // The selected layer is locked; the bar offers to unlock it.
  locked: boolean
  // A locked photo's name: its photo tools still work.
  photoName?: string
  // Something picked is kept together, so it can be taken apart.
  kept: boolean
  keepProportions: boolean
  onKeepProportions: (keep: boolean) => void
  flip: (axis: 'horizontal' | 'vertical') => void
  rotate90: (direction: 1 | -1) => void
  center: () => void
  // One step toward the front or the back.
  forward: () => void
  backward: () => void
  remove: () => void
  unlock: () => void
  keepTogether: () => void
  takeApart: () => void
  // Set when a chart or code is picked: opens it, to change its numbers or its link.
  changeMade?: { kind: 'chart' | 'code'; run: () => void }
  tidyUp: () => void
  lineUp: (edge: LineUpEdge) => void
  spreadOut: (axis: 'x' | 'y') => void
  // Makes several things as wide, as tall, or as big as the biggest of them.
  matchSize: (side: MatchSide) => void
  // Copies of what is picked in a row, a grid, around a circle or mirrored (pro: Repeat).
  makeCopies: () => void
  // Set when exactly two shapes are picked: shapes in between them.
  stepsBetween?: () => void
  // Building a shape from the pieces of overlapping ones, and splitting them all apart.
  buildShape?: () => void
  splitCrossing?: () => void
  // Set when only shapes and words are picked: bending them as one, giving them a side, changing all
  // their colors, and saving them as logo files.
  logo?: { bend: () => void; side: () => void; colors: () => void; files: () => void }
  // Set when one photo or drawing is picked: AI makes everything around the main thing see-through.
  removeBackground?: () => void
  cropPhoto?: () => void
  swapPhoto?: () => void
  // Makes the photo the background.
  fillPage?: () => void
  // Set when one photo is picked over a shape or words: puts it inside them, right where it is.
  putInside?: { name: string; put: () => void }
  // Set when one photo or drawing is picked: AI keeps the main thing sharp and blurs what's behind
  // it. While that's being tried out, `blurSession` holds its slider and the bar shows only that.
  blurBackground?: () => void
  blurSession?: BlurBackgroundControls | null
  // Set when one photo or drawing is picked: makes sharp shapes out of it (pro: Image Trace).
  turnIntoShapes?: () => void
  // Set when one photo is picked: turns it so its lines are level.
  straighten?: () => void
  moveCorners?: () => void
  // Set when one photo is picked: makes a photo of a page look scanned.
  cleanScan?: () => void
  // Set when one picture or shape is picked: whether text flows around it, and how.
  textWrap?: TextWrapControls
  // Set when only photos are picked: how round their corners are, 0 (square) to 1.
  round?: { value: number; circle: boolean; onChange: (round: number) => void; onCircle: () => void }
  // Set with one photo or drawing picked: open Bigger and sharper, or Words from a picture.
  upscale?: () => void
  findWords?: () => void
  // Set when several things are picked: makes one shape out of them, or says why it can't.
  combine?: (mode: CombineMode) => void
  combineBlocked?: string | null
  // Set when one text and one shape are picked: runs the words along the shape's edge.
  alongShape?: () => void
  // With a selected part: whether moving it fills the gap it leaves.
  fillGap: boolean
  onFillGap: (on: boolean) => void
}

export interface TextWrapControls {
  value: TextWrap | null
  // Off, or a way for text to flow around it.
  onMode: (mode: TextWrapMode | null) => void
  // The space kept free around it, in design pixels; `done` is false while a slider is being dragged.
  onGap: (gap: number) => void
  // The most space the slider gives.
  maxGap: number
  ppi: number
}

export type CropShape = 'free' | 'original' | 'square' | 'portrait' | 'wide'

export interface CropControls {
  width: number
  height: number
  ppi: number
  shape: CropShape
  onShape: (shape: CropShape) => void
  changed: boolean
  apply: () => void
  reset: () => void
  // The name of the photo being cropped on its own, or null when the whole design is.
  photo: string | null
  // Choosing between just the picked photo and the whole design. Missing when no photo is picked.
  choosePhoto?: (only: boolean) => void
  // Puts the frame around the whole photo, bringing back parts cropped away before.
  showWhole?: () => void
}

function Readout({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <Tooltip title={title} description={description}>
      <span dir="auto" className="shrink-0 cursor-default whitespace-nowrap rounded-lg bg-subtle px-2.5 py-1.5 text-[12px] font-medium tabular-nums text-ink">{children}</span>
    </Tooltip>
  )
}

// How much the arrow keys change a number box: one pixel, a tenth of an inch or centimeter, one
// millimeter. Shift makes the step ten times bigger.
const UNIT_STEP: Record<Unit, number> = { px: 1, in: 0.1, cm: 0.1, mm: 1 }

interface NumberBoxProps {
  label: string
  description: string
  // The number shown, already in the chosen unit.
  value: string
  // Written after the number, like "wide" or "°".
  suffix: string
  step: number
  // Typed numbers outside these are left alone, as if nothing was typed; the arrow keys stop at them.
  min?: number
  max?: number
  onCommit: (value: number) => void
}

// A number you can type over. It's kept when you press Enter or click away, and Esc puts back what
// was there. The arrow keys change it a step at a time.
function NumberBox({ label, description, value, suffix, step, min, max, onCommit }: NumberBoxProps) {
  const [draft, setDraft] = useState<string | null>(null)
  // Set by Esc, so leaving the box then doesn't keep what was typed.
  const cancelled = useRef(false)
  const commit = (text: string) => {
    setDraft(null)
    if (cancelled.current) {
      cancelled.current = false
      return
    }
    const number = Number(text)
    if (text === '' || text === '.' || !Number.isFinite(number) || text === value) return
    if ((min !== undefined && number < min) || (max !== undefined && number > max)) return
    onCommit(number)
  }
  const within = (number: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, number))
  return (
    <Tooltip title={label} description={description}>
      <label className="relative flex items-center">
        <input
          aria-label={label}
          dir="ltr"
          inputMode="decimal"
          value={draft ?? value}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setDraft(signedDecimalInput(e.target.value))}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              e.currentTarget.blur()
            } else if (e.key === 'Escape') {
              e.preventDefault()
              e.stopPropagation()
              cancelled.current = true
              e.currentTarget.blur()
            } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault()
              const by = (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1)
              const next = Math.round((Number(draft ?? value) + by) * 1000) / 1000
              setDraft(null)
              onCommit(within(next))
            }
          }}
          className="h-8 w-full rounded-lg border border-transparent bg-subtle pe-10 ps-2 text-[12px] font-medium tabular-nums text-ink outline-none transition-colors hover:border-line focus:border-accent focus:bg-surface"
        />
        <span className="pointer-events-none absolute end-2 text-[11px] text-ink-3">{suffix}</span>
      </label>
    </Tooltip>
  )
}

// Size, place and angle of what's picked. The bar shows the size; a click opens boxes to type an
// exact size, place and angle, in the unit chosen there.
function SizeMenu({ target, ppi, showAngle }: { target: NonNullable<ArrangeBarControls['target']>; ppi: number; showAngle: boolean }) {
  const { open, setOpen, position, setPosition, buttonRef, menuRef } = useFloatingMenu('input')
  const [unit] = useUnit()
  const shown = (pixels: number) => formatInUnit(pixels, unit, ppi)
  const toPixels = (value: number) => unitToPixels(value, unit, ppi)
  const step = UNIT_STEP[unit]
  const short = unitShort(unit)
  const smallest = pixelsToUnit(1, unit, ppi) || undefined
  const biggest = pixelsToUnit(MAX_LAYER_SIDE, unit, ppi)
  const heading = 'px-0.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-ink-3'
  return (
    <>
      <Tooltip
        title={t('Size')}
        description={t('How big it is. Click to type an exact size, place and angle, in pixels, inches, centimeters or millimeters.')}
      >
        <button
          ref={buttonRef}
          type="button"
          aria-label={t('Size and place')}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => {
            setPosition(null)
            setOpen(!open)
          }}
          className={`flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 text-[12px] font-medium tabular-nums transition-colors ${open ? 'bg-line text-ink' : 'bg-subtle text-ink hover:bg-line'}`}
        >
          <span dir="ltr">
            {shown(target.width)} × {shown(target.height)} {short}
          </span>
          <ChevronDown size={13} className="text-ink-3" />
        </button>
      </Tooltip>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="dialog"
            aria-label={t('Size and place')}
            className="fixed z-40 w-64 overflow-y-auto space-y-3 rounded-xl border border-line bg-surface p-3 shadow-float"
            style={menuPlace(position)}
          >
            <div>
              <p className={heading}>{t('Size')}</p>
              <div className="grid grid-cols-2 gap-2">
                <NumberBox
                  label={t('Width')}
                  description={t('How wide it is, in {unit}. Type a number and press Enter. With Keep shape on, the height changes to match.', { unit: short })}
                  value={shown(target.width)}
                  suffix={t('wide')}
                  step={step}
                  min={smallest}
                  max={biggest}
                  onCommit={(value) => target.place({ width: Math.max(1, toPixels(value)) })}
                />
                <NumberBox
                  label={t('Height')}
                  description={t('How tall it is, in {unit}. Type a number and press Enter. With Keep shape on, the width changes to match.', { unit: short })}
                  value={shown(target.height)}
                  suffix={t('tall')}
                  step={step}
                  min={smallest}
                  max={biggest}
                  onCommit={(value) => target.place({ height: Math.max(1, toPixels(value)) })}
                />
              </div>
            </div>
            <div>
              <p className={heading}>{t('Place')}</p>
              <div className="grid grid-cols-2 gap-2">
                <NumberBox
                  label={t('From the left')}
                  description={t('How far its left edge is from the left edge of your design, in {unit}.', { unit: short })}
                  value={shown(target.x)}
                  suffix={t('left')}
                  step={step}
                  onCommit={(value) => target.place({ x: toPixels(value) })}
                />
                <NumberBox
                  label={t('From the top')}
                  description={t('How far its top edge is from the top edge of your design, in {unit}.', { unit: short })}
                  value={shown(target.y)}
                  suffix={t('top')}
                  step={step}
                  onCommit={(value) => target.place({ y: toPixels(value) })}
                />
              </div>
            </div>
            <div className="flex items-end gap-2">
              {showAngle && (
                <div className="flex-1">
                  <p className={heading}>{t('Angle')}</p>
                  <NumberBox
                    label={t('Angle')}
                    description={t('How far it is turned, in degrees. Type a number and press Enter, or hold Shift while turning to go in neat 15° steps.')}
                    value={String(target.angle)}
                    suffix="°"
                    step={1}
                    onCommit={(value) => target.place({ angle: value })}
                  />
                </div>
              )}
              <div className="flex-1">
                <p className={heading}>{t('Measure in')}</p>
                <UnitPicker className="h-8 w-full rounded-lg border border-line px-2 text-[12px]" />
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}

const LINE_UPS: { edge: LineUpEdge; label: string; name: string; icon: LucideIcon }[] = live([
  { edge: 'left', label: msg('Left edges'), name: msg('Line up left edges'), icon: AlignStartVertical },
  { edge: 'center', label: msg('Centers'), name: msg('Line up centers'), icon: AlignCenterVertical },
  { edge: 'right', label: msg('Right edges'), name: msg('Line up right edges'), icon: AlignEndVertical },
  { edge: 'top', label: msg('Tops'), name: msg('Line up tops'), icon: AlignStartHorizontal },
  { edge: 'middle', label: msg('Middles'), name: msg('Line up middles'), icon: AlignCenterHorizontal },
  { edge: 'bottom', label: msg('Bottoms'), name: msg('Line up bottoms'), icon: AlignEndHorizontal },
])

// Lining up, as a small menu of pictures: with each other for several things, with the page for one.
// A menu that floats under its button. The bar scrolls sideways, so the menu sits above the page
// instead of inside the bar. A click elsewhere, Esc or a window resize closes it.
// `focusFirst` lists where the keyboard starts, best first.
function useFloatingMenu(...focusFirst: string[]) {
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (!open) return
    const anchor = buttonRef.current?.getBoundingClientRect()
    const menu = menuRef.current?.getBoundingClientRect()
    if (!anchor || !menu) return
    setPosition({ left: Math.min(Math.max(8, anchor.left), window.innerWidth - menu.width - 8), top: anchor.bottom + 6 })
  }, [open])

  // Once it's in place (and can take focus), the first choice is ready for the keyboard.
  useEffect(() => {
    if (!open || !position) return
    for (const selector of focusFirst) {
      const choice = menuRef.current?.querySelector<HTMLElement>(selector)
      if (choice) return choice.focus()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, position])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (menuRef.current?.contains(target) || buttonRef.current?.contains(target)) return
      // A number being typed is kept, as it is when clicking away anywhere else.
      if (menuRef.current?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur()
      setOpen(false)
    }
    // Esc closes just the menu, before anything else hears it (it would let go of what's picked).
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      // In a number box, Esc first puts back what was there; the next Esc closes the menu.
      if (event.target instanceof HTMLInputElement && menuRef.current?.contains(event.target) && document.activeElement === event.target) return
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
      buttonRef.current?.focus()
    }
    const close = () => setOpen(false)
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('resize', close)
    }
  }, [open])

  return { open, setOpen, position, setPosition, buttonRef, menuRef }
}

// Up and Down go through the choices of an open menu.
function arrowThrough(event: ReactKeyboardEvent, menu: HTMLElement | null) {
  const choices = Array.from(menu?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])
  const index = choices.indexOf(document.activeElement as HTMLElement)
  const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
  if (step === 0 || choices.length === 0) return
  event.preventDefault()
  event.stopPropagation()
  choices[(index + step + choices.length) % choices.length]?.focus()
}

// Where the menu goes. What doesn't fit above the bottom of a small screen is reached by scrolling.
function menuPlace(position: { left: number; top: number } | null): CSSProperties {
  if (!position) return { left: 0, top: 0, visibility: 'hidden' }
  return { ...position, maxHeight: `calc(100dvh - ${position.top + 8}px)` }
}

const COMBINES: { mode: CombineMode; label: string; description: string; icon: LucideIcon }[] = live([
  { mode: 'join', label: msg('Join'), description: msg('Make them one shape, as if they were melted together.'), icon: SquaresUnite },
  { mode: 'cut', label: msg('Cut out'), description: msg('The shapes on top cut their shape out of the bottom one, like a cookie cutter.'), icon: SquaresSubtract },
  { mode: 'overlap', label: msg('Overlap'), description: msg('Keep only the part where they all overlap.'), icon: SquaresIntersect },
  { mode: 'apart', label: msg('Apart'), description: msg('Keep everything except where they overlap, which becomes a hole.'), icon: SquaresExclude },
])

// The smart one-click helpers for a picked photo, in one small menu so the bar stays calm however
// many there are. Each one says what it does, and none changes anything until it's kept.
function PhotoToolsMenu({ name, tools }: { name: string; tools: PhotoTool[] }) {
  const { open, setOpen, position, setPosition, buttonRef, menuRef } = useFloatingMenu('[role="menuitem"]')
  return (
    <>
      <Tooltip
        title={t('Photo tools')}
        description={t('Everything for “{name}”: crop it, swap it for another photo, straighten it, remove or blur the background and more.', { name })}
      >
        <button
          ref={buttonRef}
          type="button"
          aria-label={t('Photo tools')}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => {
            setPosition(null)
            setOpen(!open)
          }}
          className={`flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[12px] font-medium transition-colors ${open ? 'bg-subtle text-ink' : 'text-ink-2 hover:bg-subtle hover:text-ink'}`}
        >
          <WandSparkles size={15} />
          <span className="hidden xl:inline">{t('Photo tools')}</span>
          <ChevronDown size={13} />
        </button>
      </Tooltip>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={t('Photo tools')}
            onKeyDown={(event) => arrowThrough(event, menuRef.current)}
            className="fixed z-40 w-80 overflow-y-auto rounded-xl border border-line bg-surface p-1.5 shadow-float"
            style={menuPlace(position)}
          >
            {tools.map(({ icon: Icon, label, description, run }) => (
              // Two lines of the description fit in the menu; the tip shows all of it.
              <Tooltip key={label} title={label} description={description} className="flex">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false)
                    setPosition(null)
                    run()
                  }}
                  className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-start outline-none hover:bg-subtle focus-visible:bg-subtle"
                >
                  <Icon size={16} className="mt-0.5 shrink-0 text-ink-2" />
                  <span className="flex flex-col gap-0.5">
                    <span className="text-[13px] font-medium text-ink">{label}</span>
                    <span className="line-clamp-2 text-[12px] leading-snug text-ink-3">{description}</span>
                  </span>
                </button>
              </Tooltip>
            ))}
          </div>,
          document.body,
        )}
    </>
  )
}

// Making one shape out of several: a small menu of pictures, each saying what it does.
function CombineMenu({ blocked, onCombine, onBuild, onSplit }: { blocked: string | null; onCombine: (mode: CombineMode) => void; onBuild?: () => void; onSplit?: () => void }) {
  const { open, setOpen, position, setPosition, buttonRef, menuRef } = useFloatingMenu('[role="menuitem"]:not([disabled])')
  const item = 'flex flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[11px] font-medium text-ink-2 outline-none hover:bg-subtle hover:text-ink focus-visible:bg-subtle focus-visible:text-ink disabled:pointer-events-none disabled:opacity-40'
  return (
    <>
      <Tooltip title={t('Make one shape')} description={t('Join the picked shapes into one, cut one out of another, or keep just where they overlap. The new shape looks like the bottom one, and stays sharp at any size.')}>
        <button
          ref={buttonRef}
          type="button"
          aria-label={t('Make one shape')}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => {
            setPosition(null)
            setOpen(!open)
          }}
          className={`flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[12px] font-medium transition-colors ${open ? 'bg-subtle text-ink' : 'text-ink-2 hover:bg-subtle hover:text-ink'}`}
        >
          <SquaresUnite size={15} />
          <span className="hidden xl:inline">{t('Make one shape')}</span>
          <ChevronDown size={13} />
        </button>
      </Tooltip>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={t('Make one shape')}
            onKeyDown={(event) => {
              const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? [])
              const index = items.indexOf(document.activeElement as HTMLElement)
              const step = arrowStep(event.key)
              if (step === 0 || items.length === 0) return
              event.preventDefault()
              event.stopPropagation()
              items[(index + step + items.length) % items.length]?.focus()
            }}
            className="fixed z-40 w-72 overflow-y-auto rounded-xl border border-line bg-surface p-2 shadow-float"
            style={menuPlace(position)}
          >
            {blocked && <p role="note" className="px-1 pb-2 text-[12px] leading-snug text-ink-2">{blocked}</p>}
            <div className="grid grid-cols-4 gap-1">
              {COMBINES.map(({ mode, label, description, icon: Icon }) => (
                <Tooltip key={mode} title={label} description={description} className="flex">
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!!blocked}
                    onClick={() => {
                      setOpen(false)
                      setPosition(null)
                      onCombine(mode)
                    }}
                    className={`${item} flex-1`}
                  >
                    <Icon size={18} />
                    {label}
                  </button>
                </Tooltip>
              ))}
            </div>
            <div className="mt-1 flex flex-col gap-0.5 border-t border-line pt-1">
              {[
                { run: onBuild, label: t('Build a shape'), description: t('Brush over the pieces you want to make them one shape, and take away the rest. Best for logos.'), icon: Combine },
                { run: onSplit, label: t('Split where they cross'), description: t('Every piece where the shapes cross becomes a shape of its own, to color or move.'), icon: SquareSplitHorizontal },
              ].map(({ run, label, description, icon: Icon }) => (
                <Tooltip key={label} title={label} description={description} className="flex">
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!!blocked}
                    onClick={() => {
                      setOpen(false)
                      setPosition(null)
                      run?.()
                    }}
                    className="flex flex-1 items-center gap-2.5 rounded-lg px-2.5 py-2 text-start text-[13px] font-medium text-ink outline-none hover:bg-subtle focus-visible:bg-subtle disabled:pointer-events-none disabled:opacity-40"
                  >
                    <Icon size={16} className="shrink-0 text-ink-2" />
                    {label}
                  </button>
                </Tooltip>
              ))}
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}

// Everything for working on a whole logo at once.
function LogoMenu({ logo }: { logo: NonNullable<ArrangeBarControls['logo']> }) {
  const { open, setOpen, position, setPosition, buttonRef, menuRef } = useFloatingMenu('[role="menuitem"]')
  const items = [
    { run: logo.colors, label: t('Change all colors'), description: t('Try colors that go together on everything picked, mix them up, or slide them all at once.'), icon: Palette },
    { run: logo.bend, label: t('Bend together'), description: t('Bends the words and shapes as one: an arch, a wave, a bulge and more.'), icon: Spline },
    { run: logo.side, label: t('3D side'), description: t('Makes it look like a thick solid block, or gives it a long shadow.'), icon: Box },
    { run: logo.files, label: t('Save logo files'), description: t('All the files shops and websites ask for, in one zip: full color, black, white, one color and small icons.'), icon: FolderDown },
  ]
  return (
    <>
      <Tooltip title={t('Logo')} description={t('Work on everything picked as one logo: change all its colors, bend it, give it a 3D side, and save every file it needs.')}>
        <button
          ref={buttonRef}
          type="button"
          aria-label={t('Logo')}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => {
            setPosition(null)
            setOpen(!open)
          }}
          className={`flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[12px] font-medium transition-colors ${open ? 'bg-subtle text-ink' : 'text-ink-2 hover:bg-subtle hover:text-ink'}`}
        >
          <Hexagon size={15} />
          <span className="hidden xl:inline">{t('Logo')}</span>
          <ChevronDown size={13} />
        </button>
      </Tooltip>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={t('Logo')}
            onKeyDown={(event) => {
              const all = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])
              const step = arrowStep(event.key)
              if (step === 0 || all.length === 0) return
              event.preventDefault()
              event.stopPropagation()
              all[(all.indexOf(document.activeElement as HTMLElement) + step + all.length) % all.length]?.focus()
            }}
            className="fixed z-40 flex w-60 flex-col gap-0.5 overflow-y-auto rounded-xl border border-line bg-surface p-1.5 shadow-float"
            style={menuPlace(position)}
          >
            {items.map(({ run, label, description, icon: Icon }) => (
              <Tooltip key={label} title={label} description={description} className="flex">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false)
                    setPosition(null)
                    run()
                  }}
                  className="flex flex-1 items-center gap-2.5 rounded-lg px-2.5 py-2 text-start text-[13px] font-medium text-ink outline-none hover:bg-subtle focus-visible:bg-subtle"
                >
                  <Icon size={16} className="shrink-0 text-ink-2" />
                  {label}
                </button>
              </Tooltip>
            ))}
          </div>,
          document.body,
        )}
    </>
  )
}

const WRAPS: { mode: TextWrapMode | null; label: string; description: string; icon: LucideIcon }[] = live([
  { mode: null, label: msg('Off'), description: msg('Text runs over or under it, as if it were not there.'), icon: CircleOff },
  { mode: 'shape', label: msg('Its shape'), description: msg('Text hugs its outline: round text edges beside a circle, and close around what is left of a photo with its background removed.'), icon: Shapes },
  { mode: 'box', label: msg('Its box'), description: msg('Text keeps out of the rectangle it sits in, in straight lines.'), icon: Square },
  { mode: 'jump', label: msg('Above and below'), description: msg('Text stops above it and goes on below it, with nothing beside it.'), icon: BetweenHorizontalStart },
])

const SOME_ROUND = 0.2

// Round corners on photos: three ready choices, and a slider for anything in between.
function RoundMenu({ controls: { value, circle, onChange, onCircle } }: { controls: NonNullable<ArrangeBarControls['round']> }) {
  const { open, setOpen, position, setPosition, buttonRef, menuRef } = useFloatingMenu('[role="menuitemradio"][aria-checked="true"]', '[role="menuitemradio"]')
  const choices = [
    { id: 'square', label: t('Square corners'), description: t('The corners as they were.'), radius: 0, on: value === 0, run: () => onChange(0) },
    { id: 'round', label: t('Rounded'), description: t('Softly rounded corners.'), radius: 5, on: value > 0 && !circle, run: () => onChange(SOME_ROUND) },
    { id: 'circle', label: t('Circle'), description: t('Cut to a circle around its main thing. Crop it to show another part.'), radius: 9, on: circle, run: onCircle },
  ]
  return (
    <>
      <Tooltip title={t('Round corners')} description={t('Round the corners of a photo a little or a lot, or make it a circle. Change it or take it off any time.')}>
        <button
          ref={buttonRef}
          type="button"
          aria-label={t('Round corners')}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => {
            setPosition(null)
            setOpen(!open)
          }}
          className={`flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[12px] font-medium transition-colors ${open || value > 0 ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-subtle hover:text-ink'}`}
        >
          <SquareRoundCorner size={15} />
          <span className="hidden 2xl:inline">{t('Round corners')}</span>
          <ChevronDown size={13} />
        </button>
      </Tooltip>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={t('Round corners')}
            onKeyDown={(event) => {
              const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])
              const index = items.indexOf(document.activeElement as HTMLElement)
              if (index < 0) return
              const step = arrowStep(event.key)
              if (step === 0) return
              event.preventDefault()
              event.stopPropagation()
              items[(index + step + items.length) % items.length]?.focus()
            }}
            className="fixed z-40 w-72 rounded-xl border border-line bg-surface p-2 shadow-float"
            style={{ left: position?.left ?? 0, top: position?.top ?? 0, visibility: position ? 'visible' : 'hidden' }}
          >
            <div className="grid grid-cols-3 gap-1">
              {choices.map(({ id, label, description, radius, on, run }) => (
                <Tooltip key={id} title={label} description={description} className="flex">
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={on}
                    onClick={run}
                    className={`flex flex-1 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-center text-[11px] font-medium leading-tight outline-none focus-visible:bg-subtle ${on ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-subtle hover:text-ink'}`}
                  >
                    <svg width={20} height={20} viewBox="0 0 20 20" aria-hidden>
                      <rect x={1} y={1} width={18} height={18} rx={radius} fill="none" stroke="currentColor" strokeWidth={1.75} />
                    </svg>
                    {label}
                  </button>
                </Tooltip>
              ))}
            </div>
            <Slider
              className="px-1 pb-1 pt-3"
              label={t('How round')}
              help={t('How round the corners are. All the way right makes the short sides fully round, like a pill.')}
              pro="Corner Radius"
              value={value}
              display={`${Math.round(value * 100)}%`}
              onChange={(position) => onChange(Math.round(position * 100) / 100)}
            />
          </div>,
          document.body,
        )}
    </>
  )
}

// Text flowing around a picture or shape (text wrap): a small menu of ways, and the space kept free.
function TextWrapMenu({ controls }: { controls: TextWrapControls }) {
  const { open, setOpen, position, setPosition, buttonRef, menuRef } = useFloatingMenu('[role="menuitemradio"][aria-checked="true"]')
  const [unit] = useUnit()
  const on = !!controls.value
  const item = 'flex flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-center text-[11px] font-medium leading-tight outline-none focus-visible:bg-subtle'
  const gap = controls.value?.gap ?? 0
  return (
    <>
      <Tooltip
        title={t('Text around it (text wrap)')}
        description={t('Make text in a box flow around this, instead of running over or under it. It works on text in a box: drag a box with the Text tool.')}
      >
        <button
          ref={buttonRef}
          type="button"
          aria-label={t('Text around it')}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => {
            setPosition(null)
            setOpen(!open)
          }}
          className={`flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[12px] font-medium transition-colors ${open || on ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-subtle hover:text-ink'}`}
        >
          <WrapText size={15} />
          <span className="hidden 2xl:inline">{t('Text around it')}</span>
          <ChevronDown size={13} />
        </button>
      </Tooltip>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={t('Text around it')}
            onKeyDown={(event) => {
              const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])
              const index = items.indexOf(document.activeElement as HTMLElement)
              if (index < 0) return
              const step = arrowStep(event.key)
              if (step === 0) return
              event.preventDefault()
              event.stopPropagation()
              items[(index + step + items.length) % items.length]?.focus()
            }}
            className="fixed z-40 w-80 overflow-y-auto rounded-xl border border-line bg-surface p-2 shadow-float"
            style={menuPlace(position)}
          >
            <p className="px-1 pb-2 text-[12px] leading-snug text-ink-2">{t('How text in a box flows around it:')}</p>
            <div className="grid grid-cols-4 gap-1">
              {WRAPS.map(({ mode, label, description, icon: Icon }) => {
                const chosen = (controls.value?.mode ?? null) === mode
                return (
                  <Tooltip key={mode ?? 'off'} title={label} description={description} className="flex">
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={chosen}
                      onClick={() => controls.onMode(mode)}
                      className={`${item} flex-1 ${chosen ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-subtle hover:text-ink'}`}
                    >
                      <Icon size={18} />
                      {label}
                    </button>
                  </Tooltip>
                )
              })}
            </div>
            {on && (
              <Slider
                className="px-1 pb-1 pt-3"
                label={t('Space around')}
                help={t('How much empty space is kept between it and the text.')}
                value={gap / controls.maxGap}
                display={`${formatInUnit(gap, unit, controls.ppi)} ${unitShort(unit)}`}
                onChange={(position) => controls.onGap(Math.round(position * controls.maxGap))}
              />
            )}
          </div>,
          document.body,
        )}
    </>
  )
}

function LineUpMenu({ several, onLineUp, onSpread, onMatch }: { several: boolean; onLineUp: (edge: LineUpEdge) => void; onSpread: (axis: 'x' | 'y') => void; onMatch: (side: MatchSide) => void }) {
  const { open, setOpen, position, setPosition, buttonRef, menuRef } = useFloatingMenu('[role="menuitem"]')

  function choose(run: () => void) {
    setOpen(false)
    setPosition(null)
    run()
  }

  const item = 'flex flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[11px] font-medium text-ink-2 outline-none hover:bg-subtle hover:text-ink focus-visible:bg-subtle focus-visible:text-ink'
  return (
    <>
      <Tooltip
        title={t("Line up")}
        description={several ? t('Line the picked things up with each other by an edge or the middle, space them evenly, or make them the same size.') : t('Move it to an edge or the middle of the page.')}
      >
        <button
          ref={buttonRef}
          type="button"
          aria-label={t("Line up")}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => {
            setPosition(null)
            setOpen(!open)
          }}
          className={`flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[12px] font-medium transition-colors ${open ? 'bg-subtle text-ink' : 'text-ink-2 hover:bg-subtle hover:text-ink'}`}
        >
          <AlignStartVertical size={15} />
          <span className="hidden xl:inline">{t('Line up')}</span>
          <ChevronDown size={13} />
        </button>
      </Tooltip>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={t("Line up")}
            onKeyDown={(event) => {
              // Arrow keys move between the choices.
              const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])
              const index = items.indexOf(document.activeElement as HTMLElement)
              const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0
              if (step === 0) return
              event.preventDefault()
              event.stopPropagation()
              items[(index + step + items.length) % items.length]?.focus()
            }}
            className="fixed z-40 w-60 overflow-y-auto rounded-xl border border-line bg-surface p-2 shadow-float"
            style={menuPlace(position)}
          >
            <p className="px-1 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-3">{several ? t('Line up their') : t('Move to the page’s')}</p>
            {/* Left stays on the left in every language. */}
            <div dir="ltr" className="grid grid-cols-3 gap-1">
              {LINE_UPS.map(({ edge, label, name, icon: Icon }) => {
                const words = several ? label : PAGE_PLACES[edge]
                return (
                  <button key={edge} type="button" role="menuitem" aria-label={several ? name : t('Move to {place}', { place: inSentence(words) })} onClick={() => choose(() => onLineUp(edge))} className={item}>
                    <Icon size={18} />
                    {words}
                  </button>
                )
              })}
            </div>
            {several && (
              <>
                <p className="px-1 pb-1.5 pt-2.5 text-[11px] font-semibold uppercase tracking-wider text-ink-3">{t('Even gaps')}</p>
                <div className="grid grid-cols-2 gap-1">
                  <button type="button" role="menuitem" aria-label={t("Space evenly across")} onClick={() => choose(() => onSpread('x'))} className={item}>
                    <AlignHorizontalSpaceBetween size={18} />
                    {t('Across')}
                  </button>
                  <button type="button" role="menuitem" aria-label={t("Space evenly down")} onClick={() => choose(() => onSpread('y'))} className={item}>
                    <AlignVerticalSpaceBetween size={18} />
                    {t('Down')}
                  </button>
                </div>
                <p className="px-1 pb-1.5 pt-2.5 text-[11px] font-semibold uppercase tracking-wider text-ink-3">{t('Same size as the biggest')}</p>
                <div className="grid grid-cols-3 gap-1">
                  <button type="button" role="menuitem" aria-label={t('Same width')} onClick={() => choose(() => onMatch('width'))} className={item}>
                    <MoveHorizontal size={18} />
                    {t('Width')}
                  </button>
                  <button type="button" role="menuitem" aria-label={t('Same height')} onClick={() => choose(() => onMatch('height'))} className={item}>
                    <MoveVertical size={18} />
                    {t('Height')}
                  </button>
                  <button type="button" role="menuitem" aria-label={t('Same size')} onClick={() => choose(() => onMatch('both'))} className={item}>
                    <Equal size={18} />
                    {t('Both')}
                  </button>
                </div>
              </>
            )}
          </div>,
          document.body,
        )}
    </>
  )
}

const PAGE_PLACES: Record<LineUpEdge, string> = live({
  left: msg('Left edge'),
  center: msg('Center'),
  right: msg('Right edge'),
  top: msg('Top'),
  middle: msg('Middle'),
  bottom: msg('Bottom'),
})

// The smart helpers for a picked photo. They show for a locked photo too (an opened picture starts
// locked), since none of them moves it by accident.
function PhotoTools({ controls, name }: { controls: ArrangeBarControls; name: string }) {
  const tools = photoToolsFor(controls, name)
  // "Fill the page" alone is no reason for a menu.
  return tools.some((tool) => tool.id !== 'fill') ? <PhotoToolsMenu name={name} tools={tools} /> : null
}

// Turning and mirroring: four choices behind one button, so the bar stays short.
function TurnMenu({ several, onFlip, onTurn }: { several: boolean; onFlip: (axis: 'horizontal' | 'vertical') => void; onTurn: (direction: 1 | -1) => void }) {
  const { open, setOpen, position, setPosition, buttonRef, menuRef } = useFloatingMenu('[role="menuitem"]')
  const choices: { icon: LucideIcon; title: string; description: string; run: () => void }[] = [
    { icon: RotateCcw, title: t('Turn left'), description: several ? t('Turn them a quarter turn to the left.') : t('Turn it a quarter turn to the left.'), run: () => onTurn(-1) },
    { icon: RotateCw, title: t('Turn right'), description: several ? t('Turn them a quarter turn to the right.') : t('Turn it a quarter turn to the right.'), run: () => onTurn(1) },
    // The icon names describe the mirror line: a vertical line flips left to right.
    { icon: FlipVertical2, title: t('Flip left to right'), description: several ? t('Mirror them, so the left side becomes the right side.') : t('Mirror it, so the left side becomes the right side.'), run: () => onFlip('horizontal') },
    { icon: FlipHorizontal2, title: t('Flip upside down'), description: several ? t('Mirror them top to bottom, so the top becomes the bottom.') : t('Mirror it top to bottom, so the top becomes the bottom.'), run: () => onFlip('vertical') },
  ]
  return (
    <>
      <Tooltip title={t('Turn and flip')} description={several ? t('Turn them a quarter turn, or mirror them.') : t('Turn it a quarter turn, or mirror it. To turn it freely, drag its round handle.')}>
        <button
          ref={buttonRef}
          type="button"
          aria-label={t('Turn and flip')}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => {
            setPosition(null)
            setOpen(!open)
          }}
          className={`flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[12px] font-medium transition-colors ${open ? 'bg-subtle text-ink' : 'text-ink-2 hover:bg-subtle hover:text-ink'}`}
        >
          <RotateCw size={15} />
          <span className="hidden xl:inline">{t('Turn and flip')}</span>
          <ChevronDown size={13} />
        </button>
      </Tooltip>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={t('Turn and flip')}
            onKeyDown={(event) => arrowThrough(event, menuRef.current)}
            className="fixed z-40 w-52 overflow-y-auto rounded-xl border border-line bg-surface p-1.5 shadow-float"
            style={menuPlace(position)}
          >
            {choices.map(({ icon: Icon, title, description, run }) => (
              <Tooltip key={title} side="right" title={title} description={description} className="flex">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false)
                    run()
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-start text-[13px] text-ink outline-none hover:bg-subtle focus-visible:bg-subtle"
                >
                  <Icon size={16} className="shrink-0 text-ink-2" />
                  {title}
                </button>
              </Tooltip>
            ))}
          </div>,
          document.body,
        )}
    </>
  )
}

function ArrangeOptions({ controls }: { controls: ArrangeBarControls }) {
  const { target } = controls
  if (controls.blurSession) return <BlurBackgroundBar controls={controls.blurSession} />
  if (!target) {
    return (
      <>
        {controls.blocked && <Hint>{controls.blocked}</Hint>}
        {controls.locked && (
          <Button variant="secondary" className="h-8 shrink-0 px-3 text-[13px]" onClick={controls.unlock} tip={{ title: t('Unlock'), description: t('Let this layer be picked and moved again.') }}>
            <LockOpen size={15} />
            {t('Unlock')}
          </Button>
        )}
        {controls.locked && controls.photoName !== undefined && <PhotoTools controls={controls} name={controls.photoName} />}
      </>
    )
  }
  const part = target.kind === 'part'
  const several = target.kind === 'many' || target.kind === 'group'
  return (
    <>
      {several && (
        <Readout
          title={target.kind === 'group' ? t('{name} (kept together)', { name: target.name }) : target.name}
          description={
            target.kind === 'group'
              ? t('These are kept together, so they are picked and moved as one. Double-click a part on your design to change just it.')
              : t('They move, resize and turn together. Hold Shift and click to add or take away one. Click empty paper to let go.')
          }
        >
          <span dir="auto">{target.name}</span>
        </Readout>
      )}
      <SizeMenu target={target} ppi={controls.ppi} showAngle={!several} />
      {!several && (
        <Readout title={t("Angle")} description={t("How far it is turned. Hold Shift while turning to go in neat 15° steps.")}>
          {target.angle}°
        </Readout>
      )}
      <Divider />
      {several && (
        <>
          <div className="flex shrink-0 items-center">
            {controls.changeMade &&
              (controls.changeMade.kind === 'chart' ? (
                <BarButton icon={ChartColumnBig} label={t('Change the chart')} title={t('Change the chart')} description={t('Change its names and numbers, or show them another way. It stays where it is.')} onClick={controls.changeMade.run} />
              ) : (
                <BarButton icon={QrCode} label={t('Change the code')} title={t('Change the code')} description={t('Change the link, number or words inside it. It stays where it is.')} onClick={controls.changeMade.run} />
              ))}
            {controls.kept ? (
              <BarButton icon={Ungroup} label={t("Take apart")} title={t("Take apart")} description={t("Let the parts be picked and moved on their own again.")} onClick={controls.takeApart} />
            ) : (
              <BarButton icon={Group} label={t("Keep together")} title={t("Keep together")} description={t("Make them one thing: from now on, a click on any part picks them all. Double-click a part to change just it.")} onClick={controls.keepTogether} />
            )}
            {target.kind === 'many' && <BarButton icon={LayoutGrid} label={t("Tidy up")} title={t("Tidy up")} description={t("Put them in a neat row or column, with even gaps, lined up through their middles.")} onClick={controls.tidyUp} />}
            {target.kind === 'many' && <LineUpMenu several onLineUp={controls.lineUp} onSpread={controls.spreadOut} onMatch={controls.matchSize} />}
            {controls.combine && <CombineMenu blocked={controls.combineBlocked ?? null} onCombine={controls.combine} onBuild={controls.buildShape} onSplit={controls.splitCrossing} />}
            {controls.alongShape && (
              <BarButton icon={Spline} label={t('Along the shape')} title={t('Along the shape')} description={t('The words follow the edge of the shape picked with them, like words around a round badge. The shape stays; delete it if you want only the words.')} onClick={controls.alongShape} />
            )}
          </div>
          <Divider />
        </>
      )}
      {controls.logo && <LogoMenu logo={controls.logo} />}
      <TurnMenu several={several} onFlip={controls.flip} onTurn={controls.rotate90} />
      {!several && (
        <Tooltip
          title={t("Keep shape")}
          description={t("When on, dragging a corner keeps the same shape, so nothing gets squashed or stretched. Hold Shift while dragging to do the opposite. The side handles always stretch.")}
        >
          <button
            type="button"
            aria-pressed={controls.keepProportions}
            aria-label={t("Keep shape")}
            onClick={() => controls.onKeepProportions(!controls.keepProportions)}
            className={`flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium transition-colors ${
              controls.keepProportions ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-subtle hover:text-ink'
            }`}
          >
            {controls.keepProportions ? <Link size={15} /> : <Unlink size={15} />}
            <span className="hidden xl:inline">{t('Keep shape')}</span>
          </button>
        </Tooltip>
      )}
      {part && <FillGapToggle on={controls.fillGap} onChange={controls.onFillGap} />}
      <Divider />
      <div className="flex shrink-0 items-center">
        <BarButton
          icon={Crosshair}
          label={t("Center")}
          title={t("Center on design")}
          description={part ? t('Move the selected part so it sits exactly in the middle of your design.') : several ? t('Move them so they sit exactly in the middle of your design.') : t('Move it so it sits exactly in the middle of your design.')}
          onClick={controls.center}
        />
        {!part && target.kind !== 'many' && <LineUpMenu several={false} onLineUp={controls.lineUp} onSpread={controls.spreadOut} onMatch={controls.matchSize} />}
        {!part && (
          <BarButton
            icon={Copy}
            roomy
            label={t('Copies')}
            title={t('Make copies')}
            description={several ? t('Make copies of them in a row, a grid or around a circle, or a mirror image beside them. You see them before you keep them.') : t('Make copies of it in a row, a grid or around a circle, or a mirror image beside it. You see them before you keep them.')}
            onClick={controls.makeCopies}
          />
        )}
        {!part && controls.stepsBetween && (
          <BarButton
            icon={Layers}
            roomy
            label={t('Steps')}
            title={t('Steps between')}
            description={t('Shapes in between the two picked ones, slowly turning one into the other: place, size, color and shape. You see them before you keep them.')}
            onClick={controls.stepsBetween}
          />
        )}
        {controls.round && <RoundMenu controls={controls.round} />}
        {controls.textWrap && <TextWrapMenu controls={controls.textWrap} />}
        <PhotoTools controls={controls} name={target.name} />
        {controls.putInside && (
          <BarButton
            icon={ImageDown}
            label={t('Put inside')}
            title={t('Put inside “{name}”', { name: controls.putInside.name })}
            roomy
            description={t('Put this photo inside “{name}” below it, right where it is now, so it only shows inside. You can still slide it and change its size there.', { name: controls.putInside.name })}
            onClick={controls.putInside.put}
          />
        )}
        {!part && (
          <>
            <BarButton icon={BringToFront} label={t("Forward")} title={t("Bring forward")} description={several ? t('Move them one step toward the front.') : t('Move “{name}” one step toward the front, over the thing above it.', { name: target.name })} onClick={controls.forward} />
            <BarButton icon={SendToBack} label={t("Backward")} title={t("Send backward")} description={several ? t('Move them one step toward the back.') : t('Move “{name}” one step toward the back, behind the thing below it.', { name: target.name })} onClick={controls.backward} />
            <BarButton icon={Trash2} label={t("Delete")} title={t("Delete")} description={several ? t('Remove them from your design. You can undo this.') : t('Remove “{name}” from your design. You can undo this.', { name: target.name })} onClick={controls.remove} />
          </>
        )}
      </div>
    </>
  )
}

const SHAPE_TYPES: Choice<ShapeType>[] = live([
  { value: 'rectangle', label: msg('Rectangle'), icon: Square, description: msg('Rectangles and squares. Round their corners in the Shape panel.') },
  { value: 'ellipse', label: msg('Oval'), icon: Circle, description: msg('Ovals and circles. Hold Shift while drawing for a perfect circle.') },
  { value: 'polygon', label: msg('Polygon'), icon: Pentagon, description: msg('Triangles, hexagons and more. Choose the number of sides in the Shape panel.') },
  { value: 'star', label: msg('Star'), icon: Star, description: msg('Stars with as many points as you like.') },
  { value: 'line', label: msg('Line'), icon: Minus, description: msg('Straight lines, with an arrow head if you like. Hold Shift to keep them straight.') },
])

// Hearts, speech bubbles, arrows and more, drawn small so each one shows itself.
function ReadyShapesMenu({ value, asked, onOpened, onChange }: { value: string | null; asked: boolean; onOpened: () => void; onChange: (id: string) => void }) {
  const { open, setOpen, position, setPosition, buttonRef, menuRef } = useFloatingMenu('[aria-checked="true"]', '[role="menuitemradio"]')
  // Search can open it too.
  useEffect(() => {
    if (!asked) return
    onOpened()
    setPosition(null)
    setOpen(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked])
  const picked = value ? readyShape(value) : null
  return (
    <>
      <Tooltip title={t('More shapes')} description={t('Hearts, speech bubbles, arrows, badges and more. Pick one, then drag on the page to draw it.')}>
        <button
          ref={buttonRef}
          type="button"
          aria-label={picked ? t('More shapes: {name}', { name: t(picked.name) }) : t('More shapes')}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => {
            setPosition(null)
            setOpen(!open)
          }}
          className={`flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] border px-2.5 text-[12px] font-medium transition-colors ${picked ? 'border-accent bg-accent-soft text-accent' : open ? 'border-line bg-subtle text-ink' : 'border-line text-ink-2 hover:bg-subtle hover:text-ink'}`}
        >
          {picked ? <ReadyShapeIcon shape={picked} size={16} /> : <Shapes size={15} strokeWidth={1.9} />}
          {picked ? t(picked.name) : t('More shapes')}
          <ChevronDown size={13} />
        </button>
      </Tooltip>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={t('More shapes')}
            onKeyDown={(event) => {
              const choices = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])
              const index = choices.indexOf(document.activeElement as HTMLElement)
              const forward = document.documentElement.dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight'
              const back = document.documentElement.dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft'
              const step = event.key === 'ArrowDown' || event.key === forward ? 1 : event.key === 'ArrowUp' || event.key === back ? -1 : 0
              if (step === 0 || choices.length === 0) return
              event.preventDefault()
              event.stopPropagation()
              choices[(index + step + choices.length) % choices.length]?.focus()
            }}
            className="fixed z-40 max-h-[calc(100dvh-10rem)] w-[21rem] max-w-[calc(100vw-1rem)] overflow-y-auto rounded-xl border border-line bg-surface p-3 shadow-float"
            style={{ left: position?.left ?? 0, top: position?.top ?? 0, visibility: position ? 'visible' : 'hidden' }}
          >
            {READY_SHAPES.map((group) => (
              <div key={group.id} role="group" aria-label={t(group.name)} className="mb-3 last:mb-0">
                <div className="mb-1 px-1 text-[11px] font-medium text-ink-3">{t(group.name)}</div>
                <div className="grid grid-cols-6 gap-1">
                  {group.shapes.map((shape) => (
                    <Tooltip key={shape.id} title={t(shape.name)} description={t('Drag on the page to draw it. Hold Shift to keep its proportions.')} className="flex">
                      <button
                        type="button"
                        role="menuitemradio"
                        aria-checked={shape.id === value}
                        aria-label={t(shape.name)}
                        onClick={() => {
                          setOpen(false)
                          setPosition(null)
                          onChange(shape.id)
                        }}
                        className={`flex h-11 w-full items-center justify-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-accent ${shape.id === value ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-subtle hover:text-ink'}`}
                      >
                        <ReadyShapeIcon shape={shape} size={26} />
                      </button>
                    </Tooltip>
                  ))}
                </div>
              </div>
            ))}
          </div>,
          document.body,
        )}
    </>
  )
}

function ReadyShapeIcon({ shape, size }: { shape: ReadyShape; size: number }) {
  return (
    <svg width={size} height={size} viewBox="-2 -2 104 110" aria-hidden>
      <path d={shape.d} fill="currentColor" fillRule="evenodd" />
    </svg>
  )
}

const CROP_SHAPES: Choice<CropShape>[] = live([
  { value: 'free', label: msg('Free'), icon: Scan, description: msg('Any shape you like.') },
  { value: 'original', label: msg('Original'), icon: RectangleHorizontal, description: msg('The same shape your design has now.') },
  { value: 'square', label: msg('Square'), icon: Square, description: msg('A perfect square, good for profile pictures and square posts.') },
  { value: 'portrait', label: '4:5', icon: RectangleVertical, description: msg('A little taller than wide, good for social posts.') },
  { value: 'wide', label: '16:9', icon: RectangleHorizontal, description: msg('Wide like a TV screen, good for slides and video thumbnails.') },
])

const CROP_WHATS: Choice<'photo' | 'design'>[] = live([
  { value: 'photo', label: msg('This photo'), icon: Image, description: msg('Crop only the picked photo. The rest of your design stays as it is.') },
  { value: 'design', label: msg('Whole design'), icon: File, description: msg('Crop the whole design, with everything on it.') },
])

function CropOptions({ controls }: { controls: CropControls }) {
  const [unit] = useUnit()
  const { photo, choosePhoto, showWhole } = controls
  const shown = (pixels: number) => formatInUnit(pixels, unit, controls.ppi)
  const notYet = controls.changed ? undefined : t('Drag the frame first.')
  return (
    <>
      {choosePhoto && <Segmented label={t('What to crop')} value={photo === null ? 'design' : 'photo'} choices={CROP_WHATS} compact onChange={(what) => choosePhoto(what === 'photo')} />}
      <Segmented label={t("Crop shape")} value={controls.shape} choices={CROP_SHAPES} compact={!!choosePhoto} onChange={controls.onShape} />
      <Readout title={t("New size")} description={photo === null ? t('How big your design will be after cropping, in {unit}.', { unit: unitShort(unit) }) : t('How big the photo will be after cropping, in {unit}.', { unit: unitShort(unit) })}>
        <span dir="ltr">
          {shown(controls.width)} × {shown(controls.height)} {unitShort(unit)}
        </span>
      </Readout>
      <Divider />
      {showWhole && (
        <Button variant="ghost" className="h-8 shrink-0 px-3 text-[13px]" onClick={showWhole} tip={{ title: t('Whole photo'), description: t('Put the frame around the whole photo. Parts that were cropped away before come back.') }}>
          {t('Whole photo')}
        </Button>
      )}
      <Button variant="ghost" className="h-8 shrink-0 px-3 text-[13px]" disabled={!controls.changed} onClick={controls.reset} tip={{ title: t('Start over'), shortcut: 'Esc', description: photo === null ? t('Put the frame back around the whole design.') : t('Put the frame back where it was.'), note: notYet }}>
        {t('Start over')}
      </Button>
      <Button variant="primary" className="h-8 shrink-0 px-3.5 text-[13px]" disabled={!controls.changed} onClick={controls.apply} tip={{ title: t('Crop'), shortcut: 'Enter', description: photo === null ? t('Cut the design down to the frame. You can undo this.') : t('Keep only what is in the frame. Nothing is lost: crop it again any time to show another part.'), note: notYet }}>
        <Check size={15} />
        {t('Crop')}
      </Button>
    </>
  )
}

export interface AdjustControls {
  // What will change, like “Layer 1”, or why nothing can.
  target: string | null
  blocked: string | null
  changed: boolean
  comparing: boolean
  onCompare: (on: boolean) => void
  apply: () => void
  cancel: () => void
}

function AdjustOptions({ controls }: { controls: AdjustControls }) {
  if (controls.blocked) return <Hint>{controls.blocked}</Hint>
  const notYet = controls.changed ? undefined : t('Pick a look or move a slider first.')
  const stopComparing = () => controls.onCompare(false)
  return (
    <>
      <Readout
        title={t("What changes")}
        description={t("Adjustments change the selected layer, or only the selected part of it. To change another layer, pick it in the Layers panel.")}
      >
        {controls.target}
      </Readout>
      <Divider />
      <Tooltip title={t("Compare")} description={t("Press and hold to see how it looked before. You can also press and hold on your design.")} note={notYet}>
        <button
          type="button"
          aria-label={t("Hold to compare")}
          aria-pressed={controls.comparing}
          aria-disabled={!controls.changed || undefined}
          onPointerDown={(event) => {
            if (!controls.changed || event.button !== 0) return
            event.currentTarget.setPointerCapture(event.pointerId)
            controls.onCompare(true)
          }}
          onPointerUp={stopComparing}
          onPointerCancel={stopComparing}
          onLostPointerCapture={stopComparing}
          className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium text-ink-2 transition-colors hover:bg-subtle hover:text-ink aria-disabled:cursor-not-allowed aria-disabled:opacity-45 aria-disabled:hover:bg-transparent aria-pressed:bg-accent-soft aria-pressed:text-accent"
        >
          <Columns2 size={15} />
          {t('Hold to compare')}
        </button>
      </Tooltip>
      <Button variant="ghost" className="h-8 shrink-0 px-3 text-[13px]" disabled={!controls.changed} onClick={controls.cancel} tip={{ title: t('Cancel'), shortcut: 'Esc', description: t('Put it back the way it was.'), note: notYet }}>
        {t('Cancel')}
      </Button>
      <Button variant="primary" className="h-8 shrink-0 px-3.5 text-[13px]" disabled={!controls.changed} onClick={controls.apply} tip={{ title: t('Apply'), shortcut: 'Enter', description: t('Keep the new look. You can undo it.'), note: notYet }}>
        <Check size={15} />
        {t('Apply')}
      </Button>
    </>
  )
}

// The Pen's settings: finishing a path while drawing, or changing the picked point.
export interface PenBarControls {
  drawing: boolean
  pointCount: number
  canClose: boolean
  selectedPoint: { smooth: boolean; round: number | null } | null
  roundCorner: (round: number) => void
  finish: () => void
  close: () => void
  removeLast: () => void
  setSmooth: (smooth: boolean) => void
  deletePoint: () => void
}

const POINT_KINDS: Choice<'sharp' | 'smooth'>[] = live([
  { value: 'sharp', label: msg('Sharp corner'), icon: Pentagon, description: msg('The lines meet at a point, like the corner of a star. Tip: double-click a point to switch.') },
  { value: 'smooth', label: msg('Smooth curve'), icon: Spline, description: msg('The line flows through the point in a round curve. Drag its round handles to change how it bends.') },
])

function PenOptions({ controls }: { controls: PenBarControls }) {
  if (controls.drawing) {
    return (
      <>
        <Button
          variant="secondary"
          className="h-8 shrink-0 px-3 text-[13px]"
          disabled={!controls.canClose}
          onClick={controls.close}
          tip={{ title: t('Close shape'), description: t('Join the last point to the first, making a closed shape that is filled with color. Clicking the first point does this too.'), note: controls.canClose ? undefined : t('Place at least three points first.') }}
        >
          <Pentagon size={15} />
          {t('Close shape')}
        </Button>
        <Button
          variant="ghost"
          className="h-8 shrink-0 px-3 text-[13px]"
          onClick={controls.removeLast}
          tip={{ title: t('Take back last point'), shortcut: 'Backspace', description: t('Remove the point you placed last, and keep drawing from the one before.') }}
        >
          <Undo2 size={15} />
          {t('Last point')}
        </Button>
        <Button
          variant="primary"
          className="h-8 shrink-0 px-3.5 text-[13px]"
          onClick={controls.finish}
          tip={{ title: t('Finish'), shortcut: 'Enter', description: t('Stop here and keep it as an open line, like a curve or a wave. Clicking the last point again does this too.') }}
        >
          <CornerDownLeft size={15} />
          {t('Finish')}
        </Button>
        <Hint>
          {controls.pointCount < 2
            ? t('Click to place the next point, or press and drag to make the line curve.')
            : t('Keep clicking to add points. Click the first point to close the shape, or press Enter to finish a line.')}
        </Hint>
      </>
    )
  }
  if (controls.selectedPoint) {
    return (
      <>
        <Segmented label={t("Point")} value={controls.selectedPoint.smooth ? 'smooth' : 'sharp'} choices={POINT_KINDS} onChange={(kind) => controls.setSmooth(kind === 'smooth')} />
        {controls.selectedPoint.round !== null && (
          <Slider
            className="w-44 shrink-0"
            label={t('Round this corner')}
            help={t('How round just this corner is. The other corners stay as they are.')}
            value={controls.selectedPoint.round}
            display={`${Math.round(controls.selectedPoint.round * 100)}%`}
            onChange={(value) => controls.roundCorner(Math.round(value * 100) / 100)}
          />
        )}
        <Button variant="ghost" className="h-8 shrink-0 px-3 text-[13px]" onClick={controls.deletePoint} tip={{ title: t('Delete point'), shortcut: 'Delete', description: t('Take this point out. The lines on either side join up.') }}>
          <Trash2 size={15} />
          {t('Delete point')}
        </Button>
        <Hint>{t('Drag the point to move it, or its round handles to change the curve. Hold {key} on a handle to bend one side only.', { key: ALT_LABEL })}</Hint>
      </>
    )
  }
  // Nothing is being drawn and no point is picked: the hint over the page says what to do.
  return null
}

function describeTolerance(tolerance: number): string {
  if (tolerance < 0.02) return t('Only exactly the same color gets filled.')
  if (tolerance < 0.25) return t('Fills very similar colors. Good for flat areas and drawings.')
  if (tolerance < 0.6) return t('Fills somewhat similar colors too. Good for photos.')
  return t('Fills almost any color. Be careful, it may fill a lot.')
}

function Hint({ children }: { children: ReactNode }) {
  return <p className="min-w-64 text-[13px] leading-snug text-ink-2">{children}</p>
}

interface ToolOptionsProps {
  tool: ToolId
  // Draw: how much shaky lines are smoothed, 0 to 1.
  drawSteady: number
  onDrawSteady: (steady: number) => void
  selectionShape: SelectionShape
  selectionMode: SelectionMode
  onSelectionShapeChange: (shape: SelectionShape) => void
  onSelectionModeChange: (mode: SelectionMode) => void
  selection: SelectionCommands
  arrange: ArrangeBarControls
  crop: CropControls
  // The kind of shape drawn next, or null when it's one of the ready ones (readyShape).
  shapeType: ShapeType | null
  readyShape: string | null
  // Search asked for the ready shapes to open.
  readyShapesAsked: boolean
  onReadyShapesOpened: () => void
  onReadyShape: (id: string) => void
  pen: PenBarControls
  onShapeTypeChange: (type: ShapeType) => void
  onAddText: (kind: TextKind) => void
  onAddTable: () => void
  onAddChart: () => void
  onAddCalendar: () => void
  onAddCode: () => void
  adjust: AdjustControls
  fillTolerance: number
  onFillToleranceChange: (tolerance: number) => void
  healSize: number
  onHealSizeChange: (size: number) => void
  healMode: HealMode
  onHealModeChange: (mode: HealMode) => void
  push: PushSettings
  // Makes a brush shape from what is picked. Missing when nothing is picked.
  onMakeBrush?: () => void
  onPushChange: (settings: PushSettings) => void
  fade: { brush: HideBrush; mode: HideMode; onBrush: (brush: HideBrush) => void; onMode: (mode: HideMode) => void }
  copy: CopyBarControls
  colorSelect: ColorSelectControls
  edge: EdgeControls
  brush: BrushSettings
  brushPresetId: string | null
  eraser: BrushSettings
  eraserPresetId: string | null
  color: string
  onBrushChange: (settings: BrushSettings, presetId: string | null) => void
  onEraserChange: (settings: BrushSettings, presetId: string | null) => void
}

// The bar under the top bar: settings for the tool in use, or what it does if it has none.
export function ToolOptions(props: ToolOptionsProps) {
  const info = toolInfo(props.tool)
  const Icon = info.icon
  const rowRef = useRef<HTMLDivElement>(null)
  const row = useScrollRow(rowRef, props.tool)
  // Where more settings are hidden off the edge, the row fades out there and a round arrow brings
  // them in, so nothing is cut off without a way to reach it.
  const fade = (before: boolean, after: boolean) => {
    if (!before && !after) return undefined
    const start = before ? 'transparent 0, #000 56px' : '#000 0'
    const end = after ? '#000 calc(100% - 56px), transparent 100%' : '#000 100%'
    const mask = `linear-gradient(to var(--row-end), ${start}, ${end})`
    return { maskImage: mask, WebkitMaskImage: mask }
  }
  return (
    <div
      aria-label={t('{tool} settings', { tool: info.name })}
      data-tour="settings"
      role="toolbar"
      className="relative mx-2 mb-2 h-[62px] shrink-0 overflow-hidden rounded-card border border-line bg-surface shadow-card [--row-end:right] rtl:[--row-end:left] side:mx-3 side:mb-3 low:mx-2 low:mb-1.5 low:h-[50px]"
    >
      <div ref={rowRef} style={fade(row.moreBefore, row.moreAfter)} className="flex h-full items-center gap-3 overflow-x-auto overflow-y-hidden whitespace-nowrap px-3 [&>*]:shrink-0 [scrollbar-width:none] xl:gap-4 [&::-webkit-scrollbar]:hidden">
      <div className="flex shrink-0 items-center gap-2 pe-1">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-soft text-accent">
          <Icon size={17} strokeWidth={1.9} />
        </span>
        <span className="hidden text-[14px] font-semibold leading-tight text-ink lg:inline">{info.name}</span>
      </div>
      <div className="h-9 w-px shrink-0 bg-line" />
      {props.tool === 'brush' ? (
        <PaintOptions erasing={false} settings={props.brush} presetId={props.brushPresetId} color={props.color} onChange={props.onBrushChange} onMakeBrush={props.onMakeBrush} />
      ) : props.tool === 'eraser' ? (
        <PaintOptions erasing settings={props.eraser} presetId={props.eraserPresetId} color={props.color} onChange={props.onEraserChange} />
      ) : props.tool === 'select' ? (
        <SelectOptions
          shape={props.selectionShape}
          mode={props.selectionMode}
          commands={props.selection}
          colorSelect={props.colorSelect}
          edge={props.edge}
          onShapeChange={props.onSelectionShapeChange}
          onModeChange={props.onSelectionModeChange}
        />
      ) : props.tool === 'move' ? (
        <ArrangeOptions controls={props.arrange} />
      ) : props.tool === 'shape' ? (
        <>
          <Segmented label={t("Shape to draw")} value={props.shapeType} choices={SHAPE_TYPES} onChange={props.onShapeTypeChange} />
          <ReadyShapesMenu value={props.readyShape} asked={props.readyShapesAsked} onOpened={props.onReadyShapesOpened} onChange={props.onReadyShape} />
        </>
      ) : props.tool === 'pen' ? (
        <PenOptions controls={props.pen} />
      ) : props.tool === 'draw' ? (
        <Slider
          className="w-28 shrink-0 xl:w-36"
          label={t('Steady hand')}
          help={t('Smooths out shaky lines as you draw, so they come out clean and flowing. Turn it down to keep every little turn.')}
          value={props.drawSteady}
          display={`${Math.round(props.drawSteady * 100)}%`}
          onChange={(position) => props.onDrawSteady(Math.round(position * 100) / 100)}
        />
      ) : props.tool === 'text' ? (
        <>
          <div className="flex shrink-0 gap-1.5">
            {(Object.keys(TEXT_KINDS) as TextKind[]).map((kind) => (
              <Button
                key={kind}
                variant="secondary"
                className="h-8 shrink-0 px-3 text-[13px]"
                onClick={() => props.onAddText(kind)}
                tip={{ title: TEXT_KINDS[kind].addTitle, description: t('{description} It starts in the middle; just type to replace the words.', { description: TEXT_KINDS[kind].description }) }}
              >
                <Plus size={15} />
                {TEXT_KINDS[kind].name}
              </Button>
            ))}
            <Button
              variant="secondary"
              className="h-8 shrink-0 px-3 text-[13px]"
              onClick={props.onAddTable}
              tip={{
                title: t('Add a table'),
                description: t('Rows and columns of words, for menus, price lists and timetables. Click a cell to type in it; Tab goes to the next cell.'),
              }}
            >
              <Table2 size={15} />
              {t('Table')}
            </Button>
            <Button
              variant="secondary"
              className="h-8 shrink-0 px-3 text-[13px]"
              onClick={props.onAddChart}
              tip={{ title: t('Add a chart'), description: t('Type names and numbers, and get bars, a line or slices that show them. You can change the numbers later.') }}
            >
              <ChartColumnBig size={15} />
              {t('Chart')}
            </Button>
            <Button
              variant="secondary"
              className="h-8 shrink-0 px-3 text-[13px]"
              onClick={props.onAddCalendar}
              tip={{ title: t('Add a calendar'), description: t('A month or a whole year, with everyday or Hebrew dates and the Jewish holidays. Double-click a day to write in it.') }}
            >
              <CalendarDays size={15} />
              {t('Calendar')}
            </Button>
            <Button
              variant="secondary"
              className="h-8 shrink-0 px-3 text-[13px]"
              onClick={props.onAddCode}
              tip={{ title: t('Add a QR code'), description: t('A square that phones read with their camera, to open a web page, call a number or show words. Barcodes are here too.') }}
            >
              <QrCode size={15} />
              {t('QR code')}
            </Button>
          </div>
        </>
      ) : props.tool === 'crop' ? (
        <CropOptions controls={props.crop} />
      ) : props.tool === 'adjust' ? (
        <AdjustOptions controls={props.adjust} />
      ) : props.tool === 'fill' ? (
        <>
          <Slider
            className="w-40 shrink-0"
            label={t("Similar colors")}
            help={t("How different a color can be and still get filled. Low fills only one exact color; high fills more.")}
            value={props.fillTolerance}
            display={`${Math.round(props.fillTolerance * 100)}%`}
            note={describeTolerance(props.fillTolerance)}
            onChange={(position) => props.onFillToleranceChange(Math.round(position * 100) / 100)}
          />
        </>
      ) : props.tool === 'fade' ? (
        <FadeBar brush={props.fade.brush} mode={props.fade.mode} onBrush={props.fade.onBrush} onMode={props.fade.onMode} />
      ) : props.tool === 'clone' ? (
        <CopyOptions controls={props.copy} />
      ) : props.tool === 'push' ? (
        <PushOptions settings={props.push} onChange={props.onPushChange} />
      ) : props.tool === 'heal' ? (
        <>
          <ModeSwitch label={t('What to fix')} modes={HEAL_MODES} mode={props.healMode} onChange={props.onHealModeChange} />
          <Slider
            className="w-40 shrink-0"
            label={t("Size")}
            help={t("How wide the brush is. A little bigger than the spot works best.")}
            value={sizeToSlider(props.healSize)}
            display={`${props.healSize} px`}
            onChange={(position) => props.onHealSizeChange(sliderToSize(position))}
          />
        </>
      ) : (
        <Hint>{info.description}</Hint>
      )}
      </div>
      {row.moreBefore && <MoreArrow side="start" onClick={() => row.step(-1)} />}
      {row.moreAfter && <MoreArrow side="end" onClick={() => row.step(1)} />}
    </div>
  )
}

// What the Fix brush takes away.
export type HealMode = 'spots' | 'eyes'

const HEAL_MODES: { value: HealMode; label: () => string; description: () => string }[] = [
  { value: 'spots', label: () => t('Spots'), description: () => t('Brush over a spot, a scratch or a small thing, and it is filled in from what is around it.') },
  { value: 'eyes', label: () => t('Red eyes'), description: () => t('Click on an eye that came out red from the flash, and it turns dark again.') },
]

const PUSH_MODES: { value: PushMode; label: () => string; description: () => string }[] = [
  { value: 'push', label: () => t('Push'), description: () => t('Drag to push the pixels along, like smudging wet paint.') },
  { value: 'bigger', label: () => t('Bigger'), description: () => t('Brush over a part to swell it, a little more each time.') },
  { value: 'smaller', label: () => t('Smaller'), description: () => t('Brush over a part to shrink it, a little more each time.') },
]

// A few ways a tool can work, side by side.
function ModeSwitch<T extends string>({ label, modes, mode, onChange }: { label: string; modes: { value: T; label: () => string; description: () => string }[]; mode: T; onChange: (mode: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex shrink-0 gap-1 rounded-[10px] border border-line bg-subtle p-1">
      {modes.map((m) => (
        <Tooltip key={m.value} title={m.label()} description={m.description()} className="flex">
          <button
            type="button"
            role="radio"
            aria-checked={mode === m.value}
            aria-label={m.label()}
            onClick={() => onChange(m.value)}
            className={`h-7 rounded-lg px-2.5 text-[12px] font-medium transition-colors ${mode === m.value ? 'bg-surface text-ink shadow-sm' : 'text-ink-2 hover:text-ink'}`}
          >
            {m.label()}
          </button>
        </Tooltip>
      ))}
    </div>
  )
}

// Push and pull: what the brush does, how big it is and how strongly the pixels follow.
function PushOptions({ settings, onChange }: { settings: PushSettings; onChange: (settings: PushSettings) => void }) {
  return (
    <>
      <ModeSwitch label={t('What the brush does')} modes={PUSH_MODES} mode={settings.mode} onChange={(mode) => onChange({ ...settings, mode })} />
      <Slider
        className="w-40 shrink-0"
        label={t('Size')}
        help={t('How wide the brush is. Bigger moves more of the picture at once, more smoothly.')}
        value={sizeToSlider(settings.size)}
        display={`${settings.size} px`}
        onChange={(position) => onChange({ ...settings, size: sliderToSize(position) })}
      />
      <Slider
        className="w-40 shrink-0"
        label={t('Strength')}
        help={t('How closely the picture follows the brush.')}
        value={settings.strength}
        display={`${Math.round(settings.strength * 100)}%`}
        pro="Brush Pressure (Liquify)"
        onChange={(position) => onChange({ ...settings, strength: Math.max(0.05, Math.round(position * 100) / 100) })}
      />
    </>
  )
}

// The round arrow at the edge of the settings bar when some settings don't fit on the screen.
function MoreArrow({ side, onClick }: { side: 'start' | 'end'; onClick: () => void }) {
  const label = side === 'end' ? t('More settings') : t('Earlier settings')
  return (
    <Tooltip
      className={`absolute top-1/2 flex -translate-y-1/2 ${side === 'end' ? 'end-1.5' : 'start-1.5'}`}
      title={label}
      description={t("Some settings don't fit on this screen. Click to see them, or slide the bar sideways.")}
    >
      <button
        type="button"
        aria-label={label}
        // Sits over the faded edge of the row on purpose (the layout check leaves it alone).
        data-fit-ok
        onClick={onClick}
        className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-surface text-ink-2 shadow-card hover:bg-subtle hover:text-ink"
      >
        {side === 'end' ? <ChevronRight size={16} className="rtl:-scale-x-100" /> : <ChevronLeft size={16} className="rtl:-scale-x-100" />}
      </button>
    </Tooltip>
  )
}
