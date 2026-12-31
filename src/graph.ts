import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationNodeDatum } from 'd3-force'
import { graphLink, postLink, type Post } from './model'

export type GraphNode = {
  index: number
  kind: 'tag' | 'post'
  label: string
  href: string
  date?: string
  neighbors: number[]
}

export function makeGraph(posts: Post[]) {
  const nodes: GraphNode[] = []
  const tags = new Map<string, GraphNode>()
  const edges: [number, number][] = []
  function add(kind: GraphNode['kind'], label: string, href: string) {
    const node: GraphNode = {index:nodes.length, kind, label, href, neighbors:[]}
    nodes.push(node)
    return node
  }
  for (const post of posts) {
    if (!post.tags.length) continue
    const article = add('post', post.title, postLink(post))
    article.date = post.date
    for (const tag of new Set(post.tags)) {
      const topic = tags.get(tag) ?? add('tag', tag, graphLink(tag))
      tags.set(tag,topic)
      topic.neighbors.push(article.index)
      article.neighbors.push(topic.index)
      edges.push([article.index,topic.index])
    }
  }
  const topics = [...tags.values()].sort((a,b)=>b.neighbors.length - a.neighbors.length || a.label.localeCompare(b.label,'ko'))
  return {nodes, edges, tags, topics}
}
export type Graph = ReturnType<typeof makeGraph>
export type Point = {x:number, y:number}

// Only run the force simulation when the article data or viewport changes.
// D3 mutates its inputs, so selection and zoom use a separate, stable graph.
export function layout(graph: Graph, width:number, height:number): Point[] {
  const points: SimulationNodeDatum[] = graph.nodes.map(()=>({}))
  if (!points.length || !width || !height) return []
  const links = graph.edges.map(([source,target])=>({source,target}))
  const ratio = Math.max(.5, Math.min(width / height,2))
  const steps = points.length < 150 ? 190 : points.length < 500 ? 100 : 55
  forceSimulation(points).stop()
    .force('link', forceLink(links).distance(88).strength(.84))
    .force('charge', forceManyBody().strength(-420).distanceMax(400))
    .force('x', forceX().strength(.05 / ratio))
    .force('y', forceY().strength(.05 * ratio))
    .force('collide', forceCollide(38))
    .alphaDecay(1 - Math.pow(.002,1/steps)).tick(steps)

  function fit(axis:'x'|'y', length:number, padding:number) {
    const values = points.map(p=>p[axis]!)
    const min = Math.min(...values)
    const max = Math.max(...values)
    const scale = Math.min(1.8, Math.max(1,length - padding*2) / Math.max(max-min,1))
    return (v:number) => length/2 + (v - (min+max)/2) * scale
  }
  const x = fit('x',width,width < 500 ? 32 : 62)
  const y = fit('y',height-30,44)
  return points.map(p=>({x:x(p.x!), y:y(p.y!)}))
}

type ScreenNode = GraphNode & Point & {radius:number}
type Box = {x:number,y:number,w:number,h:number}

function shorten(label:string, limit:number) {
  const letters = Array.from(label)
  return letters.length > limit ? letters.slice(0,limit-1).join('') + '…' : label
}

// Reserve the dots first, then place tag names before titles. Zooming in
// makes more room for titles without increasing the text size.
export function labelPositions(nodes: ScreenNode[], width:number, height:number, zoom:number) {
  const labels = new Map<number, Point & {text:string}>()
  const visible = nodes.filter(p=>p.x>0 && p.y>0 && p.x<width && p.y<height)
  const taken: Box[] = visible.map(p=>({x:p.x,y:p.y,w:p.radius+2,h:p.radius+2}))
  const priority = (n:ScreenNode) => (n.kind==='tag' ? 100 : 0) + n.neighbors.length
  visible.sort((a,b)=>priority(b)-priority(a))
  for (const node of visible) {
    const isTag = node.kind==='tag'
    if (!isTag && (zoom < .85 || (width < 500 && visible.length>8 && zoom < 1.3))) continue
    const text = (isTag ? '#' : '') + shorten(node.label, width>650 || zoom>1.3 ? 24 : 14)
    const size = isTag ? 13 : 12
    const w = Array.from(text).reduce((sum,c)=>sum + (c.charCodeAt(0)<128 ? .6 : .94),0) * size / 2 + 5
    const h = size/2 + 4
    const dy = node.radius + h + 5
    const dx = node.radius + w + 6
    const x = Math.max(w+3,Math.min(node.x,width-w-3))
    const choices = [
      {x,y:node.y+dy}, {x,y:node.y-dy}, {x:node.x+dx,y:node.y}, {x:node.x-dx,y:node.y},
      {x:x-w*.7,y:node.y-dy}, {x:x+w*.7,y:node.y-dy},
      {x:x-w*.7,y:node.y+dy}, {x:x+w*.7,y:node.y+dy},
    ]
    const position = choices.find(p=>p.x>=w && p.x<=width-w && p.y>=h && p.y<=height-h
      && !taken.some(b=>Math.abs(b.x-p.x) < w+b.w && Math.abs(b.y-p.y) < h+b.h))
    if (position) {
      taken.push({...position,w,h})
      labels.set(node.index,{x:position.x-node.x, y:position.y-node.y,text})
    }
  }
  return labels
}
