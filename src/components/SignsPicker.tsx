import { ChevronDown, Omega } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { SIGNS } from '../editor/signs.ts'
import { t } from '../i18n/i18n.ts'
import { Tooltip } from './Tooltip.tsx'

interface SignsPickerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onPick: (sign: string) => void
}

// Letters and signs that aren't on the keyboard. A click puts one where the cursor is; the words
// being typed keep the cursor all along.
export function SignsPicker({ open, onOpenChange, onPick }: SignsPickerProps) {
  const [groupId, setGroupId] = useState(SIGNS[0].id)
  const group = SIGNS.find((g) => g.id === groupId) ?? SIGNS[0]
  // Opened at the bottom of the panel, it comes into view, with the signs under it.
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    if (open) ref.current?.scrollIntoView({ block: 'start' })
  }, [open])
  const keepCursor = (event: { preventDefault: () => void }) => event.preventDefault()
  return (
    <section ref={ref} aria-label={t('Letters and signs')} className="flex flex-col gap-2">
      <Tooltip title={t('Letters and signs')} description={t('Signs that aren’t on your keyboard: ₪, ©, ½, gershayim, vowel points, arrows and more. Click one to put it in your words.')} className="flex">
        <button
          type="button"
          aria-expanded={open}
          onMouseDown={keepCursor}
          onClick={() => onOpenChange(!open)}
          className="flex h-8 w-full items-center gap-2 rounded-lg px-1.5 text-[12px] font-medium text-ink-2 transition-colors hover:bg-subtle hover:text-ink"
        >
          <Omega size={15} />
          {t('Letters and signs')}
          <ChevronDown size={14} className={`ms-auto transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </Tooltip>
      {open && (
        <>
          <div role="radiogroup" aria-label={t('Kind of sign')} className="flex flex-wrap gap-1">
            {SIGNS.map((g) => (
              <button
                key={g.id}
                type="button"
                role="radio"
                aria-checked={g.id === group.id}
                onMouseDown={keepCursor}
                onClick={() => setGroupId(g.id)}
                className={`rounded-full px-2 py-1 text-[11px] font-medium transition-colors ${g.id === group.id ? 'bg-accent-soft text-accent' : 'bg-subtle text-ink-2 hover:text-ink'}`}
              >
                {g.name}
              </button>
            ))}
          </div>
          <div role="group" aria-label={group.name} className="grid grid-cols-7 gap-1">
            {/* A point shows on a dotted circle, standing for the letter it goes on. */}
            {group.signs.map((sign) => ({ sign, shown: group.id === 'points' ? `◌${sign}` : sign })).map(({ sign, shown }) => (
              <button
                key={sign}
                type="button"
                aria-label={t('Put in {sign}', { sign: shown })}
                onMouseDown={keepCursor}
                onClick={() => onPick(sign)}
                className="flex h-9 items-center justify-center rounded-lg border border-line bg-surface text-[17px] leading-none text-ink transition-colors hover:border-accent hover:bg-accent-soft"
              >
                {shown}
              </button>
            ))}
          </div>
          {group.id === 'points' && <p className="text-[12px] leading-snug text-ink-2">{t('Type the letter first, then click the point that goes on it.')}</p>}
        </>
      )}
    </section>
  )
}
