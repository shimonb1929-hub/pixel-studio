import { Images } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { changePhoto, type BatchRecipe } from '../editor/batch.ts'
import { getContext2d } from '../editor/document.ts'
import { canMakeWebp } from '../editor/olderBrowsers.ts'
import type { Layer } from '../editor/types.ts'
import { ChoiceGroup, Dialog, Field } from './Dialog.tsx'
import { Button } from './ui.tsx'
import { live, msg, t } from '../i18n/i18n.ts'

const PREVIEW_SIDE = 130

const SAVE_AS: { value: BatchRecipe['format']; label: string; detail: string; description: string }[] = live([
  { value: 'jpeg', label: msg('Small file'), detail: 'JPG', description: msg('Best for photos: much smaller files. See-through parts turn white.') },
  { value: 'png', label: msg('Best quality'), detail: 'PNG', description: msg('Keeps every detail and see-through parts. Files are bigger.') },
  { value: 'webp', label: msg('Small and sharp'), detail: 'WebP', description: msg('Small files that stay sharp and can be see-through. Great for websites.') },
])

function Check({ checked, onChange, label, help, disabled }: { checked: boolean; onChange: (checked: boolean) => void; label: string; help: string; disabled?: boolean }) {
  return (
    <label className={`flex items-start gap-2.5 ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0" />
      <span>
        <span className="block text-[13px] font-medium text-ink">{label}</span>
        <span className="block text-xs leading-relaxed text-ink-2">{help}</span>
      </span>
    </label>
  )
}

function Thumb({ canvas, label }: { canvas: HTMLCanvasElement | null; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const out = ref.current
    if (!out || !canvas) return
    const scale = Math.min(PREVIEW_SIDE / canvas.width, PREVIEW_SIDE / canvas.height)
    const dpr = window.devicePixelRatio || 1
    out.width = Math.max(1, Math.round(canvas.width * scale * dpr))
    out.height = Math.max(1, Math.round(canvas.height * scale * dpr))
    out.style.width = `${out.width / dpr}px`
    out.style.height = `${out.height / dpr}px`
    const ctx = getContext2d(out)
    ctx.imageSmoothingQuality = 'high'
    ctx.clearRect(0, 0, out.width, out.height)
    ctx.drawImage(canvas, 0, 0, out.width, out.height)
  }, [canvas])
  return (
    <figure className="flex flex-col items-center gap-1">
      <div className="flex items-center justify-center rounded-md bg-[repeating-conic-gradient(#e6e8ec_0_25%,#fff_0_50%)] bg-[length:12px_12px]" style={{ width: PREVIEW_SIDE, height: PREVIEW_SIDE }}>
        {canvas ? <canvas ref={ref} aria-hidden data-batch-preview={label} /> : <span className="text-xs text-ink-3">{t('Working…')}</span>}
      </div>
      <figcaption className="text-xs text-ink-2">{label}</figcaption>
    </figure>
  )
}

interface BatchDialogProps {
  // The picked photo in the design, when it has a look to pass on.
  lookFrom: Layer | null
  // The design's shape (width divided by height).
  designShape: number
  decode: (file: File) => Promise<HTMLCanvasElement>
  cutOut: (canvas: HTMLCanvasElement) => Promise<HTMLCanvasElement | null>
  onStart: (files: File[], recipe: BatchRecipe) => void
  onClose: () => void
}

// Change many photos at once: pick photos, pick what happens to them, see the first one before
// and after, then get them all back in one zip file.
export function BatchDialog({ lookFrom, designShape, decode, cutOut, onStart, onClose }: BatchDialogProps) {
  const [files, setFiles] = useState<File[]>([])
  const [useLook, setUseLook] = useState(!!lookFrom)
  const [useCutOut, setUseCutOut] = useState(false)
  const [useShape, setUseShape] = useState(false)
  const [useSmaller, setUseSmaller] = useState(false)
  const [longest, setLongest] = useState('1600')
  const [format, setFormat] = useState<BatchRecipe['format']>('jpeg')
  const [quality, setQuality] = useState(90)
  // Each preview remembers what it was made for, so an old one is never shown.
  const [firstMade, setFirstMade] = useState<{ file: File; canvas: HTMLCanvasElement } | null>(null)
  const [afterMade, setAfterMade] = useState<{ key: string; canvas: HTMLCanvasElement } | null>(null)
  const [trouble, setTrouble] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const size = Math.round(Number(longest))
  const recipe: BatchRecipe = {
    look: useLook ? lookFrom : null,
    cutOut: useCutOut,
    shape: useShape ? designShape : null,
    longest: useSmaller && size >= 16 ? size : null,
    format,
    quality: quality / 100,
  }
  const recipeKey = JSON.stringify({ ...recipe, look: !!recipe.look })
  const first = firstMade && firstMade.file === files[0] ? firstMade.canvas : null
  const after = first && afterMade?.key === recipeKey ? afterMade.canvas : null

  useEffect(() => {
    const file = files[0]
    if (!file) return
    let stopped = false
    decode(file)
      .then((canvas) => !stopped && setFirstMade({ file, canvas }))
      .catch((e: unknown) => !stopped && setTrouble(e instanceof Error ? e.message : String(e)))
    return () => {
      stopped = true
    }
  }, [files, decode])

  useEffect(() => {
    if (!first) return
    let stopped = false
    const key = recipeKey
    // The preview is made smaller first, so it shows quickly.
    changePhoto(first, { ...recipe, longest: Math.min(recipe.longest ?? 800, 800) }, cutOut)
      .then((canvas) => !stopped && setAfterMade({ key, canvas }))
      .catch((e: unknown) => !stopped && setTrouble(e instanceof Error ? e.message : String(e)))
    return () => {
      stopped = true
    }
  }, [first, recipeKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const nothing = !recipe.look && !recipe.cutOut && !recipe.shape && !recipe.longest
  const problem = files.length === 0 ? t('Pick the photos first.') : useSmaller && !(size >= 16) ? t('Type how many pixels the longest side should be.') : null

  return (
    <Dialog
      title={t('Change many photos at once')}
      subtitle={t('Do the same thing to a whole folder of photos: the same look, the background taken away, the same shape or size. You get them all back in one zip file.')}
      submitLabel={files.length > 1 ? t('Change {count} photos', { count: files.length }) : t('Change the photo')}
      submitDisabled={!!problem}
      onSubmit={() => onStart(files, recipe)}
      onClose={onClose}
    >
      <Field
        label={t('Photos')}
        help={t('Pick as many photos as you like. Your own photos stay as they are; changed copies are made.')}
        note={files.length ? t('{count} photos: {names}', { count: files.length, names: files.slice(0, 3).map((f) => f.name).join(', ') + (files.length > 3 ? '…' : '') }) : undefined}
      >
        <Button data-autofocus variant="secondary" className="h-9 gap-2 px-3" onClick={() => inputRef.current?.click()}>
          <Images size={16} aria-hidden />
          {files.length ? t('Pick other photos…') : t('Pick photos…')}
        </Button>
        <input
          ref={inputRef}
          type="file"
          hidden
          multiple
          data-batch-files
          accept="image/*,.heic,.heif,.tif,.tiff,.psd"
          onChange={(e) => {
            const picked = Array.from(e.target.files ?? [])
            e.target.value = ''
            if (picked.length) {
              setTrouble(null)
              setFiles(picked)
            }
          }}
        />
      </Field>

      <Field label={t('What happens to each photo')} help={t('Tick as many as you like. They happen in this order.')}>
        <div className="space-y-3">
          <Check
            checked={useShape}
            onChange={setUseShape}
            label={t('Cut to the shape of this design')}
            help={t('Every photo gets the same shape as your design, keeping the main thing in the picture.')}
          />
          <Check checked={useSmaller} onChange={setUseSmaller} label={t('Make them smaller')} help={t('Smaller photos make smaller files, quicker to send and upload.')} />
          {useSmaller && (
            <div className="ms-6 flex items-center gap-2">
              <input
                aria-label={t('Longest side in pixels')}
                inputMode="numeric"
                className="h-8 w-24 rounded-lg border border-line bg-surface px-2.5 text-sm"
                value={longest}
                onChange={(e) => setLongest(e.target.value.replace(/\D/g, ''))}
              />
              <span className="text-xs text-ink-2">{t('pixels on the longest side')}</span>
            </div>
          )}
          <Check
            checked={useCutOut}
            onChange={setUseCutOut}
            label={t('Take away the background')}
            help={t('The AI on this computer finds the main thing in each photo and makes everything around it see-through.')}
          />
          <Check
            checked={useLook}
            onChange={setUseLook}
            disabled={!lookFrom}
            label={t('Give them the look of the picked photo')}
            help={lookFrom ? t('The changes you made to the picked photo (light, colors, ready-made looks and effects) go onto every photo.') : t('Pick a photo in your design that you changed with Adjust or Effects first.')}
          />
        </div>
      </Field>

      <Field label={t('Save as')} help={t('The kind of file each changed photo becomes.')} note={SAVE_AS.find((f) => f.value === format)!.description}>
        <ChoiceGroup name={t('Save as')} value={format} options={canMakeWebp() ? SAVE_AS : SAVE_AS.filter((f) => f.value !== 'webp')} onChange={setFormat} />
        {format !== 'png' && (
          <div className="mt-3 flex items-center gap-3">
            <span className="text-xs text-ink-2">{t('Quality')}</span>
            <input aria-label={t('Quality')} type="range" dir="ltr" min={30} max={100} value={quality} onChange={(e) => setQuality(Number(e.target.value))} className="flex-1" />
            <span className="w-8 text-end text-sm font-medium tabular-nums">{quality}</span>
          </div>
        )}
      </Field>

      {files.length > 0 && !trouble && (
        <div className="flex items-start justify-center gap-4">
          <Thumb canvas={first} label={t('Before')} />
          <Thumb canvas={after} label={t('After')} />
        </div>
      )}
      {trouble && <p className="text-xs leading-relaxed text-danger">{trouble}</p>}
      {!problem && nothing && <p className="text-xs leading-relaxed text-ink-2">{t('Nothing is ticked, so each photo only becomes the kind of file you picked.')}</p>}
    </Dialog>
  )
}
