import { useEffect, useRef, useState, type ReactNode, type FormEvent } from 'react'
import {
  ArrowUpRight, Bookmark, Cat, Check, ChevronRight, CircleAlert, Clock3, Download,
  FilePenLine, FileText, FlaskConical, KeyRound, Link2Off, Menu, PenLine,
  Search, Trash2, X, Globe2, ExternalLink, BookOpen, LockKeyhole, RefreshCw,
} from 'lucide-react'
import { categoryLink, covers, draftLink, github, isDay, labelDate, postLink, repo, searchPosts, shortDate, type Cover, type Post, tagLink } from './model'
import { connect, GitHubAccessError, tokenURL, tokenHelp } from './github'
import { assets, useJournal, type Panel } from './context'
import { getDrafts, setDraft } from './storage'
import { canRemember } from './connection'

export function Dialog({title, children, close, className = '', busy = false}: {
  title: string, children: ReactNode, close: () => void, className?: string, busy?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return <dialog ref={ref} className={'panel ' + className} aria-labelledby="dialog-heading"
    onCancel={e => { e.preventDefault(); if (!busy) close() }}
    onClick={e => {
      if (e.target !== e.currentTarget || busy) return
      const rect = e.currentTarget.getBoundingClientRect()
      if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) close()
    }}>
    <header className="panel-heading">
      <h2 id="dialog-heading">{title}</h2>
      <button type="button" className="icon-btn" onClick={close} disabled={busy} aria-label="닫기"><X size={21}/></button>
    </header>
    {children}
  </dialog>
}

const navigation = [['','홈'],['archive','아카이브'],['tags','태그'],['bookmarks','북마크']]
function Navigation({onClick}: {onClick?: () => void}) {
  const {route} = useJournal()
  const active = route.page === 'tag' ? 'tags' : ['category','day'].includes(route.page) ? '' : route.page
  return <nav aria-label="주 메뉴">{navigation.map(([route, title]) =>
    <a key={route} href={'#/' + route} aria-current={route === active ? 'page' : undefined} onClick={onClick}>{title}</a>
  )}</nav>
}

export function Header() {
  const {open, write, token, route} = useJournal()
  return <header className="topbar">
    <div className="wrap topbar-inner">
      <button className="icon-btn menu-btn" aria-label="메뉴" onClick={() => open('mobile')}><Menu size={22}/></button>
      <a href="#/" className="brand"><img src={assets + 'bookshelf.svg'} width="32" height="32" alt=""/>Latent Space</a>
      <Navigation/>
      <div className="topbar-actions">
        <button className="icon-btn search-trigger" onClick={() => open('search')} title="검색 (⌘/Ctrl + K)" aria-label="글 검색"><Search size={21}/></button>
        {route.page !== 'write' && <button className="primary write-trigger" aria-label="글쓰기" onClick={() => write()}><PenLine size={16}/><span>글쓰기</span></button>}
        <button className={'avatar' + (token ? ' connected' : '')} title="내 메뉴" aria-label="내 메뉴" onClick={() => open('profile')}>
          <img src={assets + 'bookshelf.svg'} width="19" height="19" alt=""/>
        </button>
      </div>
    </div>
  </header>
}

export function Footer() {
  const {showSamples, toggleSamples, allPosts} = useJournal()
  return <footer className="footer wrap">
    <span>© {new Date().getFullYear()} choimagon</span>
    {allPosts.some(p => p.sample) && <button onClick={toggleSamples}>예시 글 {showSamples ? '숨기기' : '보기'}</button>}
    <a href={github} target="_blank" rel="noreferrer">GitHub <ArrowUpRight size={14}/></a>
  </footer>
}

export function BookmarkButton({post, withText = false}: {post: Post, withText?: boolean}) {
  const {bookmarks, toggleBookmark} = useJournal()
  const selected = bookmarks.includes(post.id)
  const label = selected ? '북마크 해제' : '북마크 추가'
  return <button className={'bookmark ' + (withText ? 'secondary' : 'icon-btn')} aria-pressed={selected} title={label} aria-label={label}
    onClick={() => toggleBookmark(post.id)}>
    <Bookmark size={18} fill={selected ? 'currentColor' : 'none'}/>{withText && '북마크'}
  </button>
}
export function TagName({tag}: {tag:string}) {
  return <span className="tag-name"><span className="tag-hash">#</span>{tag}</span>
}
export function Tags({post}: {post: Post}) {
  if (!post.tags.length) return null
  return <div className="tags">{post.tags.map(t => <a href={tagLink(t)} key={t}><TagName tag={t}/></a>)}</div>
}

