import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { readPosts } from './scripts/content.ts'
import { covers, excerpt, site } from './src/model.ts'
import { photoNames } from './src/markup.ts'

const esc = (s: string) => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const csp = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self' https://api.github.com https://raw.githubusercontent.com; base-uri 'none'; object-src 'none'; form-action 'self'"

function journal(): Plugin {
  return {
    name: 'journal-content',
    resolveId(id) {
      if (id === 'virtual:posts') return '\0virtual:posts'
    },
    load(id) {
      if (id !== '\0virtual:posts') return
      const posts = readPosts()
      return 'export default ' + JSON.stringify(posts)
    },
    configureServer(server) {
      server.watcher.on('all', (_, file) => {
        if (!file.replaceAll('\\', '/').includes('/posts/') || !file.endsWith('.md')) return
        const mod = server.moduleGraph.getModuleById('\0virtual:posts')
        if (mod) server.moduleGraph.invalidateModule(mod)
        server.ws.send({ type: 'full-reload' })
      })
    },
    transformIndexHtml: {
      order: 'post',
      handler(_, ctx) {
        if (!ctx.server) return [{tag: 'meta', attrs:{ 'http-equiv': 'Content-Security-Policy', content: csp }, injectTo:'head-prepend'}]
      },
    },
    // Each share URL has a real HTML file so Pages and link previews work without rewrites.
    writeBundle() {
      const shell = readFileSync('dist/index.html', 'utf8')
      const posts = readPosts()
      const urls = [site]
      const photos = new Set(posts.flatMap(post=>photoNames(post.body)))
      if (photos.size) mkdirSync('dist/posts/images', {recursive:true})
      for (const name of photos) copyFileSync('posts/images/'+name,'dist/posts/images/'+name)
      for (const post of posts) {
        const path = 'p/' + post.id + '/'
        const url = site + path
        const art = covers[post.cover].art
        const image = art ? 'bookmarks/' + art + '-card.png' : 'latent-space-card.png'
        const html = shell
          .replace('<title>Latent Space</title>', () => '<title>' + esc(post.title) + ' · Latent Space</title>')
          .replace('property="og:title" content="Latent Space"', () => 'property="og:title" content="' + esc(post.title) + '"')
          .replaceAll('하루의 끝에 남기는 생각과 배움의 기록.', () => esc(excerpt(post)))
          .replace(site + 'images/latent-space-card.png', site + 'images/' + image)
          .replace('content="Latent Space 책장 로고"', () => post.cover === 'none' ? 'content="Latent Space 책장 로고"' : 'content="' + esc(post.title) + ' 표지"')
          .replace('property="og:type" content="website"', 'property="og:type" content="article"')
          .replace('</head>', '<link rel="canonical" href="' + url + '"></head>')
          .replace(/<noscript>.*?<\/noscript>/s, () => '<noscript><h1>' + esc(post.title) + '</h1><pre style="white-space:pre-wrap">' + esc(post.body) + '</pre></noscript>')
        mkdirSync('dist/' + path, {recursive: true})
        writeFileSync('dist/' + path + 'index.html', html)
        if (!post.sample) urls.push(url)
      }
      writeFileSync('dist/sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
        urls.map(url => '<url><loc>' + url + '</loc></url>').join('') + '</urlset>')
      for (const family of ['manrope', 'pretendard']) {
        writeFileSync('dist/' + family + '-license.txt',readFileSync('node_modules/@fontsource-variable/' + family + '/LICENSE'))
      }
      copyFileSync('node_modules/katex/LICENSE', 'dist/katex-license.txt')
    },
  }
}
export default defineConfig({
  base: '/latent_space/',
  plugins: [react(), journal()],
  build: { assetsInlineLimit: 0 },
})
