import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import {
  AlignLeft, ArrowUpDown, BookOpen, Bookmark, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight,
  Code2, Coffee, Feather, Folder, Hash, LayoutGrid, List, NotebookPen, PenLine, X,
} from 'lucide-react'
import {
  categories, categoryLink, changeMonth, counts, days, excerpt, isDay, labelDate, monthCells,
  postLink, shortDate, tagLink, type Post,
} from './model'
import { coverURL, useJournal } from './context'
import { BookmarkButton, Empty, Tags } from './Shared'
import { load, store } from './storage'

function Calendar() {
  const {posts, currentDay, route:{selected}} = useJournal()
  const byDate = useMemo(() => counts(posts.map(p => p.date)), [posts])
  const homeMonth = (posts.length && posts.every(p => p.sample) && !posts.some(p => p.date.startsWith(currentDay.slice(0,7)))
    ? posts[0].date : currentDay).slice(0,7)
  const [month, setMonth] = useState(() => selected.slice(0,7) || homeMonth)
  const grid = useRef<HTMLDivElement>(null)
  const [focusDate,focusOn] = useState('')
  const tabStop = [focusDate, selected, currentDay, month+'-01'].find(d => d.startsWith(month))
  useEffect(() => {
    if (selected) {
      setMonth(selected.slice(0,7))
      focusOn(selected)
    }
  }, [selected])
  function move(event: KeyboardEvent<HTMLButtonElement>, date:string) {
    const d = new Date(date + 'T00:00:00Z')
    const offset:Record<string,number> = {
      ArrowLeft:-1, ArrowRight:1, ArrowUp:-7, ArrowDown:7, Home:-d.getUTCDay(), End:6-d.getUTCDay(),
    }
    if (event.altKey || event.ctrlKey || event.metaKey || !Object.hasOwn(offset, event.key)) return
    event.preventDefault()
    d.setUTCDate(d.getUTCDate() + offset[event.key])
    const target = d.toISOString().slice(0,10)
    if (!isDay(target)) return
    setMonth(target.slice(0,7))
    focusOn(target)
    requestAnimationFrame(() => grid.current?.querySelector<HTMLButtonElement>('[data-date="'+target+'"]')?.focus())
  }
  const choose = (date: string) => {
    if (!isDay(date)) return
    setMonth(date.slice(0,7))
    location.hash = selected === date ? '#/' : '#/day/' + date
  }
  return <section className="calendar" aria-label="글이 있는 날">
    <div className="month-actions">
      <h2 aria-live="polite">{labelDate(month)}</h2>
      <div>
        {month !== currentDay.slice(0,7) && <button className="to-today" onClick={() => choose(currentDay)}>오늘</button>}
        <button className="icon-btn" onClick={() => setMonth(changeMonth(month,-1))} aria-label="이전 달"><ChevronLeft size={18}/></button>
        <button className="icon-btn" onClick={() => setMonth(changeMonth(month,1))} aria-label="다음 달"><ChevronRight size={18}/></button>
      </div>
    </div>
    <div className="calendar-grid" ref={grid}>
      {days.map(day => <span className="weekday" key={day}>{day}</span>)}
      {monthCells(month).map(date => {
        const count = byDate.get(date) ?? 0
        const isToday = date === currentDay
        const active = selected === date
        const label = `${labelDate(date)}${isToday ? ' 오늘' : ''} · ${count ? '글 ' + count + '개' : '글 없음'}`
        return <button className={'day' + (!date.startsWith(month) ? ' outside' : '') + (count ? ' has-post' : '')}
          key={date} data-date={date} title={label} aria-pressed={active} aria-current={isToday ? 'date' : undefined}
          tabIndex={date === tabStop ? 0 : -1} onKeyDown={e => move(e,date)} onFocus={()=>focusOn(date)}
          disabled={!isDay(date)} onClick={() => choose(date)}>
          <span aria-hidden="true">{Number(date.split('-')[2])}</span>
          <span className="sr-only">{label}</span>
          {count > 0 && <i aria-hidden="true">{count > 1 && <b/>}</i>}
        </button>
      })}
    </div>
  </section>
}

