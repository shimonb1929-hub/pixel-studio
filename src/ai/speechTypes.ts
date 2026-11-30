// Messages between the page and the worker that listens to voices.

export type SpeechLanguage = 'auto' | 'hebrew' | 'yiddish' | 'english'

export type SpeechRequest =
  // Sent first: the page's address, so the model comes from our own site wherever it lives.
  | { type: 'setup'; siteBase: string }
  // The voice as 16,000 numbers a second, one channel.
  | { type: 'listen'; id: number; samples: Float32Array; language: SpeechLanguage }

export type SpeechResponse =
  | { type: 'progress'; stage: 'download' | 'listen'; share: number }
  | { type: 'words'; id: number; words: { text: string; start: number; end: number }[] }
  | { type: 'error'; id: number; message: string }
