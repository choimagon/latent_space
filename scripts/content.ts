import { readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { newest, type Post } from '../src/model.ts'
import { parsePost } from '../src/parse.ts'

export function readPost(id: string, raw: string): Post {
  // The GitHub Contents API compares the blob ID of the version the editor opened.
  const sha = createHash('sha1').update('blob ' + Buffer.byteLength(raw) + '\0' + raw).digest('hex')
  return parsePost(id, raw, sha)
}

export function readPosts(): Post[] {
  return readdirSync('posts').filter(name => name.endsWith('.md')).map(name =>
    readPost(name.slice(0, -3), readFileSync('posts/' + name, 'utf8'))
  ).sort(newest)
}
