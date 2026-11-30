import { X } from 'lucide-react'
import { useEffect, useId, useRef, type MouseEvent } from 'react'
import { t } from '../../i18n/i18n.ts'
import { CHARACTER_PRESET_LIST, CHARACTER_PRESETS, type CharacterPreset } from '../../video/character.ts'
import { presetName } from '../../video/characters.ts'
import { CharacterPreview } from './CharacterPanel.tsx'

// The window for adding a talking character: each ready character, drawn here from plain shapes.
export function CharacterPicker({ onPick, onClose }: { onPick: (preset: CharacterPreset) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const pressedBackdropRef = useRef(false)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog || dialog.open) return
    dialog.showModal()
  }, [])

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (pressedBackdropRef.current && event.target === event.currentTarget) onClose()
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onPointerDown={(event) => (pressedBackdropRef.current = event.target === event.currentTarget)}
      onClick={handleBackdropClick}
      onKeyDown={(event) => event.stopPropagation()}
      className="m-auto w-[min(40rem,calc(100vw-2rem))] max-w-none rounded-2xl border border-line bg-surface p-0 text-ink shadow-float backdrop:bg-[rgb(16_24_40/0.32)] backdrop:backdrop-blur-[2px]"
    >
      <div className="flex items-start justify-between gap-4 border-b border-line px-5 pb-3 pt-4">
        <div>
          <h2 id={titleId} className="text-base font-semibold tracking-tight">{t('Add a character')}</h2>
          <p className="mt-0.5 text-[13px] text-ink-2">{t('Pick one to add. Then give him a voice, and his mouth moves with it.')}</p>
        </div>
        <button type="button" aria-label={t('Close')} onClick={onClose} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-2 hover:bg-subtle hover:text-ink">
          <X size={18} />
        </button>
      </div>
      <ul aria-label={t('Characters')} className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2 p-4">
        {CHARACTER_PRESET_LIST.map((preset) => (
          <li key={preset}>
            <button
              type="button"
              aria-label={presetName(preset)}
              onClick={() => onPick(preset)}
              className="flex w-full flex-col items-center gap-1.5 rounded-xl border border-line bg-subtle px-2 pb-2 pt-3 hover:border-accent"
            >
              <CharacterPreview look={CHARACTER_PRESETS[preset]} size={120} />
              <span className="text-center text-[12px] font-medium text-ink-2">{presetName(preset)}</span>
            </button>
          </li>
        ))}
      </ul>
    </dialog>
  )
}
