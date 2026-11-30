import type { SpeechLanguage, SpeechRequest, SpeechResponse } from './speechTypes.ts'

// Words from speech: listens to a voice and finds every word with when it is said. The work
// happens in a worker; the model comes from our own site the first time and is kept after that.

let worker: Worker | null = null
let nextId = 1
const pending = new Map<number, { resolve: (words: { text: string; start: number; end: number }[]) => void; reject: (error: Error) => void }>()
let onProgress: ((stage: 'download' | 'listen', share: number) => void) | null = null

function getWorker(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('./speechWorker.ts', import.meta.url), { type: 'module' })
  worker.postMessage({ type: 'setup', siteBase: document.baseURI } satisfies SpeechRequest)
  worker.onmessage = (event: MessageEvent<SpeechResponse>) => {
    const message = event.data
    if (message.type === 'progress') {
      onProgress?.(message.stage, message.share)
      return
    }
    const waiting = pending.get(message.id)
    pending.delete(message.id)
    if (!waiting) return
    if (message.type === 'words') waiting.resolve(message.words)
    else waiting.reject(new Error(message.message))
  }
  worker.onerror = () => {
    for (const waiting of pending.values()) waiting.reject(new Error('other|The listening stopped working.'))
    pending.clear()
    worker?.terminate()
    worker = null
  }
  return worker
}

export function listenForWords(samples: Float32Array, language: SpeechLanguage, progress?: (stage: 'download' | 'listen', share: number) => void): Promise<{ text: string; start: number; end: number }[]> {
  onProgress = progress ?? null
  const id = nextId++
  const w = getWorker()
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject })
    w.postMessage({ type: 'listen', id, samples, language } satisfies SpeechRequest, [samples.buffer])
  })
}

// Whether a failure came from something blocking our own site's files (a filter like NetFree).
export function blockedBySomething(error: unknown): boolean {
  return error instanceof Error && error.message.startsWith('blocked|')
}
