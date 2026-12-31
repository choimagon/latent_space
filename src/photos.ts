import {transaction} from './database'
import {photoNames} from './markup'
import {repo, serialize, type Post} from './model'
import {getDrafts, load, type Pending} from './storage'

const database = 'latent-space:photos'
const table = 'files'
const maxSize = 20 * 1024 * 1024
const formats = {png:'image/png', jpg:'image/jpeg', webp:'image/webp', gif:'image/gif', avif:'image/avif'}
export const acceptedPhotos = Object.values(formats).join(',')
type Photo = {bytes:ArrayBuffer, type:string, added:number}

function format(header:Uint8Array) {
  const signature = String.fromCharCode(...header)
  if (signature.startsWith('\x89PNG\r\n\x1a\n')) return 'png'
  if (signature.startsWith('\xff\xd8\xff')) return 'jpg'
  if (/^GIF8[79]a/.test(signature)) return 'gif'
  if (signature.startsWith('RIFF') && signature.slice(8,12) === 'WEBP') return 'webp'
  if (/^ftypavi[fs]/.test(signature.slice(4))) return 'avif'
}

async function readFile(file:Blob) {
  if (file.size > maxSize) throw new Error('사진 한 장의 크기는 20MB까지 지원해요.')
  const ext = format(new Uint8Array(await file.slice(0,12).arrayBuffer()))
  if (!ext) throw new Error('PNG, JPG, WebP, GIF, AVIF 사진을 선택해 주세요.')
  const type = formats[ext]
  const url = URL.createObjectURL(file.slice(0,file.size,type))
  try {
    const image = new Image()
    image.src = url
    await image.decode()
  } catch {
    throw new Error('사진을 읽지 못했어요. 파일이 손상되지 않았는지 확인해 주세요.')
  } finally { URL.revokeObjectURL(url) }
  const name = crypto.randomUUID().replaceAll('-','') + '.' + ext
  return {name, photo:{bytes:await file.arrayBuffer(), type, added:Date.now()}}
}

export async function stagePhotos(files:Blob[]) {
  const records:{name:string,photo:Photo}[] = []
  for (const file of files) records.push(await readFile(file))
  try {
    await transaction(database,table,'readwrite',store=>{
      const requests = records.map(({name,photo})=>store.add(photo,name))
      return requests[0]
    })
  } catch {
    throw new Error('사진을 보관할 수 없어요. 이 브라우저의 사이트 저장 공간과 권한을 확인해 주세요.')
  }
  return records.map(({name})=>'![사진](./images/' + name + ')')
}

export function localPhoto(name:string) {
  return transaction<Photo|undefined>(database,table,'readonly',store=>store.get(name))
}

// Keep a grace period for undo, other open tabs, and publications waiting for Pages.
export async function tidyPhotos() {
  const cutoff = Date.now() - 86400000
  const drafts = getDrafts().map(d=>d.post.body)
  const pending = load<Pending[]>('pending',[]).map(entry=>entry.post?.body ?? '')
  const text = [...drafts,...pending].join('\n')
  await transaction(database,table,'readwrite',store=>{
    const cursor = store.openCursor()
    cursor.onsuccess = () => {
      const row = cursor.result
      if (!row) return
      if (row.value.added < cutoff && !text.includes(String(row.key))) row.delete()
      row.continue()
    }
    return cursor
  })
}

export const publishedPhoto = (name:string) => import.meta.env.BASE_URL + 'posts/images/' + name
export const freshPhoto = (name:string) => 'https://raw.githubusercontent.com/' + repo + '/main/posts/images/' + name

async function exportBytes(name:string) {
  const local = await localPhoto(name).catch(()=>undefined)
  if (local) return local.bytes
  for (const url of [publishedPhoto(name),freshPhoto(name)]) {
    const response = await fetch(url, {credentials:'omit', referrerPolicy:'no-referrer'}).catch(()=>null)
    if (response?.ok && response.headers.get('content-type')?.startsWith('image/')) return response.arrayBuffer()
  }
  throw new Error('첨부한 사진을 찾을 수 없어요. 사진을 다시 넣거나 배포 후 내려받아 주세요.')
}

export async function downloadPost(post:Post) {
  const names = photoNames(post.body)
  const text = serialize(post)
  let file:Blob
  if (names.length) {
    const {zipSync,strToU8} = await import('fflate')
    const files:Record<string,Uint8Array> = {[post.id+'.md']:strToU8(text)}
    for (const name of names) files['images/'+name] = new Uint8Array(await exportBytes(name))
    file = new Blob([zipSync(files,{level:0})], {type:'application/zip'})
  } else file = new Blob([text],{type:'text/markdown;charset=utf-8'})
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = post.id + (names.length ? '.zip' : '.md')
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
