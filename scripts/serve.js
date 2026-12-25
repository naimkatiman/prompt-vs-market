import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
}
const port = Number(process.env.PORT) || 4173
createServer(async (q, a) => {
  const p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '')
  try {
    const f = join('dist', p.endsWith('/') ? p + 'index.html' : p),
      b = await readFile(f)
    a.writeHead(200, { 'content-type': types[extname(f)] ?? 'application/octet-stream' }).end(b)
  } catch {
    a.writeHead(404).end('Not found')
  }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}/`))
