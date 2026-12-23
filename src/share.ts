// Sending a file straight to another app (messages, email, a phone nearby) with the share window
// of the computer or phone, where the browser has one.

// Some browsers share only some kinds of files, so each kind is asked about.
export function canShare(type: string, extension: string): boolean {
  try {
    return typeof navigator.share === 'function' && !!navigator.canShare?.({ files: [new File([new Uint8Array(1)], `design.${extension}`, { type })] })
  } catch {
    return false
  }
}

// 'late' means making the file took so long that the browser wants the button pressed again.
export async function shareFile(blob: Blob, fileName: string): Promise<'shared' | 'closed' | 'late'> {
  try {
    await navigator.share({ files: [new File([blob], fileName, { type: blob.type })] })
    return 'shared'
  } catch (e) {
    const name = e instanceof Error ? e.name : ''
    if (name === 'AbortError') return 'closed'
    if (name === 'NotAllowedError') return 'late'
    throw e
  }
}
