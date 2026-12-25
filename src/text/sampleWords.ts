import type { Layer, TextLayer } from '../editor/types.ts'

// Sample words show how a text will look before the real words are there: one sentence said again
// and again. A text remembers its sentence (`refill.sample`), and it only counts while its words are
// still just that, so a text someone typed in is never taken for a sample.

const SENTENCES_TOGETHER = 4

export function sampleText(sentence: string, times: number): string {
  let text = ''
  for (let i = 0; i < times; i++) text += (i === 0 ? '' : i % SENTENCES_TOGETHER === 0 ? '\n' : ' ') + sentence
  return text
}

export function isSample(text: string, sentence: string | undefined): boolean {
  if (!sentence || !text) return false
  const words = text.replace(/\s+/g, ' ').trim()
  const said = `${sentence} `
  for (let i = 0; i < words.length; i += said.length) if (!said.startsWith(words.slice(i, i + said.length))) return false
  return words.length > 0
}

// Whether a text still shows only its sample words (the whole of it, when it runs through boxes).
export function showsSample(layer: Layer | undefined): layer is TextLayer {
  return layer?.kind === 'text' && isSample(layer.flow?.full ?? layer.text, layer.refill?.sample)
}
