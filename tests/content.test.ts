import test from 'node:test'
import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { readFileSync, existsSync } from 'node:fs'
import { categoryOf, categories, covers, monthCells, changeMonth, today, isDay, labelDate, validId, serialize, normalizeTags, searchPosts, newest, type Post } from '../src/model'
import { readPost, readPosts } from '../scripts/content'
import { toBase64 } from '../src/github'
import { applyPending } from '../src/storage'
import { makeGraph, layout } from '../src/graph'

test('한국 시간 자정에 기록 날짜가 바뀐다', () => {
  assert.equal(today(new Date('2026-12-31T14:59:59Z')), '2026-12-31')
  assert.equal(today(new Date('2026-12-31T15:00:00Z')), '2027-01-01')
})
test('달력은 윤년과 연도 경계에서 일요일부터 토요일까지 표시한다', () => {
  assert.equal(changeMonth('2026-12',1),'2027-01')
  assert.equal(changeMonth('2027-01',-1),'2026-12')
  assert.equal(changeMonth('2027-01',-13),'2025-12')
  assert.equal(monthCells('2026-12').at(0),'2026-11-29')
  assert.equal(monthCells('2026-12').at(-1),'2027-01-02')
  assert.equal(monthCells('2026-08').length,42)
  assert.equal(monthCells('2026-02').length,28)
  assert(monthCells('2024-02').includes('2024-02-29'))
  assert(!isDay('2026-02-29'))
  assert(!isDay('2026-13-01'))
  assert(!isDay('2026-03'))
  assert.equal(labelDate('2026-12-20'),'2026년 12월 20일')
})
test('같은 날짜는 작성 시각 순이며 태그와 본문도 검색한다', () => {
  const first: Post = {
    title:'질문',id:'day-question',date:'2026-12-20',created:'2026-12-20T09:00:00+09:00',
    category:'생각',tags:[],body:'무엇을 배웠을까?',cover:'none',
  }
  const p = [first, {...first,id:'git-notes',created:'2026-12-20T21:00:00+09:00',tags:['Git'],body:'git diff --cached'}]
  assert.deepEqual(p.sort(newest).map(post=>post.id), ['git-notes','day-question'])
  assert.equal(searchPosts(p,'#git cached')[0]?.id,'git-notes')
  assert.deepEqual(normalizeTags(' #AI, 한글,생각 #AI   '),['AI','한글','생각'])
})
test('본문과 한글·이모지·여러 줄 메타데이터를 GitHub 형식으로 왕복한다', () => {
  const post: Post = {
    id:'doc-123',date:'2026-12-24',category:'기록',title:'"한글" #제목\n---\n새 줄 🌖',
    created:'2026-12-30T16:00:00Z', cover:'moon', tags:['A:"1"','달빛'],body:'본문과 표\n\n---\n\n한글 🌙'.repeat(2000),
  }
  const raw = Buffer.from(toBase64(serialize(post)),'base64').toString('utf8')
  const {sha, sample, ...out} = readPost(post.id,raw)
  assert.deepEqual(out,post)
  assert.equal(sample,false)
  assert.equal(sha, execFileSync('git',['hash-object','--stdin'],{input:raw,encoding:'utf8'}).trim())
})
test('글 경로·표지·형식을 검증하고 파일 버전이 Git과 일치한다', () => {
  for (const bad of ['','../bad','/','bad.md','x/../test','%2F','a?b#c']) assert(!validId(bad))
  for (const p of readPosts()) {
    const path = 'posts/' + p.id + '.md'
    assert.equal(p.sha,execFileSync('git',['hash-object',path],{encoding:'utf8'}).trim())
    if (p.cover !== 'none') {
      const stem = 'public/images/bookmarks/'+covers[p.cover].art
      assert(existsSync(stem+'.svg') && existsSync(stem+'-card.png'))
    }
    assert.equal(readPost(p.id, readFileSync(path,'utf8')).date, p.date)
  }
  assert.throws(()=>readPost('abc','---\ninvalid:true\n---\nbody'))
  assert.throws(()=>readPost('abc','body'))
})
test('배포 대기 중 변경은 반영하며 새 원격 버전을 덮어쓰지 않는다', () => {
  const old:Post = { id:'a',sha:'1',title:'이전',body:'본문',date:'2026-01-01',category:'일상',created:'2026-01-01',tags:[],cover:'none' }
  const update = {...old,sha:'2',title:'수정'}
  const latest = {...old,sha:'3',title:'다른 수정'}
  const pending = [{id:'a',previous:['1'],post:update,at:100}]
  assert.deepEqual(applyPending([old],pending,200).posts,[update])
  assert.deepEqual(applyPending([update],pending,200).active,[])
  assert.deepEqual(applyPending([latest],pending,200).posts,[latest])
  assert.deepEqual(applyPending([old],pending,1e9).posts,[old])
  assert.deepEqual(applyPending([old],[{...pending[0],post:null}],200).posts,[])
  assert.deepEqual(applyPending([],[{...pending[0],previous:[null]}],200).posts,[update])
})

