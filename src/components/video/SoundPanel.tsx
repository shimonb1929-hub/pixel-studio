import { Captions, CircleHelp, FileDown, Mic, Music, Square, Trash2, Upload, Wand2 } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createId } from '../../editor/document.ts'
import { downloadBlob } from '../../editor/io.ts'
import type { EditorDocument } from '../../editor/types.ts'
import { language, t } from '../../i18n/i18n.ts'
import { blockedBySomething, listenForWords } from '../../ai/speech.ts'
import type { SpeechLanguage } from '../../ai/speechTypes.ts'
import { playedLength, soundEnd, soundFromFile, voiceSamples } from '../../video/audio.ts'
import { CAPTION_LOOKS, DEFAULT_CAPTIONS, srtOf } from '../../video/captions.ts'
import { captionLinesOf } from '../../video/frame.ts'
import { clamp, formatTime, MAX_SCENE_SECONDS, timeline, withScene } from '../../video/motion.ts'
import { addSound, MAX_SOUND_FILE, removeSound, withCaptions, withSound, withWord } from '../../video/sounds.ts'
import type { CaptionLook, CaptionPlace, Sound } from '../../video/types.ts'
import { seconds } from '../../video/words.ts'
import { Tooltip } from '../Tooltip.tsx'
import { Button, inputClass, Slider } from '../ui.tsx'

type Change = (label: string, fn: (doc: EditorDocument) => EditorDocument, mergeKey?: string) => void

interface SoundPanelProps {
  doc: EditorDocument
  // The whole video's length, and where the scene being worked on starts.
  length: number
  at: number
  onChange: Change
}

function lookName(look: CaptionLook): string {
  switch (look) {
    case 'box': return t('In a box')
    case 'clean': return t('Plain')
    case 'lights': return t('Light up each word')
    case 'karaoke': return t('Color as said')
    case 'pop': return t('One word at a time')
  }
}

function lookHelp(look: CaptionLook): string {
  switch (look) {
    case 'box': return t('White words on a dark box. Easy to read on anything.')
    case 'clean': return t('Words with a soft dark edge, nothing behind them.')
    case 'lights': return t('The word being said lights up in the second color.')
    case 'karaoke': return t('Words turn the second color as they are said, like a sing-along.')
    case 'pop': return t('Only the word being said shows, big, popping in.')
  }
}

function placeName(place: CaptionPlace): string {
  switch (place) {
    case 'bottom': return t('Bottom')
    case 'middle': return t('Middle')
    case 'top': return t('Top')
  }
}

const LANGUAGE_CHOICES: SpeechLanguage[] = ['auto', 'hebrew', 'yiddish', 'english']

function languageName(l: SpeechLanguage): string {
  switch (l) {
    case 'auto': return t('Find it by itself')
    case 'hebrew': return t('Hebrew')
    case 'yiddish': return t('Yiddish')
    case 'english': return t('English')
  }
}

function startingSpeech(): SpeechLanguage {
  const l = language()
  return l === 'he' ? 'hebrew' : l === 'yi' ? 'yiddish' : l === 'en' ? 'english' : 'auto'
}

export function Section({ title, help, children }: { title: string; help: string; children: ReactNode }) {
  return (
    <div className="mt-4 first:mt-0">
      <Tooltip title={title} description={help}>
        <h3 className="mb-2 flex cursor-help items-center gap-1.5 text-[12px] font-semibold text-ink">
          {title}
          <CircleHelp size={12} className="text-ink-3" aria-hidden />
        </h3>
      </Tooltip>
      {children}
    </div>
  )
}

export function Pick({ label, help, on, onPick }: { label: string; help: string; on: boolean; onPick: () => void }) {
  return (
    <Tooltip title={label} description={help}>
      <button
        type="button"
        aria-pressed={on}
        onClick={onPick}
        className={`rounded-lg border px-2.5 py-1.5 text-[12px] font-medium transition-colors ${on ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-surface text-ink-2 hover:bg-subtle hover:text-ink'}`}
      >
        {label}
      </button>
    </Tooltip>
  )
}

