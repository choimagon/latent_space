import { useState } from 'react'
import { ArrowLeft, ArrowUpRight, ChevronLeft, ChevronRight, Link2, PenLine, Trash2 } from 'lucide-react'
import { categoryLink, github, labelDate, postLink, site, type Post } from './model'
import { coverURL, useJournal } from './context'
import { BookmarkButton, Empty, GitDialog, Tags } from './Shared'
import { deletePost } from './github'
import { Markdown } from './Markdown'
import published from 'virtual:posts'

export default function Reader({post}: {post?:Post}) {
  const {posts, toast, listRoute, updatePost, refresh, refreshing} = useJournal()
  const [deleting,setDeleting] = useState(false)
  const [share,setShare] = useState('')
  if (!post) return <main id="main" className="narrow reader" tabIndex={-1}>
    <Empty title="글을 찾을 수 없어요"><p>방금 저장한 글이라면 GitHub에서 불러와 보세요.</p>
      <button className="secondary" disabled={refreshing} onClick={refresh}>{refreshing ? '불러오는 중…' : 'GitHub에서 최신 글 불러오기'}</button>
      <a className="text-link" href="#/">홈으로</a>
    </Empty>
  </main>
  const index = posts.findIndex(p => p.id === post.id)
  const older = index < 0 ? null : posts[index+1]
  const newer = index < 0 ? null : posts[index-1]
  async function copyLink(p: Post) {
    const permanent = published.some(post => post.id === p.id)
    const url = import.meta.env.DEV ? location.href : site + (permanent ? 'p/'+p.id+'/' : postLink(p))
    try {
      await navigator.clipboard.writeText(url)
      toast('글 링크를 복사했어요.')
    } catch { setShare(url) }
  }
  return <main id="main" className="narrow reader" tabIndex={-1}>
    <div className="reader-nav">
      <a href={listRoute}><ArrowLeft size={17}/>목록으로</a>
      <button onClick={() => copyLink(post)}><Link2 size={17}/>링크 복사</button>
      <a href={'#/write/' + post.id}><PenLine size={16}/>{post.sample ? '복사해서 쓰기' : '수정'}</a>
    </div>
    {share && <input className="share-field" readOnly value={share} onFocus={e=>e.target.select()} aria-label="글 링크"/>}
    <article>
      <div className="entry-meta">
        <a className="category" href={categoryLink(post.category)}>{post.category}</a><i/>
        <a href={'#/day/'+post.date}>{labelDate(post.date)}</a>
        {post.sample && <span className="sample">예시 글</span>}
      </div>
      <h1>{post.title}</h1>
      <Tags post={post}/>
      {post.cover !== 'none' && <img className="article-art" src={coverURL(post)} alt=""/>}
      <Markdown text={post.body}/>
      <div className="article-tools">
        <BookmarkButton post={post} withText/>
        <a href={github + '/blob/main/posts/' + post.id + '.md'} target="_blank" rel="noreferrer">GitHub 원문 <ArrowUpRight size={15}/></a>
        {!post.sample && <button onClick={()=>setDeleting(true)}><Trash2 size={15}/>삭제</button>}
      </div>
    </article>
    <div className="reader-pages">
      {older && <a href={postLink(older)}><small><ChevronLeft size={16}/>이전 글</small>{older.title}</a>}
      {newer && <a className="newer" href={postLink(newer)}><small>다음 글<ChevronRight size={16}/></small>{newer.title}</a>}
    </div>
    {deleting && <GitDialog action="delete" title={post.title} close={()=>setDeleting(false)} onAccept={async key => {
      await deletePost(key, post)
      updatePost(post,true)
    }}/>}
  </main>
}
