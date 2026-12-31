import {test,expect,type Page} from '@playwright/test'
import {readFile} from 'node:fs/promises'
import {unzipSync,strFromU8} from 'fflate'
import {readPost} from '../scripts/content'
import {photoNames} from '../src/markup'

const api = 'https://api.github.com/repos/choimagon/latent_space'
const imageFile = 'public/images/bookshelf-180.png'
const button = (p:Page,name:string)=>p.getByRole('button',{name,exact:true})
const body = (p:Page)=>p.getByRole('textbox',{name:'본문',exact:true})
const saved = (p:Page)=>p.evaluate<string>(()=>JSON.parse(localStorage.getItem('latent-space:v1:draft:note-1') ?? 'null')?.post.body)

test.beforeEach(async({page})=>{
  await page.route('https://api.github.com/**',r=>r.abort())
  await page.goto('./#/write/note-1')
  await page.getByLabel('제목',{exact:true}).fill('기술 기록')
})

test('다음 줄로 가면 제목과 인라인 문법을 표시하고 다시 누르면 원문을 고친다',async({page})=>{
  const ed = body(page)
  await ed.click()
  await page.keyboard.type('# 1')
  await ed.press('Enter')
  const heading = ed.getByRole('heading',{level:1})
  await expect(heading).toHaveText('1')
  expect(await heading.evaluate(el=>parseInt(getComputedStyle(el).fontSize))).toBeGreaterThan(24)
  await page.keyboard.insertText('## 두 번째')
  await ed.press('Enter')
  await expect(ed.getByRole('heading',{level:2})).toHaveText('두 번째')
  await page.keyboard.insertText('**굵게** *기울임* ~~삭제~~ `코드` [링크](https://example.com) $x^2$')
  await ed.press('Enter')
  await expect(ed.locator('.source-strong')).toHaveText('굵게')
  await expect(ed.locator('.source-emphasis')).toHaveText('기울임')
  await expect(ed.locator('.source-delete')).toHaveText('삭제')
  await expect(ed.locator('.source-inlineCode')).toHaveText('코드')
  await expect(ed.locator('.source-link')).toHaveText('링크')
  await expect(ed.locator('.katex')).toHaveCount(1)
  await heading.click()
  await expect(heading).toHaveText('# 1')
  await ed.press('End')
  await page.keyboard.insertText('번')
  await ed.press('ArrowDown')
  await expect(heading).toHaveText('1번')
  await ed.locator('.katex').click()
  await expect(ed).toContainText('$x^2$')
  await ed.press('End')
  await ed.press('Enter')
  await expect(ed.locator('.katex')).toHaveCount(1)
  await button(page,'미리보기').click()
  await expect(page.locator('.preview .prose h1')).toHaveText('1번')
  await expect(page.locator('.preview strong')).toHaveText('굵게')
  await expect(page.locator('.preview .katex')).toHaveCount(1)
  expect(await saved(page)).toContain('# 1번\n## 두 번째')
})

test('여러 줄 수식, 코드, 인용문, 표를 표시하고 편집할 때 마크다운을 그대로 보존한다',async({page})=>{
  const ed = body(page)
  const source = ['> 한글 문장','- 첫 항목','','$$','\\frac{a}{b} + \\sqrt{x}','$$','',
    '```python','def f(x):','    return x + 1','```','','|기준|결과|','|---|---|','|A|42|','','마지막 줄'].join('\n')
  await ed.fill(source)
  await expect(ed.locator('.katex-display')).toBeVisible()
  await expect(ed.locator('.source-list')).toHaveText('첫 항목')
  await expect(ed.locator('.source-quote')).toHaveText('한글 문장')
  await expect(ed.locator('table td').last()).toHaveText('42')
  await expect(ed.locator('pre code .hljs-keyword').last()).toHaveText('return')
  await ed.locator('pre code').click()
  await expect(ed.locator('.source-block').first()).toHaveText('```python')
  await ed.locator('.cm-line').last().click()
  await expect(ed.locator('pre code')).toHaveText('def f(x):\n    return x + 1\n')
  await ed.locator('.katex-display').click()
  await expect(ed.locator('.source-block').nth(1)).toHaveText('\\frac{a}{b} + \\sqrt{x}')
  await page.getByLabel('제목',{exact:true}).focus()
  await expect(ed.locator('.katex-display')).toHaveCount(1)
  expect(await saved(page)).toBe(source)
  await page.setViewportSize({width:320,height:740})
  await expect(ed.locator('pre code')).toBeVisible()
  expect(await page.evaluate(()=>document.body.scrollWidth)).toBeLessThanOrEqual(320)
  await button(page,'미리보기').click()
  await expect(page.locator('.preview .prose .katex-display')).toHaveCount(1)
  await expect(page.locator('.preview pre .hljs-keyword').last()).toHaveText('return')
  expect(await page.evaluate(()=>document.body.scrollWidth)).toBeLessThanOrEqual(320)
})

