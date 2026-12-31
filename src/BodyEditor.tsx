import {useEffect, useLayoutEffect, useRef, type RefObject} from 'react'
import {ChangeSet, Compartment, EditorState, type Extension} from '@codemirror/state'
import {dropCursor, EditorView, keymap, placeholder} from '@codemirror/view'
import {defaultKeymap, history, historyField, historyKeymap} from '@codemirror/commands'
import {Bold, Code2, Heading2, Image, ImagePlus, Italic, Link2, List, Minus, Quote, Sigma} from 'lucide-react'
import {draggedPhotos, liveMarkdown} from './live'
import {acceptedPhotos, stagePhotos, tidyPhotos} from './photos'
import {parseBody} from './markup'

const tools = [
  {icon: Heading2, label: '소제목', pre:'## ', text:'소제목', block:true},
  {icon: Bold, label:'굵게', pre:'**', post:'**', text:'굵은 글씨'},
  {icon: Italic, label:'기울임', pre:'*', post:'*', text:'기울인 글씨'},
  {icon: Quote, label:'인용', pre:'> ', text:'인용문', block:true},
  {icon: List, label:'목록', pre:'- ', text:'항목', block:true},
  {icon: Code2, label:'코드 블록', pre:'```\n', post:'\n```', text:'코드',block:true},
  {icon: Sigma, label:'수식', pre:'$$\n', post:'\n$$', text:'E = mc^2',block:true},
  {icon: Link2, label:'링크', pre:'[', post:'](https://)', text:'링크 이름'},
  {icon: Image, label:'이미지 주소', pre:'![', post:'](https://)', text:'이미지 설명'},
  {icon: Minus, label:'구분선', pre:'\n---\n', text:'',block:true},
]

function format(view:EditorView,{pre,post:end='',text,block}:typeof tools[number]) {
  const {doc,selection} = view.state
  const {from,to} = selection.main
  const selected = doc.sliceString(from,to) || text
  const prefix = block && doc.lineAt(from).from !== from ? '\n'+pre : pre
  const suffix = block && doc.lineAt(to).to !== to ? end+'\n' : end
  const start = from + prefix.length
  const url = end === '](https://)' && from !== to
  const anchor = url ? start + selected.length + 2 : start
  view.dispatch({
    changes:{from,to,insert:prefix+selected+suffix},
    selection:{anchor,head:anchor+(url ? 8 : selected.length)},scrollIntoView:true, userEvent:'input.format',
  })
  view.focus()
}

// Some browsers offer an image file, others only a fragment containing an
// image. Never inject clipboard HTML, nor replace an ordinary text selection.
function transferred(data:DataTransfer) {
  const files = Array.from(data.files)
  if (!files.length) for (const item of Array.from(data.items)) {
    const file = item.kind === 'file' && item.getAsFile()
    if (file) files.push(file)
  }
  if (files.length) return files
  const html = data.getData('text/html')
  if (!/<img\b/i.test(html)) return []
  const inert = document.createElement('template')
  inert.innerHTML = html
  const images = inert.content.querySelectorAll('img')
  if (images.length !== 1 || inert.content.textContent?.trim()) return []
  const url = images[0].getAttribute('src') ?? ''
  if (/^https:\/\/[^\s<>]+$/i.test(url)) return ['![사진](<'+url+'>)']
  const match = url.match(/^data:(image\/(?:png|jpeg|webp|gif|avif));base64,([a-z\d+/=\s]+)$/i)
  if (!match) return []
  try {
    return [new Blob([Uint8Array.from(atob(match[2]), c=>c.charCodeAt(0))],{type:match[1]})]
  } catch { return [] }
}

const permissions = new Compartment()
const editable = (disabled:boolean)=>[
  EditorState.readOnly.of(disabled), EditorView.editable.of(!disabled),
  EditorView.contentAttributes.of({'aria-label':'본문','aria-multiline':'true','aria-disabled':String(disabled),class:'editor-body'}),
]

// On narrow screens a photo's URL wraps onto a separate visual line.
// Enter from its description should not split the attachment in two.
function finishPhoto(view:EditorView) {
  const {doc,selection,readOnly} = view.state
  const {head,empty} = selection.main
  if (readOnly || view.composing || !empty) return false
  const line = doc.lineAt(head)
  if (head === line.from || !line.text.startsWith('![')) return false
  const photo = parseBody(doc.toString()).children.some(block=>block.type === 'paragraph' &&
    block.children.some(node=>node.type === 'image' && node.position?.start.offset === line.from && node.position.end.offset === line.to))
  if (!photo) return false
  const blank = line.number < doc.lines && !doc.line(line.number+1).length
  view.dispatch({changes:blank ? undefined : {from:line.to,insert:'\n'},
    selection:{anchor:line.to+1},scrollIntoView:true,userEvent:blank ? 'select' : 'input.type'})
  return true
}

function place(view:EditorView, text:string, from:number, to:number, drop:boolean, move?:{from:number,text:string}) {
  let doc = view.state.doc
  let remove = ChangeSet.empty(doc.length)
  if (move) {
    let start = move.from, end = start+move.text.length
    if (doc.sliceString(start,end) !== move.text || (from >= start && from <= end)) return
    if (doc.sliceString(end,end+2) === '\n\n') end += 2
    else if (start >= 2 && doc.sliceString(start-2,start) === '\n\n') start -= 2
    remove = ChangeSet.of({from:start,to:end},doc.length)
    doc = remove.apply(doc)
    from = to = remove.mapPos(from)
  }
  const before = doc.sliceString(Math.max(0,from-2),from)
  const after = doc.sliceString(to,to+2)
  const prefix = !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n'
  const suffix = after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n'
  const insert = prefix + text + suffix
  const changes = remove.compose(ChangeSet.of({from,to,insert},doc.length))
  view.dispatch({changes,selection:{anchor:from+prefix.length+text.length+2},scrollIntoView:true,
    userEvent:move ? 'move.drop' : drop ? 'input.drop' : 'input.paste'})
  view.focus()
}

