import { createContext, useContext } from 'react'
import { categoryOf, isDay, validId, type Post } from './model'

export const assets = import.meta.env.BASE_URL + 'images/'

export function getRoute(hash = location.hash) {
  const [path = '', arg = ''] = hash.replace(/^#\/?/, '').split('/')
  const fromDraft = path === 'draft'
  const page = fromDraft ? 'write' : path
  let value = ''
  try { value = decodeURIComponent(arg) } catch { /* Unknown route. */ }
  if (page === 'category') value = categoryOf(value)
  return {page, value, fromDraft, selected:page === 'day' && isDay(value) ? value : ''}
}
export function resolvePermalink() {
  const path = location.pathname.slice(import.meta.env.BASE_URL.length)
  const id = path.split('/')[1] ?? ''
  if (path.startsWith('p/') && validId(id)) {
    history.replaceState(null, '', import.meta.env.BASE_URL + (location.hash || '#/post/' + id))
  }
}
export type Route = ReturnType<typeof getRoute>
export type Panel = 'search' | 'profile' | 'connect' | 'drafts' | 'mobile' | null
export interface Journal {
  posts: Post[]
  allPosts: Post[]
  route: Route
  currentDay: string
  bookmarks: string[]
  showSamples: boolean
  token: string
  remembered: boolean
  restoring: boolean
  setToken: (token: string, keep?: boolean) => Promise<boolean>
  toggleSamples: () => void
  toggleBookmark: (id: string) => void
  write: (day?: string) => void
  open: (modal: Panel) => void
  toast: (message: string) => void
  updatePost: (post: Post, deleted?: boolean) => void
  refresh: () => Promise<void>
  refreshing: boolean
  listRoute: string
}
export const JournalContext = createContext<Journal | null>(null)
export function useJournal() {
  const ctx = useContext(JournalContext)
  if (!ctx) throw new Error('Missing journal context')
  return ctx
}