const icons = {생각:Feather, 공부:NotebookPen, 개발:Code2, 독서:BookOpen, 일상:Coffee}
function Categories() {
  const {posts,route} = useJournal()
  const byCategory = counts(posts.map(p => p.category))
  const list = [...new Set([...categories,...byCategory.keys()])].filter(c => byCategory.has(c))
  return <section className="categories">
    <h2>카테고리</h2>
    <a href="#/" className={!route.page ? 'active' : ''}><Folder size={17}/>전체 글<span>{posts.length}</span></a>
    {list.map(category => {
      const Icon = Object.hasOwn(icons,category) ? icons[category as keyof typeof icons] : Folder
      return <a key={category} href={categoryLink(category)} className={route.page === 'category' && route.value === category ? 'active' : ''}>
        <Icon size={17}/>{category}<span>{byCategory.get(category)}</span>
      </a>
    })}
  </section>
}

function Entries({list}: {list: Post[]}) {
  return <div className="entries">{list.map((post,i) =>
    <article className={'entry' + (post.cover === 'none' ? ' no-art' : '')} key={post.id}>
      <div className="entry-copy">
        <div className="entry-meta">
          <a className="category" href={categoryLink(post.category)}>{post.category}</a>
          <i/>
          <a href={'#/day/'+post.date}><time dateTime={post.date}>{shortDate(post.date)}</time></a>
        </div>
        <h3><a href={postLink(post)}>{post.title}</a></h3>
        <p>{excerpt(post)}</p>
        <div className="entry-foot"><Tags post={post}/><BookmarkButton post={post}/></div>
      </div>
      {post.cover !== 'none' && <a className="entry-art" href={postLink(post)} aria-hidden="true" tabIndex={-1}>
        <img src={coverURL(post)} alt="" loading={i < 3 ? 'eager' : 'lazy'}/>
      </a>}
    </article>
  )}</div>
}

function Archive({posts}: {posts:Post[]}) {
  const groups = new Map<string, Post[]>()
  for (const post of posts) {
    const key = post.date.slice(0,7)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(post)
  }
  return <div className="archive">
    {Array.from(groups, ([month, group]) => <section key={month}>
      <h3>{labelDate(month)}<small>{group.length}</small></h3>
      {group.map(post => <div className="archive-line" key={post.id}>
        <a className="archive-date" href={'#/day/' + post.date}>{post.date.slice(8)}일</a>
        <a className="archive-title" href={postLink(post)}>{post.title}</a>
        <a className="category" href={categoryLink(post.category)}>{post.category}</a>
      </div>)}
    </section>)}
  </div>
}
function TagIndex({tags}: {tags: [string,number][]}) {
  return <div className="tag-index">{tags.map(([tag,n]) => <a key={tag} href={tagLink(tag)}>
    <Hash size={15}/>{tag}<span>{n}</span>
  </a>)}</div>
}

const sortLabels = ['최신순', '오래된순', '제목순']
function Sort({sort,setSort}: {sort:number,setSort:(n:number)=>void}) {
  const [open,show] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) show(false) }
    document.addEventListener('pointerdown',away)
    return () => document.removeEventListener('pointerdown',away)
  },[open])
  return <div ref={ref} className="sort" onKeyDown={e=>{if(e.key==='Escape') show(false)}}
    onBlur={e=>{if (!e.currentTarget.contains(e.relatedTarget)) show(false)}}>
    <button aria-label={'글 정렬 ' + sortLabels[sort]} aria-expanded={open} onClick={() => show(!open)}>
      <ArrowUpDown className="sort-small" size={17}/><span>{sortLabels[sort]}</span><ChevronDown size={15}/>
    </button>
    {open && <div className="sort-menu">
      {sortLabels.map((name,i) => <button key={i} aria-pressed={i===sort}
        onClick={() => {show(false);setSort(i)}}>{name}{i===sort && <Check size={15}/>}</button>)}
    </div>}
  </div>
}

