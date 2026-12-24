import { AlignCenter, AlignJustify, CaseUpper, AlignLeft, AlignRight, ChevronDown, Bold, BookCopy, CircleHelp, Columns2, FlipVertical2, Highlighter, Italic, LayoutGrid, List, ListIndentDecrease, ListIndentIncrease, ListOrdered, Minus, Plus, Search, Shapes, Spline, Strikethrough, Subscript, Superscript, Underline, WrapText, X, type LucideIcon } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react'
import { shortcut } from '../keys.ts'
import type { Gradient } from '../editor/gradient.ts'
import type { TabLeader, TextStyle } from '../editor/types.ts'
import type { FontInfo } from '../text/fontCatalog.ts'
import { allFonts, fontInfo, fontName, fontStack, isOwnFont, loadFont, nearestWeight, ownFonts } from '../text/fonts.ts'
import { addOwnFont, FontFileError, removeOwnFont } from '../text/ownFonts.ts'
import { useFontsVersion } from '../hooks/useFontsVersion.ts'
import { FONT_PURPOSES } from '../text/fontPurposes.ts'
import { hasLetters, KINDS, LETTERS, searchWords, type FontFor, type FontLetters } from './fontChoices.ts'
import { FontGallery } from './FontGallery.tsx'
import type { ListKind, TextAlign, TextDirection } from '../text/layout.ts'
import { FillKindSwitch, GradientEditor } from './GradientEditor.tsx'
import { PhotoControls, type ShapePhotoControls } from './ShapePanel.tsx'
import { TextStyles, type TextStylesProps } from './TextStyles.tsx'
import { SignsPicker } from './SignsPicker.tsx'
import { Tooltip } from './Tooltip.tsx'
import { Slider } from './ui.tsx'
import { live, msg, t } from '../i18n/i18n.ts'
import type { LetterCase } from '../text/letterCase.ts'

const MIN_SIZE = 4
const MAX_SIZE = 2000
const sizeToPosition = (size: number) => Math.log(size / MIN_SIZE) / Math.log(MAX_SIZE / MIN_SIZE)
const positionToSize = (position: number) => Math.round(MIN_SIZE * (MAX_SIZE / MIN_SIZE) ** position)

const MIN_SPACING = -0.1
// Two letters can come closer than letters in general, to tuck in pairs like AV or To.
const MIN_PAIR = -0.3
const MAX_SPACING = 0.5
const MIN_LINE = 0.7
const MAX_LINE = 3
// Room after a paragraph, as a multiple of the size.
const MAX_PARAGRAPH_SPACE = 2
// How far lines can be moved in with the sliders, as multiples of the size.
const MAX_FIRST_LINE = 4
const MAX_STEP_IN = 8

const WEIGHT_NAMES: Record<number, string> = live({
  100: msg('Thin'),
  200: msg('Extra light'),
  300: msg('Light'),
  400: msg('Regular'),
  500: msg('Medium'),
  600: msg('Semi bold'),
  700: msg('Bold'),
  800: msg('Extra bold'),
  900: msg('Black'),
  1000: msg('Extra black'),
})

// The fonts picked lately on this computer, newest first.
const RECENT_KEY = 'pixel-studio-recent-fonts'
const RECENT_COUNT = 6

function readRecent(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string' && !!fontInfo(id)).slice(0, RECENT_COUNT) : []
  } catch {
    return []
  }
}

function saveRecent(id: string): string[] {
  const next = [id, ...readRecent().filter((other) => other !== id)].slice(0, RECENT_COUNT)
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next))
  } catch {
    // Without storage the list is just not kept.
  }
  return next
}

// One font in the list, shown in its own letters once it has loaded: your own words when there
// are some, so you see what they will look like before you pick. Pointing at it shows it on the
// page too.
function FontOption({
  font,
  sample,
  selected,
  onPick,
  onPreview,
  observe,
}: {
  font: FontInfo
  sample: string
  selected: boolean
  onPick: () => void
  onPreview: () => void
  observe: (el: Element | null, id: string) => void
}) {
  const own = isOwnFont(font.id)
  return (
    <div
      ref={(el) => observe(el, font.id)}
      role="option"
      aria-selected={selected}
      aria-label={font.name}
      tabIndex={0}
      onClick={onPick}
      onPointerEnter={onPreview}
      onFocus={onPreview}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onPick()
        }
      }}
      className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent/40 ${
        selected ? 'bg-accent-soft text-accent' : 'text-ink hover:bg-subtle'
      }`}
    >
      {sample ? (
        <span className="flex min-w-0 flex-col">
          <span dir="auto" className="truncate text-[17px] leading-tight" style={{ fontFamily: fontStack(font.id), fontWeight: nearestWeight(font.id, 400) }}>
            {sample}
          </span>
          <span className={`truncate text-[11px] ${selected ? 'text-accent' : 'text-ink-2'}`}>{font.name}</span>
        </span>
      ) : (
        <span className="min-w-0 truncate text-[17px] leading-tight" style={{ fontFamily: fontStack(font.id), fontWeight: nearestWeight(font.id, 400) }}>
          {font.name}
          {font.hebrew && <span className="ms-2 text-ink-2">אבג</span>}
        </span>
      )}
      {font.yiddish && <span className="shrink-0 rounded bg-subtle px-1.5 py-0.5 text-[10px] font-medium text-ink-2">{t('Yiddish')}</span>}
      {own && (
        <Tooltip title={t('Remove from your fonts')} description={t('Takes this font off your list. Designs that already use it keep it.')}>
          <button
            type="button"
            aria-label={t('Remove {font} from your fonts', { font: font.name })}
            onClick={(event) => {
              event.stopPropagation()
              void removeOwnFont(font.id)
            }}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-ink-3 hover:bg-surface hover:text-ink"
          >
            <X size={13} />
          </button>
        </Tooltip>
      )}
    </div>
  )
}

function Chip({ label, description, checked, onClick }: { label: string; description: string; checked: boolean; onClick: () => void }) {
  return (
    <Tooltip title={label} description={description}>
      <button
        type="button"
        role="radio"
        aria-checked={checked}
        onClick={onClick}
        className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
          checked ? 'bg-accent text-white' : 'bg-subtle text-ink-2 hover:text-ink'
        }`}
      >
        {label}
      </button>
    </Tooltip>
  )
}

