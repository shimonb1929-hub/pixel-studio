// Listens to a voice and writes down every word with when it is said, away from the page so the
// program never freezes.
//
// It uses Whisper base (OpenAI, MIT License) through Transformers.js, which understands Hebrew,
// Yiddish and English. The model comes from our own site once, the first time it's needed, and is
// kept by the browser after that. Nothing comes from any other site (see aiFiles.ts).

import { AutomaticSpeechRecognitionPipeline, AutoProcessor, AutoTokenizer, env, WhisperForConditionalGeneration } from '@huggingface/transformers'
import graphicsMjs from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url'
import graphicsWasm from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url'
import plainMjs from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url'
import plainWasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import { AiFileError, carefulFetch, forgetKept, isSafari, pointAtOwnSite, type AiSettings } from './aiFiles.ts'
import type { SpeechRequest, SpeechResponse } from './speechTypes.ts'

// The model's files are in public/models/onnx-community/whisper-base_timestamped (see
// scripts/models/fetch-speech.mjs).
const MODEL = 'onnx-community/whisper-base_timestamped'
const MODEL_FILES = [
  'config.json',
  'generation_config.json',
  'preprocessor_config.json',
  'tokenizer.json',
  'tokenizer_config.json',
  'onnx/encoder_model.onnx',
  'onnx/decoder_model_merged_quantized.onnx',
]

let siteBase: string | null = null
const own = (url: string) => new URL(url, import.meta.url).href

function post(message: SpeechResponse) {
  self.postMessage(message)
}

function pointAtOurSite() {
  if (!siteBase) throw new Error('The page did not say where the site is.')
  pointAtOwnSite(
    env as unknown as AiSettings,
    siteBase,
    { plain: { mjs: own(plainMjs), wasm: own(plainWasm) }, graphics: { mjs: own(graphicsMjs), wasm: own(graphicsWasm) } },
    isSafari(navigator.userAgent, (navigator as Navigator & { vendor?: string }).vendor ?? ''),
  )
  const careful = carefulFetch((input, init) => fetch(input, init), forgetKept)
  // The library also looks for files we don't have; those are answered right away, unasked.
  ;(env as unknown as { fetch: typeof fetch }).fetch = ((input: string | URL, init?: RequestInit) => {
    const file = String(input).split('?')[0].split(`/${MODEL}/`)[1]
    if (file !== undefined && !MODEL_FILES.includes(file)) return Promise.resolve(new Response(null, { status: 404 }))
    return careful(input, init)
  }) as typeof fetch
  // This library only checks which files a model has when it fetches them from a model site, so our
  // own site is set as that site, with the files right under the model's name. Nothing comes from
  // anywhere else.
  const settings = env as unknown as { allowLocalModels: boolean; allowRemoteModels: boolean; localModelPath: string; remoteHost: string; remotePathTemplate: string }
  settings.allowLocalModels = false
  settings.allowRemoteModels = true
  settings.remoteHost = settings.localModelPath
  settings.remotePathTemplate = '{model}/'
}

function describeError(error: unknown): string {
  if (error instanceof AiFileError) return `${error.blocked ? 'blocked' : 'download'}|${error.message}`
  return `other|${String(error)}`
}

let loading: Promise<AutomaticSpeechRecognitionPipeline> | null = null

function load() {
  loading ??= (async () => {
    pointAtOurSite()
    const progress = new Map<string, { loaded: number; total: number }>()
    const onProgress = (info: { status: string; file?: string; loaded?: number; total?: number }) => {
      if (info.status !== 'progress' || !info.file || !info.total) return
      progress.set(info.file, { loaded: info.loaded ?? 0, total: info.total })
      let loaded = 0
      let total = 0
      for (const p of progress.values()) {
        loaded += p.loaded
        total += p.total
      }
      post({ type: 'progress', stage: 'download', share: total ? loaded / total : 0 })
    }
    // The parts are loaded one by one, as the all-in-one loader can't see which files our site has.
    // The full-size encoder hears best; the squeezed decoder is as good at a quarter of the size.
    const [tokenizer, processor, model] = await Promise.all([
      AutoTokenizer.from_pretrained(MODEL, { progress_callback: onProgress }),
      AutoProcessor.from_pretrained(MODEL, { progress_callback: onProgress }),
      WhisperForConditionalGeneration.from_pretrained(MODEL, {
        dtype: { encoder_model: 'fp32', decoder_model_merged: 'q8' },
        // The runtime's newest speed-up can't read this squeezed decoder, so only the plain ones are used.
        session_options: { graphOptimizationLevel: 'basic' },
        progress_callback: onProgress,
      }),
    ])
    return new AutomaticSpeechRecognitionPipeline({ task: 'automatic-speech-recognition', model, tokenizer, processor })
  })()
  loading.catch(() => (loading = null))
  return loading
}

// Whisper hears 30 seconds at a time; longer voices are heard in overlapping parts.
async function listen(request: Extract<SpeechRequest, { type: 'listen' }>) {
  const listener = await load()
  post({ type: 'progress', stage: 'listen', share: 0 })
  const output = (await listener(request.samples, {
    ...(request.language === 'auto' ? {} : { language: request.language }),
    task: 'transcribe',
    return_timestamps: 'word',
    chunk_length_s: 30,
    stride_length_s: 5,
  })) as { text: string; chunks?: { text: string; timestamp: [number, number | null] }[] }
  const words = (output.chunks ?? [])
    .map((c) => ({ text: c.text.trim(), start: c.timestamp[0], end: c.timestamp[1] ?? c.timestamp[0] + 0.3 }))
    .filter((w) => w.text)
  post({ type: 'words', id: request.id, words })
}

self.onmessage = (event: MessageEvent<SpeechRequest>) => {
  const request = event.data
  if (request.type === 'setup') siteBase = request.siteBase
  else if (request.type === 'listen') listen(request).catch((error: unknown) => post({ type: 'error', id: request.id, message: describeError(error) }))
}
