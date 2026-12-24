import { ArrowLeft, ChevronDown, ChevronRight, ChevronUp, Clapperboard, FileText, Files, Image, Layers, Menu as MenuIcon, PencilLine, Plus, ZoomIn, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { actionBlocker, groupName, type Action, type ActionGroup } from '../actions.ts'
import { useEscape } from '../hooks/useEscape.ts'
import { PHONE_SCREEN, useMediaQuery } from '../hooks/useMediaQuery.ts'
import { useRememberedChoice } from '../hooks/useRememberedChoice.ts'
import { isRtl, msg, t } from '../i18n/i18n.ts'
import { Tooltip } from './Tooltip.tsx'

// The menu opens as one short list: starting, opening and downloading, a few topics, and help.
// Pressing a topic shows what is in it, so there are never more than a handful of things to read at
// once. Each topic starts with its everyday choices; "Show every choice" adds the rarely needed ones
// (and stays that way next time). The search box finds them all either way.
interface Topic {
  name: string
  icon: LucideIcon
  // A second group in a topic gets its own small title.
  groups: ActionGroup[]
}

const TOPICS: Topic[] = [
  { name: msg('Add'), icon: Plus, groups: ['Add'] },
  { name: msg('Edit'), icon: PencilLine, groups: ['Edit', 'Select'] },
  { name: msg('Photo'), icon: Image, groups: ['Photo'] },
  { name: msg('Layers'), icon: Layers, groups: ['Layers'] },
  { name: msg('Pages'), icon: Files, groups: ['Pages'] },
  { name: msg('This design'), icon: FileText, groups: ['Design', 'Whole design'] },
  { name: msg('Video'), icon: Clapperboard, groups: ['Video'] },
  { name: msg('View'), icon: ZoomIn, groups: ['View'] },
]
// These sit in the first list itself, above and below the topics.
const FIRST = ['new', 'open', 'download', 'print']
const LAST = ['lessons', 'help', 'close']

const ROW = 'flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-start text-[13px] outline-none hover:bg-subtle focus-visible:bg-subtle'

export function MainMenu({ actions, hasDocument }: { actions: Action[]; hasDocument: boolean }) {
  const [open, setOpen] = useState(false)
  const [topicName, setTopicName] = useState<string | null>(null)
  const [showAll, setShowAll] = useRememberedChoice('pixel-studio-menu-every-choice')
  // A phone has room for one list at a time, so a topic takes the place of the first list.
  const phone = useMediaQuery(PHONE_SCREEN)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const topicRef = useRef<HTMLDivElement>(null)
  // Set when a topic was opened with the keys, so the next key press is already in it.
  const focusTopic = useRef(false)

  const inTopic = (topic: Topic, action: Action) => topic.groups.includes(action.group) && !FIRST.includes(action.id) && !LAST.includes(action.id)
  // Before there is a design, a topic where nothing can be done yet would only be in the way.
  const topics = TOPICS.filter((topic) => hasDocument || actions.some((action) => inTopic(topic, action) && !action.needsDocument))
  const topic = topics.find((one) => one.name === topicName) ?? null

  useEffect(() => {
    if (!open) return
    listRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    window.addEventListener('pointerdown', onPointerDown)
    return () => window.removeEventListener('pointerdown', onPointerDown)
  }, [open])
  useEffect(() => {
    if (topicName && (focusTopic.current || phone)) topicRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    focusTopic.current = false
  }, [topicName, phone])
  useEscape(open, () => close(true))

  function close(returnFocus: boolean) {
    setOpen(false)
    setTopicName(null)
    if (returnFocus) buttonRef.current?.focus()
  }

  function backToList() {
    const name = topicName
    setTopicName(null)
    // On a phone the list is only there again after this.
    requestAnimationFrame(() => listRef.current?.querySelector<HTMLElement>(`[data-topic="${name}"]`)?.focus())
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const focused = document.activeElement as HTMLElement
    const pane = topicRef.current?.contains(focused) ? topicRef.current : listRef.current
    const items = Array.from(pane?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])
    const index = items.indexOf(focused)
    const into = isRtl() ? 'ArrowLeft' : 'ArrowRight'
    const back = isRtl() ? 'ArrowRight' : 'ArrowLeft'
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      items[(index + step + items.length) % items.length]?.focus()
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      items[event.key === 'Home' ? 0 : items.length - 1]?.focus()
    } else if (event.key === into && focused.dataset.topic) {
      event.preventDefault()
      if (topicName === focused.dataset.topic) topicRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
      focusTopic.current = true
      setTopicName(focused.dataset.topic)
    } else if (event.key === back && pane === topicRef.current) {
      event.preventDefault()
      backToList()
    } else if (event.key === 'Tab') {
      close(false)
    }
  }

  const row = (action: Action) => {
    const blocker = actionBlocker(action, hasDocument)
    const enabled = blocker === null
    return (
      <Tooltip key={action.id} side="right" title={action.title.replace('…', '')} description={action.description} note={blocker ?? undefined} className="flex">
        <button
          type="button"
          role="menuitem"
          tabIndex={-1}
          aria-disabled={!enabled || undefined}
          onClick={() => {
            if (!enabled) return
            close(false)
            action.run()
          }}
          className={`${ROW} justify-between text-ink aria-disabled:cursor-not-allowed aria-disabled:text-ink-3 aria-disabled:hover:bg-transparent`}
        >
          <span>{action.title}</span>
          {action.shortcut && !phone && (
            <span dir="ltr" className="shrink-0 whitespace-nowrap text-xs text-ink-3">
              {action.shortcut}
            </span>
          )}
        </button>
      </Tooltip>
    )
  }
  const rows = (ids: string[]) => ids.flatMap((id) => actions.find((action) => action.id === id) ?? []).map(row)
  const line = <div role="separator" className="mx-1 my-1.5 border-t border-line" />

  const topicList = topic && (
    <div ref={topicRef} role="menu" aria-label={t(topic.name)} className={`flex min-w-0 flex-col overflow-y-auto ${phone ? 'w-72' : 'w-80 border-s border-line ps-2'}`}>
      {phone && (
        <button type="button" role="menuitem" tabIndex={-1} aria-label={t('Back to the menu')} onClick={backToList} className={`${ROW} mb-1 font-semibold text-ink`}>
          <ArrowLeft size={16} className="shrink-0 text-ink-2 rtl:rotate-180" />
          {t(topic.name)}
        </button>
      )}
      {topic.groups.map((group, index) => (
        <div key={group} role="group" aria-label={groupName(group)}>
          {index > 0 && line}
          {actions.filter((action) => inTopic({ ...topic, groups: [group] }, action) && (showAll || !action.extra)).map(row)}
        </div>
      ))}
      <ShowEvery count={actions.filter((action) => action.extra && inTopic(topic, action)).length} showAll={showAll} onChange={setShowAll} />
    </div>
  )

  return (
    <div ref={rootRef} className="relative">
      <Tooltip title={t('Menu')} description={t('Everything you can do, sorted by topic. You can also type what you want in the search box.')}>
        <button
          ref={buttonRef}
          type="button"
          aria-haspopup="menu"
          aria-label={t('Menu')}
          aria-expanded={open}
          onClick={() => (open ? close(false) : setOpen(true))}
          className={`flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors ${open ? 'bg-surface text-ink shadow-sm' : 'text-ink-2 hover:bg-surface hover:text-ink'}`}
        >
          <MenuIcon size={16} />
          <span className="hidden sm:inline">{t('Menu')}</span>
        </button>
      </Tooltip>
      {open && (
        <div
          role="menu"
          aria-label={t('Menu')}
          onKeyDown={handleKeyDown}
          className="absolute start-0 top-full z-40 mt-2 flex max-h-[calc(100dvh-4.5rem)] gap-2 rounded-2xl border border-line bg-surface p-2 shadow-float"
        >
          {!(phone && topic) && (
            <div ref={listRef} className={`flex flex-col overflow-y-auto ${phone ? 'w-72' : 'w-60'}`}>
              {rows(FIRST)}
              {line}
              {topics.map(({ name, icon: Icon }) => (
                <button
                  key={name}
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  aria-haspopup="menu"
                  aria-expanded={topicName === name}
                  data-topic={name}
                  onClick={(event) => {
                    // Pressed with the keys rather than the mouse.
                    focusTopic.current = event.detail === 0
                    setTopicName(name)
                  }}
                  className={`${ROW} ${topicName === name ? 'bg-accent-soft font-medium text-accent hover:bg-accent-soft' : 'text-ink'}`}
                >
                  <Icon size={16} className={`shrink-0 ${topicName === name ? '' : 'text-ink-2'}`} />
                  <span className="flex-1">{t(name)}</span>
                  <ChevronRight size={14} className="shrink-0 text-ink-3 rtl:rotate-180" />
                </button>
              ))}
              {line}
              {rows(LAST)}
            </div>
          )}
          {topicList}
        </div>
      )}
    </div>
  )
}

function ShowEvery({ count, showAll, onChange }: { count: number; showAll: boolean; onChange: (all: boolean) => void }) {
  if (count === 0) return null
  return (
    <div className="mt-1.5 border-t border-line pt-1.5">
      <Tooltip
        side="right"
        title={showAll ? t('Show fewer choices') : t('Show every choice')}
        description={showAll ? t('Go back to the everyday choices. The others can still be found by typing in the search box.') : t('Also show the choices that are rarely needed or are one click away somewhere else.')}
        className="flex"
      >
        <button type="button" role="menuitem" tabIndex={-1} aria-expanded={showAll} onClick={() => onChange(!showAll)} className={`${ROW} gap-2 font-medium text-accent`}>
          {showAll ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          {showAll ? t('Show fewer choices') : t('Show every choice ({count} more)', { count })}
        </button>
      </Tooltip>
    </div>
  )
}
