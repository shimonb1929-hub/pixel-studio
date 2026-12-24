import { Download, Pause, Play, Repeat, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { getContext2d } from '../../editor/document.ts'
import { downloadBlob } from '../../editor/io.ts'
import type { EditorDocument } from '../../editor/types.ts'
import { t } from '../../i18n/i18n.ts'
import { exportVideo, VIDEO_SIZES, VideoExportError } from '../../video/exportVideo.ts'
import { exportGif, exportMoment, exportSound, GIF_SIDES, LONG_GIF } from '../../video/exportMore.ts'
import { playSound, videoSound } from '../../video/audio.ts'
import { clipsReady, closeClips } from '../../video/clipFrames.ts'
import { drawVideoFrame, videoSize } from '../../video/frame.ts'
import { DEFAULT_FRAME_RATE, formatTime, timeline, videoLength } from '../../video/motion.ts'
import { Tooltip } from '../Tooltip.tsx'
import { Button } from '../ui.tsx'

interface VideoPlayerProps {
  doc: EditorDocument
  // Where to start, in seconds.
  from: number
  // Opens straight on the download choices.
  download?: boolean
  onClose: () => void
}

function sizeName(id: (typeof VIDEO_SIZES)[number]['id']): string {
  switch (id) {
    case 'phone': return t('Small')
    case 'hd': return t('HD')
    case 'fullhd': return t('Full HD')
    case 'big': return t('Extra sharp')
  }
}

function sizeHelp(id: (typeof VIDEO_SIZES)[number]['id']): string {
  switch (id) {
    case 'phone': return t('Small and quick to send, fine on a phone.')
    case 'hd': return t('Sharp on phones and laptops.')
    case 'fullhd': return t('Sharp on big screens. The usual choice.')
    case 'big': return t('Extra sharp for very big screens. Takes longer to make.')
  }
}

// What can be made of the video.
const WHATS = ['video', 'gif', 'sound', 'picture'] as const
type What = (typeof WHATS)[number]

function whatName(what: What): string {
  switch (what) {
    case 'video': return t('Video')
    case 'gif': return t('Moving picture')
    case 'sound': return t('Only the sound')
    case 'picture': return t('This moment')
  }
}

function whatHelp(what: What): string {
  switch (what) {
    case 'video': return t('An MP4 video with no watermark and no time limit. It is made on this computer, so it works even with no internet.')
    case 'gif': return t('A GIF that plays by itself in emails, chats and websites. It has no sound. Best for short videos.')
    case 'sound': return t('All the music and voices of the video, in one sound file.')
    case 'picture': return t('A picture of one moment of the video. Slide to the moment you want below.')
  }
}

const WHAT_PRO: Record<What, string | false> = { video: 'MP4', gif: 'GIF', sound: 'Export audio', picture: 'Export frame, Still, Thumbnail' }

function gifName(side: number): string {
  return side === GIF_SIDES[0] ? t('Small GIF') : side === GIF_SIDES[1] ? t('Medium GIF') : t('Big GIF')
}

// Watching the video big, on a dark screen, and making the video file from there.
export function VideoPlayer({ doc, from, download, onClose }: VideoPlayerProps) {
  const ref = useRef<HTMLCanvasElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const length = videoLength(doc)
  const [time, setTime] = useState(Math.min(from, length))
  const [playing, setPlaying] = useState(!download)
  const [loop, setLoop] = useState(false)
  const [showDownload, setShowDownload] = useState(!!download)
  const [pickedSize, setSizeId] = useState<(typeof VIDEO_SIZES)[number]['id']>('fullhd')
  const [what, setWhat] = useState<What>('video')
  const [pickedGif, setGifSide] = useState<number>(GIF_SIDES[1])
  const [frameRate, setFrameRate] = useState(DEFAULT_FRAME_RATE)
  const [making, setMaking] = useState<number | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const stopRef = useRef<AbortController | null>(null)
  const timeRef = useRef(time)
  useEffect(() => {
    timeRef.current = time
  }, [time])
  const size = videoSize(doc)
  // A small design isn't made bigger, so sizes that would come out the same show once.
  const gifSides = GIF_SIDES.filter((side, i) => i === 0 || videoSize(doc, side).width !== videoSize(doc, GIF_SIDES[i - 1]).width)
  const gifSide = gifSides.findLast((side) => side <= pickedGif) ?? GIF_SIDES[0]
  const sizes = VIDEO_SIZES.filter((s, i) => i === 0 || videoSize(doc, s.side).width !== videoSize(doc, VIDEO_SIZES[i - 1].side).width)
  const wanted = VIDEO_SIZES.findIndex((s) => s.id === pickedSize)
  const sizeId = sizes.findLast((s) => VIDEO_SIZES.indexOf(s) <= wanted)!.id
  const [box, setBox] = useState({ width: 640, height: 360 })

  useEffect(() => {
    const element = boxRef.current
    if (!element) return
    const observer = new ResizeObserver(() => {
      const r = element.getBoundingClientRect()
      const scale = Math.min(r.width / size.width, r.height / size.height)
      setBox({ width: Math.max(1, Math.floor(size.width * scale)), height: Math.max(1, Math.floor(size.height * scale)) })
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [size.width, size.height])

  useEffect(
    () => () => {
      closeClips('player')
      // Closed while a file is being made: it stops, and nothing is downloaded.
      stopRef.current?.abort()
    },
    [],
  )

  // Draws the current moment; while playing, moves on with the clock.
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const w = Math.round(box.width * dpr)
    const h = Math.round(box.height * dpr)
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    const ctx = getContext2d(canvas)
    ctx.imageSmoothingQuality = 'high'
    const scenes = timeline(doc)
    if (!playing) {
      drawVideoFrame(ctx, doc, timeRef.current, scenes, 'player')
      return
    }
    const first = timeRef.current >= length - 0.01 ? 0 : timeRef.current
    let start = performance.now() - first * 1000
    let frame = 0
    // The sound plays along, from wherever the picture is when it's ready.
    let mix: AudioBuffer | null = null
    let sound: ReturnType<typeof playSound> | null = null
    let stopped = false
    let going = false
    const startSound = () => {
      if (!going) return
      sound?.stop()
      sound = mix ? playSound(mix, Math.max(0, (performance.now() - start) / 1000)) : null
    }
    void videoSound(doc).then((m) => {
      if (stopped || !m) return
      mix = m
      startSound()
    }).catch(() => {})
    const tick = (now: number) => {
      let at = Math.max(0, (now - start) / 1000)
      if (at >= length) {
        if (loop) {
          start = now
          at = 0
          startSound()
        } else {
          drawVideoFrame(ctx, doc, length, scenes, 'player')
          setTime(length)
          setPlaying(false)
          return
        }
      }
      drawVideoFrame(ctx, doc, at, scenes, 'player')
      setTime(at)
      frame = requestAnimationFrame(tick)
    }
    // Video clips get their first frame ready, then everything starts together.
    void clipsReady('player', doc, first, scenes).then(() => {
      if (stopped) return
      going = true
      start = performance.now() - first * 1000
      startSound()
      frame = requestAnimationFrame(tick)
    })
    return () => {
      stopped = true
      sound?.stop()
      cancelAnimationFrame(frame)
    }
  }, [doc, playing, loop, length, box])

  useEffect(() => {
    if (playing) return
    const canvas = ref.current
    if (!canvas) return
    const draw = () => drawVideoFrame(getContext2d(canvas), doc, time, undefined, 'player')
    draw()
    // A video clip's frame for this moment can take a little to read.
    let off = false
    void clipsReady('player', doc, time).then(() => {
      if (!off) draw()
    })
    return () => {
      off = true
    }
  }, [time, playing, doc])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        if (making !== null) stopRef.current?.abort()
        else onClose()
      } else if (event.key === ' ' && !(event.target as HTMLElement).closest('input,button')) {
        event.preventDefault()
        setPlaying((p) => !p)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [making, onClose])

  async function make() {
    setProblem(null)
    setPlaying(false)
    const stop = new AbortController()
    stopRef.current = stop
    setMaking(0)
    try {
      const side = VIDEO_SIZES.find((s) => s.id === sizeId)!.side
      const name = doc.name || t('Video')
      const onProgress = (done: number) => setMaking(done)
      const made =
        what === 'gif' ? { blob: await exportGif(doc, { maxSide: gifSide, loop: true, signal: stop.signal, onProgress }), extension: 'gif' }
        : what === 'picture' ? { blob: await exportMoment(doc, timeRef.current, side), extension: 'png' }
        : what === 'sound' ? await exportSound(doc)
        : await exportVideo(doc, { maxSide: side, frameRate, signal: stop.signal, onProgress })
      if (stop.signal.aborted) return
      downloadBlob(made.blob, `${name}.${made.extension}`)
      if (what !== 'picture') setShowDownload(false)
    } catch (error) {
      if ((error as Error).name !== 'AbortError') setProblem(error instanceof VideoExportError ? error.message : what === 'video' ? t('The video couldn’t be made. Please try again.') : t('It couldn’t be made. Please try again.'))
    } finally {
      setMaking(null)
      stopRef.current = null
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={t('Play the video')} className="fixed inset-0 z-50 flex flex-col bg-[#0d0f14] text-white">
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 px-4">
        <span className="truncate text-[14px] font-medium">{doc.name}</span>
        <div className="flex items-center gap-2">
          <Button variant="primary" className="h-9 px-4" onClick={() => setShowDownload((s) => !s)} tip={{ title: t('Download video'), description: t('Make an MP4 video file you can share on any phone or site. It is made right here in your browser.') }}>
            <Download size={16} />
            {t('Download video')}
          </Button>
          <button type="button" aria-label={t('Close')} onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-lg text-white/80 hover:bg-white/10 hover:text-white">
            <X size={18} />
          </button>
        </div>
      </div>

      <div ref={boxRef} className="relative mx-4 flex min-h-0 flex-1 items-center justify-center">
        <canvas ref={ref} onClick={() => setPlaying((p) => !p)} className="block cursor-pointer rounded-md shadow-2xl" style={{ width: box.width, height: box.height }} aria-label={t('The video')} />
        {showDownload && (
          <div className="absolute end-0 top-0 max-h-full w-80 max-w-full overflow-y-auto rounded-card border border-white/10 bg-[#1b1e26] p-4 text-[13px] shadow-2xl">
            <h2 className="mb-2 text-[14px] font-semibold">{t('Download video')}</h2>
            <div role="radiogroup" aria-label={t('What to download')} className="mb-2 grid grid-cols-2 gap-1 rounded-lg bg-white/5 p-1">
              {WHATS.map((w) => (
                <Tooltip key={w} title={whatName(w)} description={whatHelp(w)} pro={WHAT_PRO[w]} className="flex">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={what === w}
                    disabled={making !== null}
                    onClick={() => {
                      setWhat(w)
                      setProblem(null)
                      if (w === 'picture') setPlaying(false)
                    }}
                    className={`w-full rounded-md px-2 py-1.5 text-center font-medium ${what === w ? 'bg-white text-[#0d0f14]' : 'text-white/80 hover:bg-white/10'}`}
                  >
                    {whatName(w)}
                  </button>
                </Tooltip>
              ))}
            </div>
            <p className="mb-3 text-white/60">{whatHelp(what)}</p>
            {what === 'gif' && (
              <div role="radiogroup" aria-label={t('How big')} className="grid grid-cols-3 gap-1.5">
                {gifSides.map((side) => (
                  <button key={side} type="button" role="radio" aria-checked={gifSide === side} onClick={() => setGifSide(side)} className={`rounded-lg px-2 py-1.5 text-start ${gifSide === side ? 'bg-accent text-white' : 'bg-white/5 text-white/80 hover:bg-white/10'}`}>
                    <span className="block font-medium">{gifName(side)}</span>
                    <span dir="ltr" className="block text-[11px] opacity-70">{videoSize(doc, side).width} × {videoSize(doc, side).height}</span>
                  </button>
                ))}
              </div>
            )}
            {what === 'gif' && length > LONG_GIF && <p className="mt-2 text-white/60">{t('This video is long, so its GIF will be a very big file. A video file is smaller and has sound.')}</p>}
            {(what === 'video' || what === 'picture') && <div role="radiogroup" aria-label={t('How sharp')} className="grid grid-cols-2 gap-1.5">
              {sizes.map((s) => (
                <Tooltip key={s.id} title={sizeName(s.id)} description={sizeHelp(s.id)} className="flex">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={sizeId === s.id}
                    onClick={() => setSizeId(s.id)}
                    className={`w-full rounded-lg px-2 py-1.5 text-start ${sizeId === s.id ? 'bg-accent text-white' : 'bg-white/5 text-white/80 hover:bg-white/10'}`}
                  >
                    <span className="block font-medium">{sizeName(s.id)}</span>
                    <span dir="ltr" className="block text-[11px] opacity-70">{videoSize(doc, s.side).width} × {videoSize(doc, s.side).height}</span>
                  </button>
                </Tooltip>
              ))}
            </div>}
            {what === 'video' && <div role="radiogroup" aria-label={t('How smooth')} className="mt-3 flex items-center gap-1.5">
              <Tooltip title={t('How smooth')} description={t('Pictures each second. More is smoother and takes longer to make.')} pro="Frame rate">
                <span className="me-1 text-white/60">{t('How smooth')}</span>
              </Tooltip>
              {[24, 30, 60].map((rate) => (
                <button key={rate} type="button" role="radio" aria-checked={frameRate === rate} onClick={() => setFrameRate(rate)} className={`rounded-md px-2.5 py-1 ${frameRate === rate ? 'bg-accent text-white' : 'bg-white/5 text-white/80 hover:bg-white/10'}`}>
                  {rate}
                </button>
              ))}
            </div>}
            {problem && <p role="alert" className="mt-3 rounded-lg bg-red-500/15 px-3 py-2 text-red-200">{problem}</p>}
            {making === null ? (
              <Button variant="primary" className="mt-4 h-10 w-full" onClick={make}>
                <Download size={16} />
                {what === 'video' ? t('Make the video') : t('Make and download it')}
              </Button>
            ) : (
              <div className="mt-4">
                <div className="h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-label={what === 'video' ? t('Making the video') : t('Making it…')} aria-valuenow={Math.round(making * 100)} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full bg-accent transition-[width]" style={{ width: `${making * 100}%` }} />
                </div>
                <div className="mt-2 flex items-center justify-between text-white/70">
                  <span>{what === 'video' ? t('Making the video… {percent}%', { percent: Math.round(making * 100) }) : t('Making it…')}</span>
                  <button type="button" onClick={() => stopRef.current?.abort()} className="rounded-md px-2 py-1 hover:bg-white/10">{t('Stop')}</button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex h-16 shrink-0 items-center gap-3 px-4">
        <button type="button" aria-label={playing ? t('Pause') : t('Play')} onClick={() => setPlaying((p) => !p)} className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#0d0f14] hover:bg-white/90">
          {playing ? <Pause size={18} /> : <Play size={18} />}
        </button>
        <span dir="ltr" className="w-24 shrink-0 text-[12px] tabular-nums text-white/80">{formatTime(time)} / {formatTime(length)}</span>
        <input
          type="range"
          dir="ltr"
          aria-label={t('Where in the video')}
          min={0}
          max={Math.max(0.01, length)}
          step={0.01}
          value={time}
          onChange={(e) => {
            setPlaying(false)
            setTime(Number(e.target.value))
          }}
          className="min-w-0 flex-1 accent-white"
        />
        <button type="button" aria-label={t('Play again and again')} aria-pressed={loop} onClick={() => setLoop((l) => !l)} className={`flex h-9 w-9 items-center justify-center rounded-lg ${loop ? 'bg-white/20 text-white' : 'text-white/60 hover:bg-white/10'}`}>
          <Repeat size={16} />
        </button>
      </div>
    </div>
  )
}