function FontPicker({
  value,
  sample,
  hasRtl,
  onPick,
  onPreview,
}: {
  value: string
  sample: string
  hasRtl: boolean
  onPick: (id: string) => void
  onPreview: (id: string | null) => void
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [letters, setLetters] = useState<FontLetters>('any')
  const [purpose, setPurpose] = useState<FontFor>('all')
  const [recent, setRecent] = useState<string[]>([])
  // The big window that shows every font side by side.
  const [gallery, setGallery] = useState(false)
  // A font file being added, and what went wrong with the last one.
  const [adding, setAdding] = useState(false)
  const [problem, setProblem] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  // The list changes when fonts of your own come or go.
  const fontsVersion = useFontsVersion()
  const listRef = useRef<HTMLDivElement>(null)
  const observerRef = useRef<IntersectionObserver | null>(null)
  const sampleRef = useRef(sample)
  useEffect(() => {
    sampleRef.current = sample
  }, [sample])
  const previewRef = useRef(onPreview)
  useEffect(() => {
    previewRef.current = onPreview
  }, [onPreview])

  // Fonts load only when they scroll into sight in the list.
  useEffect(() => {
    if (!open) return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          const id = (entry.target as HTMLElement).dataset.font
          const font = id && fontInfo(id)
          if (font) void loadFont({ font: font.id, weight: nearestWeight(font.id, 400), italic: false, size: 17 }, `${font.name}${font.hebrew ? 'אבג' : ''}${sampleRef.current}`)
          observer.unobserve(entry.target)
        }
      },
      { root: listRef.current, rootMargin: t('120px') },
    )
    observerRef.current = observer
    return () => observer.disconnect()
  }, [open])

  // A new search or choice starts at the top of the list.
  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = 0
  }, [query, letters, purpose])

  // The font in use is in sight when the list opens.
  useEffect(() => {
    if (!open) return
    const list = listRef.current
    const chosen = list?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (list && chosen) list.scrollTop = Math.max(0, chosen.offsetTop - list.offsetTop - list.clientHeight / 2 + chosen.offsetHeight / 2)
  }, [open])

  // Nothing stays shown on the page once the list closes.
  useEffect(() => {
    if (!open) previewRef.current(null)
  }, [open])

  const observe = (el: Element | null, id: string) => {
    if (!el) return
    ;(el as HTMLElement).dataset.font = id
    observerRef.current?.observe(el)
  }

  const pick = (id: string) => {
    onPreview(null)
    onPick(id)
    setRecent(saveRecent(id))
    setOpen(false)
  }

  // A search looks through every font; otherwise the list shows what the buttons above ask for,
  // in groups by kind (or in the order of the purpose's own list).
  const sections = useMemo((): { title: string; fonts: FontInfo[] }[] => {
    const words = query.trim().toLowerCase()
    if (words) {
      const found = allFonts().filter((font) => searchWords(font).includes(words))
      // Fonts that can write the text come first.
      if (hasRtl) found.sort((a, b) => Number(b.hebrew) - Number(a.hebrew))
      return [{ title: '', fonts: found }]
    }
    if (purpose !== 'all') {
      const info = FONT_PURPOSES.find((p) => p.value === purpose)
      const fonts = (info?.fonts ?? []).flatMap((id) => {
        const font = fontInfo(id)
        return font && hasLetters(font, letters) ? [font] : []
      })
      return [{ title: '', fonts }]
    }
    return [
      { title: t('Your fonts'), fonts: ownFonts().filter((font) => hasLetters(font, letters)) },
      ...KINDS.map((kind) => ({
        title: kind.label,
        fonts: allFonts().filter((font) => !isOwnFont(font.id) && font.category === kind.value && hasLetters(font, letters)),
      })),
    ].filter((section) => section.fonts.length > 0)
    // fontsVersion: fonts of your own came or went.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, letters, purpose, hasRtl, fontsVersion])

  // Adds a font file from the computer and uses it right away.
  const addFile = async (file: File | undefined) => {
    if (!file) return
    setAdding(true)
    setProblem('')
    try {
      const font = await addOwnFont(file)
      if (letters !== 'any' && !hasLetters(font, letters)) setLetters('any')
      setPurpose('all')
      setQuery('')
      pick(font.id)
    } catch (error) {
      setProblem(error instanceof FontFileError ? error.message : t('This font couldn’t be added. Try another file.'))
    } finally {
      setAdding(false)
    }
  }

  const count = sections.reduce((sum, section) => sum + section.fonts.length, 0)

  // Up and down arrows move through the list.
  const onListKey = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    const options = [...(listRef.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])]
    const at = options.indexOf(document.activeElement as HTMLElement)
    const next = options[Math.min(options.length - 1, Math.max(0, at + (event.key === 'ArrowDown' ? 1 : -1)))]
    if (next) {
      event.preventDefault()
      next.focus()
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Tooltip title={t("Font")} description={t("The style of the letters. Fonts marked with Hebrew letters (אבג) can write Hebrew; Yiddish ones have every Yiddish letter too.")}>
        <button
          type="button"
          aria-label={t('Font: {font}', { font: fontName(value) })}
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => {
            if (!open) {
              setLetters(hasRtl ? 'hebrew' : 'any')
              setRecent(readRecent())
            }
            setOpen(!open)
          }}
          className="flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-line bg-white px-3 text-start text-[16px] text-ink transition-colors hover:border-ink-3"
        >
          <span className="min-w-0 truncate" style={{ fontFamily: fontStack(value) }}>
            {fontName(value)}
          </span>
          <ChevronDown size={16} className={`shrink-0 text-ink-2 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </Tooltip>
      {open && (
        <div className="flex flex-col gap-2.5 rounded-lg border border-line p-2">
          <Tooltip
            title={t('See all fonts big')}
            description={t('Opens a big window where every font writes your words side by side, so you can compare them and pick one.')}
            pro="Font browser"
            className="flex"
          >
            <button
              type="button"
              onClick={() => setGallery(true)}
              className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-accent-soft px-2.5 text-[12px] font-medium text-accent transition-colors hover:bg-accent hover:text-white"
            >
              <LayoutGrid size={14} aria-hidden />
              {t('See all fonts big')}
            </button>
          </Tooltip>
          <label className="flex h-8 items-center gap-2 rounded-lg bg-subtle px-2 text-ink-2">
            <Search size={14} aria-hidden />
            <input
              aria-label={t("Find a font")}
              placeholder={t("Find a font, or try “wedding”")}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-3"
            />
          </label>
          {!query.trim() && (
            <>
              <div role="radiogroup" aria-label={t("Letters")} className="flex gap-0.5 rounded-[10px] border border-line bg-subtle p-0.5">
                {LETTERS.map((l) => (
                  <Tooltip key={l.value} title={l.label} description={l.description} className="flex flex-1">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={letters === l.value}
                      onClick={() => setLetters(l.value)}
                      className={`flex h-7 flex-1 items-center justify-center rounded-lg px-1.5 text-[11px] font-medium transition-colors ${
                        letters === l.value ? 'bg-surface text-ink shadow-sm' : 'text-ink-2 hover:text-ink'
                      }`}
                    >
                      {l.label}
                    </button>
                  </Tooltip>
                ))}
              </div>
              <div role="radiogroup" aria-label={t("What it’s for")} className="flex flex-wrap gap-1">
                <Chip label={t('All')} description={t('Every font, in groups by kind.')} checked={purpose === 'all'} onClick={() => setPurpose('all')} />
                {FONT_PURPOSES.map((p) => (
                  <Chip key={p.value} label={p.label} description={p.description} checked={purpose === p.value} onClick={() => setPurpose(p.value)} />
                ))}
              </div>
              <div className="flex flex-col gap-1">
                <Tooltip
                  title={t('Add your own font')}
                  description={t('Use a font file from your computer (.ttf, .otf, .woff or .woff2). It stays in your list for next time, and goes inside your designs and SVG downloads so they look right on any computer. Use only fonts you are allowed to use.')}
                  className="flex self-start"
                >
                  <button
                    type="button"
                    disabled={adding}
                    onClick={() => fileRef.current?.click()}
                    className="flex h-7 items-center gap-1.5 rounded-lg border border-dashed border-line px-2.5 text-[12px] font-medium text-ink-2 transition-colors hover:border-ink-3 hover:text-ink disabled:opacity-60"
                  >
                    <Plus size={14} aria-hidden />
                    {adding ? t('Adding your font…') : t('Add your own font')}
                  </button>
                </Tooltip>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2"
                  aria-label={t('Font file')}
                  className="hidden"
                  onChange={(event) => {
                    void addFile(event.target.files?.[0])
                    event.target.value = ''
                  }}
                />
                {problem && (
                  <p role="alert" className="rounded-lg bg-subtle px-2.5 py-2 text-[12px] leading-snug text-ink-2">
                    {problem}
                  </p>
                )}
              </div>
              {recent.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  <span className="me-0.5 text-[11px] text-ink-2">{t('Used lately:')}</span>
                  {recent.map((id) => (
                    <Tooltip key={id} title={fontName(id)} description={t('A font you picked lately. Click to use it again.')}>
                      <button
                        type="button"
                        aria-label={t('Use {font} again', { font: fontName(id) })}
                        onClick={() => pick(id)}
                        onPointerEnter={() => onPreview(id)}
                        onPointerLeave={() => onPreview(null)}
                        className="max-w-28 truncate rounded-md border border-line px-1.5 py-0.5 text-[12px] text-ink hover:bg-subtle"
                        style={{ fontFamily: fontStack(id) }}
                      >
                        {fontName(id)}
                      </button>
                    </Tooltip>
                  ))}
                </div>
              )}
            </>
          )}
          <div
            ref={listRef}
            role="listbox"
            aria-label={t("Fonts")}
            onKeyDown={onListKey}
            onPointerLeave={() => onPreview(null)}
            className="flex max-h-80 flex-col gap-0.5 overflow-y-auto"
          >
            {count === 0 ? (
              <p className="px-2 py-3 text-[12px] text-ink-2">{t('No font found. Try another word, or clear the search.')}</p>
            ) : (
              sections.map((section) => (
                <div key={section.title} role="group" aria-label={section.title || undefined} className="flex flex-col gap-0.5">
                  {section.title && (
                    <div className="sticky top-0 z-10 bg-surface px-2 pb-1 pt-2 text-[11px] font-semibold text-ink-2">
                      {section.title} <span className="font-normal text-ink-3">{section.fonts.length}</span>
                    </div>
                  )}
                  {section.fonts.map((font) => (
                    <FontOption
                      key={font.id}
                      font={font}
                      sample={sample}
                      selected={font.id === value}
                      observe={observe}
                      onPreview={() => onPreview(font.id)}
                      onPick={() => pick(font.id)}
                    />
                  ))}
                </div>
              ))
            )}
          </div>
          <p className="px-1 text-[11px] text-ink-3">{t('Point at a font to see it on your page. Click to keep it.')}</p>
        </div>
      )}
      {gallery && (
        <FontGallery
          value={value}
          sample={sample}
          hasRtl={hasRtl}
          onPick={(id) => {
            setGallery(false)
            pick(id)
          }}
          onClose={() => setGallery(false)}
        />
      )}
    </div>
  )
}

function ChoiceRow<T extends string>({
  label,
  value,
  choices,
  onChange,
  sides = false,
}: {
  label: string
  value: T
  // Each choice shows its icon, its `shows` words, or else its name.
  choices: { value: T; label: string; icon?: LucideIcon; shows?: string; description: string }[]
  onChange: (value: T) => void
  // The choices are sides, so left stays on the left in every language.
  sides?: boolean
}) {
  return (
    <div role="radiogroup" aria-label={label} dir={sides ? 'ltr' : undefined} className="flex gap-0.5 rounded-[10px] border border-line bg-subtle p-0.5">
      {choices.map((choice) => (
        <Tooltip key={choice.value} title={choice.label} description={choice.description} className="flex flex-1">
          <button
            type="button"
            role="radio"
            aria-checked={value === choice.value}
            aria-label={choice.label}
            onClick={() => onChange(choice.value)}
            className={`flex h-8 flex-1 items-center justify-center gap-1 rounded-lg px-1.5 text-[11px] font-medium transition-colors ${
              value === choice.value ? 'bg-surface text-ink shadow-sm' : 'text-ink-2 hover:text-ink'
            }`}
          >
            {choice.icon ? <choice.icon size={15} strokeWidth={1.9} /> : (choice.shows ?? choice.label)}
          </button>
        </Tooltip>
      ))}
    </div>
  )
}

const ALIGNS: { value: Exclude<TextAlign, 'auto'>; label: string; icon: LucideIcon; description: string }[] = live([
  { value: 'left', label: msg('Line up left'), icon: AlignLeft, description: msg('Every line starts at the left edge.') },
  { value: 'center', label: msg('Center'), icon: AlignCenter, description: msg('Every line is centered.') },
  { value: 'right', label: msg('Line up right'), icon: AlignRight, description: msg('Every line ends at the right edge. Hebrew and Yiddish do this by themselves.') },
  { value: 'justify', label: msg('Even edges'), icon: AlignJustify, description: msg('Lines stretch to reach both edges, like in a newspaper. Works in a box that wraps its lines.') },
])

const DIRECTIONS: { value: TextDirection; label: string; description: string }[] = live([
  { value: 'auto', label: msg('Auto'), description: msg('Each paragraph reads the way its first letter does: Hebrew and Yiddish right to left, English left to right.') },
  { value: 'rtl', label: msg('Right to left'), description: msg('For Hebrew and Yiddish, even when a line starts with an English word or a number.') },
  { value: 'ltr', label: msg('Left to right'), description: msg('For English, even when a line starts with a Hebrew word.') },
])

// A big first letter as tall as 2, 3 or 4 lines (pro: Drop Cap).
const DROP_CAPS: { value: string; label: string; shows: string; description: string }[] = live([
  { value: '0', label: msg('No big letter'), shows: msg('None'), description: msg('The first letter is the same size as the others.') },
  { value: '2', label: msg('2 lines tall'), shows: '2', description: msg('The first letter is as tall as 2 lines, with the words beside it.') },
  { value: '3', label: msg('3 lines tall'), shows: '3', description: msg('The first letter is as tall as 3 lines, with the words beside it.') },
  { value: '4', label: msg('4 lines tall'), shows: '4', description: msg('The first letter is as tall as 4 lines, with the words beside it.') },
])

// The four ways to change letters (pro: Change Case). The buttons show the letters as they become.
const LETTER_CASE_CHOICES: { kind: LetterCase; label: string; shows: string; description: string }[] = live([
  { kind: 'upper', label: msg('All capitals'), shows: 'ABC', description: msg('Every letter becomes a capital: HELLO THERE.') },
  { kind: 'lower', label: msg('All small letters'), shows: 'abc', description: msg('Every letter becomes small: hello there.') },
  { kind: 'title', label: msg('Each word capital'), shows: 'Ab Cd', description: msg('Each word starts with a capital: Hello There.') },
  { kind: 'sentence', label: msg('First word capital'), shows: 'Ab cd.', description: msg('Only the first word of each sentence starts with a capital: Hello there.') },
])

// What fills the gap a Tab makes (pro: Tab Leader).
const TAB_FILLS: { value: 'none' | TabLeader; label: string; shows: string; description: string }[] = live([
  { value: 'none', label: msg('Empty gap'), shows: msg('None'), description: msg('Nothing between the words and what comes after the Tab.') },
  { value: 'dots', label: msg('Row of dots'), shows: '·····', description: msg('A row of dots leads the eye across, like a menu or a contents list.') },
  { value: 'line', label: msg('Line across'), shows: '——', description: msg('A line across the gap, like a form to fill in.') },
])

type ListChoice = 'none' | ListKind

// Letters show the alphabet the text is written in: א ב ג for Hebrew and Yiddish, a b c for English.
function listChoices(rtl: boolean): { value: ListChoice; label: string; icon?: LucideIcon; shows?: string; description: string }[] {
  return [
    { value: 'none', label: t('No list'), shows: t('None'), description: t('Plain paragraphs, with nothing before them.') },
    { value: 'bullet', label: t('Dots'), icon: List, description: t('A dot before each paragraph. Press Enter to start the next point.') },
    { value: 'number', label: t('Numbers'), icon: ListOrdered, description: t('1, 2, 3 before each paragraph. They count by themselves when you add or take away a point.') },
    {
      value: 'letter',
      label: t('Letters'),
      shows: rtl ? 'א ב ג' : 'a b c',
      description: t('Letters before each paragraph: א, ב, ג for Hebrew and Yiddish, a, b, c for English.'),
    },
  ]
}

export interface TextPanelProps {
  // "New text" while choosing how the next text looks, or the text's name.
  title: string
  style: TextStyle
  wrap: boolean
  // The text has Hebrew or Yiddish letters.
  hasRtl: boolean
  // The first words of the picked text, shown in each font of the list ('' for new text).
  sample: string
  // How the lines actually line up, when no alignment was chosen.
  resolvedAlign: 'left' | 'center' | 'right'
  onFont: (id: string) => void
  // Shows a font on the page while it is pointed at in the list (null: show the text as it is).
  onPreviewFont: (id: string | null) => void
  // Letters and signs that aren't on the keyboard; missing when there's nowhere to put one.
  signs?: { open: boolean; onOpenChange: (open: boolean) => void; onPick: (sign: string) => void }
  onStyle: (patch: Partial<TextStyle>, label: string, mergeKey?: string) => void
  onWrap: (wrap: boolean) => void
  // Letters in one color or a gradient; the Color panel colors the gradient's chosen stop.
  onFillKind: (kind: 'color' | 'gradient') => void
  // Puts a photo inside the letters. Only for one text on the design.
  onChoosePhoto?: () => void
  // Set when there's a photo inside the letters.
  photo?: ShapePhotoControls | null
  onGradient: (gradient: Gradient, label: string, mergeKey?: string) => void
  gradientStop: number
  onGradientStop: (index: number) => void
  // While typing: whether the font, boldness, slant and color change just the picked words or all
  // of the text. Null when not typing.
  scope?: 'words' | 'all' | null
  // Where the text sits when it runs on from box to box: this box's place and how many there are.
  flow?: { box: number; boxes: number } | null
  // Adds a box for the text to continue in. Missing while typing or with several things picked.
  onContinue?: () => void
  // Lets a text that runs off its page go on over new pages.
  // While typing in a list: its points go under the one before (or back out), and its numbers go on
  // from the list before it (null: there is none).
  points?: { onUnder?: () => void; onOut?: () => void; countsOn: boolean | null; onCountOn: (on: boolean) => void }
  onFillPages?: () => void
  // Turns the letters into shapes. Missing while typing or with several things picked.
  onIntoShapes?: () => void
  // Changes the letters to capitals or small letters. Missing while typing, or when the words have
  // no capitals (Hebrew, Yiddish, numbers).
  onLetterCase?: (kind: LetterCase) => void
  // The design's text styles.
  styles?: TextStylesProps | null
  // A note when the words are hard to read where they are, with fixes.
  note?: ReactNode
  // The words of a table: one color, no lists, and the table sets the boxes.
  table?: boolean
  // Set when the words run along the edge of a shape: where along it, and on which side.
  along?: { at: number; flip: boolean } | null
  onAlong?: (patch: { at?: number; flip?: boolean }, label: string, mergeKey?: string) => void
  // Makes curved text straight again.
  onStraighten?: () => void
  // Set when a text and a shape are picked together: runs the words along the shape's edge.
  onAlongShape?: () => void
  // While typing: the room between the two letters on each side of the cursor, when it's between two.
  pair?: PairControl | null
  // How page numbers count, while one is picked.
  pageNumbers?: ReactNode
  // Adds a note at the bottom of the page, with its number where the cursor is.
  onNote?: () => void
}

export interface PairControl {
  subscribe: (listener: () => void) => () => void
  // Where the cursor is, when it's between two letters.
  at: () => number | null
  spacing: (at: number) => number
  onChange: (at: number, spacing: number) => void
}

// The room between the two letters on each side of the cursor (pro: Kerning). It shows only while
// the cursor is between two letters, and follows the cursor as it moves.
function PairSpacing({ control }: { control: PairControl }) {
  const at = useSyncExternalStore(control.subscribe, control.at)
  if (at === null) return null
  const spacing = control.spacing(at)
  return (
    <Slider
      label={t('Space between these two letters')}
      help={t('Moves just the two letters on each side of the cursor closer together or further apart, for a headline that looks just right.')}
      value={(spacing - MIN_PAIR) / (MAX_SPACING - MIN_PAIR)}
      origin={-MIN_PAIR / (MAX_SPACING - MIN_PAIR)}
      display={`${spacing > 0 ? '+' : ''}${Math.round(spacing * 100)}%`}
      onChange={(position) => control.onChange(at, Math.round((MIN_PAIR + position * (MAX_SPACING - MIN_PAIR)) * 100) / 100)}
    />
  )
}

// Colors of the highlighter pens to pick from. The last one used comes back next time.
const PENS: { color: string; name: () => string }[] = [
  { color: '#fff176', name: () => t('Yellow') },
  { color: '#c5f0a4', name: () => t('Green') },
  { color: '#b3e5fc', name: () => t('Light blue') },
  { color: '#f8bbd0', name: () => t('Pink') },
  { color: '#ffd59a', name: () => t('Orange') },
]
let lastPen = PENS[0].color

// The color behind the words, once there is one.
function PenColors({ color, onPick }: { color: string; onPick: (color: string) => void }) {
  const pick = (next: string) => {
    lastPen = next
    onPick(next)
  }
  const own = !PENS.some((pen) => pen.color === color)
  const ring = (on: boolean) => `h-7 w-7 rounded-full border transition-shadow ${on ? 'border-surface ring-2 ring-accent' : 'border-line hover:ring-2 hover:ring-line'}`
  return (
    <div role="radiogroup" aria-label={t('Color behind words')} className="flex items-center gap-2 px-1">
      {PENS.map((pen) => (
        <button
          key={pen.color}
          type="button"
          role="radio"
          aria-checked={pen.color === color}
          aria-label={pen.name()}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => pick(pen.color)}
          className={ring(pen.color === color)}
          style={{ background: pen.color }}
        />
      ))}
      <Tooltip title={t('Any color')} description={t('Choose any color to put behind the words.')} className="flex">
        <span className={`relative block overflow-hidden ${ring(own)}`} style={{ background: own ? color : 'conic-gradient(#ff8a80, #ffd180, #fff176, #b9f6ca, #80d8ff, #d1a6ff, #ff8a80)' }}>
          <input type="color" aria-label={t('Any color')} value={color.slice(0, 7)} onChange={(event) => pick(event.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
        </span>
      </Tooltip>
    </div>
  )
}

// Lines under or through the letters, a color behind them, and small raised or lowered letters (m², H₂O).
function TextMarks({ style, words, curved, onStyle }: { style: TextStyle; words: boolean; curved: boolean; onStyle: TextPanelProps['onStyle'] }) {
  const raiseNote = t('Pick some letters while typing first: double-click the text, then select them with the mouse.')
  const marks: { key: string; label: string; description: string; icon: LucideIcon; on: boolean; disabled?: string; toggle: () => void }[] = [
    {
      key: 'underline',
      label: t('Line under'),
      description: t('A line under the letters.'),
      icon: Underline,
      on: !!style.underline,
      toggle: () => onStyle({ underline: !style.underline }, style.underline ? t('No line under') : t('Line under')),
    },
    {
      key: 'strike',
      label: t('Line through'),
      description: t('A line through the letters, like something crossed out.'),
      icon: Strikethrough,
      on: !!style.strike,
      toggle: () => onStyle({ strike: !style.strike }, style.strike ? t('No line through') : t('Line through')),
    },
    {
      key: 'highlight',
      label: t('Color behind words'),
      description: t('Colors the space behind the words, like a highlighter pen. Pick some words while typing to color only those.'),
      icon: Highlighter,
      on: !!style.highlight,
      disabled: curved ? t('Curved words can’t have a color behind them.') : undefined,
      toggle: () => onStyle({ highlight: style.highlight ? null : lastPen }, style.highlight ? t('No color behind words') : t('Color behind words')),
    },
    {
      key: 'small-caps',
      label: t('Small capitals'),
      description: t('Small letters become small capitals, for an elegant heading or name. Hebrew and Yiddish letters stay as they are.'),
      icon: CaseUpper,
      on: !!style.smallCaps,
      toggle: () => onStyle({ smallCaps: !style.smallCaps }, style.smallCaps ? t('Ordinary letters') : t('Small capitals')),
    },
    {
      key: 'up',
      label: t('Raise'),
      description: t('Small letters raised above the line, like the 2 in m² or the st in 1st.'),
      icon: Superscript,
      on: style.raise === 'up',
      disabled: words ? undefined : raiseNote,
      toggle: () => onStyle({ raise: style.raise === 'up' ? null : 'up' }, style.raise === 'up' ? t('Back on the line') : t('Raise')),
    },
    {
      key: 'down',
      label: t('Lower'),
      description: t('Small letters lowered below the line, like the 2 in H₂O.'),
      icon: Subscript,
      on: style.raise === 'down',
      disabled: words ? undefined : raiseNote,
      toggle: () => onStyle({ raise: style.raise === 'down' ? null : 'down' }, style.raise === 'down' ? t('Back on the line') : t('Lower')),
    },
  ]
  return (
    <>
    <div role="group" aria-label={t('Lines and small letters')} className="flex gap-1">
      {marks.map((mark) => (
        <Tooltip key={mark.key} title={mark.label} description={mark.disabled ?? mark.description} className="flex flex-1">
          <button
            type="button"
            aria-label={mark.label}
            aria-pressed={mark.on}
            aria-disabled={mark.disabled ? true : undefined}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => !mark.disabled && mark.toggle()}
            className={`flex h-8 flex-1 items-center justify-center rounded-lg transition-colors ${
              mark.disabled ? 'cursor-default text-ink-3' : mark.on ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-subtle hover:text-ink'
            }`}
          >
            <mark.icon size={16} />
          </button>
        </Tooltip>
      ))}
    </div>
    {style.highlight && !curved && <PenColors color={style.highlight} onPick={(color) => onStyle({ highlight: color }, t('Color behind words'), 'text-highlight')} />}
    </>
  )
}

// Points under other points, and numbers that go on from the list before, while typing in a list.
function PointButtons({ points }: { points: NonNullable<TextPanelProps['points']> }) {
  const buttons = [
    { label: t('Put under'), description: t('Makes this a smaller point under the one before it. Pressing Tab at its start does the same.'), icon: ListIndentIncrease, press: points.onUnder },
    { label: t('Bring out'), description: t('Brings this point back out, next to the bigger ones. Shift and Tab does the same.'), icon: ListIndentDecrease, press: points.onOut },
  ]
  return (
    <div className="-mt-1 flex flex-wrap gap-1">
      {buttons.map((button) => (
        <Tooltip key={button.label} title={button.label} description={button.description} className="flex">
          <button
            type="button"
            aria-label={button.label}
            aria-disabled={!button.press}
            onMouseDown={(event) => event.preventDefault()}
            onClick={button.press}
            className={`flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium transition-colors ${button.press ? 'text-ink-2 hover:bg-subtle hover:text-ink' : 'cursor-default text-ink-3'}`}
          >
            <button.icon size={15} className="rtl:-scale-x-100" />
            {button.label}
          </button>
        </Tooltip>
      ))}
      {points.countsOn !== null && (
        <Tooltip title={t('Keep counting')} description={t('The numbers go on from the list before this one, instead of starting again from 1.')} className="flex">
          <button
            type="button"
            aria-label={t('Keep counting')}
            aria-pressed={points.countsOn}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => points.onCountOn(!points.countsOn)}
            className={`flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium transition-colors ${points.countsOn ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-subtle hover:text-ink'}`}
          >
            <ListOrdered size={15} />
            {t('Keep counting')}
          </button>
        </Tooltip>
      )}
    </div>
  )
}

