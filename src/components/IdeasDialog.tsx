import { ChevronDown, X } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { EditorDocument, PixelLayer } from '../editor/types.ts'
import { aiTrouble, onAiProgress, type FoundMask } from '../ai/segment.ts'
import { extractPalette } from '../editor/palette.ts'
import { smallPixels } from '../editor/smartPhoto.ts'
import { adjustedLayer } from '../editor/compose.ts'
import { useFontsVersion } from '../hooks/useFontsVersion.ts'
import { useMediaQuery } from '../hooks/useMediaQuery.ts'
import { t, useLanguage } from '../i18n/i18n.ts'
import { cutFrom } from '../ai/cutOut.ts'
import { cutIdeas, findForIdeas } from '../ideas/cutIdeas.ts'
import { factsOf, FIRST_IDEAS, fixesFor, IDEA_ROWS, looksFor, makeIdeas, photoPage, smallPhoto, type BoxedPhoto, type Idea, type IdeaRow, type MakeIdea, type PhotoFacts } from '../ideas/photoIdeas.ts'
import { LAYOUT_COLORS, loadLayoutFonts, type LayoutColors } from '../layouts/layouts.ts'
import { buildPhotoLayout, CUT_LAYOUTS, layoutPhoto, PHOTO_LAYOUTS, photoColors, uprightPhoto } from '../layouts/photoLayouts.ts'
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

// The row for lifting the main thing out, before the AI has looked for it.
function LiftOut({ label, description, working, share, trouble, onFind }: { label: string; description: string; working?: boolean; share?: number; trouble?: string; onFind: () => void }) {
  const loading = working && share !== undefined && share < 1
  return (
    <section aria-label={label}>
      <h3 className="text-[14px] font-semibold text-ink">{label}</h3>
      <p className="text-[12px] text-ink-2">{description}</p>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card border border-line p-3">
        <Button className="h-10 px-4" disabled={working} onClick={onFind} tip={{ title: t('Find the main thing'), description: t('Looks for what your photo is of, then shows ideas with it on its own.'), pro: 'Select Subject' }}>
          {working ? t('Finding the main thing…') : t('Find the main thing')}
        </Button>
        <p role="status" className="min-w-0 flex-1 basis-48 text-[12px] text-ink-2">
          {trouble ?? (loading ? t('Getting the AI ready. This happens only the first time: {percent}%', { percent: Math.round(share * 100) }) : working ? '' : t('The first time, this gets the AI from this site (about 40 MB). After that it works without internet too.'))}
        </p>
      </div>
    </section>
  )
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
  // The main thing in the photo: looked for only when asked, since the AI is a big download the first time.
  const [cut, setCut] = useState<{ found?: FoundMask; working?: boolean; share?: number; trouble?: string }>({})
  const goneRef = useRef(false)
  const [open, setOpen] = useState<Partial<Record<IdeaRow, boolean>>>({})

  // As it stands on the page: turned and mirrored the way it is there.
  const photo = useMemo(() => uprightPhoto(layer), [layer])

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
    for (const layout of [...CUT_LAYOUTS, ...PHOTO_LAYOUTS]) void loadLayoutFonts(layout)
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

  const tiny = useMemo(() => smallPhoto(photo, TILE_SIDE), [photo])
  const big = useMemo(() => smallPhoto(photo, BIG_SIDE), [photo])

  // The photo as it is in the things made with it.
  const [tinyLook, bigLook] = useMemo(() => {
    const adjust = facts ? makeIdeas(facts, photo.adjust)[0].adjust : photo.adjust
    return [asItLooks({ ...tiny, adjust }), asItLooks({ ...big, adjust })]
  }, [facts, photo, tiny, big])
  const colorSets = useMemo(
    () => [photoColors(extractPalette(smallPixels(tinyLook, 160).data)), ...LAYOUT_COLORS],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tinyLook, language],
  )
  const colors = colorSets.find((set) => set.id === colorsId) ?? colorSets[0]

  const ideas = useMemo(
    (): Idea[] => (facts ? [...fixesFor(facts, photo.adjust), ...looksFor(facts, photo.adjust), ...(cut.found ? cutIdeas(cut.found, colorSets[0]) : []), ...makeIdeas(facts, photo.adjust, cut.found && ((canvas) => cutFrom(canvas, cut.found!)))] : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [facts, photo, cut.found, colorSets, language],
  )
  const picked = ideas.find((idea) => idea.id === pickedId) ?? ideas[0]

  useEffect(() => {
    goneRef.current = false
    return () => {
      goneRef.current = true
    }
  }, [])
  async function findIt() {
    setCut({ working: true })
    const stop = onAiProgress((share) => !goneRef.current && setCut({ working: true, share }))
    let next: typeof cut
    try {
      const found = await findForIdeas(photo.canvas)
      next = found ? { found } : { trouble: t('The AI could not tell what the main thing in this photo is. The other ideas still work.') }
    } catch (error) {
      next = { trouble: aiTrouble(error, t("The AI couldn't start. Check that you're online, then try again.")) }
    } finally {
      stop()
    }
    if (goneRef.current) return
    setCut(next)
    if (next.found) {
      setPickedId('cut-color')
      setBefore(false)
    }
  }

  const [tiles, shownBig] = useMemo(() => {
    const made = (idea: MakeIdea, canvas: HTMLCanvasElement) => buildPhotoLayout(idea.layout, colors, layoutPhoto(canvas, null, { full: photo.canvas, cut: idea.cut?.(canvas) }))
    const shownBy = (idea: Idea, small: typeof tiny, look: HTMLCanvasElement): EditorDocument => (idea.row === 'make' ? made(idea, look) : photoPage(small, idea.change(small, small.canvas), idea.backdrop))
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
                if (row.value === 'cut' && !cut.found) return <LiftOut key={row.value} label={row.label} description={row.description} {...cut} onFind={() => void findIt()} />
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
