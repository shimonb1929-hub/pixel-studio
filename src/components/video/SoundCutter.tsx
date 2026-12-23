import { Headphones, Scissors, Square } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { t } from '../../i18n/i18n.ts'
import { decodeSound, playedLength } from '../../video/audio.ts'
import { formatTime } from '../../video/motion.ts'
import { MIN_SOUND_PART } from '../../video/sounds.ts'
import type { Sound } from '../../video/types.ts'
import { Button, Slider } from '../ui.tsx'

// Cutting a sound in two (pro: Split clip): slide to a moment, or listen and stop there, then cut.
// Moments are seconds from where the sound comes in.
export function SoundCutter({ sound, length, onCut }: { sound: Sound; length: number; onCut: (at: number) => void }) {
  const [at, setAt] = useState(() => Math.round((length / 2) * 10) / 10)
  const [listening, setListening] = useState(false)
  const stopRef = useRef<(() => void) | null>(null)
  useEffect(() => () => stopRef.current?.(), [])
  const last = Math.max(0, length - MIN_SOUND_PART)
  const moment = Math.min(Math.max(at, MIN_SOUND_PART), last)

  async function listen() {
    const buffer = await decodeSound(sound.data).catch(() => null)
    if (!buffer) return
    const context = new AudioContext()
    const source = context.createBufferSource()
    source.buffer = buffer
    source.connect(context.destination)
    const from = moment >= last - 0.05 ? 0 : moment
    const part = playedLength(sound)
    const into = ((sound.skip ?? 0) + from) % Math.max(part, 0.01)
    if (sound.again) {
      source.loop = true
      source.loopStart = sound.from
      source.loopEnd = sound.from + part
    }
    source.start(0, sound.from + into)
    const began = context.currentTime
    let frame = 0
    const stop = () => {
      cancelAnimationFrame(frame)
      void context.close()
      stopRef.current = null
      setListening(false)
    }
    const tick = () => {
      const now = from + context.currentTime - began
      setAt(Math.min(now, last))
      if (now >= last) stop()
      else frame = requestAnimationFrame(tick)
    }
    stopRef.current?.()
    stopRef.current = stop
    setListening(true)
    frame = requestAnimationFrame(tick)
  }

  return (
    <div role="group" aria-label={t('Cut it in two')} className="mt-2 rounded-lg border border-line bg-subtle p-2.5">
      <Slider
        label={t('Where to cut')}
        help={t('Slide to the moment, or press Listen and then Stop when you hear it.')}
        pro={false}
        value={length ? moment / length : 0}
        display={formatTime(sound.start + moment)}
        onChange={(p) => {
          stopRef.current?.()
          setAt(Math.round(p * length * 20) / 20)
        }}
      />
      <div className="mt-2 flex gap-1.5">
        <Button className="h-8 flex-1 px-2 text-[12px]" onClick={() => (listening ? stopRef.current?.() : void listen())}>
          {listening ? <Square size={12} fill="currentColor" /> : <Headphones size={14} />}
          {listening ? t('Stop') : t('Listen')}
        </Button>
        <Button
          variant="primary"
          className="h-8 flex-1 px-2 text-[12px]"
          onClick={() => {
            stopRef.current?.()
            onCut(moment)
          }}
        >
          <Scissors size={14} />
          {t('Cut here')}
        </Button>
      </div>
    </div>
  )
}
