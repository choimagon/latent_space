import { parse } from 'yaml'
import { validatePost, type Post } from './model.ts'

/** Keep the build and the optional GitHub refresh on the same file format. */
export function parsePost(id: string, raw: string, sha: string): Post {
  const parts = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/)
  if (!parts) throw new Error(id + '.md 파일의 첫머리에 메타데이터가 필요합니다.')
  const meta = parse(parts[1], { maxAliasCount: 0, schema: 'core' })
  const post: Post = {
    id, sha, title: meta.title, date: meta.date, category: meta.category,
    tags: meta.tags ?? [], cover: meta.cover ?? 'none', body: parts[2].replace(/^\r?\n/, '').trimEnd(),
    created: meta.created || meta.date + 'T00:00:00+09:00', sample: meta.sample === true,
  }
  const error = validatePost(post)
  if (error) throw new Error(id + '.md → ' + error)
  return post
}
