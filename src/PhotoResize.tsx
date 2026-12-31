import {useRef, useState, type ReactNode} from 'react'
import {minImageSize} from './markup'

type Drag = {pointer:number, startX:number, fullWidth:number}
const clamp = (percent:number) => Math.min(100,Math.max(minImageSize,Math.round(percent)))

export function PhotoResize({width, percent, onResize, children}:{
  width?:number
  percent:number
  onResize:(size:number)=>void
  children:ReactNode
}) {
  const frame = useRef<HTMLSpanElement>(null)
  const drag = useRef<Drag|null>(null)
  const [preview,setPreview] = useState<number|null>(null)
  const size = preview ?? percent
  // The photo stays centered, so both edges move when the width changes.
  const at = (start:Drag,x:number) => clamp(percent + (x-start.startX) * 200 / start.fullWidth)
  const stop = () => {
    drag.current = null
    setPreview(null)
  }

  return <span ref={frame} className="photo-frame" style={width ? {width:`min(${size}%, ${width * size / 100}px)`} : undefined}>
    {children}
    {width && <span className="photo-resize" role="slider" tabIndex={0} aria-label="사진 크기"
      aria-valuemin={minImageSize} aria-valuemax={100} aria-valuenow={size} aria-valuetext={size+'%'}
      title="모서리를 끌어서 사진 크기 조절" data-resizing={preview!==null ? '' : undefined}
      onPointerDown={event=>{
        if (event.button !== 0 || drag.current) return
        const bounds = frame.current!.getBoundingClientRect()
        if (!bounds.width) return
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = {pointer:event.pointerId,startX:event.clientX,fullWidth:bounds.width*100/percent}
        setPreview(percent)
      }}
      onPointerMove={event=>{
        const start = drag.current
        if (start && start.pointer===event.pointerId) setPreview(at(start,event.clientX))
      }}
      onPointerUp={event=>{
        const start = drag.current
        if (!start || start.pointer!==event.pointerId) return
        const next = at(start,event.clientX)
        stop()
        if (next!==percent) onResize(next)
      }}
      onLostPointerCapture={event=>{ if (drag.current?.pointer===event.pointerId) stop() }}
      onKeyDown={event=>{
        let next:number
        switch (event.key) {
          case 'ArrowLeft': case 'ArrowDown': next = percent - 5; break
          case 'ArrowRight': case 'ArrowUp': next = percent + 5; break
          case 'Home': next = minImageSize; break
          case 'End': next = 100; break
          default: return
        }
        event.preventDefault()
        if (next!==percent) onResize(clamp(next))
      }}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none">
        <path d="m2 12 10-10M6 13l7-7m-3 8 4-4" stroke="currentColor" strokeLinecap="round"/>
      </svg>
      {preview!==null && <span className="photo-resize-value" aria-hidden="true">{size}%</span>}
    </span>}
  </span>
}
