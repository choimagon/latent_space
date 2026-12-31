import {createRoot, type Root} from 'react-dom/client'
import {StateEffect, StateField, type EditorState, type Range} from '@codemirror/state'
import {Decoration, EditorView, WidgetType, type DecorationSet} from '@codemirror/view'
import {isolateHistory} from '@codemirror/commands'
import type {Image, Nodes} from 'mdast'
import {externalImage, imagePresentation, imageSizes, parseBody, photoName, resizeImage} from './markup'
import {Markdown} from './Markdown'

const roots = new WeakMap<HTMLElement,Root>()
export const draggedPhotos = new WeakMap<EditorView,{from:number,text:string}>()

// A widget changes only the display. Copy, undo and storage still use Markdown.
class Rendered extends WidgetType {
  constructor(readonly text:string, readonly block:boolean, readonly image?:Image) { super() }
  eq(other:Rendered) { return other.text === this.text && other.block === this.block }
  ignoreEvent(e:Event) { return !['dragover','dragleave','drop'].includes(e.type) }
  toDOM(view:EditorView) {
    const el = document.createElement(this.block ? 'div' : 'span')
    el.className = this.block ? 'rendered-block' : 'rendered-inline prose'
    el.title = '원문 편집'
    el.contentEditable = 'false'
    el.addEventListener('load',()=>view.requestMeasure(),true)
    const root = createRoot(el)
    roots.set(el,root)
    this.render(el,view,root)
    return el
  }
  updateDOM(el:HTMLElement, view:EditorView, previous:Rendered) {
    const root = roots.get(el)
    if (!root || !this.image || this.block !== previous.block || this.image.url !== previous.image?.url) return false
    this.render(el,view,root)
    return true
  }
  private render(el:HTMLElement, view:EditorView, root:Root) {
    const edit = (event:MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('.photo-size')) return
      event.preventDefault()
      if (view.state.readOnly) return
      const start = view.posAtDOM(el)
      let offset = this.text.startsWith('![') ? 2 : this.text.startsWith('$') ? 1 : 0
      // Land on the clicked line of a fenced block, skipping its opening marker.
      const code = el.querySelector('pre code')
      if (code && /^(```|~~~)/.test(this.text)) {
        const lineHeight = parseFloat(getComputedStyle(code).lineHeight)
        const lines = this.text.split('\n')
        const index = Math.max(1,Math.min(lines.length-2,1+Math.floor((event.clientY-code.getBoundingClientRect().top)/lineHeight)))
        offset = lines.slice(0,index).join('\n').length + 1
      } else if (this.text.startsWith('$$\n')) offset = 3
      view.dispatch({selection:{anchor:Math.min(start+offset,start+this.text.length)},scrollIntoView:true})
      view.focus()
    }
    if (this.text.startsWith('![')) {
      el.title = '끌어서 이동 · 클릭해서 설명 편집'
      el.ondragstart = e=>{
        if (view.state.readOnly || !e.dataTransfer) return
        e.dataTransfer.effectAllowed = 'copyMove'
        e.dataTransfer.setData('text/plain',this.text)
        draggedPhotos.set(view,{from:view.posAtDOM(el),text:this.text})
      }
      el.ondragend = ()=>{draggedPhotos.delete(view)}
    } else el.onmousedown = e=>e.preventDefault()
    el.onclick = edit
    const image = this.image
    root.render(<>
      <Markdown text={this.text} inline={!this.block}/>
      {image && <label className="photo-size">사진 크기
        <select aria-label="사진 크기" value={imagePresentation(image.title).percent} onChange={event=>{
          const percent = imageSizes.find(size=>String(size)===event.target.value)
          if (!percent || view.state.readOnly) return
          const from = view.posAtDOM(el)
          const to = from + this.text.length
          if (view.state.sliceDoc(from,to) !== this.text) return
          view.dispatch({
            changes:{from,to,insert:resizeImage(image,percent)},
            annotations:isolateHistory.of('full'),
            userEvent:'input.format',
          })
        }}>
          {imageSizes.map(size=><option key={size} value={size}>{size===100 ? '기본' : size+'%'}</option>)}
        </select>
      </label>}
    </>)
  }
  destroy(el:HTMLElement) {
    const root = roots.get(el)
    if (root) queueMicrotask(()=>root.unmount())
    roots.delete(el)
  }
}

const focus = StateEffect.define<boolean>()
type Display = {decorations:DecorationSet, from:number, to:number}
function display(state:EditorState, focused:boolean):Display {
  const {doc,selection} = state
  const from = focused ? doc.lineAt(selection.main.from).from : -1
  const to = focused ? doc.lineAt(selection.main.to).to : -1
  const parts:Range<Decoration>[] = []
  function hide(a:number,b:number) {
    if (a < b) parts.push(Decoration.replace({}).range(a,b))
  }
  function line(at:number, name:string, attrs:Record<string,string>={}) {
    parts.push(Decoration.line({attributes:{class:name,...attrs}}).range(at))
  }
  function visit(node:Nodes) {
    const a = node.position?.start.offset, b = node.position?.end.offset
    if (a === undefined || b === undefined || a >= b) return
    const first = doc.lineAt(a), last = doc.lineAt(b)
    const editing = from <= last.to && to >= first.from
    switch (node.type) {
      case 'math': case 'code': case 'table': case 'thematicBreak': case 'image': case 'inlineMath': {
        if (!editing) {
          const block = first.from === a && last.to === b && (node.type !== 'inlineMath' || first.text.startsWith('$$'))
          const image = node.type === 'image' && (photoName(node.url) || externalImage(node.url)) ? node : undefined
          const widget = new Rendered(doc.sliceString(a,b),block,image)
          parts.push(Decoration.replace({widget,block,inclusive:block}).range(a,b))
        } else if (node.type === 'code' || node.type === 'math' || node.type === 'table') {
          for (let i=first.number;i<=last.number;i++) line(doc.line(i).from,'source-block')
        }
        return
      }
      case 'heading': {
        line(first.from,'source-heading heading-'+node.depth,{role:'heading','aria-level':String(node.depth)})
        if (editing) return
        hide(a,node.children[0]?.position?.start.offset ?? b)
        hide(node.children.at(-1)?.position?.end.offset ?? b,b)
        break
      }
      case 'blockquote': {
        for (let i=first.number;i<=last.number;i++) {
          const l = doc.line(i)
          line(l.from,'source-quote')
          if (l.from <= to && l.to >= from) continue
          const prefix = l.text.match(/^\s*>+\s?/)?.[0]
          if (prefix) hide(l.from,l.from+prefix.length)
        }
        break
      }
      case 'listItem': {
        if (first.from <= to && first.to >= from) break
        const marker = doc.sliceString(a,first.to).match(/^([-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?/)
        if (!marker) break
        const bullet = marker[2] ? (node.checked ? '☑' : '☐') : marker[1].length === 1 ? '•' : marker[1]
        line(first.from,'source-list',{'data-marker':bullet})
        hide(a,a+marker[0].length)
        break
      }
      case 'strong': case 'emphasis': case 'delete': case 'link': case 'inlineCode': {
        if (editing) return
        const ticks = node.type==='inlineCode' ? doc.sliceString(a,b).match(/^`+/)?.[0].length ?? 1 : 0
        const start = node.type==='inlineCode' ? a+ticks : node.children[0]?.position?.start.offset ?? a
        const end = node.type==='inlineCode' ? b-ticks : node.children.at(-1)?.position?.end.offset ?? b
        if (start >= end) return
        hide(a,start)
        hide(end,b)
        parts.push(Decoration.mark({class:'source-'+node.type}).range(start,end))
        break
      }
    }
    if ('children' in node) node.children.forEach(visit)
  }
  visit(parseBody(doc.toString()))
  return {decorations:Decoration.set(parts,true),from,to}
}