export function CoverArt({cover, lazy = false}: {cover: Cover, lazy?: boolean}) {
  const art = covers[cover].art
  if (!art) return null
  return <span className="entry-art" data-cover={cover} aria-hidden="true">
    <img className="article-art" src={assets + 'bookmarks/' + art + '.svg'} width="120" height="280" alt="" loading={lazy ? 'lazy' : 'eager'}/>
  </span>
}

export function ArticleHeading({post, preview = false}: {post: Post, preview?: boolean}) {
  return <header className="article-heading">
    <CoverArt cover={post.cover}/>
    <div>
      <h1>{post.title || '제목 없는 글'}</h1>
      <div className="entry-meta">
        {preview ? <span className="category">{post.category}</span>
          : <a className="category" href={categoryLink(post.category)}>{post.category}</a>}
        {isDay(post.date) && <>
          <i/>
          {preview ? labelDate(post.date) : <a href={'#/day/'+post.date}>{labelDate(post.date)}</a>}
        </>}
        {post.sample && <span className="sample">예시 글</span>}
      </div>
      <Tags post={post}/>
    </div>
  </header>
}

export function Empty({icon = <BookOpen size={30}/>, title, children, heading:Heading='h3'}: {
  icon?:ReactNode, title:string, children?:ReactNode, heading?:'h1'|'h2'|'h3'
}) {
  return <div className="empty">{icon}<Heading className="empty-title">{title}</Heading>{children}</div>
}

function SearchPanel() {
  const {posts, open} = useJournal()
  const [query,setQuery] = useState('')
  const matches = searchPosts(posts, query)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { input.current?.focus() }, [])
  return <Dialog close={() => open(null)} title="글 검색" className="search-panel">
    <div className="search-input"><Search size={21}/><input placeholder="제목, 본문, 태그로 검색" aria-label="검색어" value={query} ref={input}
      onChange={e => setQuery(e.target.value)}
      onKeyDown={e => {
        if (e.key === 'Enter' && !e.nativeEvent.isComposing && matches[0]) {
          open(null)
          location.hash = postLink(matches[0])
        }
      }}/>
      {query && <button className="icon-btn" aria-label="검색어 지우기" onClick={() => {setQuery('');input.current?.focus()}}><X size={18}/></button>}
    </div>
    <p className="search-caption" role="status">{query.trim() ? `검색 결과 ${matches.length}개` : '최근 글'}</p>
    <div className="result-list">
      {matches.slice(0, query ? matches.length : 5).map(post => <a key={post.id} href={postLink(post)} onClick={() => open(null)}>
        <FileText size={17}/><span>{post.title}</span><small>{shortDate(post.date)}</small>
      </a>)}
      {!matches.length && <Empty icon={<Search size={28}/>} title={query ? '검색 결과가 없어요' : '아직 글이 없어요'}/>}
    </div>
  </Dialog>
}
function ProfilePanel({mobile}: {mobile:boolean}) {
  const {token, remembered, restoring, open, setToken, showSamples, toggleSamples, allPosts, toast, refresh, refreshing} = useJournal()
  async function disconnect() {
    const cleared = await setToken('')
    open(null)
    toast(cleared ? 'GitHub 연결을 해제했어요.' : '저장된 연결을 삭제하지 못했어요. 브라우저의 사이트 설정을 확인해 주세요.')
  }
  return <Dialog title={mobile ? '메뉴' : '내 메뉴'} close={() => open(null)} className="profile-panel">
    {mobile && <Navigation onClick={() => open(null)}/>}
    <div className="profile-line">
      <div><strong><Cat size={17} aria-hidden="true"/>choimagon</strong>
        <small>{token ? 'GitHub 연결됨 · ' + (remembered ? '이 브라우저' : '이 탭에서만') : 'Latent Space'}</small>
      </div>
      <a href={github} aria-label="GitHub 저장소" target="_blank" rel="noreferrer" className="icon-btn"><ArrowUpRight size={19}/></a>
    </div>
    <div className="options">
      <button onClick={() => open('drafts')}><FilePenLine size={18}/>임시 저장 글 <small>{getDrafts().length}</small><ChevronRight size={15}/></button>
      <button disabled={refreshing} onClick={() => {open(null);void refresh()}}><RefreshCw size={18}/>{refreshing ? '불러오는 중…' : 'GitHub에서 최신 글 불러오기'}</button>
      {allPosts.some(p => p.sample) && <button onClick={() => {toggleSamples(); open(null)}}><FlaskConical size={18}/>예시 글 {showSamples ? '숨기기' : '보기'}<ChevronRight size={15}/></button>}
      {token ? <button onClick={disconnect}><Link2Off size={18}/>GitHub 연결 해제</button>
        : <button disabled={restoring} onClick={() => open('connect')}><KeyRound size={18}/>GitHub 연결<ChevronRight size={15}/></button>}
    </div>
  </Dialog>
}

