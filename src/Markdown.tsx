import {createContext, Fragment, useContext, useEffect, useState, type ComponentProps} from 'react'
import ReactMarkdown, {type Components} from 'react-markdown'
import breaks from 'remark-breaks'
import katex from 'rehype-katex'
import 'katex/dist/katex.min.css'
import {externalImage, imagePresentation, photoName, syntax} from './markup'
import {freshPhoto, localPhoto, publishedPhoto} from './photos'
import {PhotoResize} from './PhotoResize'

type ImageProps = ComponentProps<'img'> & {percent:number}
const ResizeContext = createContext<((percent:number)=>void)|undefined>(undefined)

function SizedImage({src,percent,...props}:ImageProps) {
  const resize = useContext(ResizeContext)
  const [naturalWidth,setNaturalWidth] = useState<{src:string,width:number}>()
  const width = naturalWidth?.src===src ? naturalWidth?.width : undefined
  const percentLimit = percent + '%'
  const maxWidth = width ? `min(${percentLimit}, ${width * percent / 100}px)` : percentLimit
  const image = <img {...props} src={src} referrerPolicy="no-referrer"
    style={!resize && percent < 100 ? {maxWidth} : undefined}
    onLoad={event=>setNaturalWidth({src:event.currentTarget.getAttribute('src') ?? '',width:event.currentTarget.naturalWidth})}/>
  return resize ? <PhotoResize width={width} percent={percent} onResize={resize}>{image}</PhotoResize> : image
}

function Photo({name,...props}:Omit<ImageProps,'src'|'onError'> & {name:string}) {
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
  return <SizedImage {...props} src={src} onError={()=>{
    if (src === publishedPhoto(name)) setSource(freshPhoto(name))
  }}/>
}

const MarkdownImage:NonNullable<Components['img']> = ({src,alt,title})=>{
  const presentation = imagePresentation(title)
  const name = typeof src === 'string' && photoName(src)
  if (name) return <Photo key={name} name={name} alt={alt ?? ''} {...presentation}/>
  return typeof src === 'string' && externalImage(src)
    ? <SizedImage loading="lazy" src={src} alt={alt ?? ''} {...presentation}/> : <span>{alt}</span>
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

export function Markdown({text,inline=false,onImageResize}: {text:string,inline?:boolean,onImageResize?:(size:number)=>void}) {
  const Wrapper = inline ? Fragment : 'div'
  return <ResizeContext.Provider value={onImageResize}><Wrapper {...(inline ? {} : {className:'prose'})}><ReactMarkdown skipHtml remarkPlugins={[...syntax, breaks]}
    rehypePlugins={[[katex,{trust:false, maxSize:12, maxExpand:500, errorColor:'#ffacbc'}]]} components={{
    p: ({children}) => inline ? <>{children}</> : <p>{children}</p>,
    a: ({href, children}) => href && /^(https?:\/\/|mailto:)/i.test(href)
      ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
      : href?.startsWith('#/') ? <a href={href}>{children}</a> : <span>{children}</span>,
    img: MarkdownImage,
    code: ({className,children})=>{
      const language = className?.match(/^language-([a-z0-9+#-]+)$/i)?.[1]
      return language && typeof children === 'string'
        ? <Code text={children} language={language}/> : <code>{children}</code>
    },
    table: ({children}) => <div className="table-wrap"><table>{children}</table></div>,
  }}>{text}</ReactMarkdown></Wrapper></ResizeContext.Provider>
}
