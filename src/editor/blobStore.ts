// Files kept in the browser's own storage. In a private window Safari won't keep a file as it is, only
// its bytes, so there (and in any browser like it) the bytes are kept with the kind of file they are.

export interface PackedBlob {
  bytes: ArrayBuffer
  type: string
}

export type Kept = Blob | PackedBlob

// Set once this browser turned out to need it.
let packing = false

const pack = async (blob: Blob): Promise<Kept> => ({ bytes: await blob.arrayBuffer(), type: blob.type })

export function unpackBlob(kept: Kept): Blob
export function unpackBlob(kept: Kept | undefined): Blob | undefined
export function unpackBlob(kept: Kept | undefined): Blob | undefined {
  return kept && !(kept instanceof Blob) ? new Blob([kept.bytes], { type: kept.type }) : kept
}

// Runs something that keeps files. `save` gets the files as they should be kept; if the browser won't
// have them that way, it runs again with their bytes. Being out of space is no reason to try again.
export async function keepBlobs<T>(files: Blob[], save: (files: Kept[]) => Promise<T>): Promise<T> {
  if (!packing) {
    try {
      return await save(files)
    } catch (error) {
      if (error instanceof DOMException && error.name === 'QuotaExceededError') throw error
      const result = await save(await Promise.all(files.map(pack)))
      packing = true
      return result
    }
  }
  return save(await Promise.all(files.map(pack)))
}
