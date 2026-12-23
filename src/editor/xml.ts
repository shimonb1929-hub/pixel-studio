// A small reader for the XML inside Word documents. Names lose their prefix ("w:p" is "p"), since
// every program that makes these files may choose its own. Only for reading well-formed files:
// anything it can't follow is skipped.

export interface XmlNode {
  name: string
  // By their name with and without the prefix.
  attrs: Record<string, string>
  children: (XmlNode | string)[]
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

function decode(text: string): string {
  if (!text.includes('&')) return text
  return text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (all, code: string) => {
    if (code[0] !== '#') return ENTITIES[code] ?? all
    const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10)
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ''
  })
}

const bare = (name: string) => name.slice(name.indexOf(':') + 1)

export function parseXml(source: string): XmlNode {
  const root: XmlNode = { name: '', attrs: {}, children: [] }
  const open: XmlNode[] = [root]
  const tag = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<[?!][^>]*>|<\/[^>]*>|<([^\s/>]+)((?:\s+[^\s=>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g
  let at = 0
  for (let m = tag.exec(source); m; m = tag.exec(source)) {
    const inside = open[open.length - 1]
    if (m.index > at) inside.children.push(decode(source.slice(at, m.index)))
    at = tag.lastIndex
    if (m[1] !== undefined) inside.children.push(m[1])
    else if (m[2] !== undefined) {
      const node: XmlNode = { name: bare(m[2]), attrs: {}, children: [] }
      for (const [, name, double, single] of m[3].matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
        const value = decode(double ?? single ?? '')
        node.attrs[name] = value
        node.attrs[bare(name)] ??= value
      }
      inside.children.push(node)
      if (!m[4]) open.push(node)
    } else if (m[0].startsWith('</') && open.length > 1) open.pop()
  }
  return root
}

export const isNode = (child: XmlNode | string): child is XmlNode => typeof child !== 'string'

export function nodesIn(node: XmlNode | undefined, name?: string): XmlNode[] {
  const nodes = node?.children.filter(isNode) ?? []
  return name ? nodes.filter((n) => n.name === name) : nodes
}

// The first node of a name right inside this one, or further in when a path of names is given.
export function nodeIn(node: XmlNode | undefined, ...path: string[]): XmlNode | undefined {
  let at = node
  for (const name of path) at = at?.children.find((c): c is XmlNode => isNode(c) && c.name === name)
  return at
}

// Every node of a name anywhere inside this one.
export function nodesUnder(node: XmlNode, name: string): XmlNode[] {
  return nodesIn(node).flatMap((n) => (n.name === name ? [n, ...nodesUnder(n, name)] : nodesUnder(n, name)))
}

export function textIn(node: XmlNode): string {
  return node.children.map((c) => (isNode(c) ? textIn(c) : c)).join('')
}
