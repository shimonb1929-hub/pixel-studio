import { ChevronDown, Share2 } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { pickedDocument } from '../editor/compose.ts'
import { canMakeWebp } from '../editor/olderBrowsers.ts'
import { EXPORT_FORMATS, exportFileName, formatFileSize, stripExtension, type ExportFormat } from '../editor/fileNames.ts'
import { exportDocument, type ExportExtras } from '../editor/io.ts'
import type { PdfPurpose, PdfSettings } from '../editor/pdfLayout.ts'
import { documentPpi, inchesToUnit, unitToInches, useUnit, type Unit } from '../editor/units.ts'
import { pageCount, pageIndex, readsRightToLeft } from '../editor/pages.ts'
import { fitsPicture, scaledSize, scaleForSide, SIZE_CHOICES } from '../editor/pictureSize.ts'
import { sheetGrid, type PaperId, type SheetKind } from '../editor/sheets.ts'
import { canShare } from '../share.ts'
import type { EditorDocument } from '../editor/types.ts'
import { ChoiceGroup, Dialog, Field } from './Dialog.tsx'
import { Button, inputClass } from './ui.tsx'
import { unitShort } from './unitWords.ts'
import { live, msg, t } from '../i18n/i18n.ts'

export interface ExportOptions {
  format: ExportFormat
  // 1–100, only used for JPG and WebP.
  quality: number
  fileName: string
  pdf: PdfSettings
  extras: ExportExtras
}

// Plain words first, so anyone can choose; the file type's short name sits underneath for those
// who know it.
const FORMATS: { value: ExportFormat; label: string; detail: string; description: string }[] = live([
  {
    value: 'png',
    label: msg('Best quality'),
    detail: 'PNG',
    description:
      msg('Keeps every detail and any see-through parts. Files are bigger. Best for drawings, text, graphics and screenshots.'),
  },
  {
    value: 'jpeg',
    label: msg('Small file'),
    detail: 'JPG',
    description:
      msg('Makes much smaller files and is best for photos. It cannot be see-through, so empty parts turn white. A tiny bit of detail is lost.'),
  },
  {
    value: 'pdf',
    label: msg('Page'),
    detail: 'PDF',
    description:
      msg('A page that opens the same everywhere and is ready to print or send. Text stays sharp and can be searched and copied, and Hebrew and Yiddish read right to left just as you see them.'),
  },
  {
    value: 'svg',
    label: msg('Sharp at any size'),
    detail: 'SVG',
    description:
      msg('Shapes and words stay sharp however big it gets, and can be changed in other design programs. Good for logos, icons and websites. Photos come along as they are.'),
  },
  {
    value: 'project',
    label: msg('Project'),
    detail: msg('Keep editing'),
    description:
      msg('Keeps every layer, so you can open it in Pixel Studio later and keep editing, on this computer or another one. Other programs can’t open it.'),
  },
])

// Less common kinds of files, one click further.
const MORE_FORMATS: { value: ExportFormat; label: string; detail: string; description: string }[] = live([
  {
    value: 'webp',
    label: msg('Small and sharp'),
    detail: 'WebP',
    description:
      msg('Smaller than Best quality and sharper than Small file, and it can be see-through. Great for websites and phones, but some older programs can’t open it.'),
  },
  {
    value: 'gif',
    label: msg('Moving picture'),
    detail: 'GIF',
    description:
      msg('With several pages, it plays them one after another, like a little film, for messages and websites. It holds only 256 colors, so photos lose some detail.'),
  },
  {
    value: 'psd',
    label: msg('For Photoshop'),
    detail: 'PSD',
    description:
      msg('Opens in Photoshop with every layer kept apart. Words and shapes become pictures there, so keep a Project too if you want to change them here later.'),
  },
])

const PURPOSES: { value: PdfPurpose; label: string; description: string }[] = live([
  {
    value: 'screen',
    label: msg('Screen'),
    description: msg('For sending by email or reading on a computer or phone. A small file that still looks sharp.'),
  },
  {
    value: 'print',
    label: msg('Printing'),
    description: msg('For printing at home or at a print shop. Shapes and letters stay sharp at any size, and colors are in print inks.'),
  },
])

