import { cutOutMainThing } from '../ai/cutOut.ts'
import { changedName, changePhoto, type BatchRecipe } from './batch.ts'
import { EXPORT_FORMATS } from './fileNames.ts'
import { imageFileToCanvas } from './io.ts'
import { makeZip, uniqueNames } from './zip.ts'

let nextPhoto = 1

// Takes away the background of one photo of many; each counts as a new picture for the AI.
export function cutOutForBatch(canvas: HTMLCanvasElement): Promise<HTMLCanvasElement | null> {
  return cutOutMainThing(canvas, `batch:${nextPhoto++}`)
}

export interface BatchResult {
  zip: Blob
  done: number
  // Names of the photos that couldn't be changed.
  failed: string[]
}

// Changes every photo, one after another so memory stays low, and packs them into one zip file.
export async function runBatch(files: File[], recipe: BatchRecipe, progress: (done: number) => void): Promise<BatchResult> {
  const entries: { name: string; data: Uint8Array }[] = []
  const failed: string[] = []
  for (let i = 0; i < files.length; i++) {
    progress(i)
    try {
      const canvas = await changePhoto(await imageFileToCanvas(files[i]), recipe, cutOutForBatch)
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, EXPORT_FORMATS[recipe.format].mime, recipe.quality))
      if (!blob || blob.type !== EXPORT_FORMATS[recipe.format].mime) throw new Error('not made')
      entries.push({ name: changedName(files[i].name, recipe.format), data: new Uint8Array(await blob.arrayBuffer()) })
    } catch {
      failed.push(files[i].name)
    }
  }
  const names = uniqueNames(entries.map((e) => e.name))
  return { zip: makeZip(entries.map((e, i) => ({ ...e, name: names[i] }))), done: entries.length, failed }
}
