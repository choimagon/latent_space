import {Fragment, useEffect, useState} from 'react'
import ReactMarkdown from 'react-markdown'
import breaks from 'remark-breaks'
import katex from 'rehype-katex'
import 'katex/dist/katex.min.css'
import {photoName, syntax} from './markup'
import {freshPhoto, localPhoto, publishedPhoto} from './photos'

function Photo({name,alt}: {name:string,alt:string}) {
  const [src,setSource] = useState('')
  useEffect(()=>{
    let owned = '', cancelled = false
    localPhoto(name).catch(()=>undefined).then(photo=>{
      if (cancelled) return
      if (photo) owned = URL.createObjectURL(new Blob([photo.bytes],{type:photo.type}))
      setSource(owned || publishedPhoto(name))
    })
    return ()=>{
      cancelled = true
      if (owned) URL.revokeObjectURL(owned)
    }
  },[name])
  if (!src) return <span className="muted">사진 불러오는 중…</span>
  return <img src={src} alt={alt} referrerPolicy="no-referrer" onError={()=>{
    if (src === publishedPhoto(name)) setSource(freshPhoto(name))
  }}/>
}

function Code({text,language}: {text:string,language:string}) {
  const [html,setHTML] = useState<string>()
  useEffect(()=>{
    let cancelled = false
    import('./highlight').then(({highlight})=>{
      if (!cancelled) setHTML(highlight(text,language))
    }).catch(()=>{ /* Fall back to escaped plain code. */ })
    return ()=>{ cancelled = true }
  },[text,language])
  // The only HTML here is the escaped output of the registered highlighters.
  return html ? <code className={'hljs language-'+language} dangerouslySetInnerHTML={{__html:html}}/>
    : <code className={'language-'+language}>{text}</code>
}

export function Markdown({text,inline=false}: {text:string,inline?:boolean}) {
  const Wrapper = inline ? Fragment : 'div'
  return <Wrapper {...(inline ? {} : {className:'prose'})}><ReactMarkdown skipHtml remarkPlugins={[...syntax, breaks]}
    rehypePlugins={[[katex,{trust:false, maxSize:12, maxExpand:500, errorColor:'#ffacbc'}]]} components={{
    p: ({children}) => inline ? <>{children}</> : <p>{children}</p>,
    a: ({href, children}) => href && /^(https?:\/\/|mailto:)/i.test(href)
      ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
      : href?.startsWith('#/') ? <a href={href}>{children}</a> : <span>{children}</span>,
    img: ({src,alt}) => {
      const name = typeof src === 'string' && photoName(src)
      if (name) return <Photo key={name} name={name} alt={alt ?? ''}/>
      return typeof src === 'string' && /^https:\/\//i.test(src)
        ? <img loading="lazy" referrerPolicy="no-referrer" src={src} alt={alt ?? ''}/> : <span>{alt}</span>
    },
    code: ({className,children})=>{
      const language = className?.match(/^language-([a-z0-9+#-]+)$/i)?.[1]
      return language && typeof children === 'string'
        ? <Code text={children} language={language}/> : <code>{children}</code>
    },
    table: ({children}) => <div className="table-wrap"><table>{children}</table></div>,
  }}>{text}</ReactMarkdown></Wrapper>
}