const SIZE_WORDS: { value: string; scale: number; label: string; description: string }[] = live([
  { value: '0.5', scale: SIZE_CHOICES[0], label: msg('Half'), description: msg('Half as wide and half as tall. A smaller file, good for sending.') },
  { value: '1', scale: SIZE_CHOICES[1], label: msg('As it is'), description: msg('As big as your design.') },
  { value: '2', scale: SIZE_CHOICES[2], label: msg('Twice'), description: msg('Twice as wide and twice as tall. Words and shapes stay sharp. Good for big screens.') },
  { value: '3', scale: SIZE_CHOICES[3], label: msg('3 times'), description: msg('Three times as wide and as tall, for zooming in close or printing big.') },
  { value: 'own', scale: 0, label: msg('My own'), description: msg('Type how wide or how tall it should be. The other side follows, so nothing gets stretched.') },
])

const SHEETS: { value: SheetKind; label: string; description: string }[] = live([
  { value: 'one', label: msg('One'), description: msg('Every page of your design is a page of its own.') },
  { value: 'many', label: msg('As many as fit'), description: msg('Fills each sheet of paper with as many as fit, to cut apart. Good for cards, labels, tickets and name tags.') },
  { value: 'booklet', label: msg('Booklet'), description: msg('Puts the pages in the right order for a little book: print on both sides, fold the pile in the middle, and staple.') },
])

const PAPER_NAMES: { value: PaperId; label: string; description: string }[] = live([
  { value: 'letter', label: msg('Letter'), description: msg('The usual paper in America, 8.5 × 11 inches.') },
  { value: 'legal', label: msg('Legal'), description: msg('Longer paper, 8.5 × 14 inches.') },
  { value: 'tabloid', label: '11 × 17', description: msg('Twice as big as Letter, 11 × 17 inches.') },
  { value: 'a4', label: 'A4', description: msg('The usual paper in Israel and Europe, 210 × 297 mm.') },
  { value: 'a3', label: 'A3', description: msg('Twice as big as A4, 297 × 420 mm.') },
])

// Below this many design pixels for each inch of paper, photos start to look soft when printed.
const SOFT_PPI = 150

// Keeps digits and the first dot, so "8.5" can be typed but "8.5.1" can't.
function decimalInput(value: string): string {
  const [whole, ...rest] = value.replace(/,/g, '.').replace(/[^\d.]/g, '').split('.')
  return rest.length ? `${whole}.${rest.join('')}` : whole
}

// A size on paper as typed in the boxes: in the unit chosen for the app (paper is never in pixels).
function paperText(inches: number, unit: PaperUnit): string {
  const places = unit === 'mm' ? 10 : 100
  return String(Math.round(inchesToUnit(inches, unit) * places) / places)
}

type PaperUnit = Exclude<Unit, 'px'>

// How each unit names the size boxes.
const PAPER_WORDS: Record<PaperUnit, { width: string; height: string }> = live({
  in: { width: msg('Width in inches'), height: msg('Height in inches') },
  cm: { width: msg('Width in centimeters'), height: msg('Height in centimeters') },
  mm: { width: msg('Width in millimeters'), height: msg('Height in millimeters') },
})

function hasPhotos(doc: EditorDocument): boolean {
  return doc.layers.some((l) => l.visible && (l.kind === 'raster' || (l.kind === 'shape' && l.fill.kind === 'photo') || (l.kind === 'text' && !!l.photo)))
}

function Check({ checked, onChange, label, help }: { checked: boolean; onChange: (checked: boolean) => void; label: string; help: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0" />
      <span>
        <span className="block text-[13px] font-medium text-ink">{label}</span>
        <span className="block text-xs leading-relaxed text-ink-2">{help}</span>
      </span>
    </label>
  )
}

// Above this many pixels, measuring the file size on every change gets slow.
const ESTIMATE_PIXEL_LIMIT = 16_000_000

function describeQuality(quality: number): string {
  if (quality >= 90) return t('Very high quality. Looks just like your design.')
  if (quality >= 75) return t('High quality. Hard to tell apart from your design, and a good choice for most things.')
  if (quality >= 50) return t('Medium quality. Fine for websites, but edges may look a little soft.')
  return t('Low quality. A very small file, but you will probably see blur and blocky patches.')
}

