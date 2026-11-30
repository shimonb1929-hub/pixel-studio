import { CircleHelp } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { EditorDocument, PixelLayer } from '../../editor/types.ts'
import { t } from '../../i18n/i18n.ts'
import { voiceLips } from '../../video/audio.ts'
import { AGE_KINDS, ARM_POSES, BEARD_KINDS, CHARACTER_HEIGHT, CHARACTER_PRESET_LIST, CHARACTER_PRESETS, CHARACTER_WIDTH, COAT_KINDS, drawCharacter, HAIR_COLORS, HAT_KINDS, SKIN_TONES, type CharacterLook } from '../../video/character.ts'
import { ageName, beardName, coatName, hatName, poseName, presetName } from '../../video/characters.ts'
import { withSound } from '../../video/sounds.ts'
import { Tooltip } from '../Tooltip.tsx'
import { inputClass } from '../ui.tsx'
import { ColorPick, Pick, Section } from './SoundPanel.tsx'

type Change = (label: string, fn: (doc: EditorDocument) => EditorDocument, mergeKey?: string) => void

interface CharacterPanelProps {
  doc: EditorDocument
  layer: PixelLayer
  onCharacter: (change: { look?: Partial<CharacterLook>; voice?: string | null }, label: string, mergeKey?: string) => void
  onChange: Change
}

// A small drawing of a character, for picking one.
export function CharacterPreview({ look, size = 64 }: { look: CharacterLook; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const scale = window.devicePixelRatio || 1
    canvas.width = Math.round(size * 0.4 * scale)
    canvas.height = Math.round(size * scale)
    ctx.setTransform(canvas.width / CHARACTER_WIDTH, 0, 0, canvas.height / CHARACTER_HEIGHT, 0, 0)
    drawCharacter(ctx, look)
  }, [look, size])
  return <canvas ref={ref} aria-hidden style={{ width: size * 0.4, height: size }} />
}

// The settings of a talking character: who he is, how he looks, and the voice he speaks with.
export function CharacterPanel({ doc, layer, onCharacter, onChange }: CharacterPanelProps) {
  const character = layer.character!
  const look = character.look
  const voices = (doc.video?.sounds ?? []).filter((s) => s.kind === 'voice')
  const set = (change: Partial<CharacterLook>, label: string, mergeKey?: string) => onCharacter({ look: change }, label, mergeKey)

  // A voice added before mouths were worked out gets them now.
  const voice = voices.find((v) => v.id === character.voice)
  const needsLips = !!voice && !voice.lips
  const changeRef = useRef(onChange)
  useEffect(() => {
    changeRef.current = onChange
  })
  useEffect(() => {
    if (!needsLips || !voice) return
    let live = true
    voiceLips(voice.data).then(
      (lips) => live && changeRef.current(t('Match the mouth to the voice'), (d) => withSound(d, voice.id, { lips })),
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
          {voices.map((v) => (
            <option key={v.id} value={v.id}>{v.name}</option>
          ))}
        </select>
        {voices.length === 0 && <p className="mt-1.5 text-[11px] leading-snug text-ink-3">{t('Add or record a voice in Sound and words, then pick it here.')}</p>}
        {needsLips && <p role="status" className="mt-1.5 text-[11px] text-ink-3">{t('Matching his mouth to the voice…')}</p>}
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
