import { CircleHelp, Keyboard, Mic, Square, Trash2, Wand2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createDesignId } from '../../editor/document.ts'
import type { EditorDocument, PixelLayer } from '../../editor/types.ts'
import { t } from '../../i18n/i18n.ts'
import { soundFromFile, voiceMoves } from '../../video/audio.ts'
import { HABITS, lipsWithLetters, MOODS, restingMoment, type Mood } from '../../video/lips.ts'
import { formatTime, isWalk, motionOf, withMotion } from '../../video/motion.ts'
import type { Move, Side } from '../../video/types.ts'
import { changeVoice, FEELINGS, menVoices, speakWords, voiceProblemText, type Feeling, type LetterTimes, type ManVoice } from '../../video/voices.ts'
import { AGE_KINDS, ARM_POSES, BEARD_KINDS, CHARACTER_HEIGHT, CHARACTER_PRESET_LIST, CHARACTER_PRESETS, CHARACTER_WIDTH, COAT_KINDS, drawCharacter, HAIR_COLORS, HAT_KINDS, pictureWidth, SKIN_TONES, type CharacterLook } from '../../video/character.ts'
import { ageName, beardName, coatName, habitName, hatName, moodName, poseName, presetName } from '../../video/characters.ts'
import { linesOf, removeSound, withCaptions, withLine, withSound } from '../../video/sounds.ts'
import { Tooltip } from '../Tooltip.tsx'
import { Button, inputClass } from '../ui.tsx'
import { ColorPick, Pick, Section, VoiceChangerToggle } from './SoundPanel.tsx'

type Change = (label: string, fn: (doc: EditorDocument) => EditorDocument, mergeKey?: string) => void

interface CharacterPanelProps {
  doc: EditorDocument
  layer: PixelLayer
  // The scene being worked on: new lines are said in it.
  pageId: string
  onCharacter: (change: { look?: Partial<CharacterLook>; voice?: string | null }, label: string, mergeKey?: string) => void
  onChange: Change
}

function feelingName(feeling: Feeling): string {
  switch (feeling) {
    case 'happy': return t('Happily')
    case 'excited': return t('Excitedly')
    case 'softly': return t('Softly')
    case 'serious': return t('Seriously')
    case 'sad': return t('Sadly')
    case 'surprised': return t('With surprise')
  }
}

// A small drawing of a character, for picking one.
export function CharacterPreview({ look, size = 64 }: { look: CharacterLook; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const wide = pictureWidth(look.pose)
  const width = (size * wide) / CHARACTER_HEIGHT
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const scale = window.devicePixelRatio || 1
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(size * scale)
    const unit = canvas.height / CHARACTER_HEIGHT
    ctx.setTransform(unit, 0, 0, unit, ((wide - CHARACTER_WIDTH) / 2) * unit, 0)
    drawCharacter(ctx, look, restingMoment(look))
  }, [look, size, wide, width])
  return <canvas ref={ref} aria-hidden style={{ width, height: size }} />
}

