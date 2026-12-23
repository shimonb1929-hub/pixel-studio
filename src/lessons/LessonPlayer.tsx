import { Check, MousePointer2, Sparkles, Volume2, VolumeX, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Tooltip } from '../components/Tooltip.tsx'
import { Button } from '../components/ui.tsx'
import { t } from '../i18n/i18n.ts'
import { Hand, pageToScreen, type HandStep } from './hand.ts'
import { bringIntoView, findOnScreen, LessonRun, type Lesson, type LessonHost, type LessonStep, type Motion, type PagePoint, type Spot } from './lesson.ts'
import { markDone } from './progress.ts'
import { play, setSoundsOn, soundsOn } from './sounds.ts'
import { speak, stopVoice } from './voice.ts'

interface LessonPlayerProps {
  lesson: Lesson
  host: LessonHost
  // Every step is shown by the guide, one after the other, until the learner wants to try.
  watch?: boolean
  // The lesson after this one, if any.
  next: Lesson | null
  onNext: () => void
  onAll: () => void
  onClose: () => void
}

interface Area {
  x: number
  y: number
  width: number
  height: number
}

// What the learner is asked for right now: the step itself, or something to put right first.
interface Now {
  say: string
  at: Spot | null
  // The step itself (not something before it).
  own: boolean
  show: (hand: HandStep, run: LessonRun) => Promise<unknown>
}

const TICK_MS = 100
// Something to put right is only brought up when it stays that way a moment.
const PATIENCE_MS = 500
// After this long without the step done, "Show me" lights up.
const STUCK_MS = 14000

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const pause = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, fast() ? ms / 6 : ms))
// Browser tests go through whole lessons, with the guide doing everything at once.
const fast = () => import.meta.env.DEV && 'lessonsFast' in window

function areaOf(spot: Spot | null, host: LessonHost): Area | null {
  if (!spot) return null
  if ('css' in spot) {
    const el = findOnScreen(spot.css, spot.text)
    if (!el) return null
    // Only the part of it that isn't scrolled away counts.
    let { left, top, right, bottom } = el.getBoundingClientRect()
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      if (getComputedStyle(p).overflowY === 'visible') continue
      const r = p.getBoundingClientRect()
      left = Math.max(left, r.left)
      top = Math.max(top, r.top)
      right = Math.min(right, r.right)
      bottom = Math.min(bottom, r.bottom)
    }
    return right > left && bottom > top ? { x: left - 5, y: top - 5, width: right - left + 10, height: bottom - top + 10 } : null
  }
  const doc = host.getDoc()
  if (!doc) return null
  const a = pageToScreen(spot.page[0], spot.page[1], doc, host.getViewport())
  const b = pageToScreen(spot.page[2], spot.page[3], doc, host.getViewport())
  return a && b ? { x: a.x - 6, y: a.y - 6, width: b.x - a.x + 12, height: b.y - a.y + 12 } : null
}

// What stands between the learner and the step, if anything. A step done in a side panel needs the
// panel open on a small screen, and one done on the page needs it closed again.
function whatNow(step: LessonStep, run: LessonRun): Now {
  for (const need of step.needs ?? []) {
    const found = need(run)
    if (found) return { ...found, own: false }
  }
  const at = step.at?.(run) ?? null
  if (at && 'css' in at && at.panel && !findOnScreen(at.css, at.text)) {
    const opener = `[data-tour="open-${at.panel}"]`
    if (findOnScreen(opener)) return { say: t('Open this first.'), at: { css: opener }, own: false, show: (h) => h.click(opener) }
  }
  const close = '[data-tour="close-panels"]'
  if (at && 'page' in at && findOnScreen(close)) return { say: t('Close this, to see your page.'), at: { css: close }, own: false, show: (h) => h.click(close) }
  return { say: step.say(), at, own: true, show: (h, r) => step.show(h, r) }
}

// The words of a step, with the names of buttons standing out.
function Words({ line }: { line: string }) {
  return line.split('*').map((part, i) =>
    i % 2 ? (
      <strong key={i} className="font-semibold text-accent">
        {part}
      </strong>
    ) : (
      part
    ),
  )
}

