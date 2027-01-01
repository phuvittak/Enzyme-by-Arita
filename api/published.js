// แทน data/published.js: ค่าที่เจ้าของแก้ในหลังบ้าน ส่งให้ลูกค้าทุกคน CDN จำไว้ให้และล้างทุกครั้งที่ร้านแก้
import { read, ready } from '../server/db.js';
import { publicShop } from '../server/logic.js';
import { cached } from '../server/web.js';

export default { async fetch() {
  let body = 'window.ONLINE = { down: true };\n', head = { 'Cache-Control': 'no-store' };
  if (ready) try {
    const p = publicShop(await read('shop'));
    body = `window.ONLINE = {};\nwindow.PUBLISHED = ${JSON.stringify(p).replace(/</g, '\\u003c')};\n`; head = cached('shop', 3600);
  } catch (e) { console.error('published', e.name, e.message); }
  return new Response(body, { headers: { 'Content-Type': 'text/javascript; charset=utf-8', ...head } });
} };
