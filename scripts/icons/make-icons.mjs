// Copies the outlines of the icons named in src/video/iconCatalog.ts out of Lucide (ISC License,
// lucide.dev) into src/video/iconData.json, so the app has only the icons it offers and draws them
// as its own shapes. Run again after changing the catalog: node scripts/icons/make-icons.mjs

import { readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '../..')
const catalog = await readFile(resolve(root, 'src/video/iconCatalog.ts'), 'utf8')
const names = [...new Set([...catalog.matchAll(/\['([a-z0-9-]+)', msg\(/g)].map((m) => m[1]))].sort()
const DRAWN = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon'])

const icons = {}
for (const name of names) {
  const path = resolve(root, `node_modules/lucide-react/dist/esm/icons/${name}.mjs`)
  const { __iconData } = await import(pathToFileURL(path).href)
  // Old names only point at the new one; the catalog uses the new names.
  if (!__iconData) throw new Error(`${name} is another name for ${(await readFile(path, 'utf8')).match(/from '\.\/(.+)\.mjs'/)?.[1]}`)
  icons[name] = __iconData.node.map(([tag, attrs]) => {
    if (!DRAWN.has(tag)) throw new Error(`${name}: unexpected <${tag}>`)
    const { key: _key, ...rest } = attrs
    return [tag, rest]
  })
}
const version = JSON.parse(await readFile(resolve(root, 'node_modules/lucide-react/package.json'), 'utf8')).version
const data = { source: `Lucide ${version}, ISC License, https://lucide.dev`, size: 24, icons }
await writeFile(resolve(root, 'src/video/iconData.json'), JSON.stringify(data) + '\n')
console.log(`${names.length} icons written.`)
