import {transaction} from './database'
import { useEffect, useRef, useState } from 'react'
import { repo } from './model'

const database = 'latent-space:github'
const table = 'connections'
type Credential = { key:CryptoKey, iv:Uint8Array<ArrayBuffer>, encrypted:ArrayBuffer }
type Session = { token:string, remembered:boolean }
const disconnected: Session = {token:'',remembered:false}
export const canRemember = window.isSecureContext && window.self === window.top && location.protocol !== 'file:'
  && !!crypto.subtle && 'indexedDB' in window

// The browser structured-clones the non-exportable key. Code running on the
// same origin can still use it, so the writer can opt out on shared machines.
async function remember(token:string) {
  const key = await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt'])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const encrypted = await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(token))
  await transaction(database,table,'readwrite',store=>store.put({key,iv,encrypted},repo))
}
async function readConnection():Promise<Session> {
  if (!canRemember) return disconnected
  const entry = await transaction<Credential|undefined>(database,table,'readonly',store=>store.get(repo))
  if (!entry) return disconnected
  const clear = await crypto.subtle.decrypt({name:'AES-GCM',iv:entry.iv},entry.key,entry.encrypted)
  return {token:new TextDecoder().decode(clear),remembered:true}
}

export function useConnection() {
  const [session,change] = useState(disconnected)
  const [restoring,setRestoring] = useState(canRemember)
  const current = useRef(disconnected)
  const version = useRef(0)
  const channel = useRef<BroadcastChannel | null>(null)
  function apply(next:Session) {
    current.current = next
    change(next)
    setRestoring(false)
  }
  useEffect(()=>{
    async function restore() {
      const start = ++version.current
      const next = await readConnection().catch(()=>disconnected)
      if (start===version.current) apply(next)
    }
    function onShow(e:PageTransitionEvent) {
      if (e.persisted && current.current.remembered) void restore()
    }
    if (canRemember && 'BroadcastChannel' in window) {
      channel.current = new BroadcastChannel(database)
      channel.current.onmessage = restore
    }
    void restore()
    window.addEventListener('pageshow',onShow)
    return () => {
      version.current++
      channel.current?.close()
      channel.current=null
      window.removeEventListener('pageshow',onShow)
    }
  },[])

  async function setToken(token:string, keep=false) {
    const start = ++version.current
    const previous = current.current
    let success = true
    const save = !!token && keep && canRemember
    try {
      if (save) await remember(token)
      else if (previous.remembered) await transaction(database,table,'readwrite',store=>store.delete(repo))
    } catch { success=false }
    if (start!==version.current) return false
    apply({token,remembered:save && success})
    // Other tabs read their own local copy. Never broadcast the token.
    if (success && (save || previous.remembered)) channel.current?.postMessage('changed')
    return success
  }
  return {...session,restoring,setToken}
}
