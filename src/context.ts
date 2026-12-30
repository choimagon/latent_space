import { createContext, useContext } from 'react'
import { isDay, validId, type Post } from './model'

export const assets = import.meta.env.BASE_URL + 'images/'
export const coverURL = (p: Post) => assets + p.cover + '.webp'

export function getRoute() {
  const [page = '', arg = ''] = location.hash.replace(/^#\/?/, '').split('/')
  let value = ''
  try { value = decodeURIComponent(arg) } catch { /* Unknown route. */ }
  return {page, value, selected:page === 'day' && isDay(value) ? value : ''}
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
  setToken: (token: string) => void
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
