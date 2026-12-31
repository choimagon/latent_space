export const repo = 'choimagon/latent_space'
export const site = 'https://choimagon.github.io/latent_space/'
export const github = 'https://github.com/' + repo
export const categories = ['생각', '논문 리뷰', '기술'] as const
export type Category = typeof categories[number]
// Keep older Markdown files and local drafts usable in the three-category editor.
export function categoryOf(name: string): Category {
  if (name === '논문 리뷰') return name
  if (name === '기술' || name === '개발' || name === '공부') return '기술'
  return '생각'
}
// The keys are stored in existing Markdown files and local drafts.
export const covers = {
  moon: {name:'깊은 파도', art:'wave'},
  journal: {name:'용암 흐름', art:'lava'},
  library: {name:'민트 오로라', art:'aurora'},
  peaks: {name:'노을 안개', art:'dusk'},
  latent: {name:'보라 성운', art:'nebula'},
  none: {name:'표지 없음', art:null},
} as const
export type Cover = keyof typeof covers
export interface Post {
  id: string
  title: string
  date: string
  category: string
  tags: string[]
  cover: Cover
  body: string
  created: string
  sha?: string
  sample?: boolean
}

export const days = ['일', '월', '화', '수', '목', '금', '토']
export const two = (n: number) => String(n).padStart(2, '0')
export function isoDay(year: number, month: number, day: number) {
  return `${year}-${two(month)}-${two(day)}`
}
export function today(now = new Date()) {
  const korea = new Date(now.getTime() + 9 * 3_600_000)
  return isoDay(korea.getUTCFullYear(), korea.getUTCMonth() + 1, korea.getUTCDate())
}
export function isDay(input: string) {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(input)) return false
  const d = new Date(input + 'T00:00:00Z')
  return Number.isFinite(+d) && d.toISOString().slice(0,10) === input
}
export function changeMonth(month: string, delta: number) {
  const [year, m] = month.split('-').map(Number)
  const d = new Date(Date.UTC(year, m - 1 + delta, 1))
  if (d.getUTCFullYear() < 1000 || d.getUTCFullYear() > 9999) return month
  return d.toISOString().slice(0, 7)
}
export const labelDate = (date: string) => {
  const [year, month, day] = date.split('-').map(Number)
  return `${year}년 ${month}월${day ? ' ' + day + '일' : ''}`
}
export const shortDate = (day: string) => day.replaceAll('-', '. ')
export function monthCells(month: string) {
  const [year, m] = month.split('-').map(Number)
  const start = new Date(Date.UTC(year, m - 1, 1)).getUTCDay()
  const end = new Date(Date.UTC(year, m, 0)).getUTCDate()
  return Array.from({length: Math.ceil((start + end) / 7) * 7}, (_, i) => {
    const d = new Date(Date.UTC(year, m - 1, 1 + i - start))
    return isoDay(d.getUTCFullYear(), d.getUTCMonth()+1, d.getUTCDate())
  })
}
export const validId = (id: string) => /^[a-z0-9][a-z0-9_-]{0,95}$/.test(id)
export const idFor = (date: string) => date + '-' + crypto.randomUUID().slice(0, 12)

export function emptyPost(id: string): Post {
  const date = id.slice(0, 10)
  return {
    id, date: isDay(date) ? date : today(), title: '', body: '', category: '생각',
    created: new Date().toISOString(), cover: 'none', tags: [],
  }
}
export function normalizeTags(value: string) {
  return [...new Set(value.split(/[\s,#]+/).filter(Boolean))]
}
export function validatePost(p: Post): string | null {
  if (!validId(p.id)) return '글 주소를 확인해 주세요.'
  if (typeof p.title !== 'string' || !p.title.trim() || p.title.length > 120) return '제목을 120자 이내로 입력해 주세요.'
  if (typeof p.body !== 'string' || !p.body.trim()) return '본문을 입력해 주세요.'
  if (p.body.length > 150000) return '본문은 15만 자까지 입력할 수 있어요.'
  if (!isDay(p.date)) return '날짜를 확인해 주세요.'
  if (!p.created || !Number.isFinite(Date.parse(p.created))) return '글을 쓴 시각을 확인해 주세요.'
  if (typeof p.category !== 'string' || !p.category.trim() || p.category.length > 20) return '카테고리는 20자 이내로 입력해 주세요.'
  if (!Array.isArray(p.tags) || p.tags.length > 12 || p.tags.some(t => typeof t !== 'string' || !t.trim() || t.length > 30)) return '태그는 각각 30자 이내로 12개까지 추가할 수 있어요.'
  if (!Object.hasOwn(covers, p.cover)) return '표지를 선택해 주세요.'
  return null
}
export function serialize(p: Post) {
  const { title, date, category, tags, cover, created } = p
  const meta = {title, date, category, tags, cover, created, ...(p.sample ? {sample:true} : {})}
  const fields = Object.entries(meta).map(([key, val]) => key + ': ' + JSON.stringify(val))
  return ['---', ...fields, '---', '', p.body.trimEnd(), ''].join('\n')
}
export function newest(a: Post, b: Post) {
  return b.date.localeCompare(a.date) || Date.parse(b.created) - Date.parse(a.created) || a.id.localeCompare(b.id)
}
export function excerpt(p: Post) {
  return p.body.replace(/```[\s\S]*?```/g, '').replace(/!?\[([^\]]*)\]\([^)]+\)/g,'$1')
    .replace(/^#{1,6}\s+.*$/gm, '').replace(/[*_`>~]/g, '').trim().split(/\n\s*\n/)[0]
    .replace(/\s+/g, ' ').slice(0, 180)
}
export function searchPosts(posts: Post[], input: string) {
  const terms = input.toLowerCase().normalize().trim().split(/\s+/).map(t => t.replace(/^#/, ''))
  return posts.filter(p => {
    const text = [p.title, p.category, p.date, ...p.tags, p.body].join(' ').toLowerCase().normalize()
    return terms.every(t => text.includes(t))
  })
}
export function counts(values: string[]) {
  const m = new Map<string, number>()
  for (const v of values) m.set(v, (m.get(v) ?? 0) + 1)
  return m
}
export const postLink = (p: Post) => '#/post/' + p.id
export const draftLink = (id: string) => '#/draft/' + id
export const categoryLink = (c: string) => '#/category/' + encodeURIComponent(c)
export const tagLink = (t: string) => '#/tag/' + encodeURIComponent(t)
export const graphLink = (t: string) => '#/tags/' + encodeURIComponent(t)
