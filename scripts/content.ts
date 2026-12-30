import { readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { parse } from 'yaml'
import { newest, validatePost, type Post } from '../src/model.ts'

export function readPost(id: string, raw: string): Post {
  const parts = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/)
  if (!parts) throw new Error(id + '.md 파일의 첫머리에 메타데이터가 필요합니다.')
  const meta = parse(parts[1], { maxAliasCount: 0, schema: 'core' })
  // The GitHub Contents API compares the blob ID of the version the editor opened.
  const sha = createHash('sha1').update('blob ' + Buffer.byteLength(raw) + '\0' + raw).digest('hex')
  const post: Post = {
    id, sha, title: meta.title, date: meta.date, category: meta.category,
    tags: meta.tags ?? [], cover: meta.cover ?? 'none', body: parts[2].replace(/^\r?\n/, '').trimEnd(),
    created: meta.created || meta.date + 'T00:00:00+09:00', sample: meta.sample === true,
  }
  const error = validatePost(post)
  if (error) throw new Error(id + '.md → ' + error)
  return post
}

export function readPosts(): Post[] {
  return readdirSync('posts').filter(name => name.endsWith('.md')).map(name =>
    readPost(name.slice(0, -3), readFileSync('posts/' + name, 'utf8'))
  ).sort(newest)
}