export function ColorPick({ label, help, value, onPick }: { label: string; help: string; value: string; onPick: (color: string) => void }) {
  return (
    <Tooltip title={label} description={help} className="flex items-center gap-2">
      <span className="relative block h-7 w-7 overflow-hidden rounded-md border border-line" style={{ background: value }}>
        <input type="color" aria-label={label} value={value.slice(0, 7)} onChange={(e) => onPick(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
      </span>
      <span className="text-[12px] text-ink-2">{label}</span>
    </Tooltip>
  )
}

// How listening is going: getting the listener ready (the first time) or listening.
type Listening = { id: string; stage: 'download' | 'listen'; share: number }

// Music and voices for the video, recording a voice, words from speech and how they show.
export function SoundPanel({ doc, length, at, onChange }: SoundPanelProps) {
  const sounds = doc.video?.sounds ?? []
  const captions = doc.video?.captions ?? null
  const [openId, setOpenId] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [listening, setListening] = useState<Listening | null>(null)
  const [speech, setSpeech] = useState<SpeechLanguage>(startingSpeech)
  const [recording, setRecording] = useState<{ recorder: MediaRecorder; started: number } | null>(null)
  const [recordTime, setRecordTime] = useState(0)
  const fileRef = useRef<HTMLInputElement>(null)
  const kindRef = useRef<Sound['kind']>('music')
  const open = sounds.find((s) => s.id === openId) ?? null
  const lines = captionLinesOf(doc)
  const hasWords = sounds.some((s) => s.kind === 'voice' && s.words?.length)
  // Voices that go on after the video ends are cut off; the last scene can be made longer for them.
  const voiceEnd = Math.max(0, ...sounds.filter((s) => s.kind === 'voice').map(soundEnd))
  const cutOff = voiceEnd > length + 0.05

  function fitVoices() {
    onChange(t('Fit the video to the voice'), (d) => {
      const last = timeline(d).at(-1)
      if (!last) return d
      const extra = Math.max(0, ...(d.video?.sounds ?? []).filter((s) => s.kind === 'voice').map(soundEnd)) - last.end
      return extra > 0 ? withScene(d, last.page.id, { seconds: Math.min(MAX_SCENE_SECONDS, Math.ceil((last.scene.seconds + extra + 0.5) * 10) / 10) }) : d
    })
  }

  useEffect(() => {
    if (!recording) return
    const timer = window.setInterval(() => setRecordTime((performance.now() - recording.started) / 1000), 200)
    return () => window.clearInterval(timer)
  }, [recording])

  // A recording still going when the panel closes is stopped (its sound is kept).
  const recordingRef = useRef(recording)
  useEffect(() => {
    recordingRef.current = recording
  }, [recording])
  useEffect(() => () => recordingRef.current?.recorder.stop(), [])

  async function add(data: Blob, name: string, kind: Sound['kind']) {
    setProblem(null)
    if (data.size > MAX_SOUND_FILE) {
      setProblem(t('This sound file is too big. Try one under 500 MB.'))
      return
    }
    try {
      const sound = await soundFromFile(data, name, kind, createId('sound'), kind === 'voice' ? at : 0)
      onChange(kind === 'music' ? t('Add music') : t('Add a voice'), (d) => addSound(d, sound))
      setOpenId(sound.id)
    } catch {
      setProblem(t('This sound file can’t be read. Try an MP3, WAV or M4A file.'))
    }
  }

  function pickFile(kind: Sound['kind']) {
    kindRef.current = kind
    fileRef.current?.click()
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
      if (parts.length) void add(new Blob(parts, { type: recorder.mimeType || parts[0].type }), t('My voice'), 'voice')
    }
    recorder.start()
    setRecordTime(0)
    setRecording({ recorder, started: performance.now() })
  }

  async function findWords(sound: Sound) {
    setProblem(null)
    setListening({ id: sound.id, stage: 'listen', share: 0 })
    try {
      const all = await voiceSamples(sound.data)
      // Only the part that plays is listened to.
      const rate = 16000
      const samples = all.slice(Math.floor(sound.from * rate), Math.ceil((sound.from + playedLength(sound)) * rate))
      const heard = await listenForWords(samples, speech, (stage, share) => setListening({ id: sound.id, stage, share }))
      const words = heard.map((w) => ({ text: w.text.trim(), start: w.start + sound.from, end: w.end + sound.from })).filter((w) => w.text)
      onChange(t('Words from speech'), (d) => withCaptions(withSound(d, sound.id, { words }), d.video?.captions ?? {}))
      if (!words.length) setProblem(t('No words were heard in this voice.'))
    } catch (error) {
      console.warn('Words from speech failed', error)
      setProblem(
        blockedBySomething(error)
          ? t('Something on this computer (like an internet filter) stopped the listener from coming from Pixel Studio’s site. Ask for Pixel Studio’s site to be allowed, then try again.')
          : t('The words couldn’t be found. Please try again.'),
      )
    } finally {
      setListening(null)
    }
  }

  const soundRow = (sound: Sound) => {
    const Icon = sound.kind === 'music' ? Music : Mic
    const on = sound.id === openId
    return (
      <li key={sound.id}>
        <button
          type="button"
          aria-expanded={on}
          onClick={() => setOpenId(on ? null : sound.id)}
          className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-start text-[12px] ${on ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-subtle hover:text-ink'}`}
        >
          <Icon size={14} className="shrink-0" aria-hidden />
          <span className="min-w-0 flex-1 truncate">{sound.name}</span>
          <span dir="ltr" className="shrink-0 tabular-nums text-ink-3">{formatTime(playedLength(sound))}</span>
        </button>
      </li>
    )
  }

  const soundSettings = (sound: Sound) => {
    const label = sound.kind === 'music' ? t('Music') : t('Voice')
    const key = (what: string) => `sound-${sound.id}-${what}`
    const set = (change: Partial<Sound>, what: string) => onChange(label, (d) => withSound(d, sound.id, change), key(what))
    const busy = listening?.id === sound.id
    return (
      <div className="mt-2 rounded-lg border border-line p-3">
        <Slider label={t('How loud')} help={t('How loud it plays. The middle is as it was made.')} pro="Volume" value={sound.volume / 2} display={`${Math.round(sound.volume * 100)}%`} onChange={(p) => set({ volume: Math.round(p * 200) / 100 }, 'volume')} />
        <Slider
          className="mt-3"
          label={t('Starts at')}
          help={t('When in the video it starts playing. You can also drag it on the timeline.')}
          pro={false}
          value={length ? sound.start / length : 0}
          display={formatTime(sound.start)}
          onChange={(p) => set({ start: Math.round(p * length * 10) / 10 }, 'start')}
        />
        <Slider
          className="mt-3"
          label={t('Skip the start')}
          help={t('Seconds of the file left out at its start, so it begins at the part you want.')}
          pro="Trim"
          value={sound.duration ? sound.from / sound.duration : 0}
          display={seconds(sound.from)}
          onChange={(p) => set({ from: Math.min(Math.round(p * sound.duration * 10) / 10, Math.max(0, sound.duration - 0.5)), words: undefined }, 'from')}
        />
        <Slider className="mt-3" label={t('Comes up softly')} help={t('Seconds it takes to come up from silent at its start.')} pro="Fade in" value={sound.fadeIn / 5} display={seconds(sound.fadeIn)} onChange={(p) => set({ fadeIn: Math.round(p * 50) / 10 }, 'fade-in')} />
        <Slider className="mt-3" label={t('Goes down softly')} help={t('Seconds it takes to go down to silent at its end.')} pro="Fade out" value={sound.fadeOut / 5} display={seconds(sound.fadeOut)} onChange={(p) => set({ fadeOut: Math.round(p * 50) / 10 }, 'fade-out')} />
        {sound.kind === 'music' && (
          <Tooltip title={t('Quieter while a voice speaks')} description={t('The music goes down by itself while a voice speaks, so the words are easy to hear.')} pro="Ducking" className="mt-3 flex">
            <label className="flex cursor-pointer items-center gap-2 text-[12px] text-ink-2">
              <input type="checkbox" checked={!!sound.quieter} onChange={(e) => set({ quieter: e.target.checked }, 'quieter')} className="h-4 w-4 accent-[var(--color-accent)]" />
              {t('Quieter while a voice speaks')}
            </label>
          </Tooltip>
        )}
        {sound.kind === 'voice' && (
          <div className="mt-3">
            <div className="flex items-center gap-2">
              <select aria-label={t('Language spoken')} value={speech} onChange={(e) => setSpeech(e.target.value as SpeechLanguage)} disabled={!!listening} className={`${inputClass} h-8 min-w-0 flex-1 px-2 text-[12px]`}>
                {LANGUAGE_CHOICES.map((l) => (
                  <option key={l} value={l}>{languageName(l)}</option>
                ))}
              </select>
              <Button
                variant="primary"
                className="h-8 shrink-0 px-3 text-[12px]"
                disabled={!!listening}
                onClick={() => void findWords(sound)}
                tip={{ title: t('Words from speech'), description: t('Listens to the voice and writes every word, timed to when it is said, to show on the video. It all happens on this computer.') }}
              >
                <Wand2 size={14} />
                {sound.words?.length ? t('Listen again') : t('Find the words')}
              </Button>
            </div>
            {busy && listening && (
              <div className="mt-2">
                <div className="h-1.5 overflow-hidden rounded-full bg-subtle" role="progressbar" aria-label={t('Finding the words')} aria-valuenow={Math.round(listening.share * 100)} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full bg-accent transition-[width]" style={{ width: `${listening.share * 100}%` }} />
                </div>
                <p className="mt-1 text-[11px] text-ink-3">
                  {listening.stage === 'download' ? t('Getting the listener ready (only the first time)… {percent}%', { percent: Math.round(listening.share * 100) }) : t('Listening… {percent}%', { percent: Math.round(listening.share * 100) })}
                </p>
              </div>
            )}
            {!!sound.words?.length && (
              <div className="mt-3">
                <p className="mb-1.5 text-[11px] text-ink-3">{t('Click a word to fix it. Empty it to take it out.')}</p>
                <div dir="auto" className="flex max-h-48 flex-wrap gap-1 overflow-y-auto">
                  {sound.words.map((word, i) => (
                    <input
                      key={`${i}-${word.text}`}
                      dir="auto"
                      aria-label={t('Word {number}', { number: i + 1 })}
                      defaultValue={word.text}
                      size={Math.max(2, word.text.length)}
                      onBlur={(e) => {
                        if (e.target.value.trim() !== word.text) onChange(t('Fix a word'), (d) => withWord(d, sound.id, i, e.target.value))
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') e.currentTarget.blur()
                      }}
                      className="rounded-md border border-transparent bg-subtle px-1 py-0.5 text-[12px] text-ink outline-none focus:border-accent focus:bg-surface"
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
        <Button variant="ghost" className="mt-3 h-8 px-2 text-[12px]" onClick={() => {
          setOpenId(null)
          onChange(t('Take out the sound'), (d) => removeSound(d, sound.id))
        }}>
          <Trash2 size={14} />
          {t('Take it out')}
        </Button>
      </div>
    )
  }

  const settings = captions ?? DEFAULT_CAPTIONS
  const setCaptions = (change: Parameters<typeof withCaptions>[1], mergeKey?: string) => onChange(t('Words on the video'), (d) => withCaptions(d, change), mergeKey)

  return (
    <section aria-label={t('Sound and words')} className="mt-3 shrink-0 rounded-card border border-line bg-surface p-4 shadow-card">
      <Tooltip title={t('Sound and words')} description={t('Music and voices for the whole video, and the words heard in voices shown on the video.')}>
        <h2 className="mb-3 flex cursor-help items-center gap-1.5 text-[14px] font-semibold text-ink">
          {t('Sound and words')}
          <CircleHelp size={14} className="shrink-0 text-ink-3" aria-hidden />
        </h2>
      </Tooltip>

      <input
        ref={fileRef}
        type="file"
        accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm,.aac,.flac"
        aria-label={t('Pick a sound file')}
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void add(file, file.name.replace(/\.[^.]+$/, '') || t('Sound'), kindRef.current)
        }}
      />
      <div className="grid grid-cols-3 gap-1.5">
        <Button className="h-9 px-2 text-[12px]" onClick={() => pickFile('music')} tip={{ title: t('Add music'), description: t('Pick a music file from this computer to play under the video.') }}>
          <Music size={14} />
          {t('Music')}
        </Button>
        <Button className="h-9 px-2 text-[12px]" onClick={() => pickFile('voice')} tip={{ title: t('Add a voice'), description: t('Pick a file of someone speaking. Its words can show on the video.') }}>
          <Upload size={14} />
          {t('Voice')}
        </Button>
        {recording ? (
          <Button variant="primary" className="h-9 px-2 text-[12px]" onClick={() => recording.recorder.stop()} tip={{ title: t('Stop recording'), description: t('Ends the recording and adds it to the video.') }}>
            <Square size={12} fill="currentColor" />
            <span dir="ltr" className="tabular-nums">{formatTime(recordTime)}</span>
          </Button>
        ) : (
          <Button className="h-9 px-2 text-[12px]" onClick={() => void record()} tip={{ title: t('Record a voice'), description: t('Speak into the microphone. The voice starts where this scene starts.') }}>
            <Mic size={14} />
            {t('Record')}
          </Button>
        )}
      </div>
      {problem && <p role="alert" className="mt-3 rounded-lg bg-red-500/10 px-3 py-2 text-[12px] text-red-700 dark:text-red-300">{problem}</p>}

      {sounds.length > 0 ? (
        <ul aria-label={t('Sounds')} className="mt-3 flex flex-col gap-0.5">
          {sounds.map(soundRow)}
        </ul>
      ) : (
        <p className="mt-3 text-[12px] leading-relaxed text-ink-3">{t('Add music, or a voice telling the story. Words heard in a voice can show on the video by themselves.')}</p>
      )}
      {open && soundSettings(open)}
      {cutOff && (
        <div className="mt-3 rounded-lg bg-subtle px-3 py-2 text-[12px] text-ink-2">
          <p>{t('A voice goes on after the video ends, so its end is cut off.')}</p>
          <Button className="mt-2 h-8 px-3 text-[12px]" onClick={fitVoices} tip={{ title: t('Fit the video to the voice'), description: t('Makes the last scene longer, so the video lasts until the voice ends.') }}>
            {t('Fit the video to the voice')}
          </Button>
        </div>
      )}

      {hasWords && (
        <Section title={t('Words on the video')} help={t('The words heard in voices, showing in time with the voice.')}>
          <Tooltip title={t('Show the words')} description={t('Shows the words heard in voices on the video.')} pro="Captions" className="flex">
            <label className="flex cursor-pointer items-center gap-2 text-[12px] text-ink-2">
              <input type="checkbox" checked={!!captions} onChange={(e) => setCaptions(e.target.checked ? {} : null)} className="h-4 w-4 accent-[var(--color-accent)]" />
              <Captions size={14} aria-hidden />
              {t('Show the words')}
            </label>
          </Tooltip>
          {captions && (
            <>
              <div role="group" aria-label={t('How the words look')} className="mt-3 flex flex-wrap gap-1.5">
                {CAPTION_LOOKS.map((look) => (
                  <Pick key={look} label={lookName(look)} help={lookHelp(look)} on={settings.look === look} onPick={() => setCaptions({ look })} />
                ))}
              </div>
              <div role="group" aria-label={t('Where the words show')} className="mt-3 flex gap-1.5">
                {(['top', 'middle', 'bottom'] as CaptionPlace[]).map((place) => (
                  <Pick key={place} label={placeName(place)} help={t('Shows the words at this part of the video.')} on={settings.place === place} onPick={() => setCaptions({ place })} />
                ))}
              </div>
              <Slider
                className="mt-3"
                label={t('Word size')}
                help={t('How big the words are on the video.')}
                pro={false}
                value={clamp((settings.size - 0.03) / 0.09, 0, 1)}
                display={`${Math.round(settings.size * 1000) / 10}%`}
                onChange={(p) => setCaptions({ size: Math.round((0.03 + p * 0.09) * 1000) / 1000 }, 'caption-size')}
              />
              <div className="mt-3 flex flex-wrap gap-4">
                <ColorPick label={t('Words')} help={t('The color of the words.')} value={settings.color} onPick={(color) => setCaptions({ color }, 'caption-color')} />
                {(settings.look === 'lights' || settings.look === 'karaoke') && (
                  <ColorPick label={t('Word being said')} help={t('The color of the word while it is said.')} value={settings.highlight} onPick={(highlight) => setCaptions({ highlight }, 'caption-highlight')} />
                )}
              </div>
            </>
          )}
          <Button
            variant="ghost"
            className="mt-3 h-8 px-2 text-[12px]"
            disabled={!lines.length}
            onClick={() => downloadBlob(new Blob([srtOf(lines)], { type: 'application/x-subrip' }), `${doc.name || t('Video')}.srt`)}
            tip={{ title: t('Download the words'), description: t('A words file (.srt) that video sites and players can show under the video.'), pro: 'Subtitles file' }}
          >
            <FileDown size={14} />
            {t('Download the words')}
          </Button>
        </Section>
      )}
    </section>
  )
}
