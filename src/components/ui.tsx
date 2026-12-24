import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { Tooltip, type TipContent } from './Tooltip.tsx'

type Variant = 'primary' | 'secondary' | 'ghost'

// Each variant keeps its resting look when disabled, so hovering doesn't suggest it works.
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent text-white shadow-sm hover:bg-accent-hover aria-disabled:hover:bg-accent',
  secondary: 'border border-line bg-surface text-ink shadow-sm hover:bg-subtle aria-disabled:hover:bg-surface',
  ghost: 'text-ink-2 hover:bg-subtle hover:text-ink aria-disabled:hover:bg-transparent aria-disabled:hover:text-ink-2',
}

const DISABLED = 'aria-disabled:cursor-not-allowed aria-disabled:opacity-45'

interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'disabled'> {
  variant?: Variant
  // Disabled buttons stay hoverable so their tip can explain what's needed first.
  disabled?: boolean
  tip?: TipContent
  tipSide?: 'right' | 'bottom' | 'top'
  children: ReactNode
}

export function Button({ variant = 'secondary', disabled, tip, tipSide, className = '', onClick, children, ...rest }: ButtonProps) {
  const button = (
    <button
      type="button"
      aria-disabled={disabled || undefined}
      onClick={disabled ? undefined : onClick}
      className={`inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors ${VARIANTS[variant]} ${DISABLED} ${className}`}
      {...rest}
    >
      {children}
    </button>
  )
  return tip ? (
    // A button that shares a row evenly does so with its tip around it too.
    <Tooltip side={tipSide} className={className.split(' ').includes('flex-1') ? 'flex min-w-0 flex-1' : undefined} {...tip}>
      {button}
    </Tooltip>
  ) : (
    button
  )
}

export const inputClass =
  'h-9 w-full rounded-lg border border-line bg-subtle px-3 text-sm text-ink outline-none transition ' +
  'placeholder:text-ink-3 focus:border-accent focus:bg-surface focus:ring-4 focus:ring-accent/15'

interface SliderProps {
  label: string
  help: string
  // Slider position, 0–1.
  value: number
  // The value as people read it, like "24 px" or "70%".
  display: string
  // A live explanation of the current value, shown while hovering or dragging.
  note?: string
  onChange: (position: number) => void
  className?: string
  // Where "no change" sits, 0–1. Sliders that go both ways fill from the middle.
  origin?: number
  // How far an arrow key moves it (Shift moves ten times as far), 0–1.
  step?: number
  // What the professional programs call it, when the label alone doesn't say (see Tooltip).
  pro?: string | false
}

const KEY_STEP = 0.01

export function Slider({ label, help, value, display, note, onChange, className = '', origin = 0, step = KEY_STEP, pro }: SliderProps) {
  const id = useId()
  const position = Math.min(1, Math.max(0, value))

  // Arrow keys move 1%, or 10% with Shift; the browser's own step would be far too small.
  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    const amount = event.shiftKey ? step * 10 : step
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') onChange(Math.min(1, position + amount))
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') onChange(Math.max(0, position - amount))
    else return
    event.preventDefault()
  }

  return (
    <Tooltip side="bottom" title={label} description={help} note={note} noteTone="info" pro={pro} keepOpenOnPress className={`flex flex-col gap-1 ${className}`}>
      <span className="flex items-center justify-between gap-2 text-[11px] font-medium text-ink-2">
        <label htmlFor={id}>{label}</label>
        <span aria-hidden dir="auto" className="tabular-nums text-ink">
          {display}
        </span>
      </span>
      <input
        id={id}
        type="range"
        // Sliders fill from the left in every language, matching how their numbers grow.
        dir="ltr"
        min={0}
        max={1000}
        step={1}
        value={Math.round(position * 1000)}
        aria-valuetext={display}
        onChange={(event) => onChange(Number(event.target.value) / 1000)}
        onKeyDown={handleKeyDown}
        className="slider"
        style={{ '--from': `${Math.min(origin, position) * 100}%`, '--fill': `${Math.max(origin, position) * 100}%` } as CSSProperties}
      />
    </Tooltip>
  )
}

// A column that scrolls when its panels don't fit. While more waits below, its bottom fades out,
// so a cut-off panel never looks broken.
export function ScrollRegion({ className = '', style, children }: { className?: string; style?: CSSProperties; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [moreBelow, setMoreBelow] = useState(false)
  const shown = useRef(moreBelow)

  useEffect(() => {
    const element = ref.current
    if (!element) return
    // Only a change is passed on, so checking after every change on screen costs no extra drawing.
    const check = () => {
      const more = element.scrollHeight - element.scrollTop - element.clientHeight > 2
      if (more === shown.current) return
      shown.current = more
      setMoreBelow(more)
    }
    check()
    const observer = new ResizeObserver(check)
    observer.observe(element)
    for (const child of Array.from(element.children)) observer.observe(child)
    element.addEventListener('scroll', check)
    return () => {
      observer.disconnect()
      element.removeEventListener('scroll', check)
    }
  })

  // Opening a part near the bottom would show nothing new: what opened is below the edge. The column
  // moves up just enough to show it, and never so far that the button pressed goes out of sight.
  const showOpened = (event: MouseEvent<HTMLDivElement>) => {
    const button = event.target instanceof Element ? event.target.closest<HTMLElement>('button[aria-expanded="false"]:not([aria-haspopup])') : null
    const panel = button?.closest<HTMLElement>('section')
    if (!button || !panel) return
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const column = ref.current
        if (!column || button.getAttribute('aria-expanded') !== 'true') return
        const view = column.getBoundingClientRect()
        const by = Math.min(panel.getBoundingClientRect().bottom + 8 - view.bottom, button.getBoundingClientRect().top - 8 - view.top)
        if (by > 0) column.scrollBy({ top: by, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
      }),
    )
  }

  return (
    <div
      ref={ref}
      onClickCapture={showOpened}
      className={`flex flex-col overflow-y-auto ${className}`}
      style={moreBelow ? { ...style, maskImage: 'linear-gradient(to bottom, black calc(100% - 28px), transparent)' } : style}
    >
      {children}
    </div>
  )
}
