import { vi } from 'vitest'

// For tests: text laid out without a browser, every letter as wide as half its size.
export function stubLetters(): void {
  const ctx = {
    font: '10px x',
    measureText: (text: string) => {
      const size = parseFloat(/([\d.]+)px/.exec(ctx.font)![1])
      return { width: (text.length * size) / 2, fontBoundingBoxAscent: size * 0.8, fontBoundingBoxDescent: size * 0.2, actualBoundingBoxAscent: size * 0.7 }
    },
  }
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }), fonts: { check: () => true, load: () => Promise.resolve([]) } })
}
