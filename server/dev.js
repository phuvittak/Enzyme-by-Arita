// เปิดเว็บในเครื่องให้เหมือนเว็บจริง: node server/dev.js [พอร์ต] ข้อมูลทดลองเก็บใน .data/ ไม่ยุ่งกับเว็บจริง
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), WEB = join(ROOT, 'webapp'), PORT = +process.argv[2] || 8130;
process.env.SHOP_DB ||= join(ROOT, '.data');
const conf = JSON.parse(readFileSync(join(ROOT, 'vercel.json'), 'utf8')), cache = new Map();
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json' };
// จำลองการล้างแคชตาม tag ของ Vercel
globalThis[Symbol.for('@vercel/request-context')] = { get: () => ({ purge: { dangerouslyDeleteByTag: async (tags) => { for (const [k, v] of cache) if ([].concat(tags).includes(v.tag)) cache.delete(k); } } }) };
const apis = Object.fromEntries(await Promise.all(['published', 'tick', 'img', 'order', 'track', 'admin', 'chat', 'member', 'slip', 'line'].map(async (n) => [n, (await import(`../api/${n}.js`)).default])));
const match = (src, path) => { const m = new RegExp('^' + src.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$').exec(path); return m && (m.groups || {}); };

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`), head = {}; let path = decodeURIComponent(url.pathname), to = url.href;
  for (const h of conf.headers) if (match(h.source, path)) for (const x of h.headers) head[x.key] = x.value;
  const go = conf.redirects.find((r) => !r.has && match(r.source, path)); if (go) return res.writeHead(307, { Location: go.destination }).end();
  let file = join(WEB, normalize(path)); if (path.endsWith('/')) file = join(file, 'index.html');
  if (file.startsWith(WEB) && existsSync(file) && statSync(file).isFile()) return res.writeHead(200, { ...head, 'Content-Type': TYPE[extname(file)] || 'application/octet-stream' }).end(readFileSync(file));
  for (const r of conf.rewrites) { const g = match(r.source, path); if (g) { const d = new URL(r.destination.replace(/:(\w+)/g, (_, k) => encodeURIComponent(g[k])), url); path = d.pathname; to = d.href; break; } }
  const api = apis[(/^\/api\/(\w+)$/.exec(path) || [])[1]]; if (!api) return res.writeHead(404, { ...head, 'Content-Type': 'text/plain; charset=utf-8' }).end('ไม่พบหน้านี้');
  const hit = req.method === 'GET' && cache.get(to);
  if (hit && hit.until > Date.now()) return res.writeHead(hit.status, hit.head).end(hit.body);
  const parts = []; for await (const c of req) parts.push(c);
  const r = await api.fetch(new Request(to, { method: req.method, headers: req.headers, body: /GET|HEAD/.test(req.method) ? undefined : Buffer.concat(parts) }));
  const body = Buffer.from(await r.arrayBuffer()), out = { ...head }; r.headers.forEach((v, k) => { out[k] = v; }); if (r.headers.getSetCookie().length) out['set-cookie'] = r.headers.getSetCookie();
  const age = /max-age=(\d+)/.exec(r.headers.get('vercel-cdn-cache-control') || ''); if (age && req.method === 'GET' && r.ok) cache.set(to, { status: r.status, head: out, body, tag: r.headers.get('vercel-cache-tag'), until: Date.now() + age[1] * 1000 });
  res.writeHead(r.status, out).end(body);
}).listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${PORT}`));