async function transfer(page:Page,type:'drop'|'paste',offset=0) {
  const bytes = (await readFile(imageFile)).toString('base64')
  return body(page).evaluate((el,{bytes,type,offset})=>{
    const data = new DataTransfer()
    data.items.add(new File([Uint8Array.from(atob(bytes),c=>c.charCodeAt(0))],'private-name.png',{type:'image/png'}))
    // Exercise the browser's actual text geometry, including wrapping.
    const event = new Event(type,{bubbles:true,cancelable:true})
    if (type==='drop') {
      const line = el.querySelector('.cm-line')!
      const range = document.createRange()
      range.setStart(line.firstChild!,offset)
      range.collapse(true)
      const rect = range.getBoundingClientRect()
      Object.defineProperties(event,{dataTransfer:{value:data},clientX:{value:rect.x},clientY:{value:rect.y+rect.height/2}})
    } else Object.defineProperty(event,'clipboardData',{value:data})
    return !el.dispatchEvent(event)
  },{bytes,type,offset})
}

test('줄바꿈된 한글 중간의 드롭과 커서 위치 붙여넣기, 실행 취소, 새로고침 및 ZIP 복구',async({page})=>{
  await page.setViewportSize({width:390,height:830})
  const ed = body(page)
  const text = '사진을 정확히 넣기 위해 첫 줄의 문장을 길게 씁니다. 앞글뒷글'
  await ed.fill(text)
  await expect.poll(()=>saved(page)).toBe(text)
  const offset = text.indexOf('뒷글')
  expect(await transfer(page,'drop',offset)).toBe(true)
  const photos = ed.locator('img[alt="사진"]')
  await expect(photos).toHaveCount(1)
  const dropped = await saved(page)
  expect(dropped.replace(/!\[사진\]\(.+?\)/g,'🖼')).toBe(text.slice(0,offset)+'\n\n🖼\n\n뒷글')
  await ed.press('ControlOrMeta+z')
  await expect.poll(()=>saved(page)).toBe(text)
  await ed.press('ControlOrMeta+Shift+z')
  await expect.poll(()=>saved(page)).toBe(dropped)
  await ed.press('End')
  expect(await transfer(page,'paste')).toBe(true)
  await expect(photos).toHaveCount(2)
  const pasted = await saved(page)
  expect(pasted).toContain(dropped+'\n\n![사진]')
  expect(pasted).not.toMatch(/blob:|data:|private-name/)
  await page.reload()
  await expect(photos).toHaveCount(2)
  await expect.poll(()=>photos.evaluateAll(images=>images.map(i=>(i as HTMLImageElement).naturalWidth))).toEqual([180,180])
  await button(page,'미리보기').click()
  await expect(page.locator('.preview .prose img')).toHaveCount(2)
  await button(page,'GitHub 저장').click()
  await button(page,'파일로 직접 올리기').click()
  await expect(page.locator('.upload-steps')).toContainText('images')
  const downloading = page.waitForEvent('download')
  await button(page,'글 파일 내려받기').click()
  const file = await downloading
  expect(file.suggestedFilename()).toBe('note-1.zip')
  const archive = unzipSync(await readFile(await file.path()))
  const raw = strFromU8(archive['note-1.md'])
  expect(readPost('note-1',raw).body).toBe(pasted.trimEnd())
  for (const name of photoNames(pasted)) expect(Buffer.from(archive['images/'+name])).toEqual(await readFile(imageFile))
  expect(Object.keys(archive)).toHaveLength(3)
})

