import { BendEditor } from './BendEditor.tsx'
import { ReshapeTools } from './ReshapeTools.tsx'
import type { Warp } from '../editor/warp.ts'
import { Blend, ChevronDown, CircleHelp, Grid2x2, Focus, ImagePlus, Move, PenTool, Square, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { cssGradient, type Gradient } from '../editor/gradient.ts'
import { GradientEditor } from './GradientEditor.tsx'
import { PatternEditor } from './PatternEditor.tsx'
import type { Pattern } from '../editor/pattern.ts'
import { hasCorners, isLineShape, STAR_INNER } from '../editor/objects.ts'
import type { OutlineCorners, OutlineDash, OutlineEnds, OutlinePlace, ShapeFill, ShapeGeometry, ShapeOutline, ThickThin, ArrowLook } from '../editor/types.ts'
import { useRememberedChoice } from '../hooks/useRememberedChoice.ts'
import { Tooltip } from './Tooltip.tsx'
import { Button, Slider } from './ui.tsx'
import { msg, t } from '../i18n/i18n.ts'

export type ColorTarget = 'fill' | 'outline'

// A star has 3 to 60 points.
const MORE_POINTS = 57

// Diagonal line through an empty swatch: "nothing here".
const NONE_SWATCH = 'linear-gradient(to top right, transparent calc(50% - 1px), #c4320a calc(50% - 1px), #c4320a calc(50% + 1px), transparent calc(50% + 1px)), #ffffff'

function Swatch({ label, color, active, onClick, description }: { label: string; color: string | null; active: boolean; onClick: () => void; description: string }) {
  return (
    <Tooltip title={label} description={description} className="flex">
      <button
        type="button"
        aria-label={t('{part} color', { part: label })}
        aria-pressed={active}
        onClick={onClick}
        className={`flex h-9 items-center gap-2 rounded-lg border px-2 text-[12px] font-medium transition-colors ${
          active ? 'border-accent bg-accent-soft text-accent' : 'border-line text-ink-2 hover:bg-subtle hover:text-ink'
        }`}
      >
        <span className="h-5 w-5 rounded-md border border-[rgb(16_24_40/0.15)]" style={{ background: color ?? NONE_SWATCH }} aria-hidden />
        {label}
      </button>
    </Tooltip>
  )
}

export interface ShapePhotoControls {
  zoom: number
  moving: boolean
  onZoom: (zoom: number) => void
  onToggleMove: () => void
  onRemove: () => void
  // Slides the photo so the shape shows its main thing (smart crop).
  onCenter: () => void
}

interface ShapePanelProps {
  // "New shapes" while choosing how the next shape looks, or the selected shape's name.
  title: string
  editing: boolean
  geometry: ShapeGeometry
  fill: ShapeFill
  outline: ShapeOutline | null
  colorTarget: ColorTarget
  onColorTarget: (target: ColorTarget) => void
  onGeometry: (patch: Partial<ShapeGeometry>) => void
  // Bends the shape, or makes it straight again (null).
  onWarp: (warp: Warp | null, mergeKey?: string) => void
  onNoFill: () => void
  onNoOutline: () => void
  onOutlineWidth: (width: number) => void
  onOutlineDash: (dash: OutlineDash) => void
  // Ends, corners, where the outline sits, and thick and thin: undefined in the change takes it away.
  onOutline: (patch: Partial<ShapeOutline>, label: string) => void
  // A plain color or a gradient along the outline.
  onOutlineKind: (kind: 'color' | 'gradient') => void
  onOutlineGradient: (gradient: Gradient, label: string, mergeKey?: string) => void
  onOutlineStop: (index: number) => void
  // A plain color, a gradient or a pattern inside.
  onFillKind: (kind: 'color' | 'gradient' | 'pattern') => void
  onGradient: (gradient: Gradient, label: string, mergeKey?: string) => void
  onPattern: (pattern: Pattern, label: string, mergeKey?: string) => void
  // The longer side of the picked shape, for the pattern size slider.
  side?: number
  gradientStop: number
  onGradientStop: (index: number) => void
  // Shows the shape's points with the Pen, so they can be moved one by one.
  onEditPoints?: () => void
  // Cutting and joining: join line ends, turn an outline into a shape, grow or shrink.
  join?: 'join' | 'close' | null
  onJoin?: () => void
  onLineIntoShape?: () => void
  onGrow?: (amount: number, key: string) => void
  // Only for a shape already on the design.
  onChoosePhoto?: () => void
  photo: ShapePhotoControls | null
}

const MAX_OUTLINE = 60

// Each kind of line drawn as a small sample, so the choice shows itself.
const DASHES: { value: OutlineDash; label: () => string; description: () => string; pattern: string; cap: 'butt' | 'round' }[] = [
  { value: 'solid', label: () => t('Solid'), description: () => t('One unbroken line.'), pattern: '', cap: 'butt' },
  { value: 'dashed', label: () => t('Dashed'), description: () => t('A line of dashes, like a cut-out coupon.'), pattern: '7 4', cap: 'butt' },
  { value: 'dotted', label: () => t('Dotted'), description: () => t('A line of round dots.'), pattern: '0 6', cap: 'round' },
]

function DashChoice({ value, line, onChange }: { value: OutlineDash; line: boolean; onChange: (dash: OutlineDash) => void }) {
  return (
    <div role="radiogroup" aria-label={line ? t('Line style') : t('Outline style')} className="flex gap-1 rounded-[10px] border border-line bg-subtle p-1">
      {DASHES.map((dash) => (
        <Tooltip key={dash.value} title={dash.label()} description={dash.description()} className="flex flex-1">
          <button
            type="button"
            role="radio"
            aria-checked={value === dash.value}
            aria-label={dash.label()}
            onClick={() => onChange(dash.value)}
            className={`flex h-8 flex-1 items-center justify-center rounded-md transition-colors ${value === dash.value ? 'bg-surface text-ink shadow-sm' : 'text-ink-2 hover:text-ink'}`}
          >
            <svg width="44" height="8" viewBox="0 0 44 8" aria-hidden>
              <line x1="4" y1="4" x2="40" y2="4" stroke="currentColor" strokeWidth="3" strokeDasharray={dash.pattern || undefined} strokeLinecap={dash.cap} />
            </svg>
          </button>
        </Tooltip>
      ))}
    </div>
  )
}

interface Choice<T> {
  value: T
  label: string
  description: string
  // A small drawing of the choice, 44 × 16.
  icon: ReactNode
}

// A row of small pictured choices with a name above, like the line styles.
function ChoiceRow<T extends string>({ label, help, value, choices, onChange }: { label: string; help: string; value: T; choices: Choice<T>[]; onChange: (value: T) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Tooltip title={label} description={help} className="flex self-start">
        <span className="cursor-help text-[11px] font-medium text-ink-2">{label}</span>
      </Tooltip>
      <div role="radiogroup" aria-label={label} className="flex gap-1 rounded-[10px] border border-line bg-subtle p-1">
        {choices.map((choice) => (
          <Tooltip key={choice.value} title={choice.label} description={choice.description} className="flex min-w-0 flex-1">
            <button
              type="button"
              role="radio"
              aria-checked={value === choice.value}
              aria-label={choice.label}
              onClick={() => onChange(choice.value)}
              className={`flex h-9 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-md transition-colors ${value === choice.value ? 'bg-surface text-ink shadow-sm' : 'text-ink-2 hover:text-ink'}`}
            >
              <svg width="44" height="16" viewBox="0 0 44 16" aria-hidden>
                {choice.icon}
              </svg>
            </button>
          </Tooltip>
        ))}
      </div>
    </div>
  )
}

const endIcon = (cap: 'round' | 'butt' | 'square') => (
  <>
    <line x1="6" y1="8" x2="30" y2="8" stroke="currentColor" strokeWidth="8" strokeLinecap={cap} />
    <line x1="30" y1="2" x2="30" y2="14" stroke="var(--color-accent, #3b5bfd)" strokeWidth="1.2" />
  </>
)
const cornerIcon = (join: 'round' | 'miter' | 'bevel') => <polyline points="8,14 22,4 36,14" fill="none" stroke="currentColor" strokeWidth="5" strokeLinejoin={join} strokeMiterlimit={10} />
const placeIcon = (place: OutlinePlace) => {
  const shift = place === 'inside' ? 2.5 : place === 'outside' ? -2.5 : 0
  return (
    <>
      <rect x={10 + shift} y={3 + shift} width={24 - shift * 2} height={10 - shift * 2} rx="1" fill="none" stroke="currentColor" strokeWidth="5" opacity="0.55" />
      <rect x="10" y="3" width="24" height="10" rx="1" fill="none" stroke="var(--color-accent, #3b5bfd)" strokeWidth="1.2" strokeDasharray="2 1.5" />
    </>
  )
}
const thickIcon = (d: string) => <path d={d} fill="currentColor" />

const ENDS: Choice<OutlineEnds>[] = [
  { value: 'round', label: msg('Round'), description: msg('The line ends in a half circle, soft like a marker.'), icon: endIcon('round') },
  { value: 'flat', label: msg('Flat'), description: msg('The line stops straight across, right at its end.'), icon: endIcon('butt') },
  { value: 'square', label: msg('Square'), description: msg('The line stops straight across, a little past its end, so lines meeting at a corner close neatly.'), icon: endIcon('square') },
]
const CORNERS: Choice<OutlineCorners>[] = [
  { value: 'round', label: msg('Round'), description: msg('Corners are softly rounded.'), icon: cornerIcon('round') },
  { value: 'sharp', label: msg('Pointed'), description: msg('Corners come to a sharp point.'), icon: cornerIcon('miter') },
  { value: 'cut', label: msg('Cut'), description: msg('The tip of each corner is cut off straight.'), icon: cornerIcon('bevel') },
]
const PLACES: Choice<OutlinePlace>[] = [
  { value: 'inside', label: msg('Inside'), description: msg('The outline sits inside the shape, so the shape stays exactly its size.'), icon: placeIcon('inside') },
  { value: 'middle', label: msg('On the edge'), description: msg('The outline sits on the edge: half inside the shape, half outside.'), icon: placeIcon('middle') },
  { value: 'outside', label: msg('Outside'), description: msg('The outline sits all around the outside, so none of the inside is covered.'), icon: placeIcon('outside') },
]
type ThickChoice = ThickThin | 'even'
const THICK_THIN: Choice<ThickChoice>[] = [
  { value: 'even', label: msg('Even'), description: msg('The same thickness all along.'), icon: thickIcon('M4 6h36v4H4z') },
  { value: 'pointed', label: msg('Pointed'), description: msg('Thin at both ends and thick in the middle, like a brush stroke or a leaf.'), icon: thickIcon('M4 8Q22 -1 40 8Q22 17 4 8z') },
  { value: 'grow', label: msg('Thin start'), description: msg('Starts thin and grows thicker toward the end.'), icon: thickIcon('M4 8L40 3v10z') },
  { value: 'shrink', label: msg('Thin end'), description: msg('Starts thick and gets thinner toward the end, like a flick of the pen.'), icon: thickIcon('M4 3L40 8L4 13z') },
]
const BY_HAND: Choice<ThickChoice> = { value: 'hand', label: msg('By hand'), description: msg('Thicker where your pen pressed harder, just as you drew it.'), icon: thickIcon('M4 8C10 4 14 4 20 6S32 12 40 8C32 10 26 12 20 10S10 10 4 8z') }

type ArrowEnds = 'none' | 'end' | 'start' | 'both'
const arrowIcon = (start: boolean, end: boolean) => (
  <>
    <line x1={start ? 10 : 5} y1="8" x2={end ? 34 : 39} y2="8" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    {start && <path d="M4 8l9-5v10z" fill="currentColor" />}
    {end && <path d="M40 8l-9-5v10z" fill="currentColor" />}
  </>
)
const ARROW_ENDS: Choice<ArrowEnds>[] = [
  { value: 'none', label: msg('No arrow head'), description: msg('A plain line.'), icon: arrowIcon(false, false) },
  { value: 'end', label: msg('At the end'), description: msg('Points to where the line ends.'), icon: arrowIcon(false, true) },
  { value: 'start', label: msg('At the start'), description: msg('Points back to where the line starts.'), icon: arrowIcon(true, false) },
  { value: 'both', label: msg('At both ends'), description: msg('Points both ways, like for showing how long something is.'), icon: arrowIcon(true, true) },
]
const lookIcon = (head: ReactNode, end = 30) => (
  <>
    <line x1="6" y1="8" x2={end} y2="8" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    {head}
  </>
)
const ARROW_LOOKS: Choice<ArrowLook | 'point'>[] = [
  { value: 'point', label: msg('Filled point'), description: msg('A solid arrow head.'), icon: lookIcon(<path d="M40 8l-11-6v12z" fill="currentColor" />) },
  { value: 'open', label: msg('Open point'), description: msg('Two strokes, like an arrow drawn by hand.'), icon: lookIcon(<path d="M31 2l7 6-7 6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />, 37) },
  { value: 'dot', label: msg('Round dot'), description: msg('A round dot, good for pointing at a spot in a picture.'), icon: lookIcon(<circle cx="35" cy="8" r="5" fill="currentColor" />) },
  { value: 'bar', label: msg('Short bar'), description: msg('A short line across, good for showing where something starts and stops.'), icon: lookIcon(<path d="M37 2v12" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />, 37) },
]

// Words in the lists above are shown through t().
function translated<T>(choices: Choice<T>[]): Choice<T>[] {
  return choices.map((c) => ({ ...c, label: t(c.label), description: t(c.description) }))
}

// The look of the selected shape (or of new ones): its colors, outline and corners.
export function ShapePanel(props: ShapePanelProps) {
  const { geometry, fill, outline } = props
  const line = isLineShape(geometry)
  const fillColor = fill.kind === 'color' ? fill.color : fill.kind === 'gradient' ? cssGradient(fill.gradient) : fill.kind === 'pattern' ? fill.pattern.color : null
  const target = line ? 'outline' : props.colorTarget
  // Ends, corners and where the outline sits wait under "More", so the panel stays calm.
  const [more, setMore] = useState(false)
  // Bending, points, growing: closed until asked for, and it stays as it was left.
  const [reshape, setReshape] = useRememberedChoice('pixel-studio-shape-reshape')
  const closed = !line
  const outlineGradient = outline?.gradient ?? null

  return (
    <section aria-label={t("Shape")} className="shrink-0 rounded-card border border-line bg-surface p-4 shadow-card">
      <div className="mb-3 flex items-center justify-between gap-2">
        <Tooltip
          title={t("Shape")}
          description={t("How the shape looks. Pick Fill or Outline, then choose a color in the Color panel below. Shapes stay sharp at any size.")}
        >
          <h2 className="flex min-w-0 cursor-help items-center gap-1.5 text-[14px] font-semibold text-ink">
            <bdi className="truncate">{props.title}</bdi>
            <CircleHelp size={14} className="shrink-0 text-ink-3" aria-hidden />
          </h2>
        </Tooltip>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {!line && (
          <Swatch
            label={t("Fill")}
            color={fill.kind === 'photo' ? null : fillColor}
            active={target === 'fill'}
            onClick={() => props.onColorTarget('fill')}
            description={t("The inside of the shape. While this is picked, the Color panel colors the inside.")}
          />
        )}
        <Swatch
          label={line ? t('Line') : t('Outline')}
          color={outlineGradient ? cssGradient(outlineGradient) : (outline?.color ?? null)}
          active={target === 'outline'}
          onClick={() => props.onColorTarget('outline')}
          description={line ? t('The color of the line. Choose it in the Color panel.') : t('The line around the shape. While this is picked, the Color panel colors the outline.')}
        />
        {target === 'fill' && !line && fill.kind !== 'photo' && (
          <div role="radiogroup" aria-label={t("Fill kind")} className="flex shrink-0 gap-0.5 rounded-[10px] border border-line bg-subtle p-0.5">
            {(
              [
                { kind: 'color', label: t('Color'), icon: Square, description: t('Fill the inside with one plain color.') },
                { kind: 'gradient', label: t('Gradient'), icon: Blend, description: t('Fill the inside with colors that fade smoothly into each other. Start from a ready-made one, then change it as you like.') },
                // Patterns are for a shape on the design; new shapes start plain.
                ...(props.editing ? [{ kind: 'pattern' as const, label: t('Pattern'), icon: Grid2x2, description: t('Fill the inside with little shapes that repeat, like dots, stripes or checks. They stay sharp at any size.') }] : []),
              ] as const
            ).map((choice) => (
              <Tooltip key={choice.kind} title={choice.label} description={choice.description}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={fill.kind === choice.kind}
                  aria-label={choice.label}
                  onClick={() => props.onFillKind(choice.kind)}
                  className={`flex h-7 items-center gap-1.5 rounded-lg px-2 text-[12px] font-medium transition-colors ${
                    fill.kind === choice.kind ? 'bg-surface text-ink shadow-sm' : 'text-ink-2 hover:text-ink'
                  }`}
                >
                  <choice.icon size={14} strokeWidth={1.9} />
                  {choice.label}
                </button>
              </Tooltip>
            ))}
          </div>
        )}
        {target === 'outline' && outline && (
          <div role="radiogroup" aria-label={line ? t('Line color kind') : t('Outline color kind')} className="flex shrink-0 gap-0.5 rounded-[10px] border border-line bg-subtle p-0.5">
            {(
              [
                { kind: 'color', label: t('Color'), icon: Square, description: line ? t('Color the line with one plain color.') : t('Color the outline with one plain color.') },
                { kind: 'gradient', label: t('Gradient'), icon: Blend, description: line ? t('Color the line with colors that fade smoothly into each other.') : t('Color the outline with colors that fade smoothly into each other.') },
              ] as const
            ).map((choice) => (
              <Tooltip key={choice.kind} title={choice.label} description={choice.description}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={(outlineGradient ? 'gradient' : 'color') === choice.kind}
                  aria-label={choice.label}
                  onClick={() => props.onOutlineKind(choice.kind)}
                  className={`flex h-7 items-center gap-1.5 rounded-lg px-2 text-[12px] font-medium transition-colors ${
                    (outlineGradient ? 'gradient' : 'color') === choice.kind ? 'bg-surface text-ink shadow-sm' : 'text-ink-2 hover:text-ink'
                  }`}
                >
                  <choice.icon size={14} strokeWidth={1.9} />
                  {choice.label}
                </button>
              </Tooltip>
            ))}
          </div>
        )}
        {target === 'fill' && fill.kind !== 'none' && (
          <Button variant="ghost" className="h-9 px-2 text-[12px]" onClick={props.onNoFill} tip={{ title: t('No fill'), description: t('Leave the inside empty and see-through, so only the outline shows.') }}>
            <X size={14} />
            {t('No fill')}
          </Button>
        )}
        {target === 'outline' && outline && !line && (
          <Button variant="ghost" className="h-9 px-2 text-[12px]" onClick={props.onNoOutline} tip={{ title: t('No outline'), description: t('Take away the line around the shape.') }}>
            <X size={14} />
            {t('No outline')}
          </Button>
        )}
      </div>

      {target === 'fill' && fill.kind === 'pattern' && (
        <div className="mt-3">
          <PatternEditor pattern={fill.pattern} side={props.side ?? 400} part={Math.min(props.gradientStop, 1)} onPart={props.onGradientStop} onChange={props.onPattern} />
        </div>
      )}

      {target === 'outline' && outlineGradient && (
        <div className="mt-3">
          <GradientEditor gradient={outlineGradient} stop={Math.min(props.gradientStop, outlineGradient.stops.length - 1)} onStop={props.onOutlineStop} onChange={props.onOutlineGradient} />
        </div>
      )}

      {target === 'fill' && fill.kind === 'gradient' && (
        <div className="mt-3">
          <GradientEditor gradient={fill.gradient} stop={Math.min(props.gradientStop, fill.gradient.stops.length - 1)} onStop={props.onGradientStop} onChange={props.onGradient} />
        </div>
      )}

      <div className={`flex flex-col gap-3 ${outline || line || geometry.type === 'rectangle' || geometry.type === 'polygon' || geometry.type === 'star' ? 'mt-4' : ''}`}>
        {(outline || line) && (
          <Slider
            label={line ? t('Thickness') : t('Outline width')}
            help={line ? t('How thick the line is.') : t('How thick the line around the shape is.')}
            value={Math.sqrt((outline?.width ?? 0) / MAX_OUTLINE)}
            display={`${outline?.width ?? 0} px`}
            onChange={(position) => props.onOutlineWidth(Math.max(line ? 1 : 0, Math.round(position * position * MAX_OUTLINE)))}
          />
        )}
        {(outline || line) && <DashChoice value={outline?.dash ?? 'solid'} line={line} onChange={props.onOutlineDash} />}
        {line && (
          <ChoiceRow<ThickChoice>
            label={t('Thick and thin')}
            help={t('Make the line thicker in some places and thinner in others, like a real pen or brush.')}
            value={outline?.thickThin ?? 'even'}
            choices={translated(outline?.widths ? [...THICK_THIN, BY_HAND] : THICK_THIN)}
            onChange={(value) => props.onOutline({ thickThin: value === 'even' ? undefined : value }, t('Thick and thin'))}
          />
        )}
        {geometry.type === 'rectangle' && (
          <Slider
            label={t("Round corners")}
            help={t("How round the corners are. All the way right makes the short sides fully round, like a pill.")}
            value={geometry.corners}
            display={`${Math.round(geometry.corners * 100)}%`}
            onChange={(position) => props.onGeometry({ corners: Math.round(position * 100) / 100 })}
          />
        )}
        {geometry.type === 'polygon' && (
          <Slider
            label={t('Sides')}
            help={t('How many sides: 3 is a triangle, 6 a hexagon.')}
            value={(geometry.sides - 3) / 9}
            display={String(geometry.sides)}
            onChange={(position) => props.onGeometry({ sides: 3 + Math.round(position * 9) })}
          />
        )}
        {geometry.type === 'star' && (
          <>
            <Slider
              label={t('Points')}
              help={t('How many points the star has. Many points make a seal or a badge.')}
              value={(geometry.sides - 3) / MORE_POINTS}
              step={1 / MORE_POINTS}
              display={String(geometry.sides)}
              onChange={(position) => props.onGeometry({ sides: 3 + Math.round(position * MORE_POINTS) })}
            />
            <Slider
              label={t('Spiky')}
              help={t('Left makes the points short, like the edge of a coin. Right makes them long and thin.')}
              value={1 - ((geometry.inner ?? STAR_INNER) - 0.05) / 0.9}
              display={`${Math.round((1 - ((geometry.inner ?? STAR_INNER) - 0.05) / 0.9) * 100)}%`}
              onChange={(position) => props.onGeometry({ inner: Math.round((0.05 + (1 - position) * 0.9) * 100) / 100 })}
            />
          </>
        )}
        {(geometry.type === 'polygon' || geometry.type === 'star' || (geometry.type === 'path' && hasCorners(geometry))) && (
          <Slider
            label={t('Round corners')}
            help={t('How round all the corners are. To round just one, press Edit points and click it.')}
            value={geometry.round ?? 0}
            display={`${Math.round((geometry.round ?? 0) * 100)}%`}
            onChange={(position) => props.onGeometry({ round: Math.round(position * 100) / 100 || undefined })}
          />
        )}
        {line && (
          <ChoiceRow<ArrowEnds>
            label={t('Arrow heads')}
            help={t('Put an arrow head on the end of the line, on its start, or on both.')}
            value={geometry.arrow ? (geometry.arrowStart ? 'both' : 'end') : geometry.arrowStart ? 'start' : 'none'}
            choices={translated(ARROW_ENDS)}
            onChange={(value) => props.onGeometry({ arrow: value === 'end' || value === 'both', arrowStart: value === 'start' || value === 'both' || undefined })}
          />
        )}
        {line && (geometry.arrow || geometry.arrowStart) && (
          <>
            <ChoiceRow<ArrowLook | 'point'>
              label={t('Arrow head look')}
              help={t('What the arrow heads look like.')}
              value={geometry.arrowLook ?? 'point'}
              choices={translated(ARROW_LOOKS)}
              onChange={(value) => props.onGeometry({ arrowLook: value === 'point' ? undefined : value })}
            />
            <Slider
              label={t('Arrow head size')}
              help={t('How big the arrow heads are next to the line. They also grow when the line gets thicker.')}
              value={((geometry.arrowSize ?? 1) - 0.5) / 2.5}
              display={`${Math.round((geometry.arrowSize ?? 1) * 100)}%`}
              onChange={(position) => props.onGeometry({ arrowSize: Math.round((0.5 + position * 2.5) * 20) / 20 })}
            />
          </>
        )}
        {(outline || line) && (
          <Tooltip
            title={t('More')}
            description={line ? t('Shows how the ends and corners of the line look.') : t('Shows how the corners of the outline look, and whether it sits inside, on the edge or outside the shape.')}
            className="flex self-start"
          >
            <button
              type="button"
              aria-expanded={more}
              onClick={() => setMore(!more)}
              className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium text-ink-2 transition-colors hover:bg-subtle hover:text-ink"
            >
              <ChevronDown size={15} className={`transition-transform ${more ? 'rotate-180' : ''}`} aria-hidden />
              {t('More')}
            </button>
          </Tooltip>
        )}
        {(outline || line) && more && (
          <div className="flex flex-col gap-3 border-t border-line pt-3">
            {line && (
              <ChoiceRow<OutlineEnds>
                label={t('Line ends')}
                help={t('How the two ends of the line look.')}
                value={outline?.ends ?? 'round'}
                choices={translated(ENDS)}
                onChange={(value) => props.onOutline({ ends: value === 'round' ? undefined : value }, t('Line ends'))}
              />
            )}
            <ChoiceRow<OutlineCorners>
              label={t('Corner look')}
              help={line ? t('How the line looks where it turns a sharp corner.') : t('How the outline looks at the corners of the shape.')}
              value={outline?.corners ?? 'round'}
              choices={translated(CORNERS)}
              onChange={(value) => props.onOutline({ corners: value === 'round' ? undefined : value }, t('Corner look'))}
            />
            {closed && (
              <ChoiceRow<OutlinePlace>
                label={t('Outline sits')}
                help={t('Whether the outline sits inside the shape, on its edge, or around the outside.')}
                value={outline?.place ?? 'middle'}
                choices={translated(PLACES)}
                onChange={(value) => props.onOutline({ place: value === 'middle' ? undefined : value }, t('Outline sits'))}
              />
            )}
          </div>
        )}
      </div>

      {props.editing && !line && (
        <div className="mt-4 border-t border-line pt-3">
          {props.photo ? (
            <PhotoControls photo={props.photo} inside="shape" />
          ) : (
            props.onChoosePhoto && (
              <Button
                variant="secondary"
                className="h-8 w-full px-3 text-[12px]"
                onClick={props.onChoosePhoto}
                tip={{ title: t('Fill with a photo'), description: t('Put a photo inside this shape. You can also drop a picture file right onto the shape.') }}
              >
                <ImagePlus size={15} />
                {t('Fill with a photo…')}
              </Button>
            )
          )}
        </div>
      )}

      {(props.editing || props.onEditPoints) && (
        <div className="mt-3 border-t border-line pt-2">
          <Tooltip title={t('Change its shape')} description={t('Bend it, move its points, make it grow or shrink, or turn its outline into a shape.')} className="flex self-start">
            <button
              type="button"
              aria-expanded={reshape}
              onClick={() => setReshape(!reshape)}
              className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium text-ink-2 transition-colors hover:bg-subtle hover:text-ink"
            >
              <ChevronDown size={15} className={`transition-transform ${reshape ? 'rotate-180' : ''}`} aria-hidden />
              {t('Change its shape')}
            </button>
          </Tooltip>
        </div>
      )}

      {geometry.type === 'ellipse' && reshape && props.editing && (
        <div className="mt-3 flex flex-col gap-3">
          <Slider
            label={t('Slice')}
            help={t('How much of the circle is there, like a pie with a piece taken out. Turn it with the round handle.')}
            value={geometry.slice ?? 1}
            display={`${Math.round((geometry.slice ?? 1) * 100)}%`}
            onChange={(position) => props.onGeometry({ slice: position > 0.995 ? undefined : Math.max(0.02, Math.round(position * 100) / 100) })}
          />
          <Slider
            label={t('Hole')}
            help={t('How big the hole in the middle is, to make a ring.')}
            value={geometry.hole ?? 0}
            display={`${Math.round((geometry.hole ?? 0) * 100)}%`}
            onChange={(position) => props.onGeometry({ hole: Math.min(0.95, Math.round(position * 100) / 100) || undefined })}
          />
        </div>
      )}

      {reshape && props.editing && !line && (
        <div className="mt-2">
          <BendEditor geometry={geometry} onChange={(warp, mergeKey) => props.onWarp(warp, mergeKey)} />
        </div>
      )}

      {reshape && props.onEditPoints && (
        <Button
          variant="secondary"
          className="mt-4 h-8 w-full px-3 text-[12px]"
          onClick={props.onEditPoints}
          tip={{ title: t('Edit points'), description: t('Show the points of this shape, so you can drag them, bend its sides into curves, or add more points. Any shape can be reshaped this way.') }}
        >
          <PenTool size={15} />
          {t('Edit points')}
        </Button>
      )}

      {/* Two lines picked can be joined: that is offered right away. */}
      {props.editing && (reshape || props.join === 'join') && (
        <ReshapeTools join={props.join ?? null} onJoin={() => props.onJoin?.()} onLineIntoShape={props.onLineIntoShape} onGrow={props.onGrow} side={props.side ?? 100} />
      )}
    </section>
  )
}

// How big the photo inside a shape or text is, and sliding it to show the part you want.
export function PhotoControls({ photo, inside }: { photo: ShapePhotoControls; inside: 'shape' | 'text' }) {
  return (
    <div className="flex flex-col gap-3">
      <Slider
        label={t("Photo size")}
        help={inside === 'shape' ? t("Make the photo bigger inside the shape. It always fills the whole shape.") : t("Make the photo bigger inside the letters. It always fills all of them.")}
        value={(photo.zoom - 1) / 3}
        display={`${Math.round(photo.zoom * 100)}%`}
        onChange={(position) => photo.onZoom(Math.round((1 + position * 3) * 100) / 100)}
      />
      <Button
        variant="secondary"
        className="h-8 w-full px-3 text-[12px]"
        onClick={photo.onCenter}
        tip={{
          title: t('Center on the main thing'),
          description: inside === 'shape'
            ? t('Finds the most important part of the photo, like a flower, an animal or a bright object, and slides the photo so the shape shows it (pro: Content-Aware Crop).')
            : t('Finds the most important part of the photo, like a flower, an animal or a bright object, and slides the photo so the letters show it.'),
        }}
      >
        <Focus size={15} />
        {t('Center on the main thing')}
      </Button>
      <div className="flex items-center gap-1.5">
        <Tooltip
          title={t("Move photo")}
          description={inside === 'shape' ? t("While this is on, drag on the shape to slide the photo inside it, to show the part you want.") : t("While this is on, drag on the text to slide the photo inside the letters, to show the part you want.")}
          className="flex"
        >
          <button
            type="button"
            aria-pressed={photo.moving}
            aria-label={t("Move photo")}
            onClick={photo.onToggleMove}
            className={`flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium transition-colors ${
              photo.moving ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-subtle hover:text-ink'
            }`}
          >
            <Move size={15} />
            {t('Move photo')}
          </button>
        </Tooltip>
        <Button
          variant="ghost"
          className="h-8 px-2.5 text-[12px]"
          onClick={photo.onRemove}
          tip={{ title: t('Remove photo'), description: inside === 'shape' ? t('Take the photo out, and fill the shape with a color again.') : t('Take the photo out, so the letters have their color again.') }}
        >
          <X size={14} />
          {t('Remove photo')}
        </Button>
      </div>
    </div>
  )
}