export function LessonPlayer({ lesson, host, watch = false, next, onNext, onAll, onClose }: LessonPlayerProps) {
  const hostRef = useRef(host)
  hostRef.current = host
  const steps = useMemo(() => lesson.steps(), [lesson])
  const [run] = useState(() => new LessonRun(() => hostRef.current, lesson.things))
  const [hand] = useState(() => new Hand({ getViewport: () => hostRef.current.getViewport() }))
  const [index, setIndex] = useState(0)
  // Steps passed over because they were already so; they don't count.
  const [skipped, setSkipped] = useState<number[]>([])
  // Doing the step, a moment of "well done" after it, or the end of the lesson.
  const [phase, setPhase] = useState<'do' | 'done' | 'end'>('do')
  const [now, setNow] = useState<Now | null>(null)
  const [showing, setShowing] = useState(false)
  const [stuck, setStuck] = useState(false)
  const [auto, setAuto] = useState(watch)
  const autoRef = useRef(auto)
  autoRef.current = auto
  const [sounds, setSounds] = useState(soundsOn)
  const showingRef = useRef(false)
  // The guide's arrow is still busy with the step, so it isn't over yet.
  const busyRef = useRef(false)
  // The last step that was done.
  const lastDoneRef = useRef<LessonStep | null>(null)
  const nowRef = useRef<Now | null>(null)
  const aliveRef = useRef(true)
  // The line being said, so a watched step waits for it to end.
  const saidRef = useRef<Promise<void>>(Promise.resolve())
  const step = steps[index]
  const motion = !reducedMotion()

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
      hand.remove()
      stopVoice()
    }
  }, [hand])

  useEffect(() => {
    const down = () => (run.pressing = true)
    const up = () => (run.pressing = false)
    window.addEventListener('pointerdown', down, true)
    window.addEventListener('pointerup', up, true)
    window.addEventListener('pointercancel', up, true)
    return () => {
      window.removeEventListener('pointerdown', down, true)
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', up, true)
    }
  }, [run])

  const say = useCallback((line: string) => (saidRef.current = speak(line)), [])

  const finish = useCallback(() => {
    setPhase('end')
    // On a phone the panels cover the page: they step aside, so what was made is in view.
    findOnScreen('[data-tour="close-panels"]')?.click()
    markDone(lesson.id)
    play('sparkle')
    void say(lesson.end())
  }, [lesson, say])

  // The step is done: a small "well done", then the next one.
  const doneRef = useRef(false)
  const wellDone = useCallback(async () => {
    if (doneRef.current) return
    doneRef.current = true
    lastDoneRef.current = step
    if (step.keep) {
      const added = run.added().at(-1)
      if (added) run.made[step.keep] = added.id
      else if (!run.made[step.keep] && run.picked()) run.made[step.keep] = run.picked()!.id
    }
    setPhase('done')
    play('chime')
    const words = saidRef.current
    // Things made on the page are worth a moment's look; pressing a button isn't.
    await pause(step.motion ? 900 : 450)
    if (autoRef.current) await Promise.race([words, pause(9000)])
    if (!aliveRef.current) return
    if (index + 1 >= steps.length) finish()
    else {
      setPhase('do')
      setIndex(index + 1)
    }
  }, [finish, index, run, step, steps.length])

  // Watches for the step to be done, and for anything to put right first.
  useEffect(() => {
    if (phase !== 'do') return
    doneRef.current = false
    run.startStep()
    // Already so: on to the next one without a word.
    if (step.skipIfDone && step.done(run)) {
      setSkipped((list) => (list.includes(index) ? list : [...list, index]))
      if (index + 1 >= steps.length) finish()
      else setIndex(index + 1)
      return
    }
    const first = whatNow(step, run)
    nowRef.current = first
    setNow(first)
    setStuck(false)
    void say(first.say)
    let shownKey = first.say
    let since = performance.now()
    let waitingKey = ''
    let lookedFor = ''
    const started = performance.now()
    const tick = () => {
      if (doneRef.current) return
      if (!run.pressing && step.done(run) && !busyRef.current) {
        void wellDone()
        return
      }
      const time = performance.now()
      const found = whatNow(step, run)
      // The place to look may move (a list opens, a thing is dragged) while the words stay.
      if (found.say !== shownKey) {
        if (waitingKey !== found.say) {
          waitingKey = found.say
          since = time
        }
        if (time - since >= (found.own ? 0 : PATIENCE_MS) && !run.pressing) {
          shownKey = found.say
          nowRef.current = found
          setNow(found)
        }
      } else {
        waitingKey = ''
        nowRef.current = found
        setNow((before) => (before && before.say === found.say && JSON.stringify(before.at) === JSON.stringify(found.at) ? before : found))
      }
      // What to press is brought into view once, when it first shows up.
      const at = nowRef.current?.at
      const css = at && 'css' in at ? at : null
      const key = css ? css.css + (css.text ?? '') : ''
      if (key !== lookedFor) {
        const el = css ? findOnScreen(css.css, css.text) : null
        if (!key || el) {
          lookedFor = key
          if (el) bringIntoView(el, motion)
        }
      }
      if (time - started > STUCK_MS && !showingRef.current && run.host.typing() === null) setStuck(true)
    }
    tick()
    const timer = window.setInterval(tick, TICK_MS)
    return () => window.clearInterval(timer)
  }, [phase, index, step, steps.length, run, say, wellDone, finish, motion])

  // The guide does the step with its arrow, first putting right what is in the way.
  const showMe = useCallback(async () => {
    if (showingRef.current || doneRef.current) return
    showingRef.current = true
    busyRef.current = true
    setShowing(true)
    setStuck(false)
    for (let i = 0; i < 6 && aliveRef.current; i++) {
      const found = whatNow(step, run)
      const shown = hand.run(async (h) => void (await found.show(h, run)))
      if (fast()) hand.hurry()
      await shown
      if (found.own) break
      await pause(350)
    }
    // Whatever happens, the lesson goes on.
    busyRef.current = false
    for (let i = 0; i < 25 && lastDoneRef.current !== step; i++) await new Promise((resolve) => window.setTimeout(resolve, TICK_MS))
    if (aliveRef.current && lastDoneRef.current !== step) {
      // A lesson that got here needs fixing: browser tests fail on this message.
      if (import.meta.env.DEV) console.warn(`Lesson step not done by the guide: ${lesson.id} ${step.id}`)
      await wellDone()
    }
    hand.hide()
    showingRef.current = false
    if (aliveRef.current) setShowing(false)
  }, [hand, lesson.id, run, step, wellDone])

  // While watching, every step is shown as its words begin.
  useEffect(() => {
    if (!auto || phase !== 'do' || showing) return
    const timer = window.setTimeout(() => void showMe(), 900)
    return () => window.clearTimeout(timer)
  }, [auto, phase, index, showing, showMe])

  const toggleSounds = () => {
    const on = !sounds
    setSoundsOn(on)
    setSounds(on)
    if (!on) stopVoice()
    else if (now) void say(now.say)
  }

  if (phase === 'end') return <Finished lesson={lesson} next={next} onNext={onNext} onAll={onAll} onClose={onClose} motion={motion} />
  if (!now) return null

  const onPage = !!now.at && 'page' in now.at
  const move = now.own && phase === 'do' && !showing ? (step.motion?.(run) ?? null) : null

  return (
    <div data-lesson={lesson.id} data-step={step.id} data-phase={phase}>
      {/* While the guide shows a step, clicks wait. */}
      {showing && <div className="fixed inset-0 z-[44]" aria-hidden />}
      {phase === 'do' && <Light spot={now.at} host={() => hostRef.current} quiet={onPage && now.own} motion={motion} />}
      {move && <Ghost motion={move} run={run} still={!motion} />}

      <LessonBar>
        <section
          aria-label={lesson.title()}
          className={`pointer-events-auto flex w-full max-w-[860px] flex-wrap items-center gap-x-3 gap-y-1 overflow-hidden sm:flex-nowrap rounded-2xl border bg-surface px-3 py-2.5 shadow-float transition-colors duration-200 md:gap-4 md:px-4 ${phase === 'done' ? 'border-success/50' : 'border-line'} relative`}
        >
          <span
            aria-hidden
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold tabular-nums transition-colors duration-200 md:h-10 md:w-10 ${phase === 'done' ? 'lesson-pop bg-success text-white' : 'bg-accent-soft text-accent'}`}
          >
            {phase === 'done' ? <Check size={20} strokeWidth={3} /> : index + 1 - skipped.length}
          </span>
          <p role="status" className="min-w-0 flex-1 text-[16px] font-medium leading-snug text-ink md:text-[18px]">
            <Words line={now.say} />
          </p>
          <div className="flex w-full shrink-0 items-center justify-end gap-0.5 sm:w-auto">
            {auto ? (
              <Button
                variant="secondary"
                className="h-10 px-3.5"
                onClick={() => setAuto(false)}
                tip={{ title: t('Let me try'), description: t('The guide stops showing, and you do the next steps yourself.'), pro: false }}
              >
                {t('Let me try')}
              </Button>
            ) : (
              <Button
                variant={stuck ? 'primary' : 'secondary'}
                className={`h-10 px-3.5 ${stuck && motion ? 'lesson-nudge' : ''}`}
                disabled={showing || phase === 'done'}
                onClick={() => void showMe()}
                tip={{ title: t('Show me'), description: t('The guide does this step for you, so you can see how. Then you go on.'), pro: false }}
              >
                <MousePointer2 size={16} />
                {t('Show me')}
              </Button>
            )}
            <Tooltip title={sounds ? t('Sound on') : t('Sound off')} description={t('Turn the voice and the little sounds on or off. The words stay on the screen.')}>
              <button type="button" aria-label={sounds ? t('Sound on') : t('Sound off')} onClick={toggleSounds} className="flex h-10 w-9 items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-subtle hover:text-ink">
                {sounds ? <Volume2 size={18} /> : <VolumeX size={18} />}
              </button>
            </Tooltip>
            <Tooltip title={t('Leave the lesson')} description={t('Stop here. What you made stays on your page.')}>
              <button type="button" aria-label={t('Leave the lesson')} onClick={onClose} className="flex h-10 w-9 items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-subtle hover:text-ink">
                <X size={18} />
              </button>
            </Tooltip>
          </div>
          <div
            role="progressbar"
            aria-label={t('Step {n} of {total}', { n: index + 1, total: steps.length })}
            aria-valuemin={0}
            aria-valuemax={steps.length}
            aria-valuenow={index + (phase === 'done' ? 1 : 0)}
            className="absolute inset-x-0 bottom-0 h-[3px] bg-subtle"
          >
            <div className="h-full bg-accent transition-[width] duration-500" style={{ width: `${((index + (phase === 'done' ? 1 : 0)) / steps.length) * 100}%` }} />
          </div>
        </section>
      </LessonBar>
    </div>
  )
}

// Keeps the bar at the top of the design, where the tool's own hint usually sits, so it never
// covers a button or a panel.
// Over the top of the page. `low` puts it at the bottom on a phone, so what was made stays in view.
function LessonBar({ children, low = false }: { children: React.ReactNode; low?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    let frame = 0
    let last = ''
    const follow = () => {
      frame = requestAnimationFrame(follow)
      const main = document.querySelector('main')?.getBoundingClientRect()
      if (!main || !ref.current) return
      // On a small screen the buttons that open the panels come first.
      const buttons = findOnScreen('main [data-tour="open-settings"]')?.getBoundingClientRect()
      const top = buttons ? buttons.bottom + 12 : main.top + 12
      const under = low && buttons
      const place = `${main.left + 12}px ${under ? main.bottom : top}px ${main.width - 24}px`
      if (place === last) return
      last = place
      ref.current.style.left = `${main.left + 12}px`
      ref.current.style.top = under ? 'auto' : `${top}px`
      ref.current.style.bottom = under ? `${window.innerHeight - main.bottom + 12}px` : 'auto'
      ref.current.style.width = `${main.width - 24}px`
    }
    follow()
    return () => cancelAnimationFrame(frame)
  }, [low])
  return (
    <div ref={ref} className="pointer-events-none fixed z-[45] flex justify-center">
      {children}
    </div>
  )
}

// A soft light on the button to press, with the rest a little dimmer. On the page (`quiet`) nothing
// is dimmed, as that's where the learner is looking.
function Light({ spot, host, quiet, motion }: { spot: Spot | null; host: () => LessonHost; quiet: boolean; motion: boolean }) {
  const ringRef = useRef<HTMLDivElement>(null)
  const spotRef = useRef(spot)
  spotRef.current = spot
  const hostRef = useRef(host)
  hostRef.current = host
  useLayoutEffect(() => {
    let frame = 0
    const follow = () => {
      frame = requestAnimationFrame(follow)
      const ring = ringRef.current
      if (!ring) return
      const area = areaOf(spotRef.current, hostRef.current())
      ring.style.opacity = area ? '1' : '0'
      if (!area) return
      ring.style.left = `${area.x}px`
      ring.style.top = `${area.y}px`
      ring.style.width = `${area.width}px`
      ring.style.height = `${area.height}px`
    }
    follow()
    return () => cancelAnimationFrame(frame)
  }, [])
  if (quiet) return null
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[43] overflow-hidden">
      <div
        ref={ringRef}
        data-lesson-light
        className="absolute rounded-xl ring-[3px] ring-accent"
        // The shadow around the ring is the dimming: it leaves only the button in the light.
        style={{ boxShadow: '0 0 0 3px var(--color-accent), 0 0 0 200vmax rgb(16 20 32 / 0.16)' }}
      >
        {motion && <span className="lesson-ring absolute inset-0 rounded-xl" />}
      </div>
    </div>
  )
}

// A pale arrow that shows the move on the page, over and over, until the learner starts.
function Ghost({ motion, run, still }: { motion: Motion; run: LessonRun; still: boolean }) {
  const arrowRef = useRef<HTMLDivElement>(null)
  const markRef = useRef<HTMLDivElement>(null)
  const lineRef = useRef<SVGPolylineElement>(null)
  const dotsRef = useRef<HTMLDivElement>(null)
  const motionRef = useRef(motion)
  motionRef.current = motion
  useLayoutEffect(() => {
    let frame = 0
    const start = performance.now()
    const draw = () => {
      frame = requestAnimationFrame(draw)
      const arrow = arrowRef.current
      const mark = markRef.current
      const line = lineRef.current
      const doc = run.doc()
      if (!arrow || !mark || !line) return
      const m = motionRef.current
      const at = ([x, y]: PagePoint) => (doc ? pageToScreen(x, y, doc, run.host.getViewport()) : null) ?? { x: 0, y: 0 }
      const lap = 2600
      const f = still ? 0.8 : ((performance.now() - start) % lap) / lap
      // Comes in, presses, moves, rests, goes.
      const seen = run.pressing || !doc ? 0 : still ? 1 : Math.min(1, f / 0.1, (1 - f) / 0.12)
      const along = Math.min(1, Math.max(0, (f - 0.2) / 0.5))
      const eased = along < 0.5 ? 2 * along * along : 1 - (-2 * along + 2) ** 2 / 2
      let p: { x: number; y: number }
      line.setAttribute('points', '')
      mark.style.opacity = '0'
      if (m.kind === 'click') {
        const points = (typeof m.at[0] === 'number' ? [m.at] : m.at) as PagePoint[]
        p = at(points[0])
        const grow = still ? 0.5 : Math.min(1, Math.max(0, (f - 0.35) / 0.4))
        const r = 6 + grow * 22
        Object.assign(mark.style, { left: `${p.x - r}px`, top: `${p.y - r}px`, width: `${r * 2}px`, height: `${r * 2}px`, borderRadius: '50%', opacity: String(seen * (grow > 0 ? 1 - grow : 0)) })
      } else if (m.kind === 'drag') {
        const a = at(m.from)
        const b = at(m.to)
        p = { x: a.x + (b.x - a.x) * eased, y: a.y + (b.y - a.y) * eased }
        if (m.outline) {
          Object.assign(mark.style, {
            left: `${Math.min(a.x, p.x)}px`,
            top: `${Math.min(a.y, p.y)}px`,
            width: `${Math.abs(p.x - a.x)}px`,
            height: `${Math.abs(p.y - a.y)}px`,
            borderRadius: m.outline === 'oval' ? '50%' : '4px',
            opacity: String(seen * 0.9),
          })
        } else line.setAttribute('points', `${a.x},${a.y} ${p.x},${p.y}`)
      } else {
        const points = (m.kind === 'dots' ? [...m.points, m.points[0]] : m.points).map(at)
        const reach = eased * (points.length - 1)
        const i = Math.min(points.length - 2, Math.floor(reach))
        const k = reach - i
        p = { x: points[i].x + (points[i + 1].x - points[i].x) * k, y: points[i].y + (points[i + 1].y - points[i].y) * k }
        line.setAttribute('points', [...points.slice(0, i + 1), p].map((q) => `${q.x},${q.y}`).join(' '))
      }
      line.style.opacity = String(seen)
      if (m.kind === 'dots')
        m.points.forEach((point, i) => {
          const dot = dotsRef.current?.children[i] as HTMLElement | undefined
          const q = at(point)
          if (dot) dot.style.translate = `${q.x}px ${q.y}px`
        })
      arrow.style.opacity = String(seen)
      arrow.style.translate = `${p.x - 3}px ${p.y - 2}px`
      arrow.style.scale = f > 0.15 && f < 0.75 ? '0.86' : '1'
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [run, still])
  return (
    <div aria-hidden data-lesson-ghost className="pointer-events-none fixed inset-0 z-[42] overflow-hidden">
      <svg className="absolute inset-0 h-full w-full">
        <polyline ref={lineRef} fill="none" stroke="var(--color-accent)" strokeWidth={3} strokeDasharray="2 9" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {motion.kind === 'dots' && (
        <div ref={dotsRef}>
          {motion.points.map((_, i) => (
            <span key={i} className="absolute left-0 top-0 -ms-3 -mt-3 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-accent text-[12px] font-bold text-white shadow">
              {i + 1}
            </span>
          ))}
        </div>
      )}
      <div ref={markRef} className="absolute border-2 border-dashed border-accent bg-accent/10" />
      <div ref={arrowRef} className="absolute left-0 top-0 drop-shadow">
        <svg viewBox="0 0 24 24" width="30" height="30">
          <path d="M4 2.5v17.2l4.6-4.4 3 6.9 3.1-1.4-3-6.8 6.4-.2z" fill="white" stroke="var(--color-accent)" strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
      </div>
    </div>
  )
}

const CONFETTI = ['#3366ff', '#ffb020', '#22c38e', '#ff5d8f', '#8b5cf6', '#00b8d9']

// The end: what was made, what was learned, and where to go next.
function Finished({ lesson, next, onNext, onAll, onClose, motion }: { lesson: Lesson; next: Lesson | null; onNext: () => void; onAll: () => void; onClose: () => void; motion: boolean }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])
  return (
    <div data-lesson={lesson.id} data-phase="end">
      {motion && (
        <div aria-hidden className="pointer-events-none fixed inset-0 z-[44] overflow-hidden">
          {Array.from({ length: 32 }, (_, i) => {
            const angle = (i / 32) * Math.PI * 2
            const far = 180 + ((i * 53) % 260)
            const wide = 8 + (i % 4) * 3
            return (
              <span
                key={i}
                className="lesson-burst absolute left-1/2 top-1/2"
                style={
                  {
                    width: wide,
                    height: wide,
                    background: CONFETTI[i % CONFETTI.length],
                    borderRadius: i % 3 === 0 ? '50%' : '2px',
                    '--dx': `${Math.cos(angle) * far}px`,
                    '--dy': `${Math.sin(angle) * far}px`,
                    animationDelay: `${(i % 5) * 18}ms`,
                  } as React.CSSProperties
                }
              />
            )
          })}
        </div>
      )}
      <LessonBar low>
        <section role="dialog" aria-label={lesson.end()} className={`pointer-events-auto relative w-full max-w-[860px] rounded-2xl border border-line bg-surface p-4 shadow-float ${motion ? 'lesson-card' : ''}`}>
          <div className="flex items-center gap-3 sm:items-start md:gap-4">
            <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-success/12 text-success">
              <Sparkles size={20} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-[18px] font-semibold leading-tight tracking-tight text-ink md:text-[20px]">{lesson.end()}</h2>
              <div className="mt-1.5 hidden flex-wrap items-center gap-1.5 sm:flex">
                <span className="text-[13px] text-ink-2">{t('Now you know:')}</span>
                {lesson.learn().map((word) => (
                  <span key={word} className="flex items-center gap-1 rounded-full bg-subtle px-2.5 py-0.5 text-[13px] font-medium text-ink">
                    <Check size={13} strokeWidth={3} className="text-success" aria-hidden />
                    {word}
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {next && (
              <Button variant="primary" className="h-10 px-5" onClick={onNext} tip={{ title: t('Next lesson'), description: next.about(), pro: false }}>
                {t('Next: {lesson}', { lesson: next.title() })}
              </Button>
            )}
            <Button variant={next ? 'secondary' : 'primary'} className="h-10 px-4" onClick={onClose} tip={{ title: t('Keep working on this'), description: t('Stay on this page and add anything you like. It is yours.'), pro: false }}>
              {t('Keep working on this')}
            </Button>
            <Button variant="ghost" className="h-10 px-4" onClick={onAll} tip={{ title: t('All lessons'), description: t('See every lesson, and which ones you finished.'), pro: false }}>
              {t('All lessons')}
            </Button>
          </div>
        </section>
      </LessonBar>
    </div>
  )
}
