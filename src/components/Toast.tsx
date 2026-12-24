import { CircleAlert, CircleCheck, X } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { t } from '../i18n/i18n.ts'

export interface Notice {
  message: string
  // Problems stay until dismissed; confirmations like "Copied" fade away on their own.
  tone: 'problem' | 'info'
  // Steps to follow, there until dismissed.
  stays?: boolean
}

const TONES = {
  problem: { box: 'border-[#f9dbaf] bg-danger-soft text-[#93370d]', icon: 'text-danger', close: 'text-[#b54708] hover:bg-[#fdead7]' },
  info: { box: 'border-[#c7d5ff] bg-accent-soft text-[#1d3fb8]', icon: 'text-accent', close: 'text-accent hover:bg-[#dce5ff]' },
}

// `above` names something at the bottom of the screen (by its id) that a message must not lie on.
export function Toast({ notice, above, onDismiss }: { notice: Notice; above?: string; onDismiss: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const box = ref.current
    if (!box) return
    const under = above ? document.getElementById(above) : null
    if (!under) {
      box.style.removeProperty('bottom')
      return
    }
    const place = () => box.style.setProperty('bottom', `${Math.round(window.innerHeight - under.getBoundingClientRect().top + 12)}px`)
    place()
    const watch = new ResizeObserver(place)
    watch.observe(under)
    window.addEventListener('resize', place)
    return () => {
      watch.disconnect()
      window.removeEventListener('resize', place)
    }
  }, [above, notice])
  const tone = TONES[notice.tone]
  const Icon = notice.tone === 'problem' ? CircleAlert : CircleCheck
  // On a phone the tools are along the bottom, and a message must not lie on them.
  return (
    <div
      ref={ref}
      role={notice.tone === 'problem' ? 'alert' : 'status'}
      aria-live="polite"
      className={`fixed bottom-[76px] left-1/2 z-50 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 items-start gap-3 rounded-xl border py-3 ps-4 pe-3 text-sm shadow-float side:bottom-6 ${tone.box}`}
    >
      <Icon size={18} className={`mt-px shrink-0 ${tone.icon}`} />
      <span className="max-w-md">{notice.message}</span>
      <button
        type="button"
        aria-label={t("Dismiss")}
        onClick={onDismiss}
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${tone.close}`}
      >
        <X size={15} />
      </button>
    </div>
  )
}
