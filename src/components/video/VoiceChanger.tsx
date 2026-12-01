import { Check, Play, Square } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { EditorDocument } from '../../editor/types.ts'
import { t } from '../../i18n/i18n.ts'
import { voiceMoves } from '../../video/audio.ts'
import { withSound } from '../../video/sounds.ts'
import type { Sound } from '../../video/types.ts'
import { changeVoiceLook, isPlainVoice, PLAIN_VOICE, VOICE_PRESET_LOOKS, VOICE_PRESETS, voicePresetName, wavOf, type VoiceLook } from '../../video/voiceChange.ts'
import { Button, Slider } from '../ui.tsx'
import { Pick } from './SoundPanel.tsx'

type Change = (label: string, fn: (doc: EditorDocument) => EditorDocument, mergeKey?: string) => void

const same = (a: VoiceLook, b: VoiceLook) => a.pitch === b.pitch && a.warmth === b.warmth && a.brightness === b.brightness && a.echo === b.echo && a.robot === b.robot
const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`)

// Changing how a voice sounds, right here on the computer: listen first, then keep it.
export function VoiceChanger({ sound, onChange }: { sound: Sound; onChange: Change }) {
  const [look, setLook] = useState<VoiceLook>(PLAIN_VOICE)
  const [busy, setBusy] = useState<'listen' | 'keep' | null>(null)
  const [playing, setPlaying] = useState<{ stop: () => void } | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const playingRef = useRef(playing)
  useEffect(() => {
    playingRef.current = playing
  }, [playing])
  useEffect(() => () => playingRef.current?.stop(), [])

  const set = (change: Partial<VoiceLook>) => setLook((l) => ({ ...l, ...change }))

  async function listen() {
    playing?.stop()
    setProblem(null)
    setBusy('listen')
    try {
      const changed = await changeVoiceLook(sound.data, look)
      const context = new AudioContext()
      const source = context.createBufferSource()
      source.buffer = changed
      source.connect(context.destination)
      // The part that plays in the video, for a few seconds.
      source.start(0, sound.from, Math.min(8, changed.duration - sound.from))
      const stop = () => {
        source.onended = null
        try {
          source.stop()
        } catch {
          // Already stopped.
        }
        void context.close()
        setPlaying(null)
      }
      source.onended = stop
      setPlaying({ stop })
    } catch (error) {
      console.warn('Voice change failed', error)
      setProblem(t('The voice couldn’t be changed. Try again.'))
    } finally {
      setBusy(null)
    }
  }

  async function keep() {
    playing?.stop()
    setProblem(null)
    setBusy('keep')
    try {
      const changed = await changeVoiceLook(sound.data, look)
      const data = wavOf(changed)
      const moves = await voiceMoves(data)
      const id = sound.id
      onChange(t('Change how the voice sounds'), (d) => withSound(d, id, { data, duration: changed.duration, ...moves }))
      setLook(PLAIN_VOICE)
    } catch (error) {
      console.warn('Voice change failed', error)
      setProblem(t('The voice couldn’t be changed. Try again.'))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div role="group" aria-label={t('Change how it sounds')} className="mt-3 rounded-lg border border-line bg-subtle p-2">
      <p className="mb-2 text-[11px] leading-snug text-ink-3">{t('Make the voice sound different, right on this computer. Listen first, then keep it.')}</p>
      <div className="flex flex-wrap gap-1.5">
        {VOICE_PRESETS.map((preset) => (
          <Pick key={preset} label={voicePresetName(preset)} help={t('A ready voice look. The sliders show it, to change further.')} on={same(look, VOICE_PRESET_LOOKS[preset])} onPick={() => setLook(VOICE_PRESET_LOOKS[preset])} />
        ))}
      </div>
      <Slider className="mt-3" label={t('How high')} help={t('Deeper to the left, higher to the right. The words keep their speed.')} pro="Pitch shift" value={(look.pitch + 12) / 24} display={signed(look.pitch)} onChange={(p) => set({ pitch: Math.round(p * 24 - 12) })} />
      <Slider className="mt-3" label={t('Warmth')} help={t('More or less of the deep, full sound of the voice.')} pro="Bass, Low shelf" value={(look.warmth + 12) / 24} display={signed(look.warmth)} onChange={(p) => set({ warmth: Math.round(p * 24 - 12) })} />
      <Slider className="mt-3" label={t('Brightness')} help={t('More or less of the clear, sharp sound of the voice.')} pro="Treble, High shelf" value={(look.brightness + 12) / 24} display={signed(look.brightness)} onChange={(p) => set({ brightness: Math.round(p * 24 - 12) })} />
      <Slider className="mt-3" label={t('Echo')} help={t('Sounds like speaking in a room, or a big hall.')} pro="Reverb" value={look.echo} display={`${Math.round(look.echo * 100)}%`} onChange={(p) => set({ echo: Math.round(p * 20) / 20 })} />
      <Slider className="mt-3" label={t('Robot')} help={t('A buzzing machine sound in the voice.')} pro="Ring modulator" value={look.robot} display={`${Math.round(look.robot * 100)}%`} onChange={(p) => set({ robot: Math.round(p * 20) / 20 })} />
      <div className="mt-3 flex flex-wrap gap-1.5">
        {playing ? (
          <Button className="h-9 px-2 text-[12px]" onClick={() => playing.stop()} tip={{ title: t('Stop'), description: t('Stops listening.') }}>
            <Square size={12} fill="currentColor" />
            {t('Stop')}
          </Button>
        ) : (
          <Button className="h-9 px-2 text-[12px]" disabled={!!busy || isPlainVoice(look)} onClick={() => void listen()} tip={{ title: t('Listen'), description: t('Plays the start of the voice as it would sound. Nothing is changed yet.') }}>
            <Play size={14} />
            {busy === 'listen' ? t('Getting it ready…') : t('Listen')}
          </Button>
        )}
        <Button variant="primary" className="h-9 px-2 text-[12px]" disabled={!!busy || isPlainVoice(look)} onClick={() => void keep()} tip={{ title: t('Keep this voice'), description: t('Changes the voice in the video to sound like this. Undo brings the old one back.') }}>
          <Check size={14} />
          {busy === 'keep' ? t('Changing the voice…') : t('Keep this voice')}
        </Button>
      </div>
      {problem && <p role="alert" className="mt-2 rounded-lg bg-red-500/10 px-3 py-2 text-[12px] text-red-700 dark:text-red-300">{problem}</p>}
    </div>
  )
}
