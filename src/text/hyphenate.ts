// Where long English words may break at the end of a line with a hyphen (pro: Hyphenation), by the
// same word patterns books are set with. The patterns are fetched the first time a text asks for
// them; until then words just don't break, and texts are laid out again once they have arrived.

type Hyphenator = (text: string) => string

let hyphenator: Hyphenator | null = null
let loading: Promise<void> | null = null
const arrived = new Set<() => void>()

// Runs when the patterns arrive, so texts can be laid out again.
export function onHyphenationReady(listener: () => void): () => void {
  arrived.add(listener)
  return () => arrived.delete(listener)
}

export function hyphenationReady(): Promise<void> {
  loading ??= import('hyphen/en-us')
    .then((module) => {
      const found = (module as { hyphenateSync?: Hyphenator; default?: { hyphenateSync?: Hyphenator } })
      hyphenator = found.hyphenateSync ?? found.default?.hyphenateSync ?? null
      for (const listener of arrived) listener()
    })
    .catch(() => {
      // Offline before the patterns were ever fetched: words don't break, and the next try fetches them again.
      loading = null
    })
  return loading
}

const SOFT_HYPHEN = '­'
// A word of English letters (an apostrophe may be inside it), with anything around it.
const WORD = /^([^A-Za-zÀ-ɏ]*)([A-Za-zÀ-ɏ][A-Za-zÀ-ɏ'’]*[A-Za-zÀ-ɏ])([^A-Za-zÀ-ɏ]*)$/
// At least this many letters stay before a break and after it, as in well-set books.
const BEFORE = 2
const AFTER = 3
const SHORTEST = BEFORE + AFTER + 1

const cache = new Map<string, number[]>()

// The places in `piece` (one word, maybe with punctuation and spaces after it) where it may break
// with a hyphen, from the start of the piece. None for short words, words in capitals (like names
// of things in short), and words with letters that aren't English.
export function hyphenPoints(piece: string): number[] {
  const match = WORD.exec(piece.trimEnd())
  if (!match) return []
  const [, lead, word] = match
  if (word.length < SHORTEST || word === word.toUpperCase()) return []
  if (!hyphenator) {
    void hyphenationReady()
    return []
  }
  let points = cache.get(word)
  if (!points) {
    points = []
    let at = 0
    for (const char of hyphenator(word)) {
      if (char === SOFT_HYPHEN) points.push(at)
      else at += char.length
    }
    points = points.filter((p) => p >= BEFORE && word.length - p >= AFTER)
    if (cache.size > 5000) cache.clear()
    cache.set(word, points)
  }
  return points.map((p) => p + lead.length)
}
