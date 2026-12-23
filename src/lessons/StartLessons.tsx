import { Check, ChevronRight } from 'lucide-react'
import { t } from '../i18n/i18n.ts'
import { Tooltip } from '../components/Tooltip.tsx'
import { Button } from '../components/ui.tsx'
import { LESSONS, nextLesson } from './lessons.ts'
import { useDoneLessons } from './progress.ts'

// On the start screen: the one lesson to do next, and a way to all of them. One calm line, so it
// helps someone new without getting in the way of anyone else.
export function StartLessons({ onLesson, onLessons }: { onLesson: (id: string) => void; onLessons: () => void }) {
  const done = useDoneLessons()
  const finished = LESSONS.filter((lesson) => done.includes(lesson.id)).length
  const next = nextLesson(done)
  const all = (
    <Button variant="ghost" className="h-9 shrink-0 px-3 text-[13px]" onClick={onLessons} tip={{ title: t('All lessons'), description: t('See every lesson, and which ones you finished.'), pro: false }}>
      {t('All lessons')}
    </Button>
  )
  // Someone who finished them all only needs the way back to them.
  if (!next)
    return (
      <div className="mt-4 flex items-center justify-center gap-1 text-[13px] text-ink-2">
        <Check size={15} strokeWidth={3} className="text-success" aria-hidden />
        {t('You finished all the lessons!')}
        {all}
      </div>
    )
  const Icon = next.icon
  return (
    <section aria-label={t('Lessons')} className="mx-auto mt-6 flex max-w-[560px] flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-line bg-surface p-3 shadow-card sm:flex-nowrap">
      <Tooltip title={next.title()} description={next.about()} pro={false} className="flex min-w-0 flex-1 basis-64">
        <button type="button" data-next-lesson onClick={() => onLesson(next.id)} className="group flex min-w-0 flex-1 items-center gap-3 rounded-xl p-1 text-start">
          <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <Icon size={22} strokeWidth={1.75} />
          </span>
          <span className="min-w-0">
            <span className="block text-[12px] text-ink-3">{finished === 0 ? t('New here? Learn by making something') : t('Your next lesson')}</span>
            <span className="flex items-center gap-1 text-[15px] font-semibold text-ink group-hover:text-accent">
              <span className="truncate">{next.title()}</span>
              <ChevronRight size={16} className="shrink-0 rtl:rotate-180" aria-hidden />
            </span>
          </span>
        </button>
      </Tooltip>
      {all}
    </section>
  )
}