interface ExportDialogProps {
  doc: EditorDocument
  initialFormat?: ExportFormat
  // The things that are picked, when only they could be saved, and whether to start with that.
  picked?: string[]
  startWithPicked?: boolean
  // Starts with several on a sheet of paper, or a booklet.
  initialSheet?: SheetKind
  onExport: (options: ExportOptions) => void
  // Hands the file to the share window of the computer or phone.
  onShare: (options: ExportOptions) => void
  onClose: () => void
}

export function ExportDialog({ doc: design, initialFormat = 'png', picked, startWithPicked = false, initialSheet = 'one', onExport, onShare, onClose }: ExportDialogProps) {
  const [onlyPicked, setOnlyPicked] = useState(startWithPicked)
  const [format, setFormat] = useState<ExportFormat>(initialFormat === 'webp' && !canMakeWebp() ? 'png' : initialFormat)
  // Only what is picked is saved as a little design of its own, so everything below goes by it.
  const pickedDoc = useMemo(() => (picked?.length ? pickedDocument(design, picked) : null), [design, picked])
  const only = onlyPicked && !!pickedDoc && format !== 'project'
  const doc = only ? pickedDoc : design
  const [quality, setQuality] = useState(90)
  // How big a picture is: 1 is the design's own size. A typed side is kept as typed.
  const [scale, setScale] = useState(1)
  const [typedSide, setTypedSide] = useState<{ side: 'width' | 'height'; text: string } | null>(null)
  const [baseName, setBaseName] = useState(() => stripExtension(design.name))
  const [estimate, setEstimate] = useState<{ key: string; size: number } | null>(null)
  const [purpose, setPurpose] = useState<PdfPurpose>('print')
  // Paper is measured in the unit chosen for the app; someone counting in pixels gets inches.
  const [unit] = useUnit()
  const paperUnit: PaperUnit = unit === 'px' ? 'in' : unit
  // Typed as text so "8." can be on the way to "8.5"; the other side follows the design's shape.
  const [typedPaper, setTypedPaper] = useState({ width: '', height: '' })
  // The side typed last is kept exact; the other is rounded for showing. Untouched, the size is the
  // exact one at 300 pixels per inch, so an A4 design prints exactly A4.
  const [paperSide, setPaperSide] = useState<'width' | 'height' | null>(null)
  const paperWidth = paperSide ? typedPaper.width : paperText(doc.width / documentPpi(doc), paperUnit)
  const paperHeight = paperSide ? typedPaper.height : paperText(doc.height / documentPpi(doc), paperUnit)
  const [showPrintShop, setShowPrintShop] = useState(false)
  const [sheetKind, setSheetKind] = useState<SheetKind>(initialSheet)
  const [paper, setPaper] = useState<PaperId>(paperUnit === 'in' ? 'letter' : 'a4')
  const [fillSheets, setFillSheets] = useState(false)
  const [fromTheRight, setFromTheRight] = useState(() => readsRightToLeft(design))
  const [bleed, setBleed] = useState(false)
  const [cropMarks, setCropMarks] = useState(false)
  const [showMore, setShowMore] = useState(() => MORE_FORMATS.some((f) => f.value === initialFormat))
  const [everyPage, setEveryPage] = useState(false)
  const pages = pageCount(doc)
  // How long each page shows in a moving picture, in tenths of a second, and whether it plays again.
  const [frameTenths, setFrameTenths] = useState(10)
  const [loop, setLoop] = useState(true)
  const picture = format === 'png' || format === 'jpeg' || format === 'webp'
  const sized = picture || format === 'gif'
  const pictureScale = sized ? (typedSide ? scaleForSide(doc[typedSide.side], Number(typedSide.text)) : scale) : 1
  const pictureFits = !sized || fitsPicture(doc.width, doc.height, pictureScale)
  const pictureSize = scaledSize(doc.width, doc.height, pictureScale)
  const zipped = picture && everyPage && pages > 1
  const extras: ExportExtras = { everyPage: zipped, gif: format === 'gif' && pages > 1 ? { delay: frameTenths * 100, loop } : undefined, baseName, scale: pictureScale, only: only ? picked : undefined }

  const widthInches =
    paperSide === 'width'
      ? unitToInches(Number(paperWidth), paperUnit)
      : paperSide === 'height'
        ? (unitToInches(Number(paperHeight), paperUnit) * doc.width) / doc.height
        : doc.width / documentPpi(doc)
  const paperError = purpose === 'print' && !(widthInches > 0 && Number(paperHeight) > 0) ? t('Type how big it should be on paper.') : null
  const together = format === 'pdf' && purpose === 'print' && sheetKind !== 'one'
  const pdf: PdfSettings = { purpose, widthInches, bleed, cropMarks, sheet: together ? { kind: sheetKind, paper, repeat: fillSheets, rightToLeft: fromTheRight } : undefined }
  const grid = sheetKind === 'many' ? sheetGrid(paper, widthInches * 72, ((widthInches * doc.height) / doc.width) * 72, bleed) : null
  const sheetError = together && sheetKind === 'many' && !paperError && !grid ? t('That’s too big for this paper. Make it smaller, or pick bigger paper.') : null

  // Printing makes a big file that takes a while, so its size is only measured for screens.
  const canEstimate = pictureFits && pictureSize.width * pictureSize.height <= ESTIMATE_PIXEL_LIMIT && !(format === 'pdf' && purpose === 'print') && !zipped && !(format === 'gif' && pages > 1)
  const estimateKey = `${format}:${quality}:${purpose}:${pictureScale}:${only}`

  useEffect(() => {
    if (!canEstimate) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      exportDocument(doc, format, quality / 100, { purpose, widthInches: 0, bleed: false, cropMarks: false }, { scale: pictureScale })
        .then((blob) => !cancelled && setEstimate({ key: estimateKey, size: blob.size }))
        .catch(() => {})
    }, 250)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [doc, format, quality, purpose, pictureScale, estimateKey, canEstimate])

  const fileName = zipped ? `${exportFileName(baseName, format).replace(/\.[^.]+$/, '')}.zip` : exportFileName(baseName, format)

  // With several pages, a picture holds only the page being worked on; a PDF holds them all.
  function pagesNote(): string {
    const count = pageCount(doc)
    if (count < 2) return ''
    if (format === 'pdf') return ` ${t('All {count} pages go into one PDF.', { count })}`
    if (format === 'project') return ''
    if (format === 'gif') return ` ${t('It plays all {count} pages, one after another.', { count })}`
    if (picture) return ''
    return ` ${t('A picture holds one page, so this saves page {number} of {count}. Pick Page to get every page.', { number: pageIndex(doc) + 1, count })}`
  }

  function sheetNote(): ReactNode {
    if (sheetError) return <span className="text-danger">{sheetError}</span>
    if (sheetKind === 'booklet') {
      const sheets = Math.ceil(pages / 4)
      const paperCount = sheets === 1 ? t('It takes 1 sheet of paper.') : t('It takes {count} sheets of paper.', { count: sheets })
      return `${SHEETS[2].description} ${paperCount} ${t('In the print window, choose both sides and flip on the short edge.')}`
    }
    if (sheetKind === 'many' && grid) {
      const each = grid.across * grid.down
      const sheets = fillSheets || pages === 1 ? pages : Math.ceil(pages / each)
      return `${t('{count} fit on each sheet, {across} across and {down} down.', { count: each, across: grid.across, down: grid.down })} ${sheets === 1 ? t('It takes 1 sheet of paper.') : t('It takes {count} sheets of paper.', { count: sheets })}`
    }
    return SHEETS.find((s) => s.value === sheetKind)!.description
  }

  const options: ExportOptions = { format, quality, fileName, pdf, extras }
  const blocked = !pictureFits || (format === 'pdf' && purpose === 'print' && ((sheetKind !== 'booklet' && !!paperError) || !!sheetError))
  const file = zipped ? { mime: 'application/zip', extension: 'zip' } : EXPORT_FORMATS[format]
  const shareable = canShare(file.mime, file.extension)

  function paperSizeNote(): ReactNode {
    if (paperError) return <span className="text-danger">{paperError}</span>
    // The side that wasn't typed is exact, not the rounded number its box shows.
    const heightInches = paperSide === 'height' ? unitToInches(Number(paperHeight), paperUnit) : (widthInches * doc.height) / doc.width
    // The size in the chosen unit, with the other common unit beside it for anyone it's sent to.
    const size =
      paperUnit === 'in'
        ? t('Prints {width} × {height} inches ({cmWidth} × {cmHeight} cm).', {
            width: paperText(widthInches, 'in'),
            height: paperHeight,
            cmWidth: paperText(widthInches, 'cm'),
            cmHeight: paperText(heightInches, 'cm'),
          })
        : t('Prints {width} × {height} {unit} ({inWidth} × {inHeight} in).', {
            width: paperText(widthInches, paperUnit),
            height: paperHeight,
            unit: unitShort(paperUnit),
            inWidth: paperText(widthInches, 'in'),
            inHeight: paperText(heightInches, 'in'),
          })
    const soft = hasPhotos(doc) && doc.width / widthInches < SOFT_PPI
    return `${size} ${soft ? t('Text and shapes stay sharp at any size, but photos may look a little soft this big.') : t('Text and shapes stay sharp at any size.')}`
  }

  return (
    <Dialog
      title={t("Download your design")}
      subtitle={t("Save it to your computer as a picture to share or print, or as a project to keep editing later.")}
      submitLabel={t("Download")}
      submitDisabled={blocked}
      onSubmit={() => onExport(options)}
      extraButton={
        shareable && (
          <Button
            className="h-9 gap-1.5 px-4"
            disabled={blocked}
            onClick={() => onShare(options)}
            tip={{ title: t('Share'), description: t('Send it straight to someone, in a message, an email or another app, without saving it first.') }}
          >
            <Share2 size={15} />
            {t('Share')}
          </Button>
        )
      }
      onClose={onClose}
    >
      <Field
        label={t("File type")}
        help={t("How your design is stored. Best quality keeps everything perfect. Small file is best for photos. Page makes a PDF to print or send. Project keeps every layer so you can keep editing.")}
        note={`${[...FORMATS, ...MORE_FORMATS].find((f) => f.value === format)!.description}${pagesNote()}`}
      >
        <ChoiceGroup name={t("File type")} value={format} options={FORMATS} onChange={setFormat} />
        <button
          type="button"
          aria-expanded={showMore}
          onClick={() => setShowMore((open) => !open)}
          className="mt-2 flex items-center gap-1.5 text-[13px] font-medium text-ink-2 hover:text-ink"
        >
          {t('More kinds of files')}
          <ChevronDown size={14} className={`transition-transform ${showMore ? 'rotate-180' : ''}`} aria-hidden />
        </button>
        {showMore && (
          <div className="mt-2">
            <ChoiceGroup name={t('More kinds of files')} value={format} options={canMakeWebp() ? MORE_FORMATS : MORE_FORMATS.filter((f) => f.value !== 'webp')} onChange={setFormat} />
          </div>
        )}
      </Field>

      {pickedDoc && format !== 'project' && (
        <Check
          checked={onlyPicked}
          onChange={setOnlyPicked}
          label={t('Only what is picked')}
          help={
            picked!.length === 1
              ? t('Saves just “{name}”, with nothing around it.', { name: design.layers.find((l) => l.id === picked![0])?.name ?? '' })
              : t('Saves just the {count} things you picked, with nothing around them.', { count: picked!.length })
          }
        />
      )}

      {sized && (
        <Field
          label={t('How big')}
          help={t('How many pixels wide and tall the picture is. Words and shapes are drawn again at that size, so they stay sharp.')}
          note={
            pictureFits ? (
              `${t('{width} × {height} pixels.', pictureSize)} ${SIZE_WORDS.find((s) => s.value === (typedSide ? 'own' : String(scale)))!.description}`
            ) : (
              <span className="text-danger">{pictureScale > 0 ? t('That’s too big for a picture. Pick a smaller size.') : t('Type how many pixels wide or tall it should be.')}</span>
            )
          }
        >
          <ChoiceGroup
            name={t('How big')}
            value={typedSide ? 'own' : String(scale)}
            options={SIZE_WORDS}
            onChange={(value) => {
              if (value === 'own') return setTypedSide({ side: 'width', text: String(pictureSize.width) })
              setScale(Number(value))
              setTypedSide(null)
            }}
          />
          {typedSide && (
          <div className="mt-2 flex items-center gap-2">
            {(['width', 'height'] as const).map((side) => (
              <div key={side} className="relative flex-1">
                <input
                  aria-label={side === 'width' ? t('Picture width in pixels') : t('Picture height in pixels')}
                  className={`${inputClass} pe-14`}
                  inputMode="numeric"
                  value={typedSide.side === side ? typedSide.text : pictureScale > 0 ? String(pictureSize[side]) : ''}
                  onChange={(e) => setTypedSide({ side, text: e.target.value.replace(/\D/g, '').slice(0, 5) })}
                />
                <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-xs text-ink-3">{side === 'width' ? t('wide') : t('tall')}</span>
              </div>
            ))}
          </div>
          )}
        </Field>
      )}

      {picture && pages > 1 && (
        <Check
          checked={everyPage}
          onChange={setEveryPage}
          label={t('Every page')}
          help={
            everyPage
              ? t('Saves each of the {count} pages as its own picture, all together in one zip file.', { count: pages })
              : t('A picture holds one page, so this saves page {number} of {count}. Tick this to get every page.', { number: pageIndex(doc) + 1, count: pages })
          }
        />
      )}

      {format === 'gif' && pages > 1 && (
        <Field
          label={t('Each page shows for')}
          htmlFor="export-frame"
          help={t('How long each page stays before the next one comes.')}
          note={t('{seconds} seconds', { seconds: (frameTenths / 10).toLocaleString(undefined, { maximumFractionDigits: 1 }) })}
        >
          <input id="export-frame" type="range" dir="ltr" min={1} max={50} value={frameTenths} onChange={(e) => setFrameTenths(Number(e.target.value))} className="w-full" />
          <div className="mt-3">
            <Check checked={loop} onChange={setLoop} label={t('Play again and again')} help={t('Starts again from the first page after the last one, without stopping.')} />
          </div>
        </Field>
      )}

      {(format === 'jpeg' || format === 'webp') && (
        <Field
          label={t("Quality")}
          htmlFor="export-quality"
          help={t("Lower quality makes a smaller file, but the picture can look blurry or blocky. Move the slider and watch the file size change.")}
          note={describeQuality(quality)}
        >
          <div className="flex items-center gap-3">
            <input
              id="export-quality"
              type="range"
              dir="ltr"
              min={1}
              max={100}
              value={quality}
              onChange={(e) => setQuality(Number(e.target.value))}
              className="flex-1"
            />
            <span className="w-8 text-end text-sm font-medium tabular-nums">{quality}</span>
          </div>
        </Field>
      )}

      {format === 'pdf' && (
        <Field
          label={t("Made for")}
          help={t("Pick Screen for a PDF you will send or read on a computer or phone, and Printing for paper.")}
          note={PURPOSES.find((p) => p.value === purpose)!.description}
        >
          <ChoiceGroup name={t("Made for")} value={purpose} options={PURPOSES} onChange={setPurpose} />
        </Field>
      )}

      {format === 'pdf' && purpose === 'print' && (
        <Field label={t('On each sheet of paper')} help={t('Print one at a time, put many small ones on one sheet to cut apart, or make a booklet that folds.')} note={sheetNote()}>
          <ChoiceGroup name={t('On each sheet of paper')} value={sheetKind} options={SHEETS} onChange={setSheetKind} />
          {together && (
            <div className="mt-2 space-y-3">
              <ChoiceGroup name={t('Paper')} value={paper} options={PAPER_NAMES} onChange={setPaper} />
              {sheetKind === 'many' && (
                <Check checked={cropMarks} onChange={setCropMarks} label={t('Cut lines')} help={t('Short lines around the edge of the paper that show where to cut.')} />
              )}
              {sheetKind === 'many' && pages > 1 && (
                <Check
                  checked={fillSheets}
                  onChange={setFillSheets}
                  label={t('A full sheet of each page')}
                  help={fillSheets ? t('Every page of your design fills a sheet of its own.') : t('The pages go one after another. Tick this to fill a sheet with each one.')}
                />
              )}
              {sheetKind === 'booklet' && (
                <Check
                  checked={fromTheRight}
                  onChange={setFromTheRight}
                  label={t('Opens from the right')}
                  help={t('Like Hebrew and Yiddish books. Leave it off for English.')}
                />
              )}
            </div>
          )}
        </Field>
      )}

      {format === 'pdf' && purpose === 'print' && sheetKind !== 'booklet' && (
        <Field
          label={t("Size on paper")}
          help={t('How big your design prints, in {unit}. Change one side and the other follows, so nothing gets stretched.', { unit: unitShort(paperUnit) })}
          note={paperSizeNote()}
        >
          <div className="flex items-center gap-2">
            {(['width', 'height'] as const).map((side) => (
              <div key={side} className="relative flex-1">
                <input
                  aria-label={PAPER_WORDS[paperUnit][side]}
                  className={`${inputClass} pe-14`}
                  inputMode="decimal"
                  value={side === 'width' ? paperWidth : paperHeight}
                  onChange={(e) => {
                    const typed = decimalInput(e.target.value)
                    const ratio = side === 'width' ? doc.height / doc.width : doc.width / doc.height
                    const other = Number(typed) > 0 ? paperText(unitToInches(Number(typed) * ratio, paperUnit), paperUnit) : ''
                    setTypedPaper(side === 'width' ? { width: typed, height: other } : { width: other, height: typed })
                    setPaperSide(side)
                  }}
                />
                <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-xs text-ink-3">{side === 'width' ? t('wide') : t('tall')}</span>
              </div>
            ))}
          </div>
        </Field>
      )}

      {format === 'pdf' && purpose === 'print' && sheetKind !== 'booklet' && (
        <div>
          <button
            type="button"
            aria-expanded={showPrintShop}
            onClick={() => setShowPrintShop((open) => !open)}
            className="flex items-center gap-1.5 text-[13px] font-medium text-ink-2 hover:text-ink"
          >
            {t('For print shops')}
            <ChevronDown size={14} className={`transition-transform ${showPrintShop ? 'rotate-180' : ''}`} aria-hidden />
          </button>
          {showPrintShop && (
            <div className="mt-3 space-y-3">
              <Check
                checked={bleed}
                onChange={setBleed}
                label={t('Extra edge for cutting')}
                help={t('Adds a thin strip of your design around the edges, an eighth of an inch (3 mm). Print shops cut a little inside it, so no white line shows. Ask for it if your design has color up to the edge.')}
              />
              {sheetKind === 'one' && (
                <Check
                  checked={cropMarks}
                  onChange={setCropMarks}
                  label={t('Cut lines')}
                  help={t('Short lines in the corners, outside your design, that show the print shop exactly where to cut.')}
                />
              )}
            </div>
          )}
        </div>
      )}

      <Field
        label={t("File name")}
        htmlFor="export-name"
        help={t("The name of the saved file. The ending (like .png) is added for you.")}
        note={
          format === 'project'
            ? t('Saves as {file}, usually into your Downloads folder. To keep editing, open it with Open… in Pixel Studio.', { file: fileName })
            : t('Saves as {file}, usually into your Downloads folder.', { file: fileName })
        }
      >
        <input id="export-name" data-autofocus className={inputClass} value={baseName} onChange={(e) => setBaseName(e.target.value)} />
      </Field>

      {canEstimate && (
        <div className="flex items-center justify-between rounded-[10px] bg-subtle px-3.5 py-2.5 text-[13px]">
          <span className="text-ink-2">{t('File size')}</span>
          <span className="font-medium tabular-nums">
            {estimate && estimate.key === estimateKey ? t('About {size}', { size: formatFileSize(estimate.size) }) : t('Measuring…')}
          </span>
        </div>
      )}
    </Dialog>
  )
}