test('고정 카테고리와 이전 초안의 분류를 호환한다',()=>{
  assert.deepEqual(categories,['생각','논문 리뷰','기술'])
  assert.deepEqual(categories.map(categoryOf),categories)
  assert.equal(categoryOf('개발'),'기술')
  assert.equal(categoryOf('독서'),'생각')
  assert.equal(categoryOf('일상'),'생각')
  assert(readPosts().filter(p=>p.sample).every(p=>categoryOf(p.category)===p.category))
})

test('태그마다 점 하나만 만들고 글과 태그의 연결을 중복 없이 양방향으로 찾는다',()=>{
  const base = readPosts()[0]
  const input = [
    {...base,id:'a',title:'질문',tags:['A/B','한글','한글']},
    {...base,id:'b',title:'한글',tags:['한글','C++']},
    {...base,id:'c',title:'태그 없음',tags:[]},
  ]
  const graph = makeGraph(input)
  assert.deepEqual([graph.nodes.length,graph.edges.length,graph.tags.size],[5,4,3])
  assert.equal(graph.topics[0].label,'한글')
  assert.equal(graph.tags.get('A/B')?.href,'#/tags/A%2FB')
  assert.equal(graph.tags.get('C++')?.href,'#/tags/C%2B%2B')
  assert.deepEqual(graph.tags.get('한글')?.neighbors.map(i=>graph.nodes[i].href),['#/post/a','#/post/b'])
  for (const [i,j] of graph.edges) {
    assert(graph.nodes[i].neighbors.includes(j))
    assert(graph.nodes[j].neighbors.includes(i))
    assert.equal(graph.nodes[i].kind,'post')
    assert.equal(graph.nodes[j].kind,'tag')
  }
  for (const sample of [graph,makeGraph([]),makeGraph([{...base,tags:['단독']}])]) {
    const snapshot = JSON.stringify(sample)
    for (const [w,h] of [[282,390],[860,630]]) {
      const points = layout(sample,w,h)
      assert.equal(points.length,sample.nodes.length)
      assert(points.every(({x,y})=>x>0 && x<w && y>0 && y<h))
      assert.deepEqual(points,layout(sample,w,h))
    }
    assert.equal(JSON.stringify(sample),snapshot)
  }
})

test('책갈피 다섯 종은 이전 초안 키를 유지하고 각각 다른 공유 표지를 쓴다',()=>{
  assert.deepEqual(Object.values(covers).map(c=>c.art),['wave','lava','aurora','dusk','nebula',null])
  for (const {art} of Object.values(covers)) {
    if (!art) continue
    const stem = 'public/images/bookmarks/'+art
    const svg = readFileSync(stem+'.svg','utf8')
    assert.match(svg,/viewBox="0 0 120 280"/)
    assert.doesNotMatch(svg,/<(?:script|foreignObject)\b|\shref="https?:/)
    const png = readFileSync(stem+'-card.png')
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1200,630])
  }
})

test('사진 목록에는 실제로 삽입한 이미지와 참조형 이미지만 한 번씩 들어간다',async()=>{
  const {photoNames,photoName} = await import('../src/markup')
  const a = 'a'.repeat(32)+'.png'
  const b = 'b'.repeat(32)+'.jpg'
  const c = 'c'.repeat(32)+'.webp'
  const ref = (file:string) => '![사진](./images/'+file+')'
  assert.equal(photoName('./images/'+a),a)
  for (const path of ['../images/'+a,'./images/../'+b,'./images/'+c+'#hash','./images/'+a+'.html','https://example.com/images/'+a]) {
    assert.equal(photoName(path),undefined)
  }
  const body = [
    ref(a),ref(a),'![다른 사진][img]','[img]: ./images/'+b,'[글](./images/'+c+')',
    '~~~md\n'+ref(c)+'\n~~~', '\\'+ref(c), String.fromCharCode(96)+ref(c)+String.fromCharCode(96),
  ]
  assert.deepEqual(photoNames(body.join('\n\n')),[a,b])
})
