import { Clapperboard, Palette } from 'lucide-react'
import { t } from '../../i18n/i18n.ts'
import { Tooltip } from '../Tooltip.tsx'

// In the video studio, the panel shows how things move, or how they look (their words, colors and
// shapes, just as when designing).
export function VideoTabs({ look, onPick }: { look: boolean; onPick: (look: boolean) => void }) {
  const tab = (on: boolean, Icon: typeof Palette, label: string, help: string, pick: () => void) => (
    <Tooltip title={label} description={help} className="flex flex-1">
      <button
        type="button"
        role="radio"
        aria-checked={on}
        onClick={pick}
        className={`flex h-8 w-full items-center justify-center gap-1.5 rounded-lg text-[12px] font-semibold ${on ? 'bg-surface text-accent shadow-card' : 'text-ink-2 hover:text-ink'}`}
      >
        <Icon size={14} aria-hidden />
        {label}
      </button>
    </Tooltip>
  )
  return (
    <div role="radiogroup" aria-label={t('What to change')} className="mb-3 flex shrink-0 gap-1 rounded-xl border border-line bg-subtle p-1">
      {tab(!look, Clapperboard, t('Moves and sound'), t('How things come in, go out and move, and the sound of the video.'), () => onPick(false))}
      {tab(look, Palette, t('How it looks'), t('Colors, words, shapes and effects of the picked thing, just as when designing.'), () => onPick(true))}
    </div>
  )
}
