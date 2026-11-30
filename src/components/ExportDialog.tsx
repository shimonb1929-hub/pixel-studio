import { ChevronDown } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { exportFileName, formatFileSize, stripExtension, type ExportFormat } from '../editor/fileNames.ts'
import { exportDocument, type ExportExtras } from '../editor/io.ts'
import type { PdfPurpose, PdfSettings } from '../editor/pdfLayout.ts'
import { documentPpi, inchesToUnit, unitToInches, useUnit, type Unit } from '../editor/units.ts'
import { pageCount, pageIndex } from '../editor/pages.ts'
import type { EditorDocument } from '../editor/types.ts'
import { ChoiceGroup, Dialog, Field } from './Dialog.tsx'
import { inputClass } from './ui.tsx'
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
  onExport: (options: ExportOptions) => void
  onClose: () => void
}

export function ExportDialog({ doc, initialFormat = 'png', onExport, onClose }: ExportDialogProps) {
  const [format, setFormat] = useState<ExportFormat>(initialFormat)
  const [quality, setQuality] = useState(90)
  const [baseName, setBaseName] = useState(() => stripExtension(doc.name))
  const [estimate, setEstimate] = useState<{ key: string; size: number } | null>(null)
  const [purpose, setPurpose] = useState<PdfPurpose>('print')
  // Paper is measured in the unit chosen for the app; someone counting in pixels gets inches.
  const [unit] = useUnit()
  const paperUnit: PaperUnit = unit === 'px' ? 'in' : unit
  // Typed as text so "8." can be on the way to "8.5"; the other side follows the design's shape.
  const [paperWidth, setPaperWidth] = useState(() => paperText(doc.width / documentPpi(doc), paperUnit))
  const [paperHeight, setPaperHeight] = useState(() => paperText((doc.width / documentPpi(doc) * doc.height) / doc.width, paperUnit))
  // The side typed last is kept exact; the other is rounded for showing. Untouched, the size is the
  // exact one at 300 pixels per inch, so an A4 design prints exactly A4.
  const [paperSide, setPaperSide] = useState<'width' | 'height' | null>(null)
  const [showPrintShop, setShowPrintShop] = useState(false)
  const [bleed, setBleed] = useState(false)
  const [cropMarks, setCropMarks] = useState(false)
  const pages = pageCount(doc)
  const [showMore, setShowMore] = useState(() => MORE_FORMATS.some((f) => f.value === initialFormat))
  const [everyPage, setEveryPage] = useState(false)
  // How long each page shows in a moving picture, in tenths of a second, and whether it plays again.
  const [frameTenths, setFrameTenths] = useState(10)
  const [loop, setLoop] = useState(true)
  const picture = format === 'png' || format === 'jpeg' || format === 'webp'
  const zipped = picture && everyPage && pages > 1
  const extras: ExportExtras = { everyPage: zipped, gif: format === 'gif' && pages > 1 ? { delay: frameTenths * 100, loop } : undefined, baseName }

  const widthInches =
    paperSide === 'width'
      ? unitToInches(Number(paperWidth), paperUnit)
      : paperSide === 'height'
        ? (unitToInches(Number(paperHeight), paperUnit) * doc.width) / doc.height
        : doc.width / documentPpi(doc)
  const paperError = purpose === 'print' && !(widthInches > 0 && Number(paperHeight) > 0) ? t('Type how big it should be on paper.') : null
  const pdf: PdfSettings = { purpose, widthInches, bleed, cropMarks }

  // Printing makes a big file that takes a while, so its size is only measured for screens.
  const canEstimate = doc.width * doc.height <= ESTIMATE_PIXEL_LIMIT && !(format === 'pdf' && purpose === 'print') && !zipped && !(format === 'gif' && pages > 1)
  const estimateKey = `${format}:${quality}:${purpose}`

  useEffect(() => {
    if (!canEstimate) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      exportDocument(doc, format, quality / 100, { purpose, widthInches: 0, bleed: false, cropMarks: false })
        .then((blob) => !cancelled && setEstimate({ key: `${format}:${quality}:${purpose}`, size: blob.size }))
        .catch(() => {})
    }, 250)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [doc, format, quality, purpose, canEstimate])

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
      submitDisabled={format === 'pdf' && !!paperError}
      onSubmit={() => onExport({ format, quality, fileName, pdf, extras })}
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
            <ChoiceGroup name={t('More kinds of files')} value={format} options={MORE_FORMATS} onChange={setFormat} />
          </div>
        )}
      </Field>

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
                    setPaperWidth(side === 'width' ? typed : other)
                    setPaperHeight(side === 'width' ? other : typed)
                    setPaperSide(side)
                  }}
                />
                <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-xs text-ink-3">{side === 'width' ? t('wide') : t('tall')}</span>
              </div>
            ))}
          </div>
        </Field>
      )}

      {format === 'pdf' && purpose === 'print' && (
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
              <Check
                checked={cropMarks}
                onChange={setCropMarks}
                label={t('Cut lines')}
                help={t('Short lines in the corners, outside your design, that show the print shop exactly where to cut.')}
              />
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
