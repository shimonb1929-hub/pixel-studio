import { Box, Check, Palette, RotateCcw, Shuffle, Spline, X } from 'lucide-react'
import { COLOR_SETS, fromSet, mixed, NO_COLOR_CHANGE } from '../editor/logoColors.ts'
import type { ShapeGeometry } from '../editor/types.ts'
import type { WholeLogoState } from '../hooks/useWholeLogo.ts'
import { t } from '../i18n/i18n.ts'
import { BendEditor } from './BendEditor.tsx'
import { Tooltip } from './Tooltip.tsx'
import { Button, Slider } from './ui.tsx'

const SAMPLE: ShapeGeometry = { type: 'rectangle', corners: 0, sides: 4, arrow: false }

// A round color to click, which opens the color picker of the computer or phone.
function ColorDot({ color, label, description, onPick }: { color: string; label: string; description: string; onPick: (color: string) => void }) {
  return (
    <Tooltip title={label} description={description} className="flex">
      <span className="relative block h-9 w-9 overflow-hidden rounded-full border border-[rgb(16_24_40/0.15)] focus-within:ring-2 focus-within:ring-accent focus-within:ring-offset-1" style={{ background: color }}>
        <input type="color" aria-label={label} value={color.slice(0, 7)} onChange={(event) => onPick(event.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
      </span>
    </Tooltip>
  )
}

function Colors({ state }: { state: WholeLogoState }) {
  const { colors, change, onChange } = state
  const percent = (value: number) => `${value > 0 ? '+' : ''}${Math.round(value * 100)}%`
  const changed = change !== NO_COLOR_CHANGE && (Object.keys(change.map).length > 0 || !!change.hue || !!change.strength || !!change.light)
  return (
    <>
      <div className="flex flex-col gap-2">
        <span className="text-[12px] font-medium text-ink-2">{t('Its colors now: click one to change it')}</span>
        <div className="flex flex-wrap gap-2">
          {colors.map((color, i) => (
            <ColorDot
              key={color}
              color={state.shownColors.get(color) ?? color}
              label={t('Color {n}', { n: i + 1 })}
              description={t('Change this color everywhere in the logo.')}
              onPick={(to) => onChange({ map: { ...change.map, [color]: to } })}
            />
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-[12px] font-medium text-ink-2">{t('Colors that go together')}</span>
        <div className="grid grid-cols-4 gap-1.5">
          {COLOR_SETS.map((set) => (
            <Tooltip key={set.id} title={set.name} description={t('Give the logo these colors. Dark parts stay dark and light parts stay light.')} className="flex">
              <button
                type="button"
                onClick={() => onChange({ ...NO_COLOR_CHANGE, map: fromSet(colors, set) })}
                className="flex w-full flex-col items-center gap-1 rounded-lg p-1 text-[11px] font-medium text-ink-2 outline-none hover:bg-subtle hover:text-ink focus-visible:ring-2 focus-visible:ring-accent"
              >
                <span className="flex h-6 w-full overflow-hidden rounded-md" aria-hidden>
                  {set.colors.map((c) => (
                    <span key={c} className="flex-1" style={{ background: c }} />
                  ))}
                </span>
                {set.name}
              </button>
            </Tooltip>
          ))}
        </div>
      </div>
      <Slider label={t('Slide all colors')} help={t('Moves every color along the rainbow together, so they still go together.')} value={(change.hue + 1) / 2} origin={0.5} display={`${Math.round(change.hue * 180)}°`} step={1 / 180} pro="Hue" onChange={(p) => onChange({ hue: Math.round((p * 2 - 1) * 180) / 180 })} />
      <Slider label={t('Color strength')} help={t('Left makes all the colors paler, right makes them stronger.')} value={(change.strength + 1) / 2} origin={0.5} display={percent(change.strength)} onChange={(p) => onChange({ strength: Math.round((p * 2 - 1) * 100) / 100 })} />
      <Slider label={t('Lighter or darker')} help={t('Left makes all the colors darker, right makes them lighter.')} value={(change.light + 1) / 2} origin={0.5} display={percent(change.light)} pro="Brightness" onChange={(p) => onChange({ light: Math.round((p * 2 - 1) * 100) / 100 })} />
      <div className="flex gap-2">
        <Button variant="secondary" className="h-8 flex-1 px-3 text-[12px]" disabled={colors.length < 2} onClick={() => onChange({ map: mixed(colors, change.map) })} tip={{ title: t('Mix'), description: t('Give each color to another part of the logo. Press it again for the next mix.') }}>
          <Shuffle size={14} />
          {t('Mix')}
        </Button>
        <Button variant="ghost" className="h-8 px-3 text-[12px]" disabled={!changed} onClick={() => onChange(NO_COLOR_CHANGE)} tip={{ title: t('Start over'), description: t('Go back to the colors the logo had.') }}>
          <RotateCcw size={14} />
          {t('Start over')}
        </Button>
      </div>
    </>
  )
}

// The card beside the design while a whole logo is being bent, given a side or recolored.
export function WholeLogoPanel({ state }: { state: WholeLogoState }) {
  const { tool, side } = state
  const title = tool === 'bend' ? t('Bend together') : tool === 'side' ? t('3D side') : t('Change all colors')
  const description =
    tool === 'bend'
      ? t('Bends everything picked as one, as if it were printed on rubber. Words become shapes.')
      : tool === 'side'
        ? t('Puts a solid side behind everything picked, so it looks like a thick block. Words become shapes.')
        : t('Changes all the colors of what is picked at once.')
  const Icon = tool === 'bend' ? Spline : tool === 'side' ? Box : Palette
  return (
    <section
      aria-label={title}
      // Arrow keys move the sliders here instead of nudging what's picked; Enter and Esc still apply or cancel.
      onKeyDown={(event) => event.key !== 'Enter' && event.key !== 'Escape' && !event.ctrlKey && !event.metaKey && event.stopPropagation()}
      className="absolute bottom-20 end-3 [@media(max-height:500px)]:bottom-3 z-20 flex max-h-[calc(100%-5.75rem)] max-sm:max-h-[55%] [@media(max-height:500px)]:max-h-[calc(100%-1.5rem)] w-[320px] max-w-[calc(100%-1.5rem)] flex-col gap-3 overflow-y-auto rounded-card border border-line bg-surface/95 p-4 shadow-card backdrop-blur"
    >
      <Tooltip title={title} description={description}>
        <h2 className="flex cursor-help items-center gap-1.5 text-[14px] font-semibold text-ink">
          <Icon size={15} className="text-accent" aria-hidden />
          {title}
        </h2>
      </Tooltip>
      {tool === 'bend' && <BendEditor geometry={{ ...SAMPLE, warp: state.warp.amount ? state.warp : undefined }} onChange={(warp) => state.onWarp(warp ?? { ...state.warp, amount: 0 })} />}
      {tool === 'side' && (
        <>
          <Slider
            label={t('How thick')}
            help={t('How far back the side goes. All the way right makes a long shadow.')}
            value={Math.sqrt(side.depth / state.most)}
            display={`${side.depth} px`}
            step={1 / 100}
            pro="Extrude Depth"
            onChange={(p) => state.onSide({ depth: Math.round(p * p * state.most) })}
          />
          <Slider label={t('Direction')} help={t('Which way the side goes.')} pro="Angle" value={side.angle / 360} display={`${Math.round(side.angle)}°`} step={1 / 360} onChange={(p) => state.onSide({ angle: Math.round(p * 360) })} />
          <div className="flex items-center gap-2.5">
            <ColorDot color={side.color} label={t('Side color')} description={t('The color of the side. A darker one than the front looks most real.')} onPick={(color) => state.onSide({ color })} />
            <span className="text-[12px] font-medium text-ink-2">{t('Side color')}</span>
          </div>
        </>
      )}
      {tool === 'colors' && <Colors state={state} />}
      <div className="sticky -bottom-4 -mx-4 -mb-4 flex justify-end gap-2 bg-surface px-4 pb-4 pt-2">
        <Button variant="ghost" className="h-8 px-3 text-[13px]" onClick={state.cancel} tip={{ title: t('Cancel'), description: t('Leave everything as it was.'), shortcut: 'Esc' }}>
          <X size={14} />
          {t('Cancel')}
        </Button>
        <Button variant="primary" className="h-8 px-3 text-[13px]" onClick={state.apply} tip={{ title: t('Apply'), description: t('Keep it like this. You can undo it.'), shortcut: 'Enter' }}>
          <Check size={14} />
          {t('Apply')}
        </Button>
      </div>
    </section>
  )
}
