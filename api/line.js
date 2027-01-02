// LINE ส่งข้อความของลูกค้ามาที่นี่ (POST) และมาเอารูปสินค้ากับ QR (GET) ตัวร้านในแชทอยู่ใน server/line.js
import { waitUntil } from '@vercel/functions';
import { same } from '../server/auth.js';
import { ready } from '../server/db.js';
import { box, signOf } from '../server/line-api.js';
import { picture } from '../server/line-pics.js';
import { freshMenu } from '../server/line-setup.js';
import { work } from '../server/line.js';
import { shop } from '../server/shop.js';
import { json, Stop } from '../server/web.js';

async function pic(name) {
  try {
    const q = name[0] === 'q', [body, type] = await picture(name, q ? ((await box()) || {}).secret : '', shop);
    return new Response(body, { headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=31536000, immutable', 'Vercel-CDN-Cache-Control': `public, max-age=${q ? 86400 : 31536000}` } }); // ชื่อไฟล์เปลี่ยนเมื่อรูปเปลี่ยน จึงจำได้ยาว
  } catch (e) { if (!(e instanceof Stop)) console.error('line pic', name, e.message); return new Response('ไม่พบภาพ', { status: e instanceof Stop ? 404 : 500, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } }); }
}
const signed = (b, raw, sign) => !!b && same(sign, signOf(b.secret, raw).toString('base64'));

export default { async fetch(req) {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'GET') return ready && url.searchParams.get('pic') ? pic(url.searchParams.get('pic')) : json({ ok: true });
  if (req.method !== 'POST' || !ready) return json({ error: 'method' }, 405);
  const raw = Buffer.from(await req.arrayBuffer()), sign = req.headers.get('x-line-signature') || ''; if (!sign || raw.length > 1e6) return json({ error: 'sign' }, 403);
  let b = await box(); if (!signed(b, raw, sign)) b = await box(20e3); // ร้านเพิ่งเปลี่ยนรหัส อ่านใหม่ได้ทุก 20 วินาที
  if (!signed(b, raw, sign)) return json({ error: 'sign' }, 403);
  let body; try { body = JSON.parse(raw.toString('utf8')); } catch { return json({ error: 'json' }, 400); }
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host'), job = Promise.all([work(b, 'https://' + host, body.events), freshMenu(b).catch((e) => console.error('line menu', e.message))]);
  waitUntil(job); if (process.env.SHOP_DB) await job; // ตอบ LINE ทันที แล้วค่อยทำงานต่อ ในเครื่องทดลองรอให้เสร็จก่อน
  return json({});
} };