function Feed() {
  const {route, posts, bookmarks, write} = useJournal()
  const {page, value, selected} = route
  const [sort,setSort] = useState(0)
  const [grid,setGrid] = useState(() => load('grid',false))
  const [limit,setLimit] = useState(8)
  useEffect(()=>{ setLimit(8) },[page,value,sort])
  const tags = [...counts(posts.flatMap(p => p.tags))].sort(([a,m],[b,n]) => n-m || a.localeCompare(b,'ko'))
  let list = posts
  let title = '최근 글'
  if (selected) {
    list = posts.filter(p => p.date === selected)
    title = labelDate(selected)
  } else if (page === 'category') {
    list = posts.filter(p => p.category === value)
    title = value
  } else if (page === 'tag') {
    list = posts.filter(p => p.tags.includes(value))
    title = '#' + value
  } else if (page === 'bookmarks') {
    list = posts.filter(p => bookmarks.includes(p.id))
    title = '북마크'
  } else if (page === 'archive') title = '아카이브'
  else if (page === 'tags') title = '태그'
  if (sort === 1) list = [...list].reverse()
  if (sort === 2) list = [...list].sort((a,b) => a.title.localeCompare(b.title,'ko'))
  const clear = !!selected || page === 'tag' || page === 'category'
  const isIndex = page === 'archive' || page === 'tags'
  const total = page === 'tags' ? tags.length : list.length
  function view(value: boolean) {
    setGrid(value)
    store('grid',value)
  }
  return <section className={'feed ' + (grid ? 'tile-view' : 'list-view') + (selected ? ' day-feed' : '')} aria-labelledby="feed-title">
    <div className="feed-bar">
      <h2 id="feed-title" aria-live="polite">{title}<span>{total}</span></h2>
      {clear && <a className="icon-btn reset" href={page === 'tag' ? '#/tags' : '#/'} aria-label="필터 해제" title="필터 해제"><X size={16}/></a>}
      {!isIndex && <div className="feed-tools">
        {selected && list.length > 0 && <button className="daily-write" onClick={()=>write(selected)}><PenLine size={15}/>이날 글쓰기</button>}
        {!selected && <Sort sort={sort} setSort={setSort}/>}
        {!selected && <i/>}
        {!!list.length && <>
          <button className="icon-btn view-toggle" aria-label="목록형 보기" title="목록형 보기" onClick={()=>view(false)} aria-pressed={!grid}><List size={21}/></button>
          <button className="icon-btn view-toggle" aria-label="카드형 보기" title="카드형 보기" onClick={()=>view(true)} aria-pressed={grid}><LayoutGrid size={18}/></button>
        </>}
      </div>}
    </div>
    {total === 0 ? (page === 'bookmarks'
      ? <Empty icon={<Bookmark size={29}/>} title="아직 북마크한 글이 없어요"><p>다시 읽고 싶은 글의 북마크를 누르면 이 브라우저에 보관됩니다.</p></Empty>
      : <Empty icon={selected ? <CalendarDays size={30}/> : <AlignLeft size={30}/>} title={selected ? '이날 쓴 글이 없어요' : '아직 글이 없어요'}>
        <button className="primary" onClick={()=>write()}><PenLine size={16}/>{selected ? '이날 글쓰기' : '첫 글 쓰기'}</button>
        {clear && <a href="#/" className="text-link">전체 글 보기</a>}
      </Empty>)
      : page === 'archive' ? <Archive posts={posts}/>
      : page === 'tags' ? <TagIndex tags={tags}/>
      : <><Entries list={list.slice(0,limit)}/>
        {list.length > limit && <button className="secondary more" onClick={() => setLimit(limit + 8)}>더 보기 <ChevronDown size={16}/></button>}
      </>}
  </section>
}
export default function Listing() {
  return <main id="main" className="wrap journal-layout" tabIndex={-1}>
    <aside className="rail" aria-label="날짜와 카테고리">
      <Calendar/>
      <Categories/>
    </aside>
    <Feed/>
  </main>
}
