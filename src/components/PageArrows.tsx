import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { t } from '../i18n/i18n.ts'
import { Button } from './ui.tsx'

// Arrows under a small preview, to look at the other pages. `children` says which one it is.
export function PageArrows({ shown, count, onShow, children }: { shown: number; count: number; onShow: (page: number) => void; children: ReactNode }) {
  return (
    <div className="flex items-center gap-1 text-[13px] text-ink-2">
      <Button variant="ghost" className="h-8 w-8 p-0" aria-label={t('Show the page before')} disabled={shown === 0} onClick={() => onShow(shown - 1)}>
        <ChevronLeft size={16} className="rtl:rotate-180" aria-hidden />
      </Button>
      <span className="tabular-nums">{children}</span>
      <Button variant="ghost" className="h-8 w-8 p-0" aria-label={t('Show the page after')} disabled={shown >= count - 1} onClick={() => onShow(shown + 1)}>
        <ChevronRight size={16} className="rtl:rotate-180" aria-hidden />
      </Button>
    </div>
  )
}
