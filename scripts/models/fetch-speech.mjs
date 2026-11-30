// Downloads the model that Words from speech uses into public/models/, so the site serves it
// itself (the app never fetches from another site; it's used behind NetFree).
//
//   node scripts/models/fetch-speech.mjs          download the pinned revision and check every file
//   node scripts/models/fetch-speech.mjs --check  only check the files already in public/models
//
// The model is Whisper base (OpenAI, MIT License), as converted for Transformers.js with the
// timing of every word (onnx-community/whisper-base_timestamped). It understands Hebrew, Yiddish
// and English. The encoder keeps its full-size numbers (the squeezed one mishears more); the
// decoder is the squeezed one, which hears just as well at a quarter of the size.

import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const MODEL = 'onnx-community/whisper-base_timestamped'
const REVISION = '608c49e61301901684bc36cac8f74b95ff6b5a8e'
const FILES = [
  { path: 'config.json' },
  { path: 'generation_config.json' },
  { path: 'preprocessor_config.json' },
  { path: 'tokenizer.json' },
  { path: 'tokenizer_config.json' },
  { path: 'onnx/encoder_model.onnx', size: 82451730, sha256: '7fcea817bb2be4d86729b521e5a7fcbec28fa743edfed67e882b33ff15852540' },
  { path: 'onnx/decoder_model_merged_quantized.onnx', size: 53712708, sha256: 'cf9a8d5bcddc0917a0078135b484cedcaf44f28909cd91910abd29dced9171db' },
]

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const target = join(root, 'public', 'models', MODEL)
const checkOnly = process.argv.includes('--check')

function check(file, path) {
  if (file.size === undefined) {
    JSON.parse(readFileSync(path, 'utf8'))
    return
  }
  const size = statSync(path).size
  if (size !== file.size) throw new Error(`${file.path}: expected ${file.size} bytes, got ${size}`)
  const sum = createHash('sha256').update(readFileSync(path)).digest('hex')
  if (sum !== file.sha256) throw new Error(`${file.path}: sha256 ${sum} does not match`)
}

for (const file of FILES) {
  const path = join(target, file.path)
  if (!checkOnly) {
    const url = `https://huggingface.co/${MODEL}/resolve/${REVISION}/${file.path}`
    console.log(`Downloading ${file.path}`)
    mkdirSync(dirname(path), { recursive: true })
    const partial = `${path}.part`
    execFileSync('curl', ['-fsSL', '--retry', '3', '-o', partial, url], { stdio: 'inherit' })
    check(file, partial)
    renameSync(partial, path)
  } else if (!existsSync(path)) {
    throw new Error(`${file.path} is missing; run node scripts/models/fetch-speech.mjs`)
  }
  check(file, path)
  console.log(`ok ${file.path} (${(statSync(path).size / 1048576).toFixed(1)} MB)`)
}

writeFileSync(
  join(target, 'SOURCE.txt'),
  `Whisper base (${MODEL}), MIT License.\nDownloaded by scripts/models/fetch-speech.mjs from https://huggingface.co/${MODEL} at revision ${REVISION}.\n`,
)