test('여러 장 선택과 잘못된 이미지의 처리, 일반 텍스트 붙여넣기',async({page})=>{
  const ed = body(page)
  await ed.click()
  await ed.evaluate(el=>{
    const dt = new DataTransfer()
    dt.setData('text/plain','일반 텍스트')
    const event = new Event('paste',{bubbles:true,cancelable:true})
    Object.defineProperty(event,'clipboardData',{value:dt})
    el.dispatchEvent(event)
  })
  await expect.poll(()=>saved(page)).toBe('일반 텍스트')
  const file = page.getByLabel('사진 파일',{exact:true})
  await file.setInputFiles({name:'bad.png',mimeType:'image/png',buffer:Buffer.from('wrong')})
  await expect(page.getByRole('alert')).toContainText('PNG')
  expect(await saved(page)).toBe('일반 텍스트')
  await file.setInputFiles([imageFile,'public/images/bookmarks/wave-card.png'])
  const images = ed.locator('img[alt="사진"]')
  await expect.poll(()=>images.evaluateAll(imgs=>imgs.map(img=>(img as HTMLImageElement).naturalWidth))).toEqual([180,1200])
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(photoNames(await saved(page))).toHaveLength(2)
})

test('사진과 글을 한 커밋에 저장하고 충돌 시 초안을 보존한다. 수정 시 기존 사진을 재사용한다',async({page})=>{
  const bytes = (await readFile(imageFile)).toString('base64')
  const writes:string[] = []
  const tree:{path:string,sha:string,type:string}[] = []
  let conflict = true, article = '', name = '', version = ''
  await page.route(api+'**',async route=>{
    const request = route.request()
    const path = request.url().slice(api.length)
    expect(request.headers().authorization).toBe('Bearer test-only-credential')
    const answer = (json:object,status=200)=>route.fulfill({status,json})
    if (!path) return answer({full_name:'choimagon/latent_space', permissions:{push:true}})
    if (path==='/commits/main?per_page=1') return answer({sha:'head',commit:{tree:{sha:'base'}}})
    if (path==='/git/trees/base?recursive=1') return answer({tree,truncated:false})
    const data = request.postDataJSON()
    writes.push(path)
    if (path==='/git/blobs') {
      if (data.encoding==='base64') {
        expect(data.content).toBe(bytes)
        return answer({sha:'image'},201)
      }
      expect(data.encoding).toBe('utf-8')
      article = data.content
      version = readPost('note-1',article).sha!
      return answer({sha:version},201)
    }
    if (path==='/git/trees') {
      expect(data.base_tree).toBe('base')
      expect(data.tree).toEqual([
        ...(tree.length ? [] : [{path:'posts/images/'+name,mode:'100644',type:'blob',sha:'image'}]),
        {path:'posts/note-1.md',mode:'100644',type:'blob',sha:version},
      ])
      return answer({sha:'combined'},201)
    }
    if (path==='/git/commits') {
      expect(data.tree).toBe('combined')
      expect(data.parents).toEqual(['head'])
      return answer({sha:'new'},201)
    }
    expect(path).toBe('/git/refs/heads/main')
    expect(request.method()).toBe('PATCH')
    expect(data).toEqual({sha:'new',force:false})
    if (conflict) return answer({message:'not fast forward'},422)
    return answer({object:{sha:'new'}})
  })
  await body(page).fill('앞 문장')
  await page.getByLabel('사진 파일').setInputFiles(imageFile)
  await expect(body(page).locator('img[alt="사진"]')).toBeVisible()
  const original = await saved(page)
  name = photoNames(original)[0]
  await button(page,'임시 저장').click()
  expect(writes).toHaveLength(0)
  await button(page,'GitHub 저장').click()
  await page.getByLabel('GitHub 토큰').fill('test-only-credential')
  await button(page,'GitHub에 공개 저장').click()
  await expect(page.getByRole('alert')).toContainText('저장소의 글이 바뀌었')
  expect(await saved(page)).toBe(original)
  await button(page,'취소').click()
  await expect(page.locator('img[alt="사진"]')).toBeVisible()
  conflict = false
  writes.length = 0
  await button(page,'공개 저장').click()
  await expect(page.locator('.reader .prose img')).toBeVisible()
  expect(article).not.toMatch(/test-only-credential|blob:|data:image/)
  expect(readPost('note-1',article).body).toBe(original.trimEnd())
  expect(writes).toEqual(['/git/blobs','/git/blobs','/git/trees','/git/commits','/git/refs/heads/main'])
  expect(await saved(page)).toBeUndefined()
  tree.push({path:'posts/note-1.md',sha:version,type:'blob'},{path:'posts/images/'+name,sha:'image',type:'blob'})
  writes.length = 0
  await page.getByRole('link',{name:'수정',exact:true}).click()
  await page.getByLabel('제목',{exact:true}).fill('사진 그대로')
  await button(page,'공개 저장').click()
  await expect(page.locator('.article-heading h1')).toHaveText('사진 그대로')
  expect(writes).toEqual(['/git/blobs','/git/trees','/git/commits','/git/refs/heads/main'])
})

