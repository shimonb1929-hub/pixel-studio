import { Check, ChevronDown, Clapperboard, ChevronUp, CircleAlert, CircleHelp, Download, Menu as MenuIcon, Redo2, Search, Undo2 } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { actionBlocker, groupName, NEEDS_DOCUMENT_HINT, type Action, type ActionGroup } from '../actions.ts'
import { inSentence, msg, t } from '../i18n/i18n.ts'
import type { SaveStatus } from '../hooks/useAutosave.ts'
import { useEscape } from '../hooks/useEscape.ts'
import { useRememberedChoice } from '../hooks/useRememberedChoice.ts'
import { shortcut } from '../keys.ts'
import { LanguagePicker } from './LanguagePicker.tsx'
import { Tooltip } from './Tooltip.tsx'
import { Button } from './ui.tsx'

// The menu shows everything at once, in columns on a wide screen (one long list on a narrow one),
// so nothing has to be scrolled to or remembered. It starts with the everyday choices; "Show every
// choice" adds the rarely needed ones (and stays that way next time). Search finds them all either way.
// Wide screens get a fifth column so even a short laptop screen shows every group without scrolling.
const MENU_COLUMNS: ActionGroup[][] = [['Design'], ['Edit', 'Select', 'View'], ['Layers', 'Photo'], ['Whole design', 'Pages']]
const WIDE_MENU_COLUMNS: ActionGroup[][] = [['Design'], ['Edit', 'Select', 'View'], ['Layers'], ['Photo', 'Whole design'], ['Pages']]
const WIDE_MENU = '(min-width: 1280px)'

