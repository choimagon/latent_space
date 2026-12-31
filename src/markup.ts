import {unified} from 'unified'
import parse from 'remark-parse'
import gfm from 'remark-gfm'
import math from 'remark-math'
import type {Nodes} from 'mdast'

export const syntax = [gfm, math]
const parser = unified().use(parse).use(syntax)
export const parseBody = (body:string) => parser.parse(body)

export function photoName(url:string) {
  return /^\.\/images\/([0-9a-f]{32}\.(?:png|jpg|webp|gif|avif))$/.exec(url)?.[1]
}

// Inspect actual Markdown images only. Examples inside code, deleted images and
// other drafts must never get included in this post's commit or download.
export function photoNames(body:string) {
  if (!body.includes('./images/')) return []
  const names = new Set<string>()
  const definitions = new Map<string,string>()
  const refs = new Set<string>()
  function visit(node:Nodes) {
    if (node.type === 'image') {
      const name = photoName(node.url)
      if (name) names.add(name)
    }
    if (node.type === 'definition' && !definitions.has(node.identifier)) definitions.set(node.identifier,node.url)
    if (node.type === 'imageReference') refs.add(node.identifier)
    if ('children' in node) node.children.forEach(visit)
  }
  visit(parseBody(body))
  for (const key of refs) {
    const name = photoName(definitions.get(key) ?? '')
    if (name) names.add(name)
  }
  return [...names]
}
