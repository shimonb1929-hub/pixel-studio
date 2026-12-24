import { ChevronDown, X } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { EditorDocument, PixelLayer } from '../editor/types.ts'
import { extractPalette } from '../editor/palette.ts'
import { smallPixels } from '../editor/smartPhoto.ts'
import { adjustedLayer } from '../editor/compose.ts'
import { useFontsVersion } from '../hooks/useFontsVersion.ts'
import { useMediaQuery } from '../hooks/useMediaQuery.ts'
import { t, useLanguage } from '../i18n/i18n.ts'
import { factsOf, FIRST_IDEAS, fixesFor, IDEA_ROWS, looksFor, makeIdeas, photoPage, smallPhoto, type BoxedPhoto, type Idea, type IdeaRow, type PhotoFacts } from '../ideas/photoIdeas.ts'
import { LAYOUT_COLORS, loadLayoutFonts, type LayoutColors, type LayoutPlan } from '../layouts/layouts.ts'
import { buildPhotoLayout, layoutPhoto, PHOTO_LAYOUTS, photoColors, uprightPhoto } from '../layouts/photoLayouts.ts'
import { ColorSets, DesignPreview } from './LayoutsDialog.tsx'
import { Tooltip } from './Tooltip.tsx'
import { Button } from './ui.tsx'

// Previews are worked out on small copies of the photo, so they all show at once.
const TILE_SIDE = 260
const BIG_SIDE = 900

interface IdeasDialogProps {
  photo: PixelLayer
  // `colors` are the ones picked for something to make.
  onUse: (idea: Idea, colors: LayoutColors) => void
  onClose: () => void
}

// A small photo with its adjustments done to its pixels, so things made with it are quick to draw.
function asItLooks(small: BoxedPhoto): HTMLCanvasElement {
  return adjustedLayer(photoPage(small, [small]), small)?.canvas ?? small.canvas
}

