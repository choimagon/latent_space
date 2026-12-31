import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Check } from 'lucide-react'
import '@fontsource-variable/pretendard'
import '@fontsource-variable/manrope'
import './style.css'
import './journal.css'
import './workbench.css'
import published from 'virtual:posts'
import { categoryOf, idFor, newest, serialize, today, validId, type Post } from './model'
import { getRoute, JournalContext, resolvePermalink, type Panel } from './context'
import { acknowledge, getDraft, load, recentPosts, setDraft, store } from './storage'
import { Footer, Header, Panels } from './Shared'
import Listing from './Listing'
import { GitHubAccessError, syncPosts } from './github'
import { useConnection } from './connection'

const Editor = lazy(() => import('./Editor'))
const Reader = lazy(() => import('./Reader'))
const TagGraph = lazy(() => import('./TagGraph'))
function displayPosts(posts: Post[]): Post[] {
  return posts.map(p => ({...p, category:categoryOf(p.category), tags:[...new Set(p.tags)]}))
}
const initialPosts = displayPosts(recentPosts(published))
resolvePermalink()

function App() {
  const [route, setRoute] = useState(getRoute)
  const [panel, open] = useState<Panel>(null)
  const [allPosts, setPosts] = useState(initialPosts)
  const [bookmarks,setBookmarks] = useState<string[]>(() => load('bookmarks',[]))
  const [showSamples,setSamples] = useState(() => load('samples', !initialPosts.some(p => !p.sample)))
  const {token,remembered,restoring,setToken} = useConnection()
  const [refreshing,setRefreshing] = useState(false)
  const [message,show] = useState('')
  const timer = useRef<number | undefined>(undefined)
  const [currentDay,setCurrentDay] = useState(() => today())
  const [listRoute,setListRoute] = useState('#/')
  const toast = useCallback((message:string) => {
    clearTimeout(timer.current)
    show(message)
    timer.current = window.setTimeout(() => show(''), 3500)
  }, [])
  const posts = useMemo(()=>showSamples ? allPosts : allPosts.filter(p => !p.sample), [allPosts,showSamples])
  const reading = route.page === 'post'
  const writing = route.page === 'write' && validId(route.value)
  const article = reading ? allPosts.find(post => post.id === route.value) : undefined
  useEffect(() => {
    function change() {
      const next = getRoute()
      open(null)
      setRoute(next)
      if (next.page === 'tags' && route.page === 'tags') return
      if (['post','write','tags'].includes(next.page) || ['post','write','tags'].includes(route.page)) {
        window.scrollTo(0,0)
      } else if (next.page === 'day' || route.page === 'day') {
        const narrow = window.matchMedia('(max-width: 760px)').matches
        const target = document.querySelector('.journal-layout')
        if (narrow || (target && target.getBoundingClientRect().top < -20)) target?.scrollIntoView({block:'start'})
      } else if (next.page === 'category' || next.page === 'tag' || window.scrollY > 180) {
        document.querySelector('.feed')?.scrollIntoView({block:'start'})
      }
    }
    function shortcut(e: KeyboardEvent) {
      if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey) && !document.querySelector('dialog[open]')) {
        e.preventDefault()
        open('search')
      }
    }
    window.addEventListener('hashchange',change)
    window.addEventListener('keydown',shortcut)
    return () => {
      window.removeEventListener('hashchange',change)
      window.removeEventListener('keydown',shortcut)
    }
  },[route.page])
  useEffect(() => {
    const update = () => setCurrentDay(today())
    const interval = setInterval(update, 30000)
    window.addEventListener('focus', update)
    return () => { clearInterval(interval); window.removeEventListener('focus',update) }
  },[])
  useEffect(() => {
    if (!writing && !reading) setListRoute(location.hash || '#/')
    const section = writing ? '글쓰기' : article?.title || ({tags:'태그',archive:'아카이브',bookmarks:'북마크'} as Record<string,string>)[route.page]
    document.title = (section ? section + ' · ' : '') + 'Latent Space'
  },[writing,reading,article,route])
  function write(day = route.selected || today()) {
    location.hash = '#/write/' + idFor(day)
  }
  function toggleSamples() {
    setSamples(!showSamples)
    store('samples', !showSamples)
    if (route.page !== 'write') location.hash = '#/'
    toast(showSamples ? '예시 글을 숨겼어요.' : '예시 글을 함께 표시해요.')
  }
  function toggleBookmark(id:string) {
    const add = !bookmarks.includes(id)
    const next = add ? [...bookmarks,id] : bookmarks.filter(item => item !== id)
    setBookmarks(next)
    if (!store('bookmarks', next)) toast('브라우저 저장 기능을 사용할 수 없어요.')
    else toast(add ? '북마크에 추가했어요.' : '북마크를 해제했어요.')
  }
  async function refresh() {
    if (refreshing) return
    setRefreshing(true)
    try {
      const fresh = displayPosts(await syncPosts(allPosts,token))
      setPosts(previous => previous === allPosts ? fresh : previous)
      if (!allPosts.some(p => !p.sample) && fresh.some(p => !p.sample)) {
        setSamples(false)
        store('samples',false)
      }
      toast('GitHub에서 최신 글을 확인했어요.')
    } catch (error) {
      if (token && error instanceof GitHubAccessError) await setToken('')
      toast(error instanceof Error ? error.message : 'GitHub에서 글을 가져오지 못했어요.')
    } finally {
      setRefreshing(false)
    }
  }
  function updatePost(post:Post,deleted = false) {
    const original = allPosts.find(p => p.id === post.id)
    acknowledge(post.id, original?.sha, deleted ? null : post)
    setPosts(current => {
      const next = current.filter(p => p.id !== post.id)
      if (!deleted) next.push(post)
      return next.sort(newest)
    })
    // A slow request can finish after the writer has switched tabs or started another draft.
    const local = getDraft(post.id)?.post
    const editedSince = local && serialize(local) !== serialize(post)
    if (local && !editedSince) setDraft(post.id,null)
    const current = getRoute()
    const inEditor = current.page === 'write' && (current.value === post.id || current.value === route.value)
    if (!deleted && !post.sample && !allPosts.some(p => !p.sample)) {
      setSamples(false)
      store('samples',false)
      if (inEditor) setListRoute('#/')
    }
    if (deleted && bookmarks.includes(post.id)) {
      const remaining = bookmarks.filter(id => id !== post.id)
      setBookmarks(remaining)
      store('bookmarks',remaining)
    }
    if (deleted && current.page === 'post' && current.value === post.id) location.replace('#/')
    else if (!deleted && inEditor && !editedSince) location.replace('#/post/' + post.id)
    toast(deleted ? 'GitHub에서 글을 삭제했어요.' : 'GitHub에 저장했어요. 사이트에 곧 반영됩니다.')
  }
  return <JournalContext.Provider value={{
    posts,allPosts,bookmarks,showSamples,token,remembered,restoring,route,currentDay,listRoute,open,
    toggleSamples,toggleBookmark,write,updatePost,setToken,toast,refresh,refreshing,
  }}>
    <a href="#main" className="skip" onClick={e=>{e.preventDefault();document.querySelector('main')?.focus()}}>본문으로 건너뛰기</a>
    <Header/>
    <Suspense fallback={<main className="loading" role="status">불러오는 중…</main>}>
      {reading ? <Reader key={route.value} post={article}/> : writing ? <Editor key={route.value}/>
        : route.page === 'tags' ? <TagGraph/> : <Listing/>}
    </Suspense>
    {!writing && <Footer/>}
    <Panels panel={panel}/>
    {message && <div role="status" className="toast"><Check size={16}/>{message}</div>}
  </JournalContext.Provider>
}
createRoot(document.getElementById('root')!).render(<App/>)
