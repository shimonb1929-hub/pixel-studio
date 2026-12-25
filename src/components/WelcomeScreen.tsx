import { FolderOpen, Lightbulb, MonitorDown, Plus } from 'lucide-react'
import { useEffect, useMemo, type ReactNode } from 'react'
import type { SavedDesign } from '../editor/library.ts'
import { useSavedDesigns } from '../hooks/useSavedDesigns.ts'
import { shortcut } from '../keys.ts'
import { SIZE_PRESETS, type SizePreset } from '../presets.ts'
import { Tooltip } from './Tooltip.tsx'
import { Button } from './ui.tsx'
import { YourDesigns } from './YourDesigns.tsx'
import { t, useLanguage } from '../i18n/i18n.ts'
import { LAYOUT_KINDS, LAYOUTS, buildLayout, loadLayoutFonts, type LayoutKind } from '../layouts/layouts.ts'
import { useFontsVersion } from '../hooks/useFontsVersion.ts'
import { StartLessons } from '../lessons/StartLessons.tsx'
import { DesignPreview } from './LayoutsDialog.tsx'

const PREVIEW_MAX = 40

// An outline with the same shape as the design, so you can see wide, tall or square at a glance.
function ShapePreview({ width, height }: { width: number; height: number }) {
  const scale = PREVIEW_MAX / Math.max(width, height)
  return (
    <div className="flex h-12 w-12 items-center justify-center">
      <div
        className="rounded-[3px] border-[1.5px] border-ink-3/45 bg-subtle transition-colors group-hover:border-accent group-hover:bg-accent-soft"
        style={{ width: Math.round(width * scale), height: Math.round(height * scale) }}
      />
    </div>
  )
}

function Tile({ label, detail, preview, onClick }: { label: string; detail: string; preview: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-full flex-col items-center gap-3 rounded-card border border-line bg-surface px-3 pb-4 pt-5 shadow-card transition duration-150 hover:-translate-y-0.5 hover:border-accent/35 hover:shadow-float"
    >
      {preview}
      <span>
        <span className="block text-sm font-medium text-ink">{label}</span>
        <span dir="auto" className="mt-0.5 block text-xs tabular-nums text-ink-3">{detail}</span>
      </span>
    </button>
  )
}

