// อ่านที่อยู่ไทยที่ลูกค้าพิมพ์ในแชท ใช้รายชื่อชุดเดียวกับหน้าสั่งซื้อบนเว็บ (webapp/data/thai-address.js)
import { readFileSync } from 'node:fs';
import { createContext, Script } from 'node:vm';

let data = null;
const A = () => { if (!data) { const w = {}; w.window = w; createContext(w); new Script(readFileSync(new URL('../webapp/data/thai-address.js', import.meta.url), 'utf8')).runInContext(w); data = w.THAI_ADDRESS; } return data; };
const has = (o, k) => !!o && Object.hasOwn(o, k), byName = (a, b) => a.localeCompare(b, 'th');
export const provinces = () => Object.keys(A());
export const districts = (p) => (has(A(), p) ? Object.keys(A()[p]) : []);
const zips = (p, d) => (has(A(), p) && has(A()[p], d) ? A()[p][d] : {});
export const subdistricts = (p, d) => Object.values(zips(p, d)).flatMap((x) => x.split('|')).sort(byName);
export const zipOf = (p, d, s) => Object.keys(zips(p, d)).find((z) => zips(p, d)[z].split('|').includes(s)) || '';

const tidy = (s) => String(s).replace(/[\s.,ฯ]+/g, '').toLowerCase();
const soft = (s) => tidy(s).replace(/[็-๎]/g, ''); // ไม่สนวรรณยุกต์และการันต์
const CUT = { province: /^(จังหวัด|จว|จ\.)/, district: /^(อำเภอ|อ\.|เขต)/, subdistrict: /^(ตำบล|ต\.|แขวง)/ };
const ALSO = { กทม: 'กรุงเทพมหานคร', กรุงเทพ: 'กรุงเทพมหานคร', กรุงเทพมหานคร: 'กรุงเทพมหานคร', bangkok: 'กรุงเทพมหานคร', bkk: 'กรุงเทพมหานคร', โคราช: 'นครราชสีมา', อยุธยา: 'พระนครศรีอยุธยา', แปดริ้ว: 'ฉะเชิงเทรา', หาดใหญ่: '' };
function far(a, b) { // จำนวนตัวอักษรที่ต่างกัน
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
  return row[b.length];
}
// หาชื่อที่ตรงกับคำที่พิมพ์ คืน { hit } เมื่อแน่ใจ หรือ { near: [...] } ให้ลูกค้าเลือกเมื่อไม่แน่ใจ
export function match(kind, typed, list, province) {
  const raw = String(typed).trim().replace(CUT[kind], '').trim(), t = tidy(raw), s = soft(raw); if (!t) return { near: [] };
  if (kind === 'province' && ALSO[t]) return { hit: ALSO[t] };
  if (kind === 'district' && t === 'เมือง') { const m = list.find((x) => x === 'เมือง' + province) || list.find((x) => x.startsWith('เมือง')); if (m) return { hit: m }; }
  const exact = list.find((x) => tidy(x) === t) || list.find((x) => soft(x) === s); if (exact) return { hit: exact };
  if (s.length < 2) return { near: [] };
  const part = list.filter((x) => soft(x).includes(s) || (s.length > 3 && s.includes(soft(x)) && soft(x).length > 3)); if (part.length === 1) return { hit: part[0] }; if (part.length) return { near: part.slice(0, 10) };
  const near = list.map((x) => [x, far(s, soft(x))]).filter(([x, n]) => n <= Math.max(1, Math.floor(soft(x).length / 4))).sort((a, b) => a[1] - b[1]); return { near: near.slice(0, 6).map(([x]) => x) };
}

