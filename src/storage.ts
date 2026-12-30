import { newest, validId, type Post } from './model'

const scope = 'latent-space:v1:'
export function load<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(scope + key)
    return value == null ? fallback : JSON.parse(value) as T
  } catch { return fallback }
}
export function store(key: string, value: unknown) {
  try {
    if (value == null) localStorage.removeItem(scope + key)
    else localStorage.setItem(scope + key, JSON.stringify(value))
    return true
  } catch { return false }
}

export type Draft = { post: Post, updated: number }
export function getDraft(id: string) {
  return load<Draft | null>('draft:' + id, null)
}
export function setDraft(id: string, post: Post | null) {
  return store('draft:' + id, post && {post, updated: Date.now()})
}
export function getDrafts() {
  const drafts: Draft[] = []
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(scope + 'draft:')) continue
      const draft = getDraft(key.slice((scope + 'draft:').length))
      if (draft && validId(draft.post.id)) drafts.push(draft)
    }
  } catch { /* Storage may be disabled in a private browser. */ }
  return drafts.sort((a,b) => b.updated - a.updated)
}

// Use acknowledged commits while GitHub Pages is building. Never replace newer upstream edits.
export type Pending = { id: string, previous: (string | null)[], post: Post | null, at: number }
export function applyPending(posts: Post[], pending: Pending[], now = Date.now()) {
  const map = new Map(posts.map(post => [post.id, post]))
  const active: Pending[] = []
  for (const entry of pending) {
    if (now - entry.at > 86_400_000) continue
    const sha = map.get(entry.id)?.sha ?? null
    if ((entry.post?.sha ?? null) === sha || !entry.previous.includes(sha)) continue
    active.push(entry)
    if (entry.post) map.set(entry.id, entry.post)
    else map.delete(entry.id)
  }
  return {posts: Array.from(map.values()).sort(newest), active}
}
export function recentPosts(base: Post[]) {
  const {posts, active} = applyPending(base, load<Pending[]>('pending', []))
  store('pending', active)
  return posts
}
export function acknowledge(id: string, before: string | undefined, post: Post | null) {
  const pending = load<Pending[]>('pending', [])
  const previous = pending.find(entry => entry.id === id)?.previous ?? []
  return store('pending', [...pending.filter(entry => entry.id !== id), {
    id, previous: [...previous, before ?? null], post, at: Date.now(),
  }])
}
