import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowUpRight, Hash, Minus, Network, PenLine, Plus, Scan, Search, X } from 'lucide-react'
import { select } from 'd3-selection'
import { drag } from 'd3-drag'
import { zoom, zoomIdentity, zoomTransform, type D3ZoomEvent } from 'd3-zoom'
import { useJournal } from './context'
import { shortDate, tagLink } from './model'
import { labelPositions, layout, makeGraph, type Graph, type GraphNode, type Point } from './graph'
import { Empty, TagName } from './Shared'
import './graph.css'

type Highlight = (node?:GraphNode)=>void
function GraphView({graph, focus, highlight, matches}: {
  graph:Graph, focus?:GraphNode, highlight:Highlight, matches?:Set<number>
}) {
  const svg = useRef<SVGSVGElement>(null)
  const [size,resize] = useState({width:0,height:0})
  const [view,setView] = useState(zoomIdentity)
  const [moved,setMoved] = useState(new Map<number,Point>())
  const {width,height} = size
  const points = useMemo(()=>layout(graph,width,height),[graph,width,height])
  const camera = useMemo(()=>zoom<SVGSVGElement,unknown>().scaleExtent([.5,5]).clickDistance(4)
    .on('zoom',(e:D3ZoomEvent<SVGSVGElement,unknown>)=>setView(e.transform)),[])

  useLayoutEffect(()=>{
    const el = svg.current!
    const measure = () => resize({width:el.clientWidth,height:el.clientHeight})
    const observer = new ResizeObserver(measure)
    measure()
    observer.observe(el)
    const canvas = select(el).call(camera).on('dblclick.zoom',null)
    return () => {observer.disconnect();canvas.on('.zoom',null)}
  },[camera])
  useLayoutEffect(()=>{
    const el = svg.current!
    setMoved(new Map())
    select(el).call(camera.transform,zoomIdentity)
    const move = drag<SVGAElement,GraphNode>().container(()=>el).clickDistance(4)
      .on('drag',(event,node)=>{
        const k = zoomTransform(el).k
        setMoved(previous=>{
          const p = previous.get(node.index) ?? points[node.index]
          return new Map(previous).set(node.index,{x:p.x+event.dx/k,y:p.y+event.dy/k})
        })
      })
    const links = select(el).selectAll<SVGAElement,GraphNode>('a').data(graph.nodes).call(move)
    return ()=>{links.on('.drag',null)}
  },[camera,graph,points])
  function reset() {
    setMoved(new Map())
    select(svg.current!).call(camera.transform,zoomIdentity)
  }
  function scale(by:number) {
    select(svg.current!).call(camera.scaleBy,by)
  }
  const related = focus ? new Set([focus.index,...focus.neighbors]) : matches
  const nodes = points.map((point,i)=>{
    const node = graph.nodes[i]
    const p = moved.get(i) ?? point
    const active = focus?.index === i
    const r = node.kind === 'tag' ? 5.5+Math.min(8,Math.sqrt(node.neighbors.length-1)*2.4) : 4.7
    return {...node, x:view.applyX(p.x), y:view.applyY(p.y), active, muted:!!related && !related.has(i),
      radius:r*Math.min(1.5,Math.sqrt(view.k))}
  })
  const labels = labelPositions(nodes,width,height,view.k)
  return <div className="graph-pane">
    <svg ref={svg} className="network" aria-label="글과 태그의 연결 그래프" role="group"
      onClick={e=>{if (e.target===e.currentTarget && focus) location.hash='#/tags'}}>
      {nodes.length > 0 && <g className="graph-edges" aria-hidden="true">
        {graph.edges.map(([from,to])=>{
          const a = nodes[from], b = nodes[to]
          const state = a.muted || b.muted ? 'muted' : related ? 'lit' : ''
          return <line key={from+'-'+to} className={state} x1={a.x} y1={a.y} x2={b.x} y2={b.y}/>
        })}
      </g>}
      {nodes.map(node=>{
        const {index,kind,x,y,radius,muted,active} = node
        const label = labels.get(index)
        const name = (kind === 'tag' ? '#' : '') + node.label
        return <a key={node.href} href={node.href}
          className={'graph-node '+kind+(muted ? ' muted' : active ? ' active' : '')}
          aria-label={name} onMouseEnter={()=>highlight(graph.nodes[index])} onMouseLeave={()=>highlight(undefined)}
          onFocus={()=>highlight(graph.nodes[index])} onBlur={()=>highlight(undefined)} onClick={()=>highlight(undefined)}>
          <title>{name}</title>
          <g transform={`translate(${x},${y})`} aria-hidden="true">
            <circle r={Math.max(radius+6,15)} fill="transparent"/>
            <circle className="halo" r={radius+5}/>
            <circle className="dot" r={radius+(active ? 1.5 : 0)}/>
            {label && <text x={label.x} y={label.y} dy=".34em" textAnchor="middle">
              {kind==='tag' && <tspan className="tag-hash">#</tspan>}{label.text}
            </text>}
          </g>
        </a>
      })}
    </svg>
    <div className="graph-controls">
      <button className="icon-btn" onClick={()=>scale(.8)} disabled={view.k<=.5} title="축소" aria-label="축소"><Minus size={16}/></button>
      <button className="icon-btn" onClick={()=>scale(1.25)} disabled={view.k>=5} title="확대" aria-label="확대"><Plus size={16}/></button>
      <button className="icon-btn" onClick={reset} title="처음 위치로" aria-label="처음 위치로"><Scan size={17}/></button>
    </div>
    {focus && <div className="graph-caption">{focus.kind==='tag'
      ? <><TagName tag={focus.label}/> · 글 {focus.neighbors.length}개</> : focus.label}</div>}
  </div>
}

export default function TagGraph() {
  const {posts,route,write} = useJournal()
  const graph = useMemo(()=>makeGraph(posts),[posts])
  const selected = graph.tags.get(route.value)
  const [hover,highlight] = useState<GraphNode>()
  const [query,setQuery] = useState('')
  const filter = query.trim().replace(/^#/,'').normalize().toLowerCase()
  const topics = graph.topics.filter(node=>node.label.normalize().toLowerCase().includes(filter))
  const matches = !selected && filter ? new Set(topics.flatMap(node=>[node.index,...node.neighbors])) : undefined
  const focus = hover ?? selected
  const related = new Set(selected?.neighbors.flatMap(i=>graph.nodes[i].neighbors))
  useEffect(()=>{
    highlight(undefined)
    if (!selected) return
    function back(e:KeyboardEvent) {
      if (e.key==='Escape' && !document.querySelector('dialog[open]')) location.hash='#/tags'
    }
    window.addEventListener('keydown',back)
    return ()=>window.removeEventListener('keydown',back)
  },[selected,graph])
  return <main className="wrap graph-page" id="main" tabIndex={-1}>
    <header className="graph-heading">
      <h1>태그 그래프</h1>
      <div className="graph-legend">
        <span>태그 <b>{graph.tags.size}</b></span>
        <span>글 <b>{graph.nodes.length-graph.tags.size}</b></span>
      </div>
    </header>
    {!graph.tags.size ? <Empty heading="h2" icon={<Network size={29}/>} title="아직 연결된 태그가 없어요">
      <p>글에 태그를 붙여 공개하면 여기에 연결이 생겨요.</p>
      <button className="primary" onClick={()=>write()}><PenLine size={16}/>글쓰기</button>
    </Empty> : <div className="graph-layout">
      <GraphView graph={graph} focus={focus} matches={matches} highlight={highlight}/>
      <aside className="graph-sidebar" aria-label="태그 탐색" key={route.value}>
        {selected ? <>
          <a href="#/tags" className="graph-back"><ArrowLeft size={15}/>전체 태그</a>
          <h2><TagName tag={selected.label}/> <small>{selected.neighbors.length}</small></h2>
          <div className="linked-articles">
            {selected.neighbors.map(i=>{
              const node = graph.nodes[i]
              return <a href={node.href} key={node.href} onMouseEnter={()=>highlight(node)} onMouseLeave={()=>highlight(undefined)}>
                {node.date && <time dateTime={node.date}>{shortDate(node.date)}</time>}{node.label}
              </a>
            })}
          </div>
          <a href={tagLink(selected.label)} className="text-link">글 목록 보기<ArrowUpRight size={15}/></a>
          {related.size>1 && <>
            <h3>함께 쓰인 태그</h3>
            <div className="related-tags">{graph.topics.filter(t=>t!==selected && related.has(t.index)).map(t=>
              <a key={t.href} href={t.href}><TagName tag={t.label}/></a>)}</div>
          </>}
        </> : <>
          <div className="topic-search">
            <Search size={17}/><input type="search" aria-label="태그 검색" placeholder="태그 검색" value={query}
              onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{
                if (e.key==='Escape') setQuery('')
                if (e.key==='Enter' && !e.nativeEvent.isComposing && topics.length) location.hash=topics[0].href
              }}/>
            {query && <button className="icon-btn" aria-label="태그 검색 지우기" onClick={()=>setQuery('')}><X size={16}/></button>}
          </div>
          {route.value && <p className="muted">이 태그가 달린 글을 찾을 수 없어요.</p>}
          <div className="topic-list">
            {topics.map(t=><a key={t.href} href={t.href} className={focus===t ? 'active' : ''}
              onMouseEnter={()=>highlight(t)} onMouseLeave={()=>highlight(undefined)} onFocus={()=>highlight(t)} onBlur={()=>highlight(undefined)}>
              <Hash size={15}/>{t.label}<span>{t.neighbors.length}</span>
            </a>)}
            {!topics.length && <p className="muted" role="status">일치하는 태그가 없어요.</p>}
          </div>
        </>}
      </aside>
    </div>}
  </main>
}