function DraftsPanel() {
  const {open} = useJournal()
  const [drafts,refresh] = useState(getDrafts)
  const [confirm, setConfirm] = useState('')
  return <Dialog title="임시 저장 글" close={() => open(null)} className="drafts-panel">
    <p className="muted">초안 주소는 이 브라우저에서만 열립니다.</p>
    {drafts.length === 0 && <Empty icon={<FilePenLine size={28}/>} title="저장한 초안이 없어요"/>}
    {drafts.map(({post,updated}) => <div className="draft-line" key={post.id}>
      {confirm === post.id ? <>
        <span>초안을 삭제할까요?</span>
        <button className="secondary" onClick={() => setConfirm('')}>취소</button>
        <button className="danger" onClick={() => {setDraft(post.id,null);refresh(getDrafts());setConfirm('')}}>삭제</button>
      </> : <>
        <a href={draftLink(post.id)} onClick={() => open(null)}>{post.title || '제목 없는 글'}<small><Clock3 size={12}/> {new Date(updated).toLocaleString('ko-KR')}</small></a>
        <button className="icon-btn" aria-label="초안 삭제" onClick={() => setConfirm(post.id)}><Trash2 size={16}/></button>
      </>}
    </div>)}
  </Dialog>
}

export function GitDialog({action, title, file, onAccept, close}: {
  action: 'connect' | 'publish' | 'delete', title?: string,
  file?: {name: string, download: () => void}, onAccept?: (key: string) => Promise<void>, close: () => void
}) {
  const {token,setToken,toast} = useJournal()
  const [input,setInput] = useState('')
  const [remember,setRemember] = useState(canRemember)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [replace, setReplace] = useState(false)
  const [manual,setManual] = useState(false)
  const needKey = !token || replace
  const name = {connect:'GitHub 연결',publish:'GitHub에 공개 저장',delete:'글 삭제'}[action]
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const key = needKey ? input.trim() : token
    setBusy(true)
    setError('')
    try {
      let stored = true
      if (needKey) {
        await connect(key)
        stored = await setToken(key, remember)
        setReplace(false)
        setInput('')
      }
      if (onAccept) await onAccept(key)
      else toast('GitHub에 연결했어요. 공개 저장을 누르면 바로 게시됩니다.')
      if (!stored) toast('연결 정보를 저장하지 못해 이 탭에서만 사용할 수 있어요.')
      close()
    } catch (err) {
      if (err instanceof GitHubAccessError && action !== 'connect') {
        await setToken('')
        setReplace(true)
      }
      setError(err instanceof Error ? err.message : '연결에 실패했어요.')
    } finally { setBusy(false) }
  }
  return <Dialog title={name} close={close} busy={busy} className="git-panel">
    <form onSubmit={submit}>
      <div className="repo-note">
        <Globe2 size={18}/><div><strong>{repo}</strong><p>{action === 'delete'
          ? '사이트와 저장소에서 이 글을 삭제합니다. 과거 커밋에는 글이 남습니다.'
          : action === 'connect' ? '연결 후 공개 저장을 누르면 글이 바로 공개됩니다. 입력 중인 초안은 이 브라우저에만 남습니다.'
          : '저장한 글은 누구나 볼 수 있습니다. 비공개 메모는 초안으로 보관해 주세요.'}</p></div>
      </div>
      {title && <strong className="git-title">{title}</strong>}
      {file && needKey && <div className="publish-mode">
        <button type="button" disabled={busy} aria-pressed={!manual} onClick={()=>setManual(false)}>토큰으로 바로 저장</button>
        <button type="button" disabled={busy} aria-pressed={manual} onClick={()=>{setError('');setManual(true)}}>파일로 직접 올리기</button>
      </div>}
      {manual && file ? <div className="instructions upload-steps">
        <p>토큰 없이 GitHub 웹에서 새 글을 올릴 수 있습니다.</p>
        <ol>
          <li>아래 버튼으로 <b>{file.name}</b> 파일을 내려받으세요.</li>
          <li>{file.name.endsWith('.zip')
            ? <>압축을 풀고 <b>posts</b> 업로드 창에 Markdown 파일과 <b>images</b> 폴더를 함께 넣으세요.</>
            : <>GitHub에 로그인하고 <b>posts</b> 폴더의 업로드 창에 이 파일을 추가하세요.</>}</li>
          <li>파일 이름을 유지하고 <b>Commit changes</b>를 눌러 저장하세요. 배포 후 글을 확인할 때까지 이 브라우저에 초안이 남습니다.</li>
        </ol>
        <button type="button" className="secondary" onClick={file.download}><Download size={16}/>글 파일 내려받기</button>
      </div> : needKey ? <div className="instructions">
        <p>저장소에 쓰기 권한이 있는 GitHub 계정으로 연결하세요.</p>
        <ol>
          <li><a href={tokenURL} target="_blank" rel="noreferrer">세분화된 토큰 만들기 <ExternalLink size={13}/></a>에서 <b>Only select repositories</b>를 선택한 뒤 <b>latent_space</b>만 지정하세요.</li>
          <li><b>Contents</b>를 <b>Read and write</b>로 설정하고 발급받은 토큰을 입력하세요.</li>
        </ol>
        <label htmlFor="credential">GitHub 토큰</label>
        <input id="credential" type="password" autoComplete="off" spellCheck={false} required value={input} disabled={busy} onChange={e=>setInput(e.target.value)} placeholder="github_pat_…"/>
        {canRemember && <label className="remember">
          <input type="checkbox" checked={remember} disabled={busy} onChange={e=>setRemember(e.target.checked)}/>
          이 브라우저에서 연결 유지
        </label>}
        <small><LockKeyhole size={13}/>{remember
          ? '이 브라우저에 암호화해 저장합니다. 공용 컴퓨터에서는 체크를 풀어 주세요.'
          : '새로고침하거나 탭을 닫으면 연결이 해제됩니다.'}
          <a href={tokenHelp} target="_blank" rel="noreferrer">도움말</a></small>
      </div> : <div className="connected-note"><Check size={16}/>GitHub 연결됨<button type="button" disabled={busy} onClick={()=>setReplace(true)}>토큰 변경</button></div>}
      {error && <p className="error" role="alert"><CircleAlert size={16}/>{error}</p>}
      <div className="dialog-actions">
        <button className="secondary" type="button" disabled={busy} onClick={close}>취소</button>
        {manual && file ? <a className="primary" href={github + '/upload/main/posts'} rel="noreferrer" target="_blank">GitHub 업로드 열기 <ExternalLink size={15}/></a>
          : <button className={action === 'delete' ? 'danger' : 'primary'} type="submit" disabled={busy}>{busy ? '처리 중…' : name}</button>}
      </div>
    </form>
  </Dialog>
}
export function Panels({panel}: {panel:Panel}) {
  const {open} = useJournal()
  if (panel === 'search') return <SearchPanel/>
  if (panel === 'connect') return <GitDialog action="connect" close={() => open(null)}/>
  if (panel === 'profile' || panel === 'mobile') return <ProfilePanel mobile={panel === 'mobile'}/>
  if (panel === 'drafts') return <DraftsPanel/>
  return null
}