const rendered = StateField.define<Display>({
  create:state=>display(state,false),
  update(prev,tr) {
    const focused = tr.effects.find(e=>e.is(focus))?.value ?? (prev.from >= 0)
    if (!tr.docChanged && focused === (prev.from >= 0)) {
      const sel = tr.newSelection.main
      if (!focused || (tr.newDoc.lineAt(sel.from).from===prev.from && tr.newDoc.lineAt(sel.to).to===prev.to)) return prev
    }
    // Keep the composing line untouched. Only parse again when leaving it,
    // changing the line structure, or editing beyond the current line.
    if (tr.docChanged && focused && prev.from >= 0 && tr.startState.doc.lines === tr.newDoc.lines) {
      let local = true
      tr.changes.iterChangedRanges((a,b)=>{ if (a < prev.from || b > prev.to) local = false })
      const end = tr.changes.mapPos(prev.to,1)
      if (local && tr.newSelection.main.from >= prev.from && tr.newSelection.main.to <= end &&
        tr.newDoc.lineAt(prev.from).to === end) {
        return {from:prev.from,to:end,decorations:prev.decorations.map(tr.changes)}
      }
    }
    return display(tr.state,focused)
  },
  provide:field=>EditorView.decorations.from(field,d=>d.decorations),
})

export const liveMarkdown = [rendered,EditorView.focusChangeEffect.of((_,active)=>focus.of(active))]
