import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft, Bold, CalendarDays, Check, Code2, Download, Eye, FilePenLine, Heading2,
  ImagePlus, Italic, Link2, List, Minus, PenLine, Quote, UploadCloud, X,
} from 'lucide-react'
import { assets, coverURL, useJournal } from './context'
import {
  categories, covers, emptyPost, idFor, isDay, labelDate, normalizeTags, postLink, serialize, today, validatePost,
  type Cover, type Post,
} from './model'
import { getDraft, setDraft } from './storage'
import { savePost } from './github'
import { GitDialog, Tags } from './Shared'
import { Markdown } from './Markdown'

const tools = [
  {icon: Heading2, label: '소제목', pre:'## ', text:'소제목', block:true},
  {icon: Bold, label:'굵게', pre:'**', post:'**', text:'굵은 글씨'},
  {icon: Italic, label:'기울임', pre:'*', post:'*', text:'기울인 글씨'},
  {icon: Quote, label:'인용', pre:'> ', text:'인용문', block:true},
  {icon: List, label:'목록', pre:'- ', text:'항목', block:true},
  {icon: Code2, label:'코드 블록', pre:'```\n', post:'\n```', text:'코드',block:true},
  {icon: Link2, label:'링크', pre:'[', post:'](https://)', text:'링크 이름'},
  {icon: ImagePlus, label:'이미지 주소', pre:'![', post:'](https://)', text:'이미지 설명'},
  {icon: Minus, label:'구분선', pre:'\n---\n', text:'',block:true},
]

function CoverSelector({post, change}: {post:Post, change:(key:Cover)=>void}) {
  return <div className="cover-selector">
    <span>표지</span>
    {Object.entries(covers).map(([key,label]) => <button key={key} title={label} aria-label={label}
      aria-pressed={post.cover === key} onClick={() => change(key as Cover)}>
      {key === 'none' ? <X size={18}/> : <img src={assets + key + '.webp'} alt=""/>}
      {post.cover === key && key!=='none' && <Check size={16}/>}
    </button>)}
  </div>
}

