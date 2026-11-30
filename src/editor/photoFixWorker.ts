// Cleaning up a scan and taking words off a photo, away from the page so a big photo never freezes
// the program. The work itself is in scan.ts and ../ai/wordsOff.ts.

import { takeWordsOff } from '../ai/wordsOff.ts'
import type { PhotoFixRequest, PhotoFixResponse } from './photoFix.ts'
import { cleanScan } from './scan.ts'

self.onmessage = (event: MessageEvent<PhotoFixRequest>) => {
  const { id, data, width, height, fix } = event.data
  if (fix.kind === 'scan') cleanScan(data, width, height, fix.look)
  else takeWordsOff(data, width, height, fix.lines)
  const response: PhotoFixResponse = { id, data }
  self.postMessage(response, { transfer: [data.buffer] })
}
