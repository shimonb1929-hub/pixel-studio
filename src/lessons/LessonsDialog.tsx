import { Check, Play, X } from 'lucide-react'
import { useEffect, useRef, type MouseEvent } from 'react'
import { Tooltip } from '../components/Tooltip.tsx'
import { Button } from '../components/ui.tsx'
import { t } from '../i18n/i18n.ts'
import { TOOLS } from '../tools.ts'
import { CHAPTERS, LESSONS, nextLesson } from './lessons.ts'
import type { Lesson } from './lesson.ts'
import { useDoneLessons } from './progress.ts'

interface LessonsDialogProps {
  // `watch`: the guide does every step, and the learner looks on.
  onStart: (lesson: Lesson, watch: boolean) => void
  onClose: () => void
}

const toolNames = (lesson: Lesson) => TOOLS.filter((tool) => lesson.tools.includes(tool.id)).map((tool) => tool.name).join(', ')

// Every lesson, in the order they are best taken, with a check on the finished ones.
export function LessonsDialog({ onStart, onClose }: LessonsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const pressedBackdropRef = useRef(false)
  const done = useDoneLessons()
  const next = nextLesson(done)
  const finished = LESSONS.filter((lesson) => done.includes(lesson.id)).length

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog?.open) dialog?.showModal()
    dialog?.querySelector<HTMLElement>('[data-next] button')?.focus()
  }, [])

  function handleBackdropClick(event: MouseEvent) {
    if (pressedBackdropRef.current && event.target === event.currentTarget) onClose()
  }

  return (
    <dialog
      ref={dialogRef}
      aria-label={t('Lessons')}
      onClose={onClose}
      onPointerDown={(event) => (pressedBackdropRef.current = event.target === event.currentTarget)}
      onClick={handleBackdropClick}
      className="m-auto flex h-[min(44rem,calc(100dvh-2rem))] w-[min(46rem,calc(100vw-2rem))] flex-col rounded-2xl border border-line bg-surface p-0 text-ink shadow-float backdrop:bg-[rgb(16_24_40/0.25)] backdrop:backdrop-blur-[2px] [&:not([open])]:hidden"
    >
      <div className="flex items-start justify-between gap-4 px-6 pb-4 pt-5">
        <div>
          <h2 className="text-base font-semibold tracking-tight">{t('Lessons')}</h2>
          <p className="mt-0.5 text-[13px] text-ink-2">{t('Make something real, one small step at a time. You can’t do anything wrong.')}</p>
        </div>
        <button type="button" aria-label={t('Close')} onClick={onClose} className="-me-2 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-3 hover:bg-subtle hover:text-ink">
          <X size={18} />
        </button>
      </div>
      <div className="px-6 pb-3">
        <div className="flex items-center gap-3">
          <div role="progressbar" aria-label={t('{done} of {total} done', { done: finished, total: LESSONS.length })} aria-valuemin={0} aria-valuemax={LESSONS.length} aria-valuenow={finished} className="h-1.5 flex-1 overflow-hidden rounded-full bg-subtle">
            <div className="h-full rounded-full bg-success" style={{ width: `${(finished / LESSONS.length) * 100}%` }} />
          </div>
          <span className="shrink-0 text-[12px] text-ink-3">{t('{done} of {total} done', { done: finished, total: LESSONS.length })}</span>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
        {CHAPTERS.map((chapter) => (
          <section key={chapter.id} aria-label={chapter.name} className="mt-5 first:mt-1">
            <h3 className="text-[14px] font-semibold text-ink">{chapter.name}</h3>
            <p className="mt-0.5 text-[12px] text-ink-3">{chapter.about}</p>
            <ul className="mt-2.5 flex flex-col gap-2">
              {LESSONS.map((lesson, i) => {
                if (lesson.chapter !== chapter.id) return null
                const isDone = done.includes(lesson.id)
                const isNext = next?.id === lesson.id
                const Icon = lesson.icon
                return (
                  <li key={lesson.id} data-lesson-card={lesson.id} data-next={isNext || undefined} className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-3 py-2.5 sm:flex-nowrap ${isNext ? 'border-accent/50 bg-accent-soft/40' : 'border-line'}`}>
                    <span aria-hidden className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${isDone ? 'bg-success/12 text-success' : 'bg-subtle text-ink-2'}`}>
                      {isDone ? <Check size={20} strokeWidth={3} /> : <Icon size={20} strokeWidth={1.75} />}
                    </span>
                    <div className="min-w-0 flex-1 basis-56">
                      <h4 className="text-[14px] font-semibold text-ink">
                        {i + 1}. {lesson.title()}
                        {isDone && <span className="sr-only"> {t('Done')}</span>}
                      </h4>
                      <p className="text-[12px] leading-snug text-ink-2">{lesson.about()}</p>
                      {lesson.tools.length > 0 && <p className="mt-0.5 text-[12px] leading-snug text-ink-3">{t('Tools you learn: {tools}', { tools: toolNames(lesson) })}</p>}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Tooltip title={t('Just watch')} description={t('The guide does every step while you look. You can take over any time.')} pro={false}>
                        <button type="button" aria-label={t('Just watch: {lesson}', { lesson: lesson.title() })} onClick={() => onStart(lesson, true)} className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-subtle hover:text-ink">
                          <Play size={16} className="rtl:rotate-180" />
                        </button>
                      </Tooltip>
                      <Button
                        variant={isNext ? 'primary' : 'secondary'}
                        className="h-9 px-4 text-[13px]"
                        aria-label={t('Start: {lesson}', { lesson: lesson.title() })}
                        onClick={() => onStart(lesson, false)}
                        tip={{ title: isDone ? t('Do it again') : t('Start'), description: t('You do each step yourself, on a new page. About {n} minutes.', { n: lesson.minutes }), pro: false }}
                      >
                        {isDone ? t('Do it again') : t('Start')}
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    </dialog>
  )
}
