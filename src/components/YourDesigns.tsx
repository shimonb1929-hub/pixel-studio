import { EllipsisVertical, Search, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Action } from '../actions.ts'
import { exportFileName, uniqueName } from '../editor/fileNames.ts'
import { downloadBlob } from '../editor/io.ts'
import { copyDesign, deleteDesign, loadDesign, renameDesign, type SavedDesign } from '../editor/library.ts'
import { describeEdited } from '../editor/time.ts'
import { ContextMenu } from './ContextMenu.tsx'
import { Dialog } from './Dialog.tsx'
import { RenameDialog } from './RenameDialog.tsx'
import { Tooltip } from './Tooltip.tsx'
import { Button, inputClass } from './ui.tsx'
import { t } from '../i18n/i18n.ts'

// Gray and white squares behind the preview, so see-through parts look see-through.
const CHECKER: CSSProperties = {
  background: 'repeating-conic-gradient(#e8eaee 0% 25%, #ffffff 0% 50%) 50% / 12px 12px',
}

function Preview({ design }: { design: SavedDesign }) {
  const ref = useRef<HTMLImageElement>(null)

  // The picture lives in the browser's storage; it's shown through a short-lived address.
  useEffect(() => {
    const url = URL.createObjectURL(design.thumbnail)
    if (ref.current) ref.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [design.thumbnail])

  return (
    <div className="relative aspect-[16/10] border-b border-line bg-subtle">
      {/* Placed on top of the box, so tall designs can't stretch it. */}
      <div className="absolute inset-2.5 flex items-center justify-center">
        <img ref={ref} alt="" className="max-h-full max-w-full rounded-[3px] shadow-sm" style={CHECKER} />
      </div>
    </div>
  )
}

// One row shows at first, so the ways to start something new stay in sight.
const FIRST_ROW = 4
// With this many designs, looking through them takes a while, so they can be searched.
const WORTH_SEARCHING = 6

interface YourDesignsProps {
  designs: SavedDesign[]
  // When the list was read, for "Edited 5 minutes ago".
  now: number
  onOpen: (design: SavedDesign) => Promise<void>
  // Opens it to make the next one from it, with new words.
  onNext: (design: SavedDesign) => Promise<void>
  onChanged: () => void
}

export function YourDesigns({ designs, now, onOpen, onNext, onChanged }: YourDesignsProps) {
  const [opening, setOpening] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<SavedDesign | null>(null)
  const [showAll, setShowAll] = useState(false)
  const [menu, setMenu] = useState<{ design: SavedDesign; x: number; y: number } | null>(null)
  const [renaming, setRenaming] = useState<SavedDesign | null>(null)
  const [wanted, setWanted] = useState('')
  const [wrong, setWrong] = useState<string | null>(null)
  const searching = wanted.trim().toLowerCase()
  const found = searching ? designs.filter((d) => searching.split(/\s+/).every((word) => d.name.toLowerCase().includes(word))) : designs
  const shown = showAll || searching ? found : found.slice(0, FIRST_ROW)

  // Runs something with the browser's storage, then shows the list again.
  const change = (work: Promise<unknown>) => {
    setWrong(null)
    work.then(onChanged, (error: unknown) => {
      setWrong(error instanceof Error ? error.message : String(error))
      onChanged()
    })
  }

  const choices = (design: SavedDesign): Action[][] => [
    [
      {
        id: 'next-kept',
        group: 'Design',
        title: t('Make the next one…'),
        description: t('A new design just like it with new words, like next week’s sheet. This one stays as it is.'),
        keywords: [],
        run: () => void open(design, onNext),
      },
      {
        id: 'rename-kept',
        group: 'Design',
        title: t('Rename…'),
        description: t("Give your design a name you'll recognize later."),
        keywords: [],
        run: () => setRenaming(design),
      },
      {
        id: 'copy-kept',
        group: 'Design',
        title: t('Make a copy'),
        description: t('A second design just like it, so you can try something new and keep this one as it is.'),
        keywords: [],
        run: () => change(copyDesign(design, uniqueName(t('{name} copy', { name: design.name }), designs.map((d) => d.name)))),
      },
      {
        id: 'download-kept',
        group: 'Design',
        title: t('Save to your computer'),
        description: t('Downloads the whole design as a Project file, to keep it safe or to open it on another computer.'),
        keywords: [],
        run: () => change(loadDesign(design.id).then((project) => project && downloadBlob(project, exportFileName(design.name, 'project')))),
      },
    ],
    [{ id: 'delete-kept', group: 'Design', title: t('Delete…'), description: t("Remove this design from this browser. You'll be asked first."), keywords: [], run: () => setDeleting(design) }],
  ]

  async function open(design: SavedDesign, how = onOpen) {
    if (opening) return
    setOpening(design.id)
    try {
      await how(design)
    } finally {
      setOpening(null)
    }
  }

  return (
    <section aria-labelledby="your-designs" className="mt-9">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="your-designs" className="text-[15px] font-semibold tracking-tight text-ink">
          {t('Your designs')}
        </h2>
        <Tooltip
          side="top"
          title={t("Kept in this browser")}
          description={t("Everything you make is kept here automatically as you work. To keep a copy somewhere else, or to move a design to another computer, download it as a Project.")}
        >
          <span className="cursor-help text-xs text-ink-3">{t('Kept in this browser')}</span>
        </Tooltip>
      </div>
      {designs.length >= WORTH_SEARCHING && (
        <label className="relative mt-3 block">
          <Search size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-3" aria-hidden />
          <input type="search" dir="auto" aria-label={t('Find a design')} placeholder={t('Find a design by its name')} value={wanted} onChange={(e) => setWanted(e.target.value)} className={`${inputClass} ps-9`} />
        </label>
      )}
      {wrong && (
        <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-[13px] text-danger">
          {wrong}
        </p>
      )}
      {searching && found.length === 0 && <p className="mt-4 text-[13px] text-ink-2">{t('No design has that name. Try just one word of it.')}</p>}
      <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {shown.map((design) => (
          <li
            key={design.id}
            className="relative"
            onContextMenu={(event) => {
              event.preventDefault()
              setMenu({ design, x: event.clientX, y: event.clientY })
            }}
          >
            <Tooltip
              title={design.name}
              description={t('Open it to keep working. {width} × {height} pixels, with all its layers.', { width: design.width, height: design.height })}
              className="flex"
            >
              <button
                type="button"
                aria-label={t('Open {name}', { name: design.name })}
                aria-busy={opening === design.id || undefined}
                onClick={() => void open(design)}
                className="flex w-full flex-col overflow-hidden rounded-card border border-line bg-surface text-start shadow-card transition duration-150 hover:-translate-y-0.5 hover:border-accent/35 hover:shadow-float aria-busy:cursor-wait"
              >
                <Preview design={design} />
                <span className="block px-3 pb-3 pt-2.5">
                  <span className="block truncate pe-1 text-sm font-medium text-ink">{design.name}</span>
                  <span className="mt-0.5 block truncate text-xs text-ink-3">
                    {opening === design.id ? t('Opening…') : describeEdited(design.updatedAt, now)}
                  </span>
                </span>
              </button>
            </Tooltip>
            <Tooltip side="top" title={t('More')} description={t('Make the next one like it, rename it, make a copy, or save it to your computer.')} className="absolute end-11 top-2">
              <button
                type="button"
                aria-label={t('More for {name}', { name: design.name })}
                aria-haspopup="menu"
                onClick={(event) => {
                  const at = event.currentTarget.getBoundingClientRect()
                  setMenu({ design, x: at.left, y: at.bottom + 4 })
                }}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-line bg-surface/95 text-ink-3 shadow-sm transition-colors hover:text-ink"
              >
                <EllipsisVertical size={14} />
              </button>
            </Tooltip>
            <Tooltip side="top" title={t("Delete")} description={t("Remove this design from this browser. You'll be asked first.")} className="absolute end-2 top-2">
              <button
                type="button"
                aria-label={t('Delete {name}', { name: design.name })}
                onClick={() => setDeleting(design)}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-line bg-surface/95 text-ink-3 shadow-sm transition-colors hover:border-[#f9dbaf] hover:bg-danger-soft hover:text-danger"
              >
                <Trash2 size={14} />
              </button>
            </Tooltip>
          </li>
        ))}
      </ul>
      {designs.length > FIRST_ROW && !searching && (
        <div className="mt-3 flex justify-center">
          <Button variant="ghost" className="h-8 px-3 text-[13px]" onClick={() => setShowAll(!showAll)} aria-expanded={showAll}>
            {showAll ? t('Show fewer') : t('Show all {count} designs', { count: designs.length })}
          </Button>
        </div>
      )}

      {menu && <ContextMenu x={menu.x} y={menu.y} sections={choices(menu.design)} hasDocument onClose={() => setMenu(null)} />}
      {renaming && (
        <RenameDialog
          name={renaming.name}
          onRename={(name) => {
            setRenaming(null)
            if (name !== renaming.name) change(renameDesign(renaming, name))
          }}
          onClose={() => setRenaming(null)}
        />
      )}
      {deleting && (
        <Dialog
          title={t('Delete “{name}”?', { name: deleting.name })}
          subtitle={t("It will be removed from this browser for good. Project files you downloaded are not affected.")}
          submitLabel={t("Delete design")}
          cancelLabel={t("Keep it")}
          danger
          onSubmit={() => {
            setDeleting(null)
            // The card goes once the browser has really removed the design, not before.
            change(deleteDesign(deleting.id))
          }}
          onClose={() => setDeleting(null)}
        />
      )}
    </section>
  )
}
