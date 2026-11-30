import type { FoundLine } from '../ai/ocrLayout.ts'
import { takeWordsOff } from '../ai/wordsOff.ts'
import { createCanvas, getContext2d } from './document.ts'
import { cleanScan, type ScanLook } from './scan.ts'

// Runs a photo fix on a whole picture in the background (photoFixWorker.ts), so the program keeps
// answering while a big photo is worked on. Without workers, it runs right here.

export type PhotoFix = { kind: 'scan'; look: ScanLook } | { kind: 'words'; lines: FoundLine[] }

export interface PhotoFixRequest {
  id: number
  data: Uint8ClampedArray
  width: number
  height: number
  fix: PhotoFix
}

export interface PhotoFixResponse {
  id: number
  data: Uint8ClampedArray
}

let worker: Worker | null = null
let nextId = 1
const waiting = new Map<number, (data: Uint8ClampedArray | null) => void>()

function fixHere(data: Uint8ClampedArray, width: number, height: number, fix: PhotoFix): Uint8ClampedArray {
  if (fix.kind === 'scan') cleanScan(data, width, height, fix.look)
  else takeWordsOff(data, width, height, fix.lines)
  return data
}

function fixAway(data: Uint8ClampedArray, width: number, height: number, fix: PhotoFix): Promise<Uint8ClampedArray> {
  if (typeof Worker === 'undefined') return Promise.resolve(fixHere(data, width, height, fix))
  if (!worker) {
    worker = new Worker(new URL('./photoFixWorker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (event: MessageEvent<PhotoFixResponse>) => {
      const done = waiting.get(event.data.id)
      waiting.delete(event.data.id)
      done?.(event.data.data)
    }
    worker.onerror = () => {
      worker?.terminate()
      worker = null
      for (const done of waiting.values()) done(null)
      waiting.clear()
    }
  }
  const id = nextId++
  // The worker gets its own copy, so the picture here is still there if it fails.
  const copy = data.slice()
  return new Promise((resolve) => {
    waiting.set(id, (fixed) => resolve(fixed ?? fixHere(data, width, height, fix)))
    const request: PhotoFixRequest = { id, data: copy, width, height, fix }
    worker!.postMessage(request, { transfer: [copy.buffer] })
  })
}

// A fixed copy of `source`, as big as `source`.
export async function fixedCanvas(source: HTMLCanvasElement, fix: PhotoFix): Promise<HTMLCanvasElement> {
  const image = getContext2d(source).getImageData(0, 0, source.width, source.height)
  const data = await fixAway(image.data, source.width, source.height, fix)
  const canvas = createCanvas(source.width, source.height)
  const out = getContext2d(canvas).createImageData(source.width, source.height)
  out.data.set(data)
  getContext2d(canvas).putImageData(out, 0, 0)
  return canvas
}