let index = null;
function atZip(z) {
  if (!index) { index = {}; for (const p of provinces()) for (const d of districts(p)) for (const [zip, subs] of Object.entries(A()[p][d])) for (const s of subs.split('|')) (index[zip] = index[zip] || []).push({ province: p, district: d, subdistrict: s, zip }); }
  return has(index, z) ? index[z] : [];
}
const SUB = '(?:ตำบล|แขวง|(?<![ก-๙])ต\\.?)\\s*';
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// ลูกค้าวางที่อยู่มาทั้งก้อน: ต้องมีรหัสไปรษณีย์ และชื่อตำบลกับอำเภอที่ตรงกันเพียงชุดเดียว ไม่แน่ใจคืน null แล้วถามทีละช่อง
export function readAddress(text) {
  const all = String(text).replace(/[\u200b\u00a0]/g, ' '), zs = [...all.matchAll(/(?<!\d)\d{5}(?!\d)/g)].filter((m) => atZip(m[0]).length); if (!zs.length) return null;
  const zip = zs.at(-1), flat = tidy(all), short = (d) => d.replace(/^เมือง(?=.)/, ''), marked = (word) => new RegExp(SUB + esc(word)).test(all);
  const score = (x) => (marked(x.subdistrict) || flat.includes(tidy(x.subdistrict))) && (marked(x.subdistrict) ? 4 : 2) + (flat.includes(tidy(x.district)) ? 2 : flat.includes('เมือง') && x.district.startsWith('เมือง') ? 2 : flat.includes(tidy(short(x.district))) ? 1 : 0) + x.subdistrict.length / 100;
  const best = atZip(zip[0]).map((x) => [score(x), x]).filter(([n]) => n >= 3).sort((a, b) => b[0] - a[0]); if (!best.length || (best[1] && best[1][0] === best[0][0])) return null;
  const x = best[0][1]; let cut = all.search(new RegExp(SUB + esc(x.subdistrict))); if (cut < 0) cut = all.search(new RegExp(esc(x.subdistrict))); if (cut < 0) cut = zip.index;
  return { ...x, detail: clean(all.slice(0, cut)) };
}
const clean = (s) => s.replace(/\s*\n\s*/g, ' ').replace(/^\s*(ที่อยู่(จัดส่ง)?|ส่งที่)\s*[:：]?\s*/, '').replace(/[\s,]+$/, '').replace(/\s+/g, ' ').trim().slice(0, 160);

const PHONE = /(?:\+?66|0)[\d\s-]{8,13}\d/;
export const readPhone = (text) => { const p = String(text).replace(/[^\d+]/g, '').replace(/^\+?66/, '0'); return /^0\d{8,9}$/.test(p) ? p : ''; };
// ชื่อ เบอร์ และที่อยู่ในข้อความเดียว แบบที่คนซื้อของทางแชทส่งกัน
export function readAll(text) {
  let t = String(text), phone = ''; const m = PHONE.exec(t.replace(/\n/g, '\u0001')); if (m) { phone = readPhone(m[0]); if (phone) t = t.slice(0, m.index) + '\n' + t.slice(m.index + m[0].length); }
  t = t.replace(/(เบอร์โทรศัพท์|เบอร์โทร|เบอร์|โทรศัพท์|โทร\.?|tel\.?)\s*[:：]?\s*(?=\n|$)/gi, ' ');
  const a = readAddress(t); if (!a) return null;
  const lines = a.detail ? t.split('\n').map((x) => x.trim()).filter(Boolean) : [], first = (lines[0] || '').replace(/^(ชื่อ(-นามสกุล|ผู้รับ)?|ผู้รับ|คุณ(?=\s))\s*[:：]?\s*/, ''), i = first.search(/\d|ที่อยู่|บ้านเลขที่|หมู่|ซอย|ถนน/);
  const name = (i < 0 ? first : first.slice(0, i)).replace(/[\s,:：-]+$/, '').trim(); if (name.length < 2 || name.length > 80 || /(ตำบล|อำเภอ|จังหวัด|แขวง|เขต)/.test(name)) return { ...a, name: '', phone };
  const k = a.detail.indexOf(name); return { ...a, name, phone, detail: clean(k > -1 ? a.detail.slice(k + name.length) : a.detail) };
}
