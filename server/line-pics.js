// รูปที่ใช้ในแชท LINE: LINE รับเฉพาะ JPEG กับ PNG แต่รูปสินค้าของเว็บเป็น WebP จึงแปลงให้ตอนขอครั้งแรก แล้ว CDN จำไว้
import { createHash, createHmac } from 'node:crypto';
import { readFile as readLocal } from 'node:fs/promises';
import { readFile } from './db.js';
import { same } from './auth.js';
import { Stop } from './web.js';

const W = 800, H = 600, VERSION = 1, WALL = { k5: '#decead', care: '#e1cac4', drink: '#cad1dd', home: '#c2d6cd' };
const sharp = async () => (await import('sharp')).default;
const mark = (srcs) => createHash('sha256').update(VERSION + srcs.join('|')).digest('hex').slice(0, 10);

const shotsOf = (S, cat) => { const l = S.products().filter((p) => p.cat === cat && p.img), tall = l.filter((p) => !p.wide); return (tall.length ? tall : l).slice(0, 3); };
// ชื่อไฟล์มีรอยของรูปต้นฉบับ เปลี่ยนรูปสินค้าในหลังบ้านแล้วที่อยู่รูปเปลี่ยนตาม LINE จึงไม่ค้างรูปเก่า
export const productPic = (p) => (p.img ? `p-${p.id}-${mark([p.img, p.cat])}.jpg` : '');
export const catPic = (S, cat) => { const l = shotsOf(S, cat); return l.length ? `c-${cat}-${mark(l.map((p) => p.img))}.jpg` : ''; };
export const logoPic = (S) => { const l = S.brand().logo; return l ? `b-${mark([l])}.png` : ''; };
const qrSign = (secret, text) => createHmac('sha256', secret).update('qr.' + text).digest('hex').slice(0, 24);
export const qrPic = (secret, text) => { const x = Buffer.from(text).toString('base64url'); return `q-${x}-${qrSign(secret, x)}.png`; };

async function source(src) {
  const up = /^i\/([0-9a-f]{32}\.(?:webp|png|jpg))$/.exec(src); if (up) { const f = await readFile('img/' + up[1]); return f && f.body; }
  return /^img\/[\w-]+\.webp$/.test(src) ? readLocal(new URL('../webapp/' + src, import.meta.url)) : null;
}
async function shelf(list, cat) {
  const make = await sharp(), n = list.length, room = Math.floor((W - 70 - (n - 1) * 24) / n), floor = 26, parts = [];
  for (const p of list) {
    const raw = await source(p.img).catch(() => null); if (!raw) continue;
    const { data, info } = await make(raw).trim().resize(room, H - floor - 60, { fit: 'inside' }).png().toBuffer({ resolveWithObject: true }); parts.push([data, info]);
  }
  if (!parts.length) throw new Stop(404, 'pic');
  const wide = parts.reduce((a, [, i]) => a + i.width, 0) + (parts.length - 1) * 24; let x = Math.round((W - wide) / 2);
  const put = parts.map(([input, i]) => { const at = { input, left: x, top: H - floor - i.height }; x += i.width + 24; return at; });
  put.push({ input: { create: { width: W, height: floor, channels: 3, background: '#2f3851' } }, left: 0, top: H - floor });
  return make({ create: { width: W, height: H, channels: 3, background: WALL[cat] || '#f5f4f1' } }).composite(put).jpeg({ quality: 84 }).toBuffer();
}

// คืน [เนื้อรูป, ชนิด] ชื่อที่ไม่ได้มาจากร้านเปิดไม่ได้
export async function picture(name, secret, shop) {
  const q = /^q-([\w-]{20,400})-([0-9a-f]{24})\.png$/.exec(name);
  if (q) {
    if (!secret || !same(q[2], qrSign(secret, q[1]))) throw new Stop(404, 'pic'); const { QR } = await shop();
    return [await (await sharp())(Buffer.from(QR.svg(Buffer.from(q[1], 'base64url').toString(), { border: 4, fit: 1000 }))).flatten({ background: '#fff' }).png().toBuffer(), 'image/png'];
  }
  if (/^b-[0-9a-f]{10}\.png$/.test(name)) { const { S } = await shop(), raw = logoPic(S) === name && (await source(S.brand().logo)); if (!raw) throw new Stop(404, 'pic'); return [await (await sharp())(raw).resize(240, 240, { fit: 'inside' }).png().toBuffer(), 'image/png']; }
  const m = /^([pc])-([a-z0-9-]{1,40})-[0-9a-f]{10}\.jpg$/.exec(name); if (!m) throw new Stop(404, 'pic');
  const { S } = await shop(), p = m[1] === 'p' ? S.product(m[2]) : null, list = m[1] === 'c' ? shotsOf(S, m[2]) : p && p.img ? [p] : [];
  if (!list.length || (p ? productPic(p) : catPic(S, m[2])) !== name) throw new Stop(404, 'pic'); return [await shelf(list, p ? p.cat : m[2]), 'image/jpeg'];
}

// สลิปจากแชท: ย่อให้เท่ากับที่เว็บย่อ แล้วส่งต่อเป็นข้อความแบบเดียวกับหน้าเว็บ
export async function slipOf(buf) {
  const make = await sharp(); let out;
  for (const [side, quality] of [[1400, 82], [1200, 70], [900, 60]]) { out = await make(buf, { limitInputPixels: 6e7 }).rotate().resize(side, side, { fit: 'inside', withoutEnlargement: true }).flatten({ background: '#fff' }).jpeg({ quality }).toBuffer(); if (out.length <= 48e4) break; }
  return 'data:image/jpeg;base64,' + out.toString('base64');
}
// รูปที่ลูกค้าส่งในแชท ย่อให้หลังบ้านดู
export async function shrink(buf) { const make = await sharp(); return 'data:image/webp;base64,' + (await make(buf, { limitInputPixels: 6e7 }).rotate().resize(1100, 1100, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 72 }).toBuffer()).toString('base64'); }
export const menuImage = () => readLocal(new URL('../webapp/img/line-menu.jpg', import.meta.url));