type Props = {
  snapshot:RefObject<unknown>,
  body:string, disabled:boolean, onChange:(body:string)=>void,
  onBusy:(busy:boolean)=>void, onError:(message:string)=>void,
}

export function BodyEditor(props:Props) {
  const mount = useRef<HTMLDivElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const editor = useRef<EditorView|null>(null)
  const addFiles = useRef<(files:File[])=>void>(()=>{})
  const current = useRef(props)
  useLayoutEffect(()=>{current.current = props})
  useEffect(()=>{void tidyPhotos().catch(()=>{})},[])
  useLayoutEffect(()=>{
    const pending = new Set<{from:number,to:number}>()
    async function add(items:Blob[]|string[],pos?:number) {
      if (!items.length || view.state.readOnly) return
      const sel = view.state.selection.main
      const range = {from:pos ?? sel.from,to:pos ?? sel.to}
      pending.add(range)
      current.current.onBusy(true)
      try {
        const links = typeof items[0]==='string' ? items as string[] : await stagePhotos(items as Blob[])
        if (!editor.current) return
        pending.delete(range)
        place(view,links.join('\n\n'),range.from,range.to,pos!=null)
      } catch (error) {
        if (editor.current) current.current.onError(error instanceof Error ? error.message : '사진을 넣지 못했어요.')
      } finally {
        pending.delete(range)
        if (editor.current && !pending.size) current.current.onBusy(false)
      }
    }
    const extensions:Extension = [
      permissions.of(editable(current.current.disabled)),EditorView.lineWrapping, EditorState.tabSize.of(2),
      history(),keymap.of([{key:'Enter',run:finishPhoto},...historyKeymap,...defaultKeymap]),dropCursor(),liveMarkdown,
      placeholder('글을 쓰거나 사진을 끌어 놓으세요. 붙여넣기도 가능해요.'),
      EditorView.domEventHandlers({
        paste(event) {
          if (!event.clipboardData) return false
          const items = transferred(event.clipboardData)
          if (!items.length) return false
          void add(items)
          return true
        },
        dragover(event,view) {
          const data = event.dataTransfer
          if (!data || !(draggedPhotos.has(view) || data.types.includes('Files') || data.types.includes('text/html'))) return false
          data.dropEffect = draggedPhotos.has(view) ? 'move' : 'copy'
          return true
        },
        drop(event,view) {
          if (!event.dataTransfer) return false
          if (view.state.readOnly) return true
          const pos = view.posAtCoords({x:event.clientX,y:event.clientY},false)
          const move = draggedPhotos.get(view)
          if (move) {
            draggedPhotos.delete(view)
            place(view,move.text,pos,pos,true,move)
            return true
          }
          const items = transferred(event.dataTransfer)
          if (!items.length) return false
          void add(items,pos)
          return true
        },
      }),
      EditorView.updateListener.of(update=>{
        if (!update.docChanged) return
        // Keep the insertion point anchored even while a large file decodes.
        for (const range of pending) {
          range.from = update.changes.mapPos(range.from,-1)
          range.to = update.changes.mapPos(range.to,-1)
        }
        const body = update.state.doc.toString()
        if (body !== current.current.body) current.current.onChange(body)
      }),
    ]
    // Preserve the caret and undo history across the full-article preview.
    // The snapshot lives only as long as this editor session.
    const {snapshot,body} = current.current
    const state = snapshot.current
      ? EditorState.fromJSON(snapshot.current,{extensions},{historyField})
      : EditorState.create({doc:body,extensions})
    const view = new EditorView({parent:mount.current!,state})
    editor.current = view
    addFiles.current = files=>{void add(files)}
    return ()=>{
      snapshot.current = view.state.toJSON({historyField})
      editor.current = null
      view.destroy()
    }
  },[])
  useLayoutEffect(()=>{
    const view = editor.current
    if (view && view.state.readOnly !== props.disabled) view.dispatch({effects:permissions.reconfigure(editable(props.disabled))})
  },[props.disabled])
  useLayoutEffect(()=>{
    const view = editor.current
    if (view && props.body !== view.state.doc.toString()) view.dispatch({changes:{from:0,to:view.state.doc.length,insert:props.body}})
  },[props.body])

  return <>
    <div className="markdown-tools" role="group" aria-label="본문 서식">
      {tools.map(item=><button className="icon-btn" key={item.label} title={item.label} aria-label={item.label}
        onMouseDown={e=>e.preventDefault()} onClick={()=>format(editor.current!,item)}><item.icon size={18}/></button>)}
      <button className="icon-btn add-photo" title="사진 추가" aria-label="사진 추가"
        onMouseDown={e=>e.preventDefault()} onClick={()=>picker.current?.click()}><ImagePlus size={19}/></button>
      <input ref={picker} hidden type="file" aria-label="사진 파일" multiple accept={acceptedPhotos} onChange={e=>{
        addFiles.current(Array.from(e.target.files ?? []))
        e.target.value = ''
      }}/>
      <span>Markdown</span>
    </div>
    <div className="writing-area" ref={mount}/>
  </>
}