function MainMenu({ actions, hasDocument }: { actions: Action[]; hasDocument: boolean }) {
  const [open, setOpen] = useState(false)
  const [showAll, setShowAll] = useRememberedChoice('pixel-studio-menu-every-choice')
  const extraCount = actions.filter((action) => action.extra && MENU_COLUMNS.flat().includes(action.group)).length
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    window.addEventListener('pointerdown', onPointerDown)
    return () => window.removeEventListener('pointerdown', onPointerDown)
  }, [open])
  useEscape(open, () => close(true))

  function close(returnFocus: boolean) {
    setOpen(false)
    if (returnFocus) buttonRef.current?.focus()
  }

  function handleMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])
    const index = items.indexOf(document.activeElement as HTMLElement)
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      items[(index + step + items.length) % items.length]?.focus()
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      items[event.key === 'Home' ? 0 : items.length - 1]?.focus()
    } else if (event.key === 'Tab') {
      close(false)
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <Tooltip title={t("Menu")} description={t("Everything you can do, in one list. You can also type what you want in the search box.")}>
        <button
          ref={buttonRef}
          type="button"
          aria-haspopup="menu"
          aria-label={t('Menu')}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className={`flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors ${
            open ? 'bg-surface text-ink shadow-sm' : 'text-ink-2 hover:bg-surface hover:text-ink'
          }`}
        >
          <MenuIcon size={16} />
          <span className="hidden sm:inline">{t('Menu')}</span>
        </button>
      </Tooltip>
      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-label={t("Menu")}
          onKeyDown={handleMenuKeyDown}
          className="absolute start-0 top-full z-40 mt-2 flex max-h-[calc(100vh-5rem)] w-72 flex-col overflow-y-auto rounded-2xl border border-line bg-surface p-2 shadow-float lg:fixed lg:start-4 lg:top-14 lg:mt-0 lg:w-max lg:p-3"
        >
          <div className="flex flex-col lg:flex-row lg:gap-2">
            {(window.matchMedia(WIDE_MENU).matches ? WIDE_MENU_COLUMNS : MENU_COLUMNS).map((column, columnIndex) => (
              <div key={columnIndex} className="flex flex-col lg:w-56 lg:border-s lg:border-line lg:ps-2 lg:first:border-s-0 lg:first:ps-0">
                {column.map((group, groupIndex) => (
                  <div key={group} role="group" aria-label={groupName(group)}>
                    {(groupIndex > 0 || columnIndex > 0) && <div role="separator" className={`mx-1 my-1.5 border-t border-line ${groupIndex === 0 ? 'lg:hidden' : ''}`} />}
                    <div className="px-2.5 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-3">{groupName(group)}</div>
                    {actions
                      .filter((action) => action.group === group && (showAll || !action.extra))
                      .map((action) => {
                        const blocker = actionBlocker(action, hasDocument)
                        const enabled = blocker === null
                        return (
                          <Tooltip
                            key={action.id}
                            side="right"
                            title={action.title.replace('…', '')}
                            description={action.description}
                            note={blocker ?? undefined}
                            className="flex"
                          >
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
                              className="flex w-full items-center justify-between gap-6 whitespace-nowrap rounded-lg px-2.5 py-2 text-start text-[13px] text-ink outline-none hover:bg-subtle focus-visible:bg-subtle aria-disabled:cursor-not-allowed aria-disabled:text-ink-3 aria-disabled:hover:bg-transparent"
                            >
                              <span>{action.title}</span>
                              {action.shortcut && (
                                <span dir="ltr" className="text-xs text-ink-3">
                                  {action.shortcut}
                                </span>
                              )}
                            </button>
                          </Tooltip>
                        )
                      })}
                  </div>
                ))}
              </div>
            ))}
          </div>
          {extraCount > 0 && (
            <div className="mt-1.5 border-t border-line pt-1.5">
              <Tooltip
                title={showAll ? t('Show fewer choices') : t('Show every choice')}
                description={showAll ? t('Go back to the everyday choices. The others can still be found by typing in the search box.') : t('Also show the choices that are rarely needed or are one click away somewhere else.')}
                className="flex"
              >
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  aria-expanded={showAll}
                  onClick={() => setShowAll(!showAll)}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[13px] font-medium text-accent outline-none hover:bg-subtle focus-visible:bg-subtle"
                >
                  {showAll ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  {showAll ? t('Show fewer choices') : t('Show every choice ({count} more)', { count: extraCount })}
                </button>
              </Tooltip>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

const KEPT_HERE = msg('Your design is kept in this browser as you work, so you can close it any time. Open it again from the start screen, under Your designs.')

// Says whether the design is safely kept, so there's never a need to wonder.
function SaveIndicator({ status, problem }: { status: SaveStatus; problem: string | null }) {
  if (status === 'failed') {
    return (
      <Tooltip
        title={t("Not saved")}
        description={t('{problem} Download your design to keep it. Choose Project to keep every layer.', { problem: problem ?? t("Your latest changes couldn't be kept in this browser.") })}
      >
        <span aria-live="polite" className="flex cursor-default items-center gap-1.5 whitespace-nowrap text-[13px] font-medium text-danger">
          <CircleAlert size={15} />
          {t('Not saved')}
        </span>
      </Tooltip>
    )
  }
  const saved = status === 'saved'
  // Not announced to screen readers: hearing "Saving, Saved" after every stroke would be tiring.
  return (
    <Tooltip title={saved ? t('Saved') : t('Saving')} description={t(KEPT_HERE)}>
      <span className="flex cursor-default items-center gap-1.5 whitespace-nowrap text-[13px] text-ink-3">
        {saved && <Check size={15} />}
        {saved ? t('Saved') : t('Saving…')}
      </span>
    </Tooltip>
  )
}

interface TopBarProps {
  actions: Action[]
  documentName: string | null
  saveStatus: SaveStatus | null
  saveProblem: string | null
  onRename: () => void
  undoLabel: string | null
  redoLabel: string | null
  onUndo: () => void
  onRedo: () => void
  onSearch: () => void
  onHelp: () => void
  onDownload: () => void
  // The video studio: on while the design is being made into a video.
  video?: { on: boolean; toggle: () => void }
}

export function TopBar({
  actions,
  documentName,
  saveStatus,
  saveProblem,
  onRename,
  undoLabel,
  redoLabel,
  onUndo,
  onRedo,
  onSearch,
  onHelp,
  onDownload,
  video,
}: TopBarProps) {
  const hasDocument = documentName !== null
  // On narrower screens the sides take the room they need and the search box gets what is left,
  // so it never covers Menu, Undo or Redo.
  return (
    // On a phone the bar keeps only what fits: the name of the app and the word on each button step
    // aside, and every button keeps its picture.
    <header className="grid h-14 shrink-0 grid-cols-[auto_minmax(2.25rem,1fr)_auto] items-center gap-1.5 px-2 sm:gap-3 sm:px-3 xl:grid-cols-[minmax(max-content,1fr)_minmax(2.25rem,28rem)_minmax(max-content,1fr)]">
      <div className="flex min-w-0 items-center gap-1 sm:gap-2">
        <span className="hidden whitespace-nowrap px-2 text-[15px] font-semibold tracking-tight text-ink md:inline">Pixel Studio</span>
        <MainMenu actions={actions} hasDocument={hasDocument} />
        <div data-keeps-typing="" className="flex items-center sm:ms-1">
          <Button
            variant="ghost"
            aria-label={t("Undo")}
            className="h-9 w-9"
            disabled={!undoLabel}
            onClick={onUndo}
            tip={{
              title: undoLabel ? t('Undo {step}', { step: inSentence(undoLabel) }) : t('Undo'),
              shortcut: shortcut('mod', 'Z'),
              description: t('Take back your last change. Press again to keep going back.'),
              note: undoLabel ? undefined : hasDocument ? t('Nothing to undo yet.') : t(NEEDS_DOCUMENT_HINT),
            }}
          >
            <Undo2 size={17} />
          </Button>
          <Button
            variant="ghost"
            aria-label={t("Redo")}
            className="h-9 w-9"
            disabled={!redoLabel}
            onClick={onRedo}
            tip={{
              title: redoLabel ? t('Redo {step}', { step: inSentence(redoLabel) }) : t('Redo'),
              shortcut: shortcut('mod', 'shift', 'Z'),
              description: t('Bring back a change you just undid.'),
              note: redoLabel ? undefined : hasDocument ? t('Nothing to redo. Redo works right after you undo.') : t(NEEDS_DOCUMENT_HINT),
            }}
          >
            <Redo2 size={17} />
          </Button>
        </div>
      </div>

      <Tooltip
        title={t("Search")}
        shortcut={shortcut('mod', 'K')}
        description={t("Type what you want to do in your own words, like “save”, “bigger” or “new”, and pick it from the list.")}
        className="@container mx-auto flex w-full max-w-[28rem]"
      >
        <button
          type="button"
          onClick={onSearch}
          aria-label={t('What do you want to do?')}
          className="flex h-9 w-full items-center justify-center gap-2.5 rounded-xl border border-transparent bg-surface px-2.5 text-sm @[8rem]:justify-start @[8rem]:px-3 text-ink-3 shadow-card transition-colors hover:border-line hover:text-ink-2"
        >
          <Search size={16} className="shrink-0" />
          {/* The whole question where it fits, else just "Search"; the keys only with room to spare. */}
          <span className="hidden flex-1 truncate text-start @[14rem]:block">{t('What do you want to do?')}</span>
          <span className="hidden flex-1 truncate text-start @[8rem]:block @[14rem]:hidden">{t('Search')}</span>
          <kbd dir="ltr" className="hidden rounded-md border border-line bg-subtle px-1.5 py-0.5 font-sans text-[11px] text-ink-3 @[19rem]:block">
            {shortcut('mod', 'K')}
          </kbd>
        </button>
      </Tooltip>

      <div className="flex min-w-0 items-center justify-end gap-1 sm:gap-3">
        <Button
          variant="ghost"
          className="h-9 px-2.5"
          aria-label={t('Help')}
          onClick={onHelp}
          tip={{
            title: t('Help'),
            shortcut: 'F1',
            description: t('Not sure which tool to use? Find it by what you want to do, and see what each tool does, when to use it and how.'),
            pro: false,
          }}
        >
          <CircleHelp size={17} />
          <span className="hidden lg:inline">{t('Help')}</span>
        </Button>
        <LanguagePicker compact />
        {documentName && (
          <Tooltip title={t("Rename design")} description={t("Click to change your design's name. It's used in Your designs and for downloaded files.")} className="hidden min-w-0 lg:flex">
            <button
              type="button"
              aria-label={t('Design name: {name}. Click to rename', { name: documentName })}
              onClick={onRename}
              className="max-w-[14rem] truncate rounded-md px-1.5 py-1 text-[13px] text-ink-2 transition-colors hover:bg-surface hover:text-ink"
            >
              {documentName}
            </button>
          </Tooltip>
        )}
        {documentName && saveStatus && (
          <div className="hidden md:flex">
            <SaveIndicator status={saveStatus} problem={saveProblem} />
          </div>
        )}
        {hasDocument && video && (
          <Button
            variant={video.on ? 'primary' : 'secondary'}
            aria-label={t('Video')}
            aria-pressed={video.on}
            className="h-9 px-2.5 sm:px-3"
            onClick={video.toggle}
            tip={{
              title: video.on ? t('Back to designing') : t('Make a video'),
              description: video.on
                ? t('Leave the video studio. Your scenes and moves are kept.')
                : t('Turn your design into a video: each page is a scene, and things come in, go out and move. Press again to go back to designing.'),
            }}
          >
            <Clapperboard size={16} />
            <span className="hidden sm:inline">{t('Video')}</span>
          </Button>
        )}
        <Button
          variant="primary"
          aria-label={t('Download')}
          data-tour="download"
          className="h-9 px-3 sm:px-4"
          disabled={!hasDocument}
          onClick={onDownload}
          tip={{
            title: t('Download'),
            shortcut: shortcut('mod', 'S'),
            description: t('Save your design to your computer as a PNG or JPG picture you can share or print.'),
            note: hasDocument ? undefined : t(NEEDS_DOCUMENT_HINT),
          }}
        >
          <Download size={16} />
          <span className="hidden sm:inline">{t('Download')}</span>
        </Button>
      </div>
    </header>
  )
}
