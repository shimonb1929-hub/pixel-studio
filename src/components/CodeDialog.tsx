import { useEffect, useMemo, useState } from 'react'
import { barPattern, MAX_QR_BYTES, qrGrid, type CodeKind } from '../editor/codes.ts'
import type { Rect } from '../editor/geometry.ts'
import { cleanLink } from '../editor/links.ts'
import { barLayers, qrLayers } from '../editor/made.ts'
import type { EditorDocument, Layer, TextStyle } from '../editor/types.ts'
import { live, msg, t } from '../i18n/i18n.ts'
import { ChoiceGroup, Dialog, Field } from './Dialog.tsx'
import { LayersPreview } from './LayersPreview.tsx'
import { inputClass } from './ui.tsx'

const KINDS: { value: CodeKind; label: string; description: string }[] = live([
  { value: 'qr', label: msg('QR code'), description: msg('A square that phones read with their camera, to open a web page, call a number or show words.') },
  { value: 'bars', label: msg('Barcode'), description: msg('The stripes shops scan, from a product number or from English letters and digits.') },
])

interface CodeDialogProps {
  doc: EditorDocument
  // The code being changed; missing for a new one.
  code?: { code: CodeKind; text: string }
  startWith?: CodeKind
  place: (kind: CodeKind) => Rect
  style: TextStyle
  onMake: (code: { code: CodeKind; text: string }, layers: (area: Rect) => Layer[]) => void
  onClose: () => void
}

// Type a link, a phone number or any words, and see the code right away.
export function CodeDialog({ doc, code, startWith = 'qr', place, style: asked, onMake, onClose }: CodeDialogProps) {
  const [kind, setKind] = useState<CodeKind>(code?.code ?? startWith)
  // These don't change while the window is open.
  const [style] = useState(asked)
  const [areas] = useState(() => ({ qr: place('qr'), bars: place('bars') }))
  const [text, setText] = useState(code?.text ?? '')
  // What the phone gets: a web address gets its https://, an email or phone number opens by itself.
  const link = kind === 'qr' ? cleanLink(text) : null
  const said = link ?? text.trim()
  const tooLong = kind === 'qr' && new TextEncoder().encode(said).length > MAX_QR_BYTES
  const [qr, setQr] = useState<{ said: string; grid: boolean[][] } | null>(null)
  const shownQr = said && !tooLong ? said : ' '

  useEffect(() => {
    if (kind !== 'qr') return
    let gone = false
    qrGrid(shownQr).then((grid) => !gone && setQr({ said: shownQr, grid }), () => {})
    return () => {
      gone = true
    }
  }, [kind, shownQr])

  const bars = useMemo(() => (kind === 'bars' ? barPattern(text) : null), [kind, text])
  const make = useMemo(() => {
    if (kind === 'bars') return bars ? (area: Rect) => barLayers(bars, area, style) : null
    return qr && said && !tooLong && qr.said === said ? (area: Rect) => qrLayers(qr.grid, area) : null
  }, [kind, bars, qr, said, tooLong, style])
  const area = areas[kind]
  const layers = useMemo(() => make?.(area) ?? [], [make, area])

  const note =
    kind === 'bars'
      ? text.trim() && !bars ? <span className="text-danger">{t('A barcode can hold English letters, digits and signs, up to 80. For Hebrew, Yiddish or anything longer, use a QR code.')}</span>
        : t('A product number of 12 or 13 digits makes the barcode shops use. The last digit is added if you leave it out.')
      : tooLong ? <span className="text-danger">{t('That’s too long for a QR code. Put the words on a web page and use its link.')}</span>
        : link ? t('A phone will open {link}.', { link })
          : said ? t('A phone will show these words.')
            : t('A web address, an email address, a phone number or any words, in any language.')

  return (
    <Dialog
      title={code ? t('Change the code') : kind === 'qr' ? t('Add a QR code') : t('Add a barcode')}
      submitLabel={code ? t('Change') : t('Add')}
      submitDisabled={!make}
      onSubmit={() => make && onMake({ code: kind, text: text.trim() }, make)}
      onClose={onClose}
    >
      <ChoiceGroup name={t('Kind of code')} value={kind} options={KINDS} onChange={setKind} />
      <Field label={kind === 'qr' ? t('Link or words') : t('Number or letters')} htmlFor="code-text" help={kind === 'qr' ? t('What people get when they point a phone at the code.') : t('What the scanner reads.')} note={note}>
        <textarea
          id="code-text"
          data-autofocus
          rows={kind === 'qr' ? 2 : 1}
          dir="auto"
          value={text}
          onChange={(e) => setText(kind === 'bars' ? e.target.value.replace(/\n/g, '') : e.target.value)}
          onKeyDown={(e) => {
            // Enter adds the code, as in other windows; Shift+Enter starts a new line.
            if (e.key !== 'Enter' || (e.shiftKey && kind === 'qr')) return
            e.preventDefault()
            e.currentTarget.form?.requestSubmit()
          }}
          className={`${inputClass} h-auto resize-none py-2 leading-snug`}
        />
      </Field>
      {layers.length > 0 && <LayersPreview doc={doc} layers={layers} area={area} width={kind === 'qr' ? 200 : 260} label={t('How the code will look')} />}
      <p className="text-xs leading-relaxed text-ink-2">{t('Keep it dark on light, at least as wide as a thumb when printed, and try it with a phone before you print many.')}</p>
    </Dialog>
  )
}