// Show me ideas: one photo, and rows of what it could become, each shown on the photo itself. Tap one
// to see it large; nothing changes until "Use this one".
export function IdeasDialog({ photo: layer, onUse, onClose }: IdeasDialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const pressedBackdropRef = useRef(false)
  const titleId = useId()
  const language = useLanguage()
  const fonts = useFontsVersion()
  const roomy = useMediaQuery('(min-width: 768px)')
  const [facts, setFacts] = useState<PhotoFacts | null>(null)
  const [pickedId, setPickedId] = useState<string | null>(null)
  const [before, setBefore] = useState(false)
  const [colorsId, setColorsId] = useState('photo')
  const [open, setOpen] = useState<Partial<Record<IdeaRow, boolean>>>({})

  // As it stands on the page: turned and mirrored the way it is there.
  const photo = useMemo(() => uprightPhoto(layer), [layer])

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
    for (const layout of PHOTO_LAYOUTS) void loadLayoutFonts(layout)
  }, [])

  useEffect(() => {
    let gone = false
    void factsOf(photo).then((found) => {
      if (!gone) setFacts(found)
    })
    return () => {
      gone = true
    }
  }, [photo])

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ideas = useMemo((): Idea[] => (facts ? [...fixesFor(facts, photo.adjust), ...looksFor(facts, photo.adjust), ...makeIdeas(facts, photo.adjust)] : []), [facts, photo, language])
  const tiny = useMemo(() => smallPhoto(photo, TILE_SIDE), [photo])
  const big = useMemo(() => smallPhoto(photo, BIG_SIDE), [photo])
  const picked = ideas.find((idea) => idea.id === pickedId) ?? ideas[0]

  const [tinyLook, bigLook] = useMemo(() => {
    const adjust = ideas.find((idea) => idea.row === 'make')?.adjust ?? photo.adjust
    return [asItLooks({ ...tiny, adjust }), asItLooks({ ...big, adjust })]
  }, [ideas, photo, tiny, big])
  const colorSets = useMemo(
    () => [photoColors(extractPalette(smallPixels(tinyLook, 160).data)), ...LAYOUT_COLORS],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tinyLook, language],
  )
  const colors = colorSets.find((set) => set.id === colorsId) ?? colorSets[0]

  const [tiles, shownBig] = useMemo(() => {
    const made = (layout: LayoutPlan, canvas: HTMLCanvasElement) => buildPhotoLayout(layout, colors, layoutPhoto(canvas, null, photo.canvas))
    const shownBy = (idea: Idea, small: typeof tiny, look: HTMLCanvasElement): EditorDocument => (idea.row === 'make' ? made(idea.layout, look) : photoPage(small, idea.change(small, small.canvas)))
    return [new Map(ideas.map((idea) => [idea.id, shownBy(idea, tiny, tinyLook)])), picked && !before ? shownBy(picked, big, bigLook) : photoPage(big, [big])]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ideas, picked, before, tiny, big, tinyLook, bigLook, colors, photo, fonts])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onPointerDown={(event) => (pressedBackdropRef.current = event.target === event.currentTarget)}
      onClick={(event) => {
        if (pressedBackdropRef.current && event.target === event.currentTarget) onClose()
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(66rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-line bg-surface p-0 text-ink shadow-float backdrop:bg-[rgb(16_24_40/0.32)] backdrop:backdrop-blur-[2px]"
    >
      <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
        <div className="flex items-start justify-between gap-4 px-6 pb-3 pt-5">
          <div>
            <h2 id={titleId} className="text-base font-semibold tracking-tight">
              {t('Show me ideas')}
            </h2>
            <p className="mt-0.5 text-[13px] text-ink-2">{t('Tap an idea to see it large. Nothing changes until you use it.')}</p>
          </div>
          <button type="button" aria-label={t('Close')} onClick={onClose} className="-me-2 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-3 hover:bg-subtle hover:text-ink">
            <X size={18} />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto md:flex-row-reverse md:overflow-hidden md:gap-6 md:pe-6">
          <div className="z-10 flex shrink-0 flex-col items-center gap-3 bg-surface px-6 pb-2 md:static md:w-[380px] [@media(min-height:640px)]:sticky [@media(min-height:640px)]:top-0 md:[@media(min-height:640px)]:static md:overflow-y-auto md:px-0 md:pb-6">
            <div className="flex items-center justify-center md:min-h-[300px]">
              <DesignPreview
                doc={shownBig}
                maxWidth={roomy ? 380 : Math.min(420, window.innerWidth - 80)}
                maxHeight={roomy ? Math.max(180, Math.min(380, window.innerHeight - 330)) : Math.max(110, window.innerHeight * 0.24)}
                label={picked && !before ? t('Larger preview of {name}', { name: picked.name }) : t('Your photo as it is now')}
              />
            </div>
            {picked && (
              <>
                <div className="w-full text-center">
                  <p className="text-[14px] font-semibold text-ink">{picked.name}</p>
                  <p className="mt-0.5 text-[12px] text-ink-2">{picked.description}</p>
                </div>
                {picked.row === 'make' && <ColorSets sets={colorSets} picked={colors.id} onPick={setColorsId} />}
                <div className="flex w-full gap-2">
                  <Button
                    className="h-10 px-4"
                    aria-pressed={before}
                    onClick={() => setBefore(!before)}
                    tip={{ title: t('Before'), description: t('Shows your photo as it is now, to compare. Press again to go back to the idea.'), pro: false }}
                  >
                    {t('Before')}
                  </Button>
                  <Button
                    variant="primary"
                    className="h-10 flex-1 px-5"
                    onClick={() => onUse(picked, colors)}
                    tip={{ title: t('Use this one'), description: picked.row === 'make' ? t('Opens this as a new design. Click any word to change it, and drag anything to move it.') : t('Puts this idea on your photo. You can change it afterwards, and Undo takes it back.'), pro: false }}
                  >
                    {t('Use this one')}
                  </Button>
                </div>
              </>
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-5 px-6 pb-6 md:min-h-0 md:flex-1 md:overflow-y-auto md:pe-2 md:pt-0.5">
            {!facts && <p className="py-10 text-center text-[13px] text-ink-2">{t('Looking at your photo…')}</p>}
            {facts &&
              IDEA_ROWS.map((row) => {
                const all = ideas.filter((idea) => idea.row === row.value)
                if (all.length === 0) return null
                const shown = open[row.value] ? all : all.slice(0, FIRST_IDEAS)
                return (
                  <section key={row.value} aria-label={row.label}>
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-[14px] font-semibold text-ink">{row.label}</h3>
                        <p className="text-[12px] text-ink-2">{row.description}</p>
                      </div>
                      {all.length > FIRST_IDEAS && (
                        <button
                          type="button"
                          aria-expanded={!!open[row.value]}
                          onClick={() => setOpen({ ...open, [row.value]: !open[row.value] })}
                          className="flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-[12px] font-medium text-ink-2 transition-colors hover:bg-subtle hover:text-ink"
                        >
                          {open[row.value] ? t('Fewer') : t('More ideas')}
                          <ChevronDown size={15} className={`transition-transform ${open[row.value] ? 'rotate-180' : ''}`} aria-hidden />
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      {shown.map((idea) => (
                        <Tooltip key={idea.id} title={idea.name} description={idea.description} className="flex min-w-0">
                          <button
                            type="button"
                            aria-pressed={idea.id === picked?.id}
                            aria-label={idea.name}
                            onClick={() => {
                              setPickedId(idea.id)
                              setBefore(false)
                            }}
                            onDoubleClick={() => onUse(idea, colors)}
                            className={`flex w-full min-w-0 flex-col items-center gap-2 rounded-card border p-2 transition ${
                              idea.id === picked?.id ? 'border-accent bg-accent-soft/60 ring-2 ring-accent/25' : 'border-line bg-surface hover:border-accent/35 hover:shadow-card'
                            }`}
                          >
                            <div className="flex h-[92px] items-center justify-center">
                              <DesignPreview doc={tiles.get(idea.id)!} maxWidth={112} maxHeight={92} label={t('Preview of {name}', { name: idea.name })} />
                            </div>
                            <span className="text-center text-[12px] font-medium leading-tight text-ink">{idea.name}</span>
                          </button>
                        </Tooltip>
                      ))}
                    </div>
                  </section>
                )
              })}
          </div>
        </div>
      </div>
    </dialog>
  )
}
