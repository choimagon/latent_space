import ReactMarkdown from 'react-markdown'
import gfm from 'remark-gfm'
import breaks from 'remark-breaks'

export function Markdown({text}: {text:string}) {
  return <div className="prose"><ReactMarkdown skipHtml remarkPlugins={[gfm, breaks]} components={{
    a: ({href, children}) => href && /^(https?:\/\/|mailto:)/i.test(href)
      ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
      : href?.startsWith('#/') ? <a href={href}>{children}</a> : <span>{children}</span>,
    img: ({src,alt}) => typeof src === 'string' && /^https:\/\//i.test(src)
      ? <img loading="lazy" referrerPolicy="no-referrer" src={src} alt={alt ?? ''}/> : <span>{alt}</span>,
    table: ({children}) => <div className="table-wrap"><table>{children}</table></div>,
  }}>{text}</ReactMarkdown></div>
}
