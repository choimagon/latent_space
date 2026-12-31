import { newest, repo, serialize, validId, validatePost, type Post } from './model'

const api = 'https://api.github.com/repos/' + repo
export const tokenURL = 'https://github.com/settings/personal-access-tokens/new?name=Latent%20Space&description=Write%20to%20choimagon%2Flatent_space&target_name=choimagon&contents=write'
export const tokenHelp = 'https://docs.github.com/ko/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens'

export class GitHubAccessError extends Error {}

export function toBase64(text: string) {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  }
  return btoa(binary)
}

async function request(token: string, path = '', method = 'GET', data?: object) {
  const headers = {
    Accept: 'application/vnd.github+json',
    ...(data && {'Content-Type': 'application/json'}),
    ...(token && {Authorization: 'Bearer ' + token.trim()}),
  }
  let res: Response
  try {
    res = await fetch(api + path, {
      method, headers, body: data && JSON.stringify(data),
      cache: 'no-store', credentials: 'omit', redirect: 'error',
      signal: AbortSignal.timeout(30000),
    })
  } catch {
    throw new Error('GitHub의 응답을 받지 못했어요. 네트워크와 저장소의 최신 커밋을 확인해 주세요.')
  }
  if (res.status === 401) throw new GitHubAccessError('토큰이 올바르지 않거나 만료됐어요. 새 토큰으로 연결해 주세요.')
  if (res.status === 403 && res.headers.get('x-ratelimit-remaining') === '0') throw new Error('GitHub 조회 한도에 도달했어요. 잠시 후 다시 시도해 주세요.')
  if (res.status === 403 || res.status === 404) throw new GitHubAccessError('저장소와 토큰의 Contents 접근 권한을 확인해 주세요.')
  if (res.status === 409 || res.status === 422) throw new Error('저장소의 글이 바뀌었거나 같은 주소가 이미 있어요. 초안을 내려받고 최신 글을 확인해 주세요.')
  if (!res.ok) throw new Error('GitHub 요청에 실패했어요. 잠시 후 다시 시도해 주세요. (' + res.status + ')')
  return res.json()
}

type TreeEntry = {type:string, path:string, sha:string, size:number}

// A Pages deployment may lag behind main. Only request blobs that changed in this snapshot.
export async function syncPosts(current: Post[], token = '') {
  const {tree, truncated} = await request(token, '/git/trees/main?recursive=1')
  if (!Array.isArray(tree) || truncated) throw new Error('전체 목록을 확인할 수 없어 기존 글을 유지합니다.')
  const files = (tree as TreeEntry[]).filter(item => item.type === 'blob' && /^posts\/[^/]+\.md$/.test(item.path))
  const cached = new Map(current.map(p=>[p.id,p]))
  const remaining: TreeEntry[] = []
  const updated: Post[] = []
  for (const file of files) {
    const id = file.path.slice(6,-3)
    if (!validId(id) || !/^[a-f\d]{40}$/.test(file.sha) || file.size > 1_000_000) {
      throw new Error('글의 주소나 파일 크기를 확인해 주세요.')
    }
    const found = cached.get(id)
    if (found?.sha === file.sha) updated.push(found)
    else remaining.push(file)
  }
  if (remaining.length > (token ? 100 : 20)) throw new Error('바뀐 글이 많아요. 배포가 끝난 뒤 새로고침해 주세요.')
  if (remaining.length) {
    const {parsePost} = await import('./parse')
    for (let i = 0; i < remaining.length; i += 3) {
      const batch = await Promise.all(remaining.slice(i, i+3).map(async file => {
        const blob = await request(token, '/git/blobs/' + file.sha)
        if (blob.sha !== file.sha || blob.encoding !== 'base64') throw new Error('파일 버전을 확인할 수 없어요.')
        const text = new TextDecoder().decode(Uint8Array.from(atob(blob.content), c=>c.charCodeAt(0)))
        return parsePost(file.path.slice(6,-3), text, file.sha)
      }))
      updated.push(...batch)
    }
  }
  return updated.sort(newest)
}

export async function connect(token: string) {
  if (!token.trim()) throw new Error('GitHub 토큰을 입력해 주세요.')
  const info = await request(token)
  if (info.full_name !== repo || !info.permissions?.push) throw new Error('이 저장소에 글을 쓸 수 있는 GitHub 계정으로 연결해 주세요.')
}

export async function savePost(token: string, post: Post): Promise<Post> {
  const error = validatePost(post)
  if (error) throw new Error(error)
  const result = await request(token, '/contents/posts/' + post.id + '.md', 'PUT', {
    branch: 'main', content: toBase64(serialize(post)), sha: post.sha,
    message: (post.sha ? '글 수정 · ' : '새 글 · ') + post.title,
  })
  if (!result.content?.sha) throw new Error('저장 결과를 확인할 수 없어요. GitHub에서 최신 커밋을 확인해 주세요.')
  return {...post, sha: result.content.sha}
}

export async function deletePost(token: string, post: Post) {
  if (!post.sha || !validId(post.id)) throw new Error('삭제할 글의 버전을 확인해 주세요.')
  await request(token, '/contents/posts/' + post.id + '.md', 'DELETE', {
    branch: 'main', sha: post.sha, message: '글 삭제 · ' + post.title,
  })
}