export default function Editor() {
  const {route,allPosts,posts,toast,open,updatePost,listRoute} = useJournal()
  const source = allPosts.find(p=>p.id===route.value)
  const [loaded] = useState(() => getDraft(route.value))
  const [draft,setPost] = useState<Post>(() => {
    if (loaded) return loaded.post
    if (source?.sample) return {...source, ...{id:idFor(today()), sha:undefined, sample:false, date:today(), created:new Date().toISOString()}}
    return source ?? emptyPost(route.value)
  })
  // A Markdown file uploaded in GitHub's UI leaves a draft without a blob ID.
  // Only reuse that version when every published field still matches the draft.
  const post = !draft.sha && source?.sha && !source.sample && draft.id === source.id
    && serialize(draft) === serialize(source) ? {...draft, sha:source.sha} : draft
  const [tagInput,setTagInput] = useState(post.tags.join(', '))
  const [preview,showPreview] = useState(false)
  const [publish,showPublish] = useState(false)
  const [error,setError] = useState('')
  const [status,setStatus] = useState<'saved'|'empty'|'failed'>(loaded ? 'saved' : 'empty')
  const editor = useRef<HTMLTextAreaElement>(null)
  const categoryOptions = [...new Set([...categories,...posts.map(p=>p.category)])]
  const stale = post.sha ? source?.sha !== post.sha : source?.id === post.id
  const back = source ? postLink(source) : listRoute

  useEffect(() => {
    if (post.id !== route.value && setDraft(post.id,post)) {
      history.replaceState(null,'','#/write/'+post.id)
      setStatus('saved')
    }
  },[post.id,route.value])
  function saveDraft(next:Post, manual = false) {
    const ok = setDraft(next.id,next)
    setStatus(ok ? 'saved' : 'failed')
    if (manual) toast(ok ? '이 브라우저에 초안을 저장했어요.' : '저장 공간이 부족해요. Markdown으로 내려받아 주세요.')
  }
  useEffect(()=>{
    function onSave(e:KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (!publish) saveDraft(post,true)
      }
    }
    function prevent(e:BeforeUnloadEvent) {
      if (status === 'failed') {e.preventDefault();e.returnValue = true}
    }
    window.addEventListener('keydown',onSave)
    window.addEventListener('beforeunload',prevent)
    return ()=>{window.removeEventListener('keydown',onSave);window.removeEventListener('beforeunload',prevent)}
  })
  function change(part:Partial<Post>) {
    setError('')
    const next = {...post,...part}
    setPost(next)
    saveDraft(next)
  }
  function insert({pre,post:end='',text,block}: typeof tools[number]) {
    const el = editor.current
    if (!el) return
    const {selectionStart:a,selectionEnd:b} = el
    const selected = post.body.slice(a,b) || text
    const prefix = block && a>0 && post.body[a-1] !== '\n' ? '\n'+pre : pre
    const suffix = block && b < post.body.length && post.body[b] !== '\n' ? end + '\n' : end
    const result = post.body.slice(0,a)+prefix+selected+suffix+post.body.slice(b)
    change({body:result})
    requestAnimationFrame(()=>{
      const start = a+prefix.length
      el.focus()
      if (suffix === '](https://)' && a !== b) el.setSelectionRange(start + selected.length+2,start + selected.length+10)
      else el.setSelectionRange(start,start+selected.length)
    })
  }
  function download() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([serialize(post)], {type:'text/markdown;charset=utf-8'}))
    a.download = post.id + '.md'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  }
  function prepare() {
    const clean = {...post,title:post.title.trim(), category:post.category.trim(),body:post.body.trimEnd()}
    const invalid = validatePost(clean)
    if (invalid) {setError(invalid);return}
    setPost(clean)
    saveDraft(clean)
    showPublish(true)
  }
  function copy() {
    const next = {...post, id:idFor(isDay(post.date) ? post.date : today()), sha:undefined, created:new Date().toISOString()}
    if (!setDraft(next.id,next)) {setStatus('failed');return}
    location.hash = '#/write/'+next.id
  }
  return <main className="editor narrow" id="main" tabIndex={-1}>
    <header className="editor-head">
      <a className="back" href={back}><ArrowLeft size={17}/>나가기</a>
      <div>
        <button className="text-link" onClick={()=>open('drafts')}><FilePenLine size={16}/>임시 글</button>
        <button className="secondary" aria-pressed={preview} onClick={()=>showPreview(!preview)}>
          {preview ? <><PenLine size={15}/>편집</> : <><Eye size={16}/>미리보기</>}
        </button>
        <button className="primary" onClick={prepare} disabled={!!stale}><UploadCloud size={17}/>GitHub 저장</button>
      </div>
    </header>
    {source?.sample && <p className="callout">예시를 복사한 새 글입니다. 원문은 그대로 유지됩니다.</p>}
    {stale && <div className="callout">초안과 GitHub의 원본이 다릅니다. <button onClick={copy}>새 글로 복사</button></div>}
    {error && <p className="error" role="alert">{error}</p>}
    {status === 'failed' && <p className="error" role="alert">자동 저장 실패. 글을 잃지 않도록 Markdown 파일을 내려받으세요.</p>}
    {preview ? <article className="reader preview">
      <div className="entry-meta"><span className="category">{post.category}</span><i/>{isDay(post.date) && labelDate(post.date)}</div>
      <h1>{post.title || '제목 없는 글'}</h1>
      <Tags post={post}/>
      {post.cover !== 'none' && <img className="article-art" src={coverURL(post)} alt=""/>}
      <Markdown text={post.body || '아직 작성한 내용이 없어요.'}/>
    </article> : <>
      <div className="editor-meta">
        <label><CalendarDays size={16}/><input type="date" aria-label="작성 날짜" min="1000-01-01" max="9999-12-31" value={post.date} onChange={e=>change({date:e.target.value})}/></label>
        <label>카테고리<input list="category-options" aria-label="카테고리" value={post.category} onFocus={e=>e.target.select()} onChange={e=>change({category:e.target.value})} maxLength={20}/></label>
        <datalist id="category-options">{categoryOptions.map(c=><option key={c} value={c}/>)}</datalist>
      </div>
      <input className="editor-title" value={post.title} maxLength={120} aria-label="제목" onChange={e=>change({title:e.target.value})} placeholder="제목을 입력하세요"/>
      <input className="editor-tags" value={tagInput} aria-label="태그" placeholder="# 태그를 쉼표나 띄어쓰기로 구분하세요" onChange={e=>{
        setTagInput(e.target.value)
        change({tags:normalizeTags(e.target.value)})
      }}/>
      <CoverSelector post={post} change={cover => change({cover})}/>
      <div className="markdown-tools">
        {tools.map((item)=> <button className="icon-btn" key={item.label} title={item.label} aria-label={item.label}
          onMouseDown={e=>e.preventDefault()} onClick={()=>insert(item)}><item.icon size={18}/></button>)}
        <span>Markdown</span>
      </div>
      <textarea ref={editor} aria-label="본문" className="editor-body" value={post.body} onChange={e=>change({body:e.target.value})}
        placeholder="오늘 떠오른 생각이나 새로 배운 것을 적어 보세요."/>
    </>}
    <div className="editor-bottom">
      <span>{post.body.length.toLocaleString()}자</span>
      <span className="draft-state">{status==='saved' ? '이 브라우저에 자동 저장됨' : status==='failed' ? '저장 실패' : '이 브라우저에만 임시 저장'}</span>
      <button className="icon-btn" title="Markdown 내려받기" aria-label="Markdown 내려받기" onClick={download}><Download size={18}/></button>
      <button className="secondary" onClick={()=>saveDraft(post,true)}>임시 저장</button>
    </div>
    {publish && <GitDialog title={post.title} action="publish" file={!post.sha ? {name: post.id + '.md', download} : undefined}
      close={()=>showPublish(false)} onAccept={async key=>updatePost(await savePost(key,post))}/>}
  </main>
}
