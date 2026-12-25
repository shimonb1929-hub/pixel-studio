import { useEffect, useMemo, useRef, useState } from 'react'
import { drawLayer } from '../editor/compose.ts'
import { getContext2d } from '../editor/document.ts'
import { logoFiles, logoReady, logoShape, logoVersions, strongestColor } from '../editor/logoFiles.ts'
import type { EditorDocument } from '../editor/types.ts'
import { t } from '../i18n/i18n.ts'
import { Dialog } from './Dialog.tsx'
import { Tooltip } from './Tooltip.tsx'
import { inputClass } from './ui.tsx'

// The user's own logo, drawn small on a plain background.
function LogoLook({ logo, on, width, height, label }: { logo: EditorDocument | null; on: string; width: number; height: number; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const dpr = window.devicePixelRatio || 1
    canvas.width = width * dpr
    canvas.height = height * dpr
    const ctx = getContext2d(canvas)
    if (!logo) return
    ctx.imageSmoothingQuality = 'high'
    const s = Math.min((canvas.width * 0.84) / logo.width, (canvas.height * 0.8) / logo.height)
    ctx.setTransform(s, 0, 0, s, (canvas.width - logo.width * s) / 2, (canvas.height - logo.height * s) / 2)
    for (const layer of logo.layers) {
      if (!layer.visible || layer.opacity <= 0) continue
      ctx.globalAlpha = layer.opacity
      drawLayer(ctx, logo, layer)
    }
  }, [logo, width, height])
  return <canvas ref={ref} role="img" aria-label={label} className="block max-w-full rounded-lg ring-1 ring-line" style={{ width, aspectRatio: `${width} / ${height}`, background: on }} />
}

interface LogoFilesDialogProps {
  doc: EditorDocument
  ids: string[]
  onDone: (zip: Blob, name: string) => void
  onProblem: (message: string) => void
  onClose: () => void
}

// Save logo files: how the logo looks on light, on dark, in one color and very small, and then all
// the files a shop or a website asks for, in one zip.
export function LogoFilesDialog({ doc, ids, onDone, onProblem, onClose }: LogoFilesDialogProps) {
  const [logo, setLogo] = useState<EditorDocument | null>(null)
  const [name, setName] = useState(doc.name)
  // Until one is chosen, the logo's own strongest color.
  const [chosen, setColor] = useState<string | null>(null)
  const color = useMemo(() => chosen ?? (logo ? strongestColor(logo) : '#1f4fa3'), [chosen, logo])
  const [busy, setBusy] = useState(false)
  const start = useRef({ doc, ids, onProblem, onClose })

  useEffect(() => {
    let gone = false
    const { doc, ids, onProblem, onClose } = start.current
    const failed = (message: string) => {
      if (gone) return
      onProblem(message)
      onClose()
    }
    logoReady(doc, ids).then(
      (ready) => {
        if (gone) return
        if (!ready) return failed(t('Nothing that shows is picked. Click something with Arrange first.'))
        setLogo(ready)
      },
      (e: unknown) => failed(e instanceof Error ? e.message : String(e)),
    )
    return () => {
      gone = true
    }
  }, [])

  const shape = useMemo(() => logo && logoShape(logo), [logo])
  const versions = useMemo(() => logo && logoVersions(logo, shape, color), [logo, shape, color])

  async function save() {
    if (!versions || busy) return
    setBusy(true)
    try {
      onDone(await logoFiles(versions, name.trim() || doc.name), name.trim() || doc.name)
    } catch (e) {
      setBusy(false)
      onProblem(e instanceof Error ? e.message : String(e))
    }
  }

  const looks = [
    { id: 'light', label: t('On white'), logo: versions?.color ?? null, on: '#ffffff' },
    { id: 'dark', label: t('On dark'), logo: versions?.color ?? null, on: '#171b24' },
    { id: 'black', label: t('Black'), logo: versions?.black ?? null, on: '#ffffff' },
    { id: 'white', label: t('White'), logo: versions?.white ?? null, on: '#171b24' },
  ]

  return (
    <Dialog
      title={t('Save logo files')}
      subtitle={t('Everything a print shop, a website or a sign maker asks for, in one zip file. Words become shapes, so the logo looks the same everywhere.')}
      submitLabel={busy ? t('Making the files…') : t('Save the files')}
      submitDisabled={!versions || busy}
      onSubmit={() => void save()}
      onClose={onClose}
    >
      <div>
        <p className="mb-2 text-[13px] font-medium text-ink">{t('How it looks')}</p>
        <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
          {looks.map((look) => (
            <figure key={look.id} className="flex min-w-0 flex-col items-center gap-1">
              <LogoLook logo={look.logo} on={look.on} width={196} height={96} label={look.label} />
              <figcaption className="text-[12px] text-ink-2">{look.label}</figcaption>
            </figure>
          ))}
          <figure className="flex flex-col items-center gap-1">
            <LogoLook logo={versions?.one ?? null} on="#ffffff" width={196} height={96} label={t('One color')} />
            <figcaption className="flex items-center gap-2 text-[12px] text-ink-2">
              {t('One color')}
              <Tooltip title={t('Pick the color')} description={t('The color of the one-color logo, for stamps, stitching and cheap printing.')} className="flex">
                <span className="relative block h-6 w-6 overflow-hidden rounded-full border border-[rgb(16_24_40/0.15)] focus-within:ring-2 focus-within:ring-accent focus-within:ring-offset-1" style={{ background: color }}>
                  <input type="color" aria-label={t('Pick the color')} value={color} onChange={(event) => setColor(event.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                </span>
              </Tooltip>
            </figcaption>
          </figure>
          <figure className="flex flex-col items-center gap-1">
            <div className="flex h-24 items-center gap-4">
              {[48, 32, 16].map((side) => (
                <LogoLook key={side} logo={versions?.color ?? null} on="#ffffff" width={side} height={side} label={t('Very small')} />
              ))}
            </div>
            <figcaption className="text-[12px] text-ink-2">{t('Very small')}</figcaption>
          </figure>
        </div>
      </div>
      <label className="block">
        <span className="mb-1.5 block text-[13px] font-medium text-ink">{t('File name')}</span>
        <input dir="auto" value={name} onChange={(event) => setName(event.target.value)} className={inputClass} />
      </label>
      <p className="text-[12px] leading-relaxed text-ink-2">
        {t('Inside: SVG and PDF files that stay sharp at any size, see-through PNG pictures, and small icons for a website. When you’re not sure which one to send, send the PDF to a print shop and the PNG for everything else.')}
      </p>
    </Dialog>
  )
}