test('외부에서 공개 글을 열면 게시된 사진을 보고 로컬에 없는 첨부의 게시는 중단한다',async({page})=>{
  const name = 'b'.repeat(32)+'.png'
  const src = '![이미지](./images/'+name+')'
  await page.route('**/posts/images/'+name,r=>r.fulfill({path:imageFile,contentType:'image/png'}))
  await page.route(api+'**',async r=>{
    expect(r.request().method()).toBe('GET')
    if (r.request().url()===api) return r.fulfill({json:{full_name:'choimagon/latent_space',permissions:{push:true}}})
    if (r.request().url().includes('/commits/')) return r.fulfill({json:{sha:'head',commit:{tree:{sha:'base'}}}})
    return r.fulfill({json:{tree:[],truncated:false}})
  })
  await body(page).fill(src)
  await button(page,'미리보기').click()
  await expect(page.locator('.prose img')).toHaveAttribute('src','/latent_space/posts/images/'+name)
  await expect.poll(()=>page.locator('.prose img').evaluate(img=>(img as HTMLImageElement).naturalWidth)).toBe(180)
  await button(page,'GitHub 저장').click()
  await page.getByLabel('GitHub 토큰').fill('test-only-credential')
  await button(page,'GitHub에 공개 저장').click()
  await expect(page.getByRole('alert')).toContainText('사진을 찾을 수 없어요')
  expect(await saved(page)).toBe(src)
})

test('본문 사진을 드래그해서 옮기고 미리보기 후에도 이동을 한 번에 되돌린다',async({page})=>{
  await page.setViewportSize({width:1280,height:1120})
  const ed = body(page)
  await ed.fill('앞에 놓을 사진')
  await page.getByLabel('사진 파일').setInputFiles(imageFile)
  const photo = ed.locator('img[alt="사진"]')
  await expect(photo).toBeVisible()
  const before = await saved(page)
  const [name] = photoNames(before)
  expect(before.startsWith('앞에 놓을 사진')).toBe(true)
  await photo.dragTo(ed.locator('.cm-line').first(),{targetPosition:{x:3,y:10}})
  await expect.poll(()=>saved(page)).toMatch(/^!\[사진\].*\n\n앞에 놓을 사진/)
  expect(photoNames(await saved(page))).toEqual([name])
  await button(page,'미리보기').click()
  await expect(page.locator('.preview .prose img')).toHaveCount(1)
  await button(page,'편집').click()
  await ed.press('ControlOrMeta+z')
  await expect.poll(()=>saved(page)).toBe(before)
  await expect(photo).toHaveCount(1)
})

test('수식과 코드 도구로 삽입한 블록에서 벗어나면 같은 내용으로 바뀐다',async({page})=>{
  const ed = body(page)
  await button(page,'수식').click()
  await page.keyboard.insertText('a^2+b^2=c^2')
  await ed.press('ArrowDown')
  await ed.press('End')
  await ed.press('Enter')
  await expect(ed.locator('.katex-display')).toBeVisible()
  await button(page,'코드 블록').click()
  await page.keyboard.insertText('const sample = "<em>그대로</em>"')
  await ed.press('ArrowDown')
  await ed.press('End')
  await ed.press('Enter')
  await expect(ed.locator('pre code')).toHaveText('const sample = "<em>그대로</em>"')
  await expect(ed.locator('pre em')).toHaveCount(0)
  await button(page,'미리보기').click()
  await expect(page.locator('.preview .katex-display')).toBeVisible()
  await expect(page.locator('.preview pre code')).toHaveText('const sample = "<em>그대로</em>"')
})