// How text looks: font, size, boldness, lining up, which way it reads and spacing.
export function TextPanel(props: TextPanelProps) {
  const { style } = props
  // The spacing sliders (and reading direction, for text without Hebrew) wait under "More", so
  // the panel shows only what most text needs.
  const [more, setMore] = useState(false)
  // The size as it's being typed, so the box can be emptied to type a new number.
  const [sizeTyped, setSizeTyped] = useState<string | null>(null)
  const font = fontInfo(style.font)
  const weights = font?.weights ?? [style.weight]
  const weightIndex = Math.max(0, weights.indexOf(nearestWeight(style.font, style.weight)))
  const alignShown = style.align === 'justify' ? 'justify' : style.align === 'auto' ? props.resolvedAlign : style.align

  return (
    <section data-keeps-typing="" aria-label={t("Text")} className="shrink-0 rounded-card border border-line bg-surface p-4 shadow-card">
      <div className="mb-3 flex items-center justify-between gap-2">
        <Tooltip title={t("Text")} description={t("How the text looks. Changes show right away; the Color panel below colors the letters.")}>
          <h2 className="flex min-w-0 cursor-help items-center gap-1.5 text-[14px] font-semibold text-ink">
            <span dir="auto" className="truncate">
              {props.title}
            </span>
            <CircleHelp size={14} className="shrink-0 text-ink-3" aria-hidden />
          </h2>
        </Tooltip>
      </div>

      {props.pageNumbers}
      <div className="flex flex-col gap-3">
        {props.scope && (
          <p role="note" aria-live="polite" className={`rounded-lg px-2.5 py-2 text-[12px] leading-snug ${props.scope === 'words' ? 'bg-accent-soft text-accent' : 'bg-subtle text-ink-2'}`}>
            {props.scope === 'words'
              ? t('Font, size, color and the like now change only the words you picked, and Line up changes only their lines.')
              : t('Changes go to all the text. To change just some words, pick them with the mouse first.')}
          </p>
        )}
        {props.note}
        {props.scope && (props.along || !!style.bend) && (
          <p role="note" className="rounded-lg bg-subtle px-2.5 py-2 text-[12px] leading-snug text-ink-2">
            {t('Curved words show straight while you type, and bend again when you finish.')}
          </p>
        )}
        {props.styles && <TextStyles {...props.styles} />}
        <FontPicker value={style.font} sample={props.sample} hasRtl={props.hasRtl} onPick={props.onFont} onPreview={props.onPreviewFont} />
        {props.hasRtl && font && !font.hebrew && (
          <p role="note" className="rounded-lg bg-subtle px-2.5 py-2 text-[12px] leading-snug text-ink-2">
            {t('{font} has no Hebrew letters, so they show in a matching Hebrew font. Pick a font marked אבג to choose their look.', { font: font.name })}
          </p>
        )}

        {!props.table && (
          <FillKindSwitch
            label={t('Letter color')}
            kind={props.photo ? 'photo' : style.gradient ? 'gradient' : 'color'}
            colorHelp={t('All the letters in one color. Choose it in the Color panel below.')}
            gradientHelp={t('Colors that fade smoothly across all the letters. Drag the round dots on the text to turn it.')}
            onChange={props.onFillKind}
            photo={props.onChoosePhoto || props.photo ? { help: t('A photo of yours shows through the letters. You can also drop a picture file right onto the text.'), onChoose: props.photo ? () => {} : (props.onChoosePhoto ?? (() => {})) } : undefined}
          />
        )}
        {props.photo && !props.table && <PhotoControls photo={props.photo} inside="text" />}
        {style.gradient && !props.photo && !props.table && (
          <GradientEditor gradient={style.gradient} stop={Math.min(props.gradientStop, style.gradient.stops.length - 1)} onStop={props.onGradientStop} onChange={props.onGradient} />
        )}

        <div className="flex items-end gap-2">
          <Slider
            className="flex-1"
            label={t("Size")}
            help={t("How big the letters are, in pixels. You can also pull a corner of the text on your design.")}
            value={sizeToPosition(style.size)}
            display={`${Math.round(style.size)} px`}
            onChange={(position) => props.onStyle({ size: positionToSize(position) }, t('Text size'), 'text-size')}
          />
          <input
            type="number"
            aria-label={t("Text size in pixels")}
            min={MIN_SIZE}
            max={MAX_SIZE}
            value={sizeTyped ?? Math.round(style.size)}
            onChange={(event) => {
              setSizeTyped(event.target.value)
              const size = Number(event.target.value)
              if (size >= 1 && size <= 10000) props.onStyle({ size }, t('Text size'), 'text-size')
            }}
            onBlur={() => setSizeTyped(null)}
            className="h-8 w-16 rounded-lg border border-line bg-white px-2 text-end text-[13px] tabular-nums text-ink outline-none focus:border-accent"
          />
        </div>

        <div className="flex items-end gap-2">
          {weights.length > 1 ? (
            <Slider
              className="flex-1"
              label={t("Boldness")}
              help={t("How thick the letters are, from thin to heavy.")}
              value={weights.length > 1 ? weightIndex / (weights.length - 1) : 0}
              step={1 / Math.max(1, weights.length - 1)}
              display={WEIGHT_NAMES[weights[weightIndex]] ?? String(weights[weightIndex])}
              onChange={(position) => props.onStyle({ weight: weights[Math.round(position * (weights.length - 1))] }, t('Boldness'), 'text-weight')}
            />
          ) : (
            <p className="flex-1 text-[12px] text-ink-2">{t('This font comes in one boldness.')}</p>
          )}
          {weights.length > 1 && (
            <Tooltip title={t('Bold')} description={t('Thick letters, for a word or a heading that should stand out.')} shortcut={shortcut('mod', 'B')}>
              <button
                type="button"
                aria-label={t('Bold')}
                aria-pressed={style.weight >= 600}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => props.onStyle({ weight: nearestWeight(style.font, style.weight >= 600 ? 400 : 700) }, style.weight >= 600 ? t('Not bold') : t('Bold'))}
                className={`flex h-8 w-9 items-center justify-center rounded-lg transition-colors ${
                  style.weight >= 600 ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-subtle hover:text-ink'
                }`}
              >
                <Bold size={16} />
              </button>
            </Tooltip>
          )}
          <Tooltip title={t("Italic")} description={t("Slanted letters, for a word that should stand out a little.")}>
            <button
              type="button"
              aria-label={t("Italic")}
              aria-pressed={style.italic}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => props.onStyle({ italic: !style.italic }, style.italic ? t('Not italic') : t('Italic'))}
              className={`flex h-8 w-9 items-center justify-center rounded-lg transition-colors ${
                style.italic ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-subtle hover:text-ink'
              }`}
            >
              <Italic size={16} />
            </button>
          </Tooltip>
        </div>

        {!props.table && <TextMarks style={props.style} words={props.scope === 'words'} curved={!!props.along || !!style.bend} onStyle={props.onStyle} />}
        <ChoiceRow label={t("Line up")} value={alignShown} choices={ALIGNS} sides onChange={(align) => props.onStyle({ align }, t('Line up text'))} />
        {!props.table && (
          <ChoiceRow
            label={t('List')}
            value={style.list ?? 'none'}
            choices={listChoices(props.hasRtl)}
            onChange={(list) => props.onStyle(list === 'none' ? { list: null, level: 0, countOn: false } : { list }, list === 'none' ? t('No list') : t('Make a list'))}
          />
        )}
        {props.points && <PointButtons points={props.points} />}
        {props.signs && <SignsPicker {...props.signs} />}
        {props.onNote && (
          <Tooltip title={t('Add a note')} description={t('Puts a small number where the cursor is, and a note with the same number at the bottom of the page. The numbers count by themselves.')} className="flex">
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={props.onNote}
              className="flex h-8 w-full items-center gap-2 rounded-lg px-1.5 text-[12px] font-medium text-ink-2 transition-colors hover:bg-subtle hover:text-ink"
            >
              <Superscript size={15} />
              {t('Add a note')}
            </button>
          </Tooltip>
        )}
        {props.hasRtl && <ChoiceRow label={t("Reading direction")} value={style.direction} choices={DIRECTIONS} onChange={(direction) => props.onStyle({ direction, align: style.align === 'left' || style.align === 'right' ? 'auto' : style.align }, t('Reading direction'))} />}

        {!props.flow && !props.table && (
        <section aria-label={t('Curve')} className="flex flex-col gap-2">
          {props.along ? (
            <>
              <p role="note" className="rounded-lg bg-subtle px-2.5 py-2 text-[12px] leading-snug text-ink-2">
                {t('The words run along the edge of a shape. Slide them along it, or put them on its other side.')}
              </p>
              <Slider
                label={t('Slide along')}
                help={t('Moves the words along the edge of the shape, for example from the top of a circle to its bottom.')}
                value={props.along.at}
                display={`${Math.round(props.along.at * 100)}%`}
                onChange={(at) => props.onAlong?.({ at }, t('Slide words along'), 'text-along')}
              />
            </>
          ) : (
            <Slider
              label={t('Bend')}
              help={t('Bends the words into an arch. Slide right to bend them up like a rainbow, left to bend them down like a smile. All the way makes a circle.')}
              note={props.onAlongShape ? undefined : t('To run words along any shape, pick the text and the shape together (hold Shift and click both).')}
              value={((style.bend ?? 0) + 1) / 2}
              origin={0.5}
              display={`${(style.bend ?? 0) > 0 ? '+' : ''}${Math.round((style.bend ?? 0) * 100)}%`}
              onChange={(position) => {
                // Close to the middle clicks to straight, so straight text is easy to get back.
                const bend = Math.round((position * 2 - 1) * 100) / 100
                props.onStyle({ bend: Math.abs(bend) < 0.03 ? 0 : bend }, t('Bend text'), 'text-bend')
              }}
            />
          )}
          {(props.along || props.onAlongShape || (style.bend ?? 0) !== 0) && (
            <div className="flex flex-wrap gap-1">
              {props.onAlongShape && !props.along && (
                <Tooltip title={t('Along the shape')} description={t('The words follow the edge of the shape picked with them, like words around a round badge. The shape stays; delete it if you want only the words.')} className="flex">
                  <button
                    type="button"
                    aria-label={t('Along the shape')}
                    onClick={props.onAlongShape}
                    className="flex h-8 items-center gap-1.5 rounded-lg bg-accent-soft px-2.5 text-[12px] font-medium text-accent transition-colors hover:brightness-95"
                  >
                    <Spline size={15} />
                    {t('Along the shape')}
                  </button>
                </Tooltip>
              )}
              {props.along && (
                <Tooltip title={t('Other side')} description={t('Puts the words on the other side of the edge: inside a circle instead of outside, reading the other way round.')} className="flex">
                  <button
                    type="button"
                    aria-label={t('Other side')}
                    aria-pressed={props.along.flip}
                    onClick={() => props.onAlong?.({ flip: !props.along!.flip }, t('Other side'))}
                    className={`flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium transition-colors ${
                      props.along.flip ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-subtle hover:text-ink'
                    }`}
                  >
                    <FlipVertical2 size={15} />
                    {t('Other side')}
                  </button>
                </Tooltip>
              )}
              {(props.along || (style.bend ?? 0) !== 0) && props.onStraighten && (
                <Tooltip title={t('Straight again')} description={t('Puts the words back in straight lines.')} className="flex">
                  <button
                    type="button"
                    aria-label={t('Straight again')}
                    onClick={props.onStraighten}
                    className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium text-ink-2 transition-colors hover:bg-subtle hover:text-ink"
                  >
                    <Minus size={15} />
                    {t('Straight again')}
                  </button>
                </Tooltip>
              )}
            </div>
          )}
        </section>
        )}

        {props.flow ? (
          <p role="note" className="rounded-lg bg-subtle px-2.5 py-2 text-[12px] leading-snug text-ink-2">
            {t('Box {box} of {boxes}. The text runs on from one box to the next: what doesn’t fit here continues in the next box.', { box: props.flow.box, boxes: props.flow.boxes })}
          </p>
        ) : null}
        {!props.table && <div className="flex flex-wrap gap-1">
          {!props.flow && !props.along && !style.bend && (
          <Tooltip
            title={t("Wrap in a box")}
            description={t("On: lines wrap at the box's width; drag the box's side handles to change it. Off: the box fits the text, and lines break only where you press Enter.")}
            className="flex"
          >
            <button
              type="button"
              aria-label={t("Wrap in a box")}
              aria-pressed={props.wrap}
              onClick={() => props.onWrap(!props.wrap)}
              className={`flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium transition-colors ${
                props.wrap ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-subtle hover:text-ink'
              }`}
            >
              <WrapText size={15} />
              {t('Wrap in a box')}
            </button>
          </Tooltip>
          )}
          {props.onFillPages && (
            <Tooltip
              title={t('Go on over new pages')}
              description={t('This text runs off the bottom of its page. This ends it there and adds as many pages as the rest of it needs. The words keep running from page to page when you change them.')}
              className="flex"
            >
              <button
                type="button"
                aria-label={t('Go on over new pages')}
                onClick={props.onFillPages}
                className="flex h-8 items-center gap-1.5 rounded-lg bg-accent-soft px-2.5 text-[12px] font-medium text-accent transition-colors hover:brightness-95"
              >
                <BookCopy size={15} />
                {t('Go on over new pages')}
              </button>
            </Tooltip>
          )}
          {props.onContinue && (
            <Tooltip
              title={t('Continue in another box')}
              description={t('Adds an empty box next to this one. Words that don’t fit here run on into it, like a story in a newspaper that goes on in the next column. Move and size each box as you like.')}
              className="flex"
            >
              <button
                type="button"
                aria-label={t('Continue in another box')}
                onClick={props.onContinue}
                className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium text-ink-2 transition-colors hover:bg-subtle hover:text-ink"
              >
                <Columns2 size={15} />
                {t('Continue in another box')}
              </button>
            </Tooltip>
          )}
          {props.onIntoShapes && (
            <Tooltip
              title={t('Words into shapes')}
              description={t('Turns the letters into shapes, so you can bend and pull each letter, fill it with a pattern, and the design looks the same on any computer. The words stay hidden below.')}
              className="flex"
            >
              <button
                type="button"
                aria-label={t('Words into shapes')}
                onClick={props.onIntoShapes}
                className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium text-ink-2 transition-colors hover:bg-subtle hover:text-ink"
              >
                <Shapes size={15} />
                {t('Words into shapes')}
              </button>
            </Tooltip>
          )}
        </div>}

        <Tooltip title={t('More')} description={t('Shows capitals and small letters, the spacing between letters, lines and paragraphs, what fills a Tab, breaking long words, a big first letter, and the reading direction.')} className="flex self-start">
          <button
            type="button"
            aria-expanded={more}
            onClick={() => setMore(!more)}
            className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium text-ink-2 transition-colors hover:bg-subtle hover:text-ink"
          >
            <ChevronDown size={15} className={`transition-transform ${more ? 'rotate-180' : ''}`} aria-hidden />
            {t('More')}
          </button>
        </Tooltip>
        {more && (
          <div className="flex flex-col gap-3 border-t border-line pt-3">
            {props.onLetterCase && (
              <div className="flex flex-col gap-1.5">
                <Tooltip title={t('Change letters')} description={t('Changes the letters of the words to capitals or small letters. Words in Hebrew and Yiddish stay as they are.')} className="flex self-start">
                  <span className="text-[12px] font-medium text-ink-2">{t('Change letters')}</span>
                </Tooltip>
                <div className="grid grid-cols-4 gap-1.5">
                  {LETTER_CASE_CHOICES.map((choice) => (
                    <Tooltip key={choice.kind} title={choice.label} description={choice.description} className="flex min-w-0">
                      <button
                        type="button"
                        aria-label={choice.label}
                        onClick={() => props.onLetterCase?.(choice.kind)}
                        className="flex h-8 w-full items-center justify-center whitespace-nowrap rounded-lg border border-line px-1 text-[12px] font-medium text-ink-2 transition-colors hover:bg-subtle hover:text-ink"
                        dir="ltr"
                      >
                        {choice.shows}
                      </button>
                    </Tooltip>
                  ))}
                </div>
              </div>
            )}
            {!props.hasRtl && <ChoiceRow label={t("Reading direction")} value={style.direction} choices={DIRECTIONS} onChange={(direction) => props.onStyle({ direction, align: style.align === 'left' || style.align === 'right' ? 'auto' : style.align }, t('Reading direction'))} />}
            <Slider
              label={t("Letter spacing")}
              help={t("Space between the letters. Headlines in capitals often look best a little wider.")}
              value={(style.letterSpacing - MIN_SPACING) / (MAX_SPACING - MIN_SPACING)}
              origin={-MIN_SPACING / (MAX_SPACING - MIN_SPACING)}
              display={`${style.letterSpacing > 0 ? '+' : ''}${Math.round(style.letterSpacing * 100)}%`}
              onChange={(position) =>
                props.onStyle({ letterSpacing: Math.round((MIN_SPACING + position * (MAX_SPACING - MIN_SPACING)) * 100) / 100 }, t('Letter spacing'), 'text-spacing')
              }
            />
            {props.pair && <PairSpacing control={props.pair} />}
            <Slider
              label={t("Line spacing")}
              help={t("Space between lines, as a multiple of the size.")}
              value={(style.lineHeight - MIN_LINE) / (MAX_LINE - MIN_LINE)}
              display={`${style.lineHeight.toFixed(2)}×`}
              onChange={(position) => props.onStyle({ lineHeight: Math.round((MIN_LINE + position * (MAX_LINE - MIN_LINE)) * 20) / 20 }, t('Line spacing'), 'text-lines')}
            />
            {!props.table && !style.list && !style.bend && !(props.flow && props.flow.box > 0) && (
              <Tooltip title={t('Big first letter')} description={t('Makes the first letter big, as tall as a few lines, with the words wrapping beside it, like the start of a story in a book.')} className="flex flex-col gap-1.5">
                <div className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-medium text-ink-2">{t('Big first letter')}</span>
                  <ChoiceRow
                    label={t('Big first letter')}
                    value={String(style.dropCap ?? 0)}
                    choices={DROP_CAPS}
                    onChange={(lines) => {
                      props.onStyle({ dropCap: Number(lines) }, t('Big first letter'))
                      // It needs lines that wrap, so text on one line goes into a box.
                      if (Number(lines) && !props.wrap) props.onWrap(true)
                    }}
                  />
                </div>
              </Tooltip>
            )}
            {!props.table && (
              <Tooltip title={t('Tab fill')} description={t('Press the Tab key while typing to send the words after it to the far edge, like the price after a dish on a menu. Choose what fills the gap.')} className="flex flex-col gap-1.5">
                <div className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-medium text-ink-2">{t('Tab fill')}</span>
                  <ChoiceRow
                    label={t('Tab fill')}
                    value={style.tabLeader ?? 'none'}
                    choices={TAB_FILLS}
                    onChange={(fill) => props.onStyle({ tabLeader: fill === 'none' ? null : fill }, t('Tab fill'))}
                  />
                </div>
              </Tooltip>
            )}
            {!props.table && props.wrap && !style.bend && (
              <Tooltip title={t('Break long words')} description={t('Long English words may break at the end of a line with a hyphen, so lines are more even and boxes with even edges have no big gaps.')} className="flex self-start">
                <button
                  type="button"
                  aria-label={t('Break long words')}
                  aria-pressed={!!style.hyphenate}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => props.onStyle({ hyphenate: !style.hyphenate }, style.hyphenate ? t('Keep words whole') : t('Break long words'))}
                  className={`flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium transition-colors ${
                    style.hyphenate ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-subtle hover:text-ink'
                  }`}
                >
                  <WrapText size={15} />
                  {t('Break long words')}
                </button>
              </Tooltip>
            )}
            <Slider
              label={t("Space between paragraphs")}
              help={t("Extra room after each paragraph, so they stand apart without empty lines.")}
              value={(style.paragraphSpace ?? 0) / MAX_PARAGRAPH_SPACE}
              display={style.paragraphSpace ? `${style.paragraphSpace.toFixed(2)}×` : t('None')}
              onChange={(position) => props.onStyle({ paragraphSpace: Math.round(position * MAX_PARAGRAPH_SPACE * 20) / 20 }, t('Space between paragraphs'), 'text-paragraphs')}
            />
            {props.wrap && !props.table && !style.list && !style.bend && !props.along && (
              <>
                <Slider
                  label={t('First line')}
                  help={t('Slide right and the first line of each paragraph starts further in, like in a book. Slide left and it sticks out, with the other lines further in.')}
                  value={((style.firstLine ?? 0) + MAX_FIRST_LINE) / (2 * MAX_FIRST_LINE)}
                  origin={0.5}
                  display={style.firstLine ? `${style.firstLine > 0 ? '+' : '−'}${Math.abs(style.firstLine).toFixed(2)}×` : t('Even')}
                  onChange={(position) => {
                    const firstLine = Math.round((position * 2 - 1) * MAX_FIRST_LINE * 4) / 4
                    props.onStyle({ firstLine: Math.abs(firstLine) < 0.3 ? 0 : firstLine }, t('First line'), 'text-first-line')
                  }}
                />
                <Slider
                  label={t('Move in')}
                  help={t('Moves whole paragraphs in from the side they start from, like words someone said. Pick words while typing to move only their paragraphs.')}
                  value={(style.stepIn ?? 0) / MAX_STEP_IN}
                  display={style.stepIn ? `${style.stepIn.toFixed(2)}×` : t('None')}
                  onChange={(position) => props.onStyle({ stepIn: Math.round(position * MAX_STEP_IN * 4) / 4 }, t('Move in'), 'text-step-in')}
                />
              </>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
