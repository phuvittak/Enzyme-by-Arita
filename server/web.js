// ของใช้ร่วมกันของทุก api
import { dangerouslyDeleteByTag, getCache } from '@vercel/functions';
import { Busy } from './db.js';

export class Stop extends Error { constructor(status, error, more) { super(error); this.status = status; this.more = more; } }
export function json(data, status = 200, headers = {}) { return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers } }); }

// รับเฉพาะ POST จากหน้าเว็บของเราเอง
export function post(fn, max = 20e3) {
  return { async fetch(req) {
    try {
      if (req.method !== 'POST') throw new Stop(405, 'method');
      const from = req.headers.get('origin'), host = req.headers.get('x-forwarded-host') || req.headers.get('host');
      if (!from || new URL(from).host !== host || !/^application\/json/.test(req.headers.get('content-type') || '')) throw new Stop(403, 'origin');
      const text = await req.text(); if (text.length > max) throw new Stop(413, 'big');
      let body; try { body = JSON.parse(text); } catch { throw new Stop(400, 'json'); }
      if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Stop(400, 'json');
      return await fn(body, req);
    } catch (e) {
      if (e instanceof Stop) return json({ error: e.message, ...e.more }, e.status);
      if (e instanceof Busy) return json({ error: 'busy' }, 503);
      console.error(e.name, e.message); return json({ error: 'server' }, 500);
    }
  } };
}

// จำกัดจำนวนครั้งต่อเครื่อง จำในหน่วยความจำของเซิร์ฟเวอร์ตัวนั้น
const seen = new Map();
export const ipOf = (req) => req.headers.get('x-real-ip') || (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'x';
export function limit(key, max, minutes) {
  const now = Date.now(); if (seen.size > 5000) seen.clear();
  const l = (seen.get(key) || []).filter((t) => t > now - minutes * 60e3);
  if (l.length >= max) throw new Stop(429, 'slow'); l.push(now); seen.set(key, l);
}
export const forget = (key) => seen.delete(key);

// คำตอบที่ CDN จำไว้ให้ จนกว่าจะสั่งล้างด้วยชื่อ tag เดียวกัน
export const cached = (tag, seconds) => ({ 'Cache-Control': 'public, max-age=0, must-revalidate', 'Vercel-CDN-Cache-Control': `public, max-age=${seconds}`, 'Vercel-Cache-Tag': tag });
// ข้อมูลร้านที่แชท LINE จำไว้ใน Runtime Cache ล้างพร้อมหน้าร้าน
export const SHOP_COPY = 'eba-line-shop-1';
export async function purge(...tags) { if (tags.includes('shop')) await getCache().delete(SHOP_COPY).catch((e) => console.error('purge', e.message)); try { await dangerouslyDeleteByTag(tags, { revalidationDeadlineSeconds: 0 }); } catch (e) { console.error('purge', e.message); } }

export const text = (x, max) => (typeof x === 'string' ? x.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, max) : '');
