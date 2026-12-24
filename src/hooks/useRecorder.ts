import { useEffect, useRef, useState } from 'react'

export interface Recorder {
  // Whether it is recording now, and for how many seconds.
  on: boolean
  seconds: number
  // Asks for the microphone and starts. False when the microphone can't be used.
  start: () => Promise<boolean>
  stop: () => void
}

// Recording from the microphone. `onDone` gets the recording, also when the panel it was started from
// closes in the middle: nothing that was said is lost, and the microphone is always let go of.
export function useRecorder(onDone: (data: Blob) => void): Recorder {
  const [started, setStarted] = useState<number | null>(null)
  const [seconds, setSeconds] = useState(0)
  const recorderRef = useRef<MediaRecorder | null>(null)
  // From the click until the recording is over, so a second click never starts another one.
  const busyRef = useRef(false)
  const hereRef = useRef(true)

  useEffect(() => {
    if (started === null) return
    const timer = window.setInterval(() => setSeconds((performance.now() - started) / 1000), 200)
    return () => window.clearInterval(timer)
  }, [started])

  const stop = () => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
  }

  useEffect(() => {
    hereRef.current = true
    return () => {
      hereRef.current = false
      if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
    }
  }, [])

  async function start(): Promise<boolean> {
    if (busyRef.current) return true
    busyRef.current = true
    let stream: MediaStream | null = null
    const over = () => {
      stream?.getTracks().forEach((track) => track.stop())
      recorderRef.current = null
      busyRef.current = false
      setStarted(null)
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      // The panel closed while the browser was still asking about the microphone.
      if (!hereRef.current) {
        over()
        return true
      }
      const recorder = new MediaRecorder(stream)
      const parts: Blob[] = []
      recorder.ondataavailable = (event) => {
        if (event.data.size) parts.push(event.data)
      }
      recorder.onstop = () => {
        over()
        if (parts.length) onDone(new Blob(parts, { type: recorder.mimeType || parts[0].type }))
      }
      recorder.start()
      recorderRef.current = recorder
      setSeconds(0)
      setStarted(performance.now())
      return true
    } catch {
      over()
      return false
    }
  }

  return { on: started !== null, seconds, start, stop }
}
