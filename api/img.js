// ภาพที่ร้านอัปโหลด ชื่อไฟล์มาจากเนื้อภาพ จึงให้เบราว์เซอร์จำได้ยาว
import { readFile, ready } from '../server/db.js';
const TYPE = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg' };
export default { async fetch(req) {
  const m = /^([0-9a-f]{32})\.(webp|png|jpg)$/.exec(new URL(req.url, 'http://x').searchParams.get('name') || '');
  const f = m && ready ? await readFile('img/' + m[0]).catch(() => null) : null;
  if (!f) return new Response('ไม่พบภาพ', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=60' } });
  return new Response(f.body, { headers: { 'Content-Type': TYPE[m[2]], 'Cache-Control': 'public, max-age=31536000, immutable', 'Vercel-CDN-Cache-Control': 'public, max-age=31536000', 'Vercel-Cache-Tag': 'img-' + m[1] } }); // ป้ายชื่อไว้ล้างแคชเมื่อสมาชิกลบรูป
} };