// The settings of a talking character: who he is, how he looks, and the voice he speaks with.
export function CharacterPanel({ doc, layer, pageId, onCharacter, onChange }: CharacterPanelProps) {
  const character = layer.character!
  const look = character.look
  const voices = (doc.video?.sounds ?? []).filter((s) => s.kind === 'voice')
  const set = (change: Partial<CharacterLook>, label: string, mergeKey?: string) => onCharacter({ look: change }, label, mergeKey)
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState<'speak' | 'change' | 'add' | null>(null)
  const [recording, setRecording] = useState<{ recorder: MediaRecorder; started: number } | null>(null)
  const [recordTime, setRecordTime] = useState(0)
  const [typing, setTyping] = useState(false)
  const [men, setMen] = useState<ManVoice[] | null>(null)
  const [man, setMan] = useState('')
  const [words, setWords] = useState('')
  const [feeling, setFeeling] = useState<Feeling | null>(null)
  // The line being worked on, and whether the next one comes after it or takes its place.
  const [pickedLine, setPickedLine] = useState<string | null>(null)
  const [instead, setInstead] = useState(false)

  useEffect(() => {
    if (!recording) return
    const timer = window.setInterval(() => setRecordTime((performance.now() - recording.started) / 1000), 200)
    return () => window.clearInterval(timer)
  }, [recording])
  const recordingRef = useRef(recording)
  useEffect(() => {
    recordingRef.current = recording
  }, [recording])
  useEffect(() => () => recordingRef.current?.recorder.stop(), [])

  function failed(error: unknown) {
    console.warn('Voice failed', error)
    setProblem(voiceProblemText(error))
  }

  // A new line for him to say in this scene. The mouth of a typed line is made exact by its letters.
  async function addVoice(data: Blob, name: string, label: string, typed?: { words: { text: string; start: number; end: number }[]; letters: LetterTimes | null }) {
    const sound = await soundFromFile(data, name, 'voice', createDesignId())
    const lips = sound.lips && typed?.letters ? lipsWithLetters(sound.lips, typed.letters) : sound.lips
    const made = { ...sound, ...(lips ? { lips } : {}), ...(typed?.words.length ? { words: typed.words } : {}) }
    onChange(label, (d) => {
      const added = withLine(d, layer.id, made, pageId, instead ? (voice?.id ?? null) : null)
      return made.words?.length ? withCaptions(added, d.video?.captions ?? {}) : added
    })
    setPickedLine(made.id)
    setInstead(false)
  }

  async function record() {
    setProblem(null)
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
    } catch {
      setProblem(t('Pixel Studio can’t hear the microphone. Allow the microphone for this site, then try again.'))
      return
    }
    const recorder = new MediaRecorder(stream)
    const parts: Blob[] = []
    recorder.ondataavailable = (event) => {
      if (event.data.size) parts.push(event.data)
    }
    recorder.onstop = () => {
      stream.getTracks().forEach((track) => track.stop())
      setRecording(null)
      if (!parts.length) return
      setBusy('add')
      addVoice(new Blob(parts, { type: recorder.mimeType || parts[0].type }), t('My voice'), t('Record his voice'))
        .catch(() => setProblem(t('The recording can’t be read. Try again.')))
        .finally(() => setBusy(null))
    }
    recorder.start()
    setRecordTime(0)
    setRecording({ recorder, started: performance.now() })
  }

  function openTyping() {
    setTyping(true)
    setProblem(null)
    if (men) return
    menVoices().then(
      (list) => {
        setMen(list)
        setMan((m) => m || list[0]?.id || '')
      },
      failed,
    )
  }

  async function speak() {
    const text = words.trim()
    if (!text || !man) return
    setProblem(null)
    setBusy('speak')
    try {
      const made = await speakWords(text, man, feeling)
      await addVoice(made.audio, text.length > 24 ? `${text.slice(0, 24)}…` : text, t('Say typed words'), made)
    } catch (error) {
      failed(error)
    } finally {
      setBusy(null)
    }
  }

  async function change() {
    if (!voice || !man) return
    setProblem(null)
    setBusy('change')
    try {
      const data = await changeVoice(voice.data, man)
      const made = await soundFromFile(data, voice.name, 'voice', voice.id, voice.start)
      const manName = men?.find((m) => m.id === man)?.name ?? ''
      onChange(t('Change his voice'), (d) =>
        withSound(d, voice.id, { data: made.data, duration: made.duration, from: 0, length: null, lips: made.lips, face: made.face, name: manName ? `${voice.name} (${manName})` : voice.name }),
      )
    } catch (error) {
      failed(error)
    } finally {
      setBusy(null)
    }
  }

  // A voice added before mouths were worked out gets them now.
  const lines = linesOf(voices, character.voice)
  const voice = lines.find((v) => v.id === pickedLine) ?? lines[0]
  // Lines said by one character are one voice to pick.
  const pickable = voices.filter((v, i) => voices.findIndex((o) => (o.piece ?? o.id) === (v.piece ?? v.id)) === i)
  const needsLips = !!voice && (!voice.lips || !voice.face)
  const changeRef = useRef(onChange)
  useEffect(() => {
    changeRef.current = onChange
  })
  useEffect(() => {
    if (!needsLips || !voice) return
    let live = true
    voiceMoves(voice.data).then(
      (moves) => live && changeRef.current(t('Match the mouth to the voice'), (d) => withSound(d, voice.id, moves)),
      (error) => console.warn('Mouth shapes failed', error),
    )
    return () => {
      live = false
    }
  }, [needsLips, voice])

  const choice = <K extends string>(label: string, kinds: readonly K[], value: K, name: (k: K) => string, pick: (k: K) => void) => (
    <label className="mt-2 flex items-center gap-2 text-[12px] text-ink-2">
      <span className="w-20 shrink-0">{label}</span>
      <select aria-label={label} value={value} onChange={(e) => pick(e.target.value as K)} className={`${inputClass} h-8 min-w-0 flex-1 px-2 text-[12px]`}>
        {kinds.map((k) => (
          <option key={k} value={k}>{name(k)}</option>
        ))}
      </select>
    </label>
  )

  const motion = motionOf(layer)
  const walkPick = (which: 'enter' | 'exit', side: Side, label: string) => {
    const on = isWalk(layer, motion[which]) && (motion[which]?.side ?? 'left') === side
    const move: Move | null = on ? null : { kind: 'slide', seconds: 2.5, side }
    return (
      <Pick
        label={label}
        help={t('His legs step along with the ground. Click again to stop.')}
        on={on}
        onPick={() => onChange(t('Change what he does'), (d) => ({ ...d, layers: d.layers.map((l) => (l.id === layer.id ? withMotion(l, { [which]: move }) : l)) }))}
      />
    )
  }

  return (
    <section aria-label={t('Character')} className="mt-3 shrink-0 rounded-card border border-line bg-surface p-4 shadow-card">
      <Tooltip title={t('Character')} description={t('A drawn man or boy whose mouth moves with a voice. Pick his look, then give him a voice from Sound and words.')}>
        <h2 className="mb-3 flex cursor-help items-center gap-1.5 text-[14px] font-semibold text-ink">
          {t('Character')}
          <CircleHelp size={14} className="shrink-0 text-ink-3" aria-hidden />
        </h2>
      </Tooltip>

      <Section title={t('His voice')} help={t('The voice he speaks with. His mouth follows it, and he moves a little while he talks.')}>
        <select
          aria-label={t('His voice')}
          value={character.voice ?? ''}
          onChange={(e) => onCharacter({ voice: e.target.value || null }, t('Change his voice'))}
          className={`${inputClass} h-8 w-full px-2 text-[12px]`}
        >
          <option value="">{t('No voice: he stays quiet')}</option>
          {pickable.map((v) => (
            <option key={v.id} value={v.piece ?? v.id}>{v.name}</option>
          ))}
        </select>
        {lines.length > 1 && (
          <ul aria-label={t('What he says')} className="mt-2 space-y-0.5">
            {lines.map((line) => {
              const on = line.id === voice?.id
              return (
                <li key={line.id} className={`flex items-center rounded-lg ${on ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-subtle hover:text-ink'}`}>
                  <button type="button" aria-pressed={on} onClick={() => setPickedLine(line.id)} className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-start text-[12px]">
                    <span dir="ltr" className="shrink-0 tabular-nums text-ink-3">{formatTime(line.start)}</span>
                    <span className="min-w-0 flex-1 truncate" dir="auto">{line.name}</span>
                  </button>
                  <Tooltip title={t('Take out this line')} description={t('He won’t say it any more. His other lines stay.')} className="flex">
                    <button type="button" aria-label={t('Take out “{name}”', { name: line.name })} onClick={() => onChange(t('Take out this line'), (d) => removeSound(d, line.id))} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg hover:text-ink">
                      <Trash2 size={13} />
                    </button>
                  </Tooltip>
                </li>
              )
            })}
          </ul>
        )}
        {voice && (
          <div role="group" aria-label={t('The next line')} className="mt-2 flex flex-wrap items-center gap-1.5">
            <Pick label={t('Say more after')} help={t('What you record or type next is said after everything said in this scene. The scene gets longer to fit.')} on={!instead} onPick={() => setInstead(false)} />
            <Pick label={t('Say it instead')} help={t('What you record or type next takes the place of the line he says now.')} on={instead} onPick={() => setInstead(true)} />
          </div>
        )}
        <div className="mt-2 flex flex-wrap gap-1.5">
          {recording ? (
            <Button variant="primary" className="h-9 px-2 text-[12px]" onClick={() => recording.recorder.stop()} tip={{ title: t('Stop recording'), description: t('Ends the recording, and he says it.') }}>
              <Square size={12} fill="currentColor" />
              <span dir="ltr" className="tabular-nums">{formatTime(recordTime)}</span>
            </Button>
          ) : (
            <Button className="h-9 px-2 text-[12px]" disabled={!!busy} onClick={() => void record()} tip={{ title: t('Record his voice'), description: t('Speak into the microphone. He says it with your voice, his mouth and face moving with it.') }}>
              <Mic size={14} />
              {t('Record his voice')}
            </Button>
          )}
          <Button className="h-9 px-2 text-[12px]" aria-expanded={typing} disabled={!!recording} onClick={() => (typing ? setTyping(false) : openTyping())} tip={{ title: t('Men’s voices'), description: t('Type words for him to say in a natural man’s voice, or change your recording into another man’s voice.') }}>
            <Keyboard size={14} />
            {t('Men’s voices')}
          </Button>
        </div>
        {typing && (
          <div className="mt-2 rounded-lg border border-line bg-subtle p-2">
            <label className="flex items-center gap-2 text-[12px] text-ink-2">
              <span className="w-20 shrink-0">{t('Man’s voice')}</span>
              <select aria-label={t('Man’s voice')} value={man} onChange={(e) => setMan(e.target.value)} disabled={!men?.length} className={`${inputClass} h-8 min-w-0 flex-1 px-2 text-[12px]`}>
                {!men && <option value="">{t('Loading…')}</option>}
                {men?.map((m) => (
                  <option key={m.id} value={m.id}>{[m.name, m.age, m.accent].filter(Boolean).join(', ')}</option>
                ))}
              </select>
            </label>
            <textarea
              aria-label={t('Words he says')}
              value={words}
              maxLength={1000}
              rows={3}
              dir="auto"
              placeholder={t('Type what he says, in any language')}
              onChange={(e) => setWords(e.target.value)}
              className={`${inputClass} mt-2 w-full resize-y px-2 py-1.5 text-[13px]`}
            />
            <label className="mt-2 flex items-center gap-2 text-[12px] text-ink-2">
              <span className="w-20 shrink-0">{t('He says it')}</span>
              <select aria-label={t('He says it')} value={feeling ?? ''} onChange={(e) => setFeeling((e.target.value || null) as Feeling | null)} className={`${inputClass} h-8 min-w-0 flex-1 px-2 text-[12px]`}>
                <option value="">{t('As the words sound')}</option>
                {FEELINGS.map((f) => (
                  <option key={f} value={f}>{feelingName(f)}</option>
                ))}
              </select>
            </label>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Button variant="primary" className="h-9 px-2 text-[12px]" disabled={!!busy || !words.trim() || !man} onClick={() => void speak()} tip={{ title: t('Say it'), description: t('He says these words in the voice picked. The words also show on the video, exactly in time.') }}>
                <Wand2 size={14} />
                {busy === 'speak' ? t('Making the voice…') : t('Say it')}
              </Button>
              {voice && (
                <Button className="h-9 px-2 text-[12px]" disabled={!!busy || !man} onClick={() => void change()} tip={{ title: t('Change to this voice'), description: t('His voice now is said again in the man’s voice picked, the same words the same way.') }}>
                  {busy === 'change' ? t('Changing the voice…') : t('Change to this voice')}
                </Button>
              )}
            </div>
          </div>
        )}
        {voices.length === 0 && !typing && <p className="mt-1.5 text-[11px] leading-snug text-ink-3">{t('Record his voice, type his words, or add a voice in Sound and words.')}</p>}
        {voice && !recording && <VoiceChangerToggle key={voice.id} sound={voice} onChange={onChange} />}
        {(needsLips || busy === 'add') && <p role="status" className="mt-1.5 text-[11px] text-ink-3">{t('Matching his mouth to the voice…')}</p>}
        {problem && <p role="alert" className="mt-2 rounded-lg bg-red-500/10 px-3 py-2 text-[12px] text-red-700 dark:text-red-300">{problem}</p>}
      </Section>

      <Section title={t('Who')} help={t('Start from a ready character, then change anything.')}>
        <div role="group" aria-label={t('Who')} className="grid grid-cols-4 gap-1">
          {CHARACTER_PRESET_LIST.map((preset) => (
            <Tooltip key={preset} title={presetName(preset)} description={t('Click to dress him like this. His voice stays.')} className="flex">
              <button
                type="button"
                aria-label={presetName(preset)}
                onClick={() => set(CHARACTER_PRESETS[preset], t('Change the character'))}
                className="flex w-full justify-center rounded-lg border border-line bg-subtle py-1 hover:border-accent"
              >
                <CharacterPreview look={CHARACTER_PRESETS[preset]} size={56} />
              </button>
            </Tooltip>
          ))}
        </div>
      </Section>

      <Section title={t('His look')} help={t('His age, what he wears on his head, his beard and his clothes.')}>
        {choice(t('Age'), AGE_KINDS, look.age, ageName, (age) => set({ age }, t('Change his age')))}
        {choice(t('On his head'), HAT_KINDS, look.hat, hatName, (hat) => set({ hat }, t('Change his hat')))}
        {choice(t('Beard'), BEARD_KINDS, look.beard, beardName, (beard) => set({ beard }, t('Change his beard')))}
        {choice(t('Clothes'), COAT_KINDS, look.coat, coatName, (coat) => set({ coat }, t('Change his clothes')))}
        {choice(t('Arms'), ARM_POSES, look.pose, poseName, (pose) => set({ pose }, t('Change his arms')))}
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Pick label={t('Peyos')} help={t('Curled side locks.')} on={look.peyos} onPick={() => set({ peyos: !look.peyos }, t('Change his peyos'))} />
          <Pick label={t('Glasses')} help={t('Round glasses.')} on={look.glasses} onPick={() => set({ glasses: !look.glasses }, t('Change his glasses'))} />
        </div>
      </Section>

      <Section title={t('What he does')} help={t('Let him walk into the scene, and move his head now and then while he stands.')}>
        <div role="group" aria-label={t('Walking')} className="flex flex-wrap gap-1.5">
          {walkPick('enter', 'left', t('Walks in from the left'))}
          {walkPick('enter', 'right', t('Walks in from the right'))}
          {walkPick('exit', 'left', t('Walks out to the left'))}
          {walkPick('exit', 'right', t('Walks out to the right'))}
        </div>
        <div role="group" aria-label={t('His head')} className="mt-2 flex flex-wrap gap-1.5">
          {HABITS.map((habit) => (
            <Pick key={habit} label={habitName(habit)} help={t('He does this every few seconds. Click again to stop.')} on={look.habit === habit} onPick={() => set({ habit: look.habit === habit ? undefined : habit }, t('Change what he does'))} />
          ))}
        </div>
      </Section>

      <Section title={t('His face')} help={t('How his face looks when he is quiet. While he speaks, his eyebrows and smile also move with the voice.')}>
        <div role="group" aria-label={t('His face')} className="flex flex-wrap gap-1.5">
          {MOODS.map((mood: Mood) => (
            <Pick key={mood} label={moodName(mood)} help={t('Click to give him this look.')} on={(look.mood ?? 'calm') === mood} onPick={() => set({ mood }, t('Change his face'))} />
          ))}
        </div>
      </Section>

      <Section title={t('His colors')} help={t('The color of his face and hands, his hair and beard, his clothes and his hat.')}>
        <div role="group" aria-label={t('Face and hands')} className="flex flex-wrap gap-1.5">
          {SKIN_TONES.map((tone) => (
            <button key={tone} type="button" aria-label={t('Face and hands')} aria-pressed={look.skin === tone} onClick={() => set({ skin: tone }, t('Change his color'))} className={`h-7 w-7 rounded-full border-2 ${look.skin === tone ? 'border-accent' : 'border-line'}`} style={{ background: tone }} />
          ))}
        </div>
        <div role="group" aria-label={t('Hair and beard')} className="mt-2 flex flex-wrap gap-1.5">
          {HAIR_COLORS.map((hair) => (
            <button key={hair} type="button" aria-label={t('Hair and beard')} aria-pressed={look.hair === hair} onClick={() => set({ hair }, t('Change his hair color'))} className={`h-7 w-7 rounded-full border-2 ${look.hair === hair ? 'border-accent' : 'border-line'}`} style={{ background: hair }} />
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-4">
          <ColorPick label={t('Clothes')} help={t('The color of his coat, suit, sweater or vest.')} value={look.coatColor} onPick={(coatColor) => set({ coatColor }, t('Change his clothes color'), 'character-coat')} />
          <ColorPick label={t('Hat')} help={t('The color of his hat or kippah.')} value={look.hatColor} onPick={(hatColor) => set({ hatColor }, t('Change his hat color'), 'character-hat')} />
        </div>
      </Section>
    </section>
  )
}
