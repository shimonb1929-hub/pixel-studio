import { ChevronDown, CircleHelp, Lightbulb, SlidersHorizontal } from 'lucide-react'
import type { ReactNode } from 'react'
import { useRememberedChoice } from '../hooks/useRememberedChoice.ts'
import { t } from '../i18n/i18n.ts'
import type { PhotoTool } from './photoToolList.ts'
import { Tooltip } from './Tooltip.tsx'

// What people do with nearly every photo, as big buttons. The rest wait under "More for photos".
const EVERYDAY = ['crop', 'remove-background', 'blur-background', 'swap', 'fill']

interface PhotoPanelProps {
  name: string
  tools: PhotoTool[]
  // Shows what the photo could become, each idea on the photo itself.
  onIdeas?: () => void
  // Opens Adjust, for light, colors and looks. Missing when the photo can't be changed now.
  onAdjust?: () => void
  // The photo's own colors, and giving the design those colors.
  colors?: ReactNode
}

// Shown while a photo is picked: everything that can be done with it, in plain sight.
export function PhotoPanel({ name, tools, onIdeas, onAdjust, colors }: PhotoPanelProps) {
  const [more, setMore] = useRememberedChoice('pixel-studio-photo-more')
  const everyday = EVERYDAY.flatMap((id) => tools.find((tool) => tool.id === id) ?? [])
  if (onAdjust) {
    everyday.splice(1, 0, {
      id: 'adjust',
      icon: SlidersHorizontal,
      label: t('Light and colors'),
      description: t('Make it lighter, darker or more colorful, or pick a ready-made look like Black & white.'),
      run: onAdjust,
    })
  }
  const rest = tools.filter((tool) => !EVERYDAY.includes(tool.id))
  return (
    <section aria-label={t('Photo')} className="shrink-0 rounded-card border border-line bg-surface p-4 shadow-card">
      <Tooltip title={t('Photo')} description={t('Everything you can do with the picked photo. Your photo is safe: Undo takes back any change.')} className="mb-3 flex">
        <h2 className="flex min-w-0 cursor-help items-center gap-1.5 text-[14px] font-semibold text-ink">
          <bdi className="truncate">{name}</bdi>
          <CircleHelp size={14} className="shrink-0 text-ink-3" aria-hidden />
        </h2>
      </Tooltip>
      {onIdeas && (
        <Tooltip title={t('Show me ideas')} description={t('See what this photo could become: fixes it needs and looks that suit it.')} className="mb-2 flex">
          <button
            type="button"
            data-tour="show-ideas"
            onClick={onIdeas}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent-soft px-3 py-2 text-[13px] font-semibold text-accent transition-colors hover:bg-accent hover:text-white"
          >
            <Lightbulb size={18} strokeWidth={1.75} className="shrink-0" aria-hidden />
            {t('Show me ideas')}
          </button>
        </Tooltip>
      )}
      <div className="grid grid-cols-2 gap-2">
        {everyday.map(({ id, icon: Icon, label, description, run }) => (
          <Tooltip key={id} title={label} description={description} className="flex">
            <button
              type="button"
              onClick={run}
              className="flex min-h-[68px] w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-line px-1.5 py-2 text-center text-[12px] font-medium leading-tight text-ink transition-colors hover:border-accent hover:bg-accent-soft"
            >
              <Icon size={19} strokeWidth={1.75} className="shrink-0 text-accent" />
              {label}
            </button>
          </Tooltip>
        ))}
      </div>
      {rest.length > 0 && (
        <button
          type="button"
          aria-expanded={more}
          onClick={() => setMore(!more)}
          className="mt-3 flex h-8 items-center gap-1.5 rounded-lg px-2 text-[12px] font-medium text-ink-2 transition-colors hover:bg-subtle hover:text-ink"
        >
          <ChevronDown size={15} className={`transition-transform ${more ? 'rotate-180' : ''}`} aria-hidden />
          {t('More for photos')}
        </button>
      )}
      {more &&
        rest.map(({ id, icon: Icon, label, description, run }) => (
          <Tooltip key={id} title={label} description={description} className="flex">
            <button type="button" onClick={run} className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-start text-[13px] text-ink transition-colors hover:bg-subtle">
              <Icon size={16} className="shrink-0 text-ink-2" />
              {label}
            </button>
          </Tooltip>
        ))}
      {colors}
    </section>
  )
}
