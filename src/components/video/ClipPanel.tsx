import { AudioLines, CircleHelp, MoveHorizontal } from 'lucide-react'
import { useState } from 'react'
import { t } from '../../i18n/i18n.ts'
import { clipPart, clipSeconds, MAX_SPEED, MIN_CLIP_SECONDS, MIN_SPEED, sceneForClip, speedName, type ClipLayer } from '../../video/clips.ts'
import { clamp, formatTime } from '../../video/motion.ts'
import type { VideoClip } from '../../video/types.ts'
import { Tooltip } from '../Tooltip.tsx'
import { Button, Slider } from '../ui.tsx'

interface ClipPanelProps {
  layer: ClipLayer
  // The length of the scene it's in.
  sceneSeconds: number
  onClip: (change: Partial<VideoClip>, label: string, mergeKey?: string) => void
  onFitScene: () => void
  // Puts its sound under the video as a voice of its own.
  onSoundApart: () => Promise<void>
}

// Slow to fast with "as filmed" in the middle.
const speedAt = (p: number) => {
  const speed = p < 0.5 ? MIN_SPEED ** (1 - p * 2) : MAX_SPEED ** (p * 2 - 1)
  return Math.round(speed * 20) / 20
}
const speedPlace = (speed: number) => (speed < 1 ? (1 - Math.log(speed) / Math.log(MIN_SPEED)) / 2 : (1 + Math.log(speed) / Math.log(MAX_SPEED)) / 2)

// The picked video clip: which part of it plays, how fast and how loud.
export function ClipPanel({ layer, sceneSeconds, onClip, onFitScene, onSoundApart }: ClipPanelProps) {
  const { clip } = layer
  const [busy, setBusy] = useState(false)
  const end = clip.from + clipPart(clip)
  const fits = Math.abs(sceneForClip(layer) - sceneSeconds) < 0.15
  const tenth = (p: number) => Math.round(p * clip.duration * 10) / 10

  return (
    <section aria-label={t('Video clip')} className="mb-3 shrink-0 rounded-card border border-line bg-surface p-4 shadow-card">
      <Tooltip title={t('Video clip')} description={t('Your own video on the page. Choose which part of it plays, how fast and how loud. The file itself never changes.')}>
        <h2 className="mb-3 flex min-w-0 cursor-help items-center gap-1.5 text-[14px] font-semibold text-ink">
          <span className="truncate">{layer.name}</span>
          <CircleHelp size={14} className="shrink-0 text-ink-3" aria-hidden />
        </h2>
      </Tooltip>
      <Slider
        label={t('Starts from')}
        help={t('Where in the clip it starts playing. Everything before that is left out.')}
        pro="Trim in"
        value={clip.duration ? clip.from / clip.duration : 0}
        display={formatTime(clip.from, true)}
        onChange={(p) => {
          const from = clamp(tenth(p), 0, end - MIN_CLIP_SECONDS)
          onClip({ from, length: clip.length === null ? null : end - from }, t('Starts from'), `clip-from-${layer.id}`)
        }}
      />
      <Slider
        className="mt-3"
        label={t('Stops at')}
        help={t('Where in the clip it stops. Everything after that is left out.')}
        pro="Trim out"
        value={clip.duration ? end / clip.duration : 1}
        display={clip.length === null ? t('The end') : formatTime(end, true)}
        onChange={(p) => onClip({ length: p >= 0.999 ? null : Math.max(MIN_CLIP_SECONDS, tenth(p) - clip.from) }, t('Stops at'), `clip-to-${layer.id}`)}
      />
      <Slider
        className="mt-3"
        label={t('How fast it plays')}
        help={t('Left for slow motion, right for faster. The middle is as it was filmed.')}
        pro="Speed"
        value={speedPlace(clip.speed)}
        display={speedName(clip.speed)}
        onChange={(p) => onClip({ speed: Math.abs(p - 0.5) < 0.03 ? 1 : speedAt(p) }, t('How fast it plays'), `clip-speed-${layer.id}`)}
      />
      {clip.sound && (
        <Slider
          className="mt-3"
          label={t('How loud')}
          help={t('How loud its own sound is. All the way left makes it silent.')}
          pro="Volume"
          value={clip.volume / 2}
          display={clip.volume === 0 ? t('Silent') : `${Math.round(clip.volume * 100)}%`}
          onChange={(p) => onClip({ volume: Math.round(p * 200) / 100 }, t('How loud'), `clip-volume-${layer.id}`)}
        />
      )}
      <Tooltip title={t('Play it again and again')} description={t('When the clip ends before the scene does, it starts over. Otherwise it stays on its last moment.')} pro="Loop" className="mt-3 flex">
        <label className="flex cursor-pointer items-center gap-2 text-[12px] text-ink-2">
          <input type="checkbox" checked={!!clip.again} onChange={(e) => onClip({ again: e.target.checked || undefined }, t('Play it again and again'))} className="h-4 w-4 accent-[var(--color-accent)]" />
          {t('Play it again and again')}
        </label>
      </Tooltip>
      {(!fits || clip.sound) && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {!fits && (
            <Button className="h-8 px-2 text-[12px]" onClick={onFitScene} tip={{ title: t('Make the scene as long as the clip'), description: t('The scene will last {time}, so the clip plays exactly once.', { time: formatTime(clipSeconds(clip), true) }) }}>
              <MoveHorizontal size={14} />
              {t('Make the scene as long as the clip')}
            </Button>
          )}
          {clip.sound && (
            <Button
              className="h-8 px-2 text-[12px]"
              disabled={busy}
              onClick={() => {
                setBusy(true)
                void onSoundApart().finally(() => setBusy(false))
              }}
              tip={{ title: t('Take its sound apart'), description: t('Puts the clip’s sound under the video as a voice of its own. Then its words can show on the video, and it can be cleaned up or changed.'), pro: 'Detach audio' }}
            >
              <AudioLines size={14} />
              {busy ? t('Taking it apart…') : t('Take its sound apart')}
            </Button>
          )}
        </div>
      )}
    </section>
  )
}
