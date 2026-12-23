import { Check, FileText, Palette, Type, X } from 'lucide-react'
import type { CleanScanPanelState } from '../hooks/useCleanScan.ts'
import { t } from '../i18n/i18n.ts'
import type { ScanLook } from '../editor/scan.ts'
import { Tooltip } from './Tooltip.tsx'
import { Button } from './ui.tsx'

// The small card over the design while Clean up a scan shows the cleaned page: keep the colors or
// make it black and white, then Apply or Cancel.
export function CleanScanPanel({ state }: { state: CleanScanPanelState }) {
  const choices: { value: ScanLook; label: string; description: string; icon: typeof Palette }[] = [
    { value: 'color', label: t('Keep colors'), description: t('White paper and dark writing, with colored ink, stamps and drawings kept in color.'), icon: Palette },
    { value: 'gray', label: t('Black and white'), description: t('Only black writing on white paper, the clearest for printing, copying and reading.'), icon: Type },
  ]
  return (
    <section
      aria-label={t('Clean up a scan')}
      onKeyDown={(event) => event.key !== 'Enter' && event.key !== 'Escape' && event.stopPropagation()}
      className="absolute inset-x-3 top-3 z-20 mx-auto flex max-h-[calc(100%-1.5rem)] w-[340px] max-w-[calc(100%-1.5rem)] flex-col gap-3 overflow-y-auto rounded-card border border-line bg-surface/95 p-4 shadow-card backdrop-blur"
    >
      <Tooltip
        title={t('Clean up a scan')}
        description={t('Makes a photo of a page look scanned: the paper turns white, shadows and uneven light go away, and the writing becomes dark and crisp (pro: document enhance, scan cleanup).')}
      >
        <h2 className="flex cursor-help items-center gap-1.5 text-[14px] font-semibold text-ink">
          <FileText size={15} className="text-accent" aria-hidden />
          {t('Clean up a scan')}
        </h2>
      </Tooltip>
      <p role="status" className="text-[13px] leading-snug text-ink-2">
        {state.applying ? t('Cleaning up “{name}”…', { name: state.name }) : t('This is how “{name}” looks cleaned up. Nothing changes until you press Apply.', { name: state.name })}
      </p>
      <div role="radiogroup" aria-label={t('How it looks')} className="flex gap-0.5 rounded-[10px] border border-line bg-subtle p-0.5">
        {choices.map((choice) => (
          <Tooltip key={choice.value} title={choice.label} description={choice.description} className="flex flex-1">
            <button
              type="button"
              role="radio"
              aria-checked={state.look === choice.value}
              disabled={state.applying}
              onClick={() => state.onLook(choice.value)}
              className={`flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium transition-colors ${
                state.look === choice.value ? 'bg-surface text-ink shadow-sm' : 'text-ink-2 hover:text-ink'
              }`}
            >
              <choice.icon size={15} strokeWidth={1.9} />
              {choice.label}
            </button>
          </Tooltip>
        ))}
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" className="h-8 px-3 text-[13px]" onClick={state.cancel} tip={{ title: t('Cancel'), description: t('Leave the photo as it was.'), shortcut: 'Esc' }}>
          <X size={14} />
          {t('Cancel')}
        </Button>
        <Button
          variant="primary"
          className="h-8 px-3 text-[13px]"
          disabled={state.applying}
          onClick={state.apply}
          tip={{ title: t('Apply'), description: t('Keep the page cleaned up like this. You can undo it.'), shortcut: 'Enter' }}
        >
          <Check size={14} />
          {t('Apply')}
        </Button>
      </div>
    </section>
  )
}