// One ready layout of each kind, drawn from its own shapes and words, and a way to see them all.
function ReadyLayouts({ onLayouts }: { onLayouts: (kind: 'all' | LayoutKind, layoutId?: string) => void }) {
  const fonts = useFontsVersion()
  const language = useLanguage()
  const firsts = LAYOUT_KINDS.map((kind) => LAYOUTS.find((l) => l.kind === kind.value)!)
  useEffect(() => {
    for (const layout of firsts) void loadLayoutFonts(layout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const previews = useMemo(() => firsts.map((layout) => buildLayout(layout)), [fonts, language])

  return (
    <>
      <h2 className="mt-10 text-[15px] font-semibold tracking-tight text-ink">{t('Or start from a ready layout')}</h2>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {firsts.map((layout, i) => {
          const kind = LAYOUT_KINDS[i]
          return (
            <Tooltip key={layout.id} title={kind.label} description={t('{description} Made of shapes, words and colors you can change.', { description: kind.description })} className="flex">
              <Tile
                label={kind.label}
                detail={layout.name}
                preview={
                  <div className="flex h-24 items-center justify-center">
                    <DesignPreview doc={previews[i]} maxWidth={90} maxHeight={96} label={t('Preview of {name}', { name: layout.name })} />
                  </div>
                }
                onClick={() => onLayouts(kind.value, layout.id)}
              />
            </Tooltip>
          )
        })}
        <Tooltip title={t('All layouts')} description={t('See every ready layout and try their colors.')} className="flex">
          <Tile
            label={t('All layouts')}
            detail={t('{count} to choose from', { count: LAYOUTS.length })}
            preview={
              <div className="grid h-24 w-20 grid-cols-2 place-content-center gap-1.5">
                {[0, 1, 2, 3].map((n) => (
                  <div key={n} className="h-9 rounded-[3px] border-[1.5px] border-ink-3/45 bg-subtle transition-colors group-hover:border-accent group-hover:bg-accent-soft" />
                ))}
              </div>
            }
            onClick={() => onLayouts('all')}
          />
        </Tooltip>
      </div>
    </>
  )
}

interface WelcomeScreenProps {
  // `taken` are the names of the designs already kept, so the new one can be told apart.
  onPreset: (preset: SizePreset, taken: string[]) => void
  onCustom: () => void
  onOpen: () => void
  onOpenDesign: (design: SavedDesign) => Promise<void>
  // Makes the next one like it, with new words.
  onNextDesign: (design: SavedDesign) => Promise<void>
  // Ideas for arranging the pages of a booklet or a sheet.
  onBooklet: () => void
  // Opens the ready layouts, showing a kind (and a layout) first.
  onLayouts: (kind: 'all' | LayoutKind, layoutId?: string) => void
  // Puts Pixel Studio on this device as an app. Left out when it's already the installed app.
  onInstall?: () => void
  // Asks for a photo and shows what it could become.
  onIdeas: () => void
  // Starts a lesson, or opens the list of all of them.
  onLesson: (id: string) => void
  onLessons: () => void
}

export function WelcomeScreen({ onPreset, onCustom, onOpen, onOpenDesign, onNextDesign, onBooklet, onLayouts, onInstall, onIdeas, onLesson, onLessons }: WelcomeScreenProps) {
  const { designs, loadedAt, refresh } = useSavedDesigns()
  // People coming back see their designs first, then the ways to start something new.
  const returning = designs.length > 0

  return (
    <div className="flex h-full overflow-y-auto">
      <div className="m-auto w-full max-w-3xl px-6 py-10">
        <h1 className="text-center text-[28px] font-semibold tracking-tight text-ink">{t('What are you making today?')}</h1>
        <p className="mt-2 text-center text-[15px] text-ink-2">
          {returning ? t('Pick up where you left off, or start something new.') : t('Pick a size to start, or open a picture from your computer.')}
        </p>
        {onInstall && (
          <div className="mt-3 flex justify-center">
            <Button
              variant="ghost"
              className="h-8 px-3 text-[13px] text-ink-2"
              onClick={onInstall}
              tip={{
                title: t('Install as an app'),
                description: t('Put Pixel Studio on your computer, phone or tablet with its own icon on the desktop or home screen. It opens in its own window, like any other program, and works without internet.'),
              }}
            >
              <MonitorDown size={15} />
              {t('Get the app for your desktop')}
            </Button>
          </div>
        )}

        <StartLessons onLesson={onLesson} onLessons={onLessons} />

        <div className="mx-auto mt-3 flex max-w-[560px]">
          <Tooltip title={t('Show me ideas')} description={t('Pick one photo and see what it could become: fixes it needs and looks that suit it. The photo stays on your computer.')} className="flex min-w-0 flex-1">
            <button
              type="button"
              onClick={onIdeas}
              className="group flex min-w-0 flex-1 items-center gap-3 rounded-2xl border border-line bg-surface p-4 text-start shadow-card transition hover:border-accent/35 hover:shadow-float"
            >
              <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <Lightbulb size={22} strokeWidth={1.75} />
              </span>
              <span className="min-w-0">
                <span className="block text-[12px] text-ink-3">{t('Have a photo? See what it could become')}</span>
                <span className="block text-[15px] font-semibold text-ink group-hover:text-accent">{t('Show me ideas')}</span>
              </span>
            </button>
          </Tooltip>
        </div>

        {returning && (
          <>
            <YourDesigns designs={designs} now={loadedAt} onOpen={onOpenDesign} onNext={onNextDesign} onChanged={refresh} />
            <h2 className="mt-10 text-[15px] font-semibold tracking-tight text-ink">{t('Start something new')}</h2>
          </>
        )}

        <div className={`${returning ? 'mt-3' : 'mt-9'} grid grid-cols-2 gap-3 sm:grid-cols-4`}>
          {SIZE_PRESETS.map((preset) => (
            <Tooltip
              key={preset.id}
              title={preset.name}
              description={t('{use} {width} × {height} pixels, with a white background.', { use: preset.use, width: preset.width, height: preset.height })}
              className="flex"
            >
              <Tile
                label={preset.name}
                detail={`${preset.width} × ${preset.height}`}
                preview={<ShapePreview width={preset.width} height={preset.height} />}
                onClick={() => onPreset(preset, designs.map((d) => d.name))}
              />
            </Tooltip>
          ))}
          <Tooltip title={t('Booklet or sheet')} description={t('Pick how the pages are arranged, one by one or side by side like an open book, and make it your own. Next week, only put in the new words.')} className="flex">
            <Tile
              label={t('Booklet or sheet')}
              detail={t('With layout ideas')}
              preview={
                <div className="flex h-12 items-center justify-center gap-px">
                  {[0, 1].map((side) => (
                    <div key={side} className="flex h-10 w-7 flex-col gap-1 rounded-[3px] border-[1.5px] border-ink-3/45 p-1 transition-colors group-hover:border-accent">
                      {[0, 1, 2, 3].map((line) => (
                        <span key={line} className="h-[1.5px] w-full bg-ink-3/45 transition-colors group-hover:bg-accent" />
                      ))}
                    </div>
                  ))}
                </div>
              }
              onClick={onBooklet}
            />
          </Tooltip>
          <Tooltip
            title={t("Custom size")}
            shortcut={shortcut('mod', 'alt', 'N')}
            description={t("Choose your own width, height and background color.")}
            className="flex"
          >
            <Tile
              label={t("Custom size")}
              detail={t("Your own size")}
              preview={
                <div className="flex h-12 w-12 items-center justify-center">
                  <div className="flex h-10 w-10 items-center justify-center rounded-[3px] border-[1.5px] border-dashed border-ink-3/45 text-ink-3 transition-colors group-hover:border-accent group-hover:text-accent">
                    <Plus size={18} />
                  </div>
                </div>
              }
              onClick={onCustom}
            />
          </Tooltip>
        </div>

        <ReadyLayouts onLayouts={onLayouts} />

        <div className="mt-9 flex flex-col items-center gap-2.5">
          <Button
            className="h-10 px-5"
            onClick={onOpen}
            tip={{
              title: t('Open a picture'),
              shortcut: shortcut('mod', 'O'),
              description: t('Pick a picture from your computer (PNG, JPG, GIF, WebP and more) to edit it, or a Pixel Studio project you downloaded.'),
            }}
          >
            <FolderOpen size={16} />
            {t('Open a picture…')}
          </Button>
          <p className="text-xs text-ink-3">{t('or drop a picture or project file anywhere on this window')}</p>
        </div>

      </div>
    </div>
  )
}
