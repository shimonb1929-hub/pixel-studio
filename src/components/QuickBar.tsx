import { BookCopy, BringToFront, CopyPlus, Ellipsis, LayoutDashboard, Paintbrush, Trash2, Type, type LucideIcon } from 'lucide-react'
import type { Action } from '../actions.ts'
import type { Rect } from '../editor/geometry.ts'
import type { Point } from '../editor/types.ts'
import { useMediaQuery } from '../hooks/useMediaQuery.ts'
import { t } from '../i18n/i18n.ts'
import { Tooltip } from './Tooltip.tsx'

// A small bar right next to what is picked, with the few things people do most with it, so they
// are found where the eyes already are. "More" opens every other choice for it.

const BAR_HEIGHT = 40
const GAP = 12
// A finger needs more room around the handles than a mouse, so the bar keeps further away.
const FINGER_GAP = 26
const KNOB_RADIUS = 7
// About how wide the button with words on it is, so the bar stays in view.
const FILL_WIDTH = 190

interface QuickBarProps {
  // Where the picked thing is, in the view's own pixels.
  around: Rect
  // The round handle that turns it, so the bar never covers it.
  knob: Point | null
  // How much of the top of the view the tool's hint takes.
  topRoom: number
  // How much of the bottom the zoom buttons and the pages take.
  bottomRoom: number
  // The size of the view.
  width: number
  height: number
  actions: Action[]
  // Just one thing is picked (or a shape with words inside it).
  one: boolean
  // Several photos are picked: they can be laid out together.
  photos: boolean
  onMore: (x: number, y: number) => void
  // The picked text runs off the bottom of its page: this carries it on over new pages.
  onFillPages?: () => void
}

const ITEMS: { id: string; label: () => string; icon: LucideIcon; danger?: boolean }[] = [
  { id: 'write-inside', label: () => t('Write inside'), icon: Type },
  { id: 'collage', label: () => t('Photo collage'), icon: LayoutDashboard },
  { id: 'layer-duplicate', label: () => t('Make a copy'), icon: CopyPlus },
  { id: 'copy-look', label: () => t('Copy the look'), icon: Paintbrush },
  { id: 'layer-front', label: () => t('To front'), icon: BringToFront },
  { id: 'layer-delete', label: () => t('Delete'), icon: Trash2, danger: true },
]

export function QuickBar({ around, knob, topRoom, bottomRoom, width, height, actions, one, photos, onMore, onFillPages }: QuickBarProps) {
  const gap = useMediaQuery('(pointer: coarse)') ? FINGER_GAP : GAP
  // Under the thing when there is room, otherwise above it. Something that fills the view has the
  // bar on it, near the bottom.
  const onIt = Math.max(8, height - bottomRoom - 8 - BAR_HEIGHT)
  const below = Math.max(around.y + around.height, knob ? knob.y + KNOB_RADIUS : -Infinity) + gap
  const above = Math.min(around.y, knob ? knob.y - KNOB_RADIUS : Infinity) - gap - BAR_HEIGHT
  const top = below + BAR_HEIGHT <= height - bottomRoom ? Math.max(below, topRoom) : above >= topRoom ? Math.min(above, onIt) : onIt
  // Nothing to choose for something that is out of sight.
  if (around.x >= width || around.y >= height || around.x + around.width <= 0 || around.y + around.height <= 0) return null
  const items = ITEMS.filter((item) => (item.id === 'collage' ? photos : item.id === 'write-inside' ? one : true)).map((item) => ({ ...item, action: actions.find((a) => a.id === item.id) })).filter((item) => item.action && !item.action.disabledReason)
  // Half of the bar: its buttons (32 wide, 2 apart), its edge, and a little room beside it.
  const half = Math.min(((items.length + 1) * 34 + 8 + (onFillPages ? FILL_WIDTH : 0)) / 2 + 8, width / 2)
  const middle = Math.min(Math.max(around.x + around.width / 2, half), width - half)
  return (
    <div
      role="group"
      aria-label={t('Quick choices for what is picked')}
      data-quickbar
      onPointerDown={(event) => event.stopPropagation()}
      className="pointer-events-auto absolute z-[2] flex w-max -translate-x-1/2 items-center gap-0.5 rounded-xl border border-line bg-surface/95 p-1 shadow-float backdrop-blur"
      style={{ left: middle, top, height: BAR_HEIGHT, maxWidth: width - 16 }}
    >
      {onFillPages && (
        <Tooltip side="top" title={t('Go on over new pages')} description={t('This text runs off the bottom of its page. This ends it there and adds as many pages as the rest of it needs. The words keep running from page to page when you change them.')}>
          <button type="button" onClick={onFillPages} className="flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg bg-accent-soft px-2.5 text-[12px] font-medium text-accent transition-colors hover:brightness-95">
            <BookCopy size={15} />
            {t('Go on over new pages')}
          </button>
        </Tooltip>
      )}
      {items.map(({ id, label, icon: Icon, danger, action }) => (
        <Tooltip key={id} side="top" title={action!.title} description={action!.description} shortcut={action!.shortcut}>
          <button
            type="button"
            aria-label={label()}
            onClick={() => action!.run()}
            className={`flex h-8 items-center gap-1.5 rounded-lg px-2 text-[12px] w-8 justify-center font-medium text-ink-2 transition-colors hover:bg-subtle ${danger ? 'hover:text-danger' : 'hover:text-ink'}`}
          >
            <Icon size={15} />
            <span className="sr-only">{label()}</span>
          </button>
        </Tooltip>
      ))}
      <Tooltip side="top" title={t('More')} description={t('Every other choice for what is picked, like a right-click.')}>
        <button
          type="button"
          aria-label={t('More')}
          onClick={(event) => {
            const box = event.currentTarget.getBoundingClientRect()
            onMore(box.left, box.bottom + 4)
          }}
          className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-[12px] w-8 justify-center font-medium text-ink-2 transition-colors hover:bg-subtle hover:text-ink"
        >
          <Ellipsis size={15} />
          <span className="sr-only">{t('More')}</span>
        </button>
      </Tooltip>
    </div>
  )
}
