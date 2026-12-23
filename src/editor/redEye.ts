// Red eyes: the flash of a camera can light up the back of an eye, so its middle comes out red.
// The red inside the marks turns into the dark it should be. The little white glint stays, and so
// does everything around the eye.

// How much redder than anything else a pixel must be: skin and lips stay below this.
const A_LITTLE = 1.6
const SURELY = 2.2
const DARKEST = 45

// How red each pixel is, from 0 to 1.
function redness(data: Uint8ClampedArray, i: number): number {
  const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]]
  if (a < 8 || r < DARKEST) return 0
  const ratio = r / Math.max(1, g, b)
  return Math.min(1, Math.max(0, (ratio - A_LITTLE) / (SURELY - A_LITTLE)))
}

// Changes the red in `data` (RGBA) under the marks (how strongly each pixel is marked, 0 to 255).
// The red eye reaches a bit past the marks when they were too small. False when nothing was red.
export function fixRedEye(data: Uint8ClampedArray, width: number, height: number, marks: Uint8ClampedArray): boolean {
  const count = width * height
  const red = new Float32Array(count)
  for (let i = 0; i < count; i++) red[i] = redness(data, i * 4)

  const chosen = new Uint8Array(count)
  const queue: number[] = []
  for (let i = 0; i < count; i++) {
    if (marks[i] > 40 && red[i] > 0) {
      chosen[i] = 1
      if (red[i] === 1) queue.push(i)
    }
  }
  if (queue.length < 3) return false

  // The rest of the same red spot. When it runs on to the edge it's no eye (a red shirt, say), and
  // only what was marked changes.
  const more = Uint8Array.from(chosen)
  let endless = false
  while (queue.length) {
    const i = queue.pop()!
    const x = i % width
    const y = (i - x) / width
    if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
      endless = true
      break
    }
    for (const next of [i - 1, i + 1, i - width, i + width]) {
      if (more[next] || red[next] <= 0) continue
      more[next] = 1
      if (red[next] > 0.5) queue.push(next)
    }
  }
  const picked = endless ? chosen : more

  for (let i = 0; i < count; i++) {
    if (!picked[i]) continue
    const at = i * 4
    // What is left without the red is how dark the middle of the eye is.
    const dark = Math.min(data[at + 1], data[at + 2]) * 0.85
    const plain = [dark, dark, dark]
    for (let c = 0; c < 3; c++) data[at + c] += (plain[c] - data[at + c]) * red[i]
  }
  return true
}
