import { Search, X } from 'lucide-react'
import { createElement, useEffect, useId, useMemo, useRef, useState, type MouseEvent } from 'react'
import { t } from '../i18n/i18n.ts'
import { ICON_GROUPS } from '../video/iconCatalog.ts'
import { findIcons, loadIcons, type IconData } from '../video/icons.ts'
import { Tooltip } from './Tooltip.tsx'

// The objects and icons window: plain drawings of everyday things, by group or found by name.
// Clicking one adds it to the page as a shape that can be recolored, resized and moved.
export function ObjectLibrary({ onPick, onClose }: { onPick: (data: IconData, id: string, name: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const pressedBackdropRef = useRef(false)
  const titleId = useId()
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState<string | null>(null)
  const [data, setData] = useState<IconData | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog || dialog.open) return
    dialog.showModal()
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus()
  }, [])

  useEffect(() => {
    let live = true
    loadIcons().then(
      (d) => live && setData(d),
      () => live && setFailed(true),
    )
    return () => {
      live = false
    }
  }, [])

  const found = useMemo(() => findIcons(query, query.trim() ? null : group), [query, group])

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (pressedBackdropRef.current && event.target === event.currentTarget) onClose()
  }

  const chip = (id: string | null, label: string) => (
    <button
      key={id ?? 'all'}
      type="button"
      aria-pressed={group === id}
      onClick={() => setGroup(id)}
      className={`shrink-0 rounded-full px-3 py-1 text-[12px] font-medium ${group === id ? 'bg-accent text-white' : 'bg-subtle text-ink-2 hover:text-ink'}`}
    >
      {label}
    </button>
  )

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onPointerDown={(event) => (pressedBackdropRef.current = event.target === event.currentTarget)}
      onClick={handleBackdropClick}
      // Keys pressed in this window stay here, so Undo or Delete can't change the design behind it.
      onKeyDown={(event) => event.stopPropagation()}
      className="m-auto h-[min(44rem,calc(100dvh-2rem))] w-[min(52rem,calc(100vw-2rem))] max-w-none rounded-2xl border border-line bg-surface p-0 text-ink shadow-float backdrop:bg-[rgb(16_24_40/0.32)] backdrop:backdrop-blur-[2px]"
    >
      <div className="flex h-full flex-col">
        <div className="flex flex-col gap-3 border-b border-line px-5 pb-3 pt-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 id={titleId} className="text-base font-semibold tracking-tight">{t('Objects and icons')}</h2>
              <p className="mt-0.5 text-[13px] text-ink-2">{t('Click one to add it. Then color it, size it and give it moves like any shape.')}</p>
            </div>
            <button type="button" aria-label={t('Close')} onClick={onClose} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-2 hover:bg-subtle hover:text-ink">
              <X size={18} />
            </button>
          </div>
          <label className="relative block">
            <Search size={16} aria-hidden className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-3" />
            <input
              data-autofocus
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('Find an object, like tree or car')}
              aria-label={t('Find an object')}
              className="h-9 w-full rounded-lg border border-line bg-subtle ps-9 pe-3 text-sm text-ink outline-none focus:border-accent focus:bg-surface"
            />
          </label>
          <div role="group" aria-label={t('Groups')} className="flex gap-1.5 overflow-x-auto pb-1">
            {chip(null, t('All'))}
            {ICON_GROUPS.map((g) => chip(g.id, t(g.name)))}
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {failed ? (
            <p role="alert" className="text-[13px] text-ink-2">{t('The objects couldn’t be loaded. Check the internet connection, then try again.')}</p>
          ) : !data ? (
            <p className="text-[13px] text-ink-3">{t('Loading…')}</p>
          ) : found.length === 0 ? (
            <p className="text-[13px] text-ink-3">{t('Nothing found. Try another word.')}</p>
          ) : (
            <ul aria-label={t('Objects')} className="grid grid-cols-[repeat(auto-fill,minmax(5.25rem,1fr))] gap-1.5">
              {found.map((icon) => (
                <li key={icon.id}>
                  <Tooltip title={icon.name} description={t('Click to add it to the page.')} className="flex">
                    <button
                      type="button"
                      aria-label={icon.name}
                      onClick={() => onPick(data, icon.id, icon.name)}
                      className="flex h-20 w-full flex-col items-center justify-center gap-1 rounded-lg border border-transparent text-ink hover:border-line hover:bg-subtle"
                    >
                      <svg viewBox={`0 0 ${data.size} ${data.size}`} width={30} height={30} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        {data.icons[icon.id]?.map(([tag, attrs], i) => createElement(tag, { key: i, ...attrs }))}
                      </svg>
                      <span className="line-clamp-2 w-full px-0.5 text-center text-[11px] leading-tight text-ink-2">{icon.name}</span>
                    </button>
                  </Tooltip>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </dialog>
  )
}
