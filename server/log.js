// ประวัติการทำงานหลังบ้าน: ใครทำอะไร เมื่อไร กับข้อมูลไหน เซิร์ฟเวอร์จดเองจากข้อมูลก่อนและหลังแก้ เปิดดูได้เฉพาะเจ้าของร้าน ไม่มีคำสั่งแก้หรือลบ
// จดไว้ในเอกสารเดียวกับข้อมูลที่ถูกแก้ จึงเขียนครั้งเดียวพร้อมกัน ไม่กินโควตาเพิ่ม และไม่มีการแก้ที่ไม่ถูกจด
// แชท LINE ไม่มีเอกสาร พักไว้ใน Runtime Cache แล้วเขียนรวมเป็นชุด ห้ามส่งรหัสผ่านหรือกุญแจใด ๆ เข้ามาที่นี่
import { getCache } from '@vercel/functions';
import { read, update } from './db.js';
import { months } from './logic.js';

const DAYS = 90, MAX = 300, cut = (v, n = 120) => { const t = String(v).replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const say = (v) => (v == null || v === '' ? '' : v === true ? 'เปิด' : v === false ? 'ปิด' : typeof v === 'number' ? v.toLocaleString('en-US') : cut(v));
export const OWNER = { owner: true };
// k ประเภท, a ทำอะไร, o กับอะไร, c รายการที่เปลี่ยน [ชื่อ, ค่า] หรือ [ชื่อ, เดิม, ใหม่], x ลบข้อมูล
export const entry = (me, k, a, o, c, x) => ({ t: new Date().toISOString(), by: me.owner ? 'own' : me.id, ...(me.owner ? {} : { n: me.name }), k, a, o: cut(o || ''), ...(c && c.length ? { c: c.slice(0, 20).map(([l, ...v]) => [cut(l), ...v.map(say)]) } : {}), ...(x ? { x: 1 } : {}) });
// เก็บ 90 วัน ถ้าเกินจำนวน ตัดรายการเก่าที่ไม่ใช่การลบก่อน
function trim(l) {
  const from = new Date(Date.now() - DAYS * 864e5).toISOString(); l = l.filter((e) => e.t > from).sort((a, b) => (a.t < b.t ? 1 : a.t > b.t ? -1 : 0)); let n = l.length - MAX;
  for (const all of [false, true]) for (let i = l.length - 1; i >= 0 && n > 0; i--) if (all || !l[i].x) { l.splice(i, 1); n--; }
  return l;
}
export const put = (d, ...list) => { d.log = trim([...list, ...(d.log || [])]); return d; };
export const note = (d, me, ...x) => put(d, entry(me, ...x));
export const bare = (d) => { if (!d || !d.log) return d; const { log, ...rest } = d; return rest; };
// รายการที่ค่าเปลี่ยนจริง a, b = { ชื่อ: ค่า }
export const diff = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => say(a[k]) !== say(b[k])).map((k) => [k, a[k] ?? '', b[k] ?? '']);

// เรื่องที่ไม่มีเอกสารของตัวเอง เช่น ตั้งค่าอีเมลและ LINE
export const alone = (...list) => update('log', (d) => put(d || {}, ...list));
const key = (id) => 'eba-log-1-' + id, MANY = 10, LONG = 3600e3;
// จดเรื่องแชท LINE: แยกช่องตามคน เขียนลงที่เก็บเมื่อครบสิบรายการหรือค้างเกินหนึ่งชั่วโมง now = เขียนทันที
export async function line(me, a, o, c, x) {
  const e = entry(me, 'chat', a, o, c, x), id = key(e.by);
  try {
    const l = [e, ...((await getCache().get(id)) || [])]; if (!x && l.length < MANY && Date.parse(l.at(-1).t) > Date.now() - LONG) return await getCache().set(id, l, { ttl: 30 * 86400 });
    await alone(...l); await getCache().delete(id);
  } catch (err) { console.error('log', err.message); await alone(e).catch((y) => console.error('log', y.message)); }
}
const waiting = async (ids) => (await Promise.all(ids.map((id) => getCache().get(key(id)).catch(() => null)))).flat().filter(Boolean);
// เลิกเป็นทีมงานแล้ว เขียนรายการที่พักไว้ให้หมดก่อน
export async function settle(id) { try { const l = await waiting([id]); if (l.length) { await alone(...l); await getCache().delete(key(id)); } } catch (e) { console.error('log', e.message); } }

export async function list(ids) {
  const [soon, ...docs] = await Promise.all([waiting(['own', ...ids]), ...['log', 'shop', 'chat', 'members', 'book', 'auth', ...months(5)].map(read)]), seen = new Set(), from = new Date(Date.now() - DAYS * 864e5).toISOString();
  return [soon, ...docs.map((d) => (d && d.log) || [])].flat().filter((e) => { const k = JSON.stringify(e); return e.t > from && !seen.has(k) && seen.add(k); }).sort((a, b) => (a.t < b.t ? 1 : a.t > b.t ? -1 : 0));
}

// ---------- แปลข้อมูลร้านเป็นคำที่อ่านเข้าใจ ----------
const baht = (n) => (n == null || n === '' ? '' : '฿' + (+n).toLocaleString('en-US'));
export const orderName = (o) => `${o.id} ${(o.customer && o.customer.name) || ''}`;
export const orderLook = (S, o) => ({ สถานะ: S.statusLabel(o.status), ค่าจัดส่ง: baht(o.ship), ยอดรวม: baht(o.total), เลขพัสดุ: o.track, ยอดที่รับแล้ว: typeof o.paid === 'number' ? baht(o.paid) : o.paid });
export const chatName = (t) => t.name || t.phone || 'ลูกค้าไม่ระบุชื่อ';
export const memberName = (m) => `${m.title || ''}${m.first || ''} ${m.last || ''}`.trim();

const BRAND = { name: 'ชื่อร้าน', th: 'ชื่อภาษาไทย', tagline: 'คำโปรย', phone: 'เบอร์โทรร้าน', line: 'ไอดี LINE', facebook: 'Facebook', tiktok: 'TikTok', email: 'อีเมล', address: 'ที่อยู่ร้าน', hours: 'เวลาเปิดร้าน', google: 'Google Client ID', theme: 'สีร้าน', returns: 'เงื่อนไขคืนสินค้า', leadTime: 'ระยะเวลาจัดส่ง', membersOnly: 'ต้องเป็นสมาชิกก่อนสั่งซื้อ', 'shipping.mode': 'วิธีคิดค่าส่ง', 'shipping.fee': 'ค่าส่ง', 'shipping.freeOver': 'ส่งฟรีเมื่อซื้อครบ', 'shipping.note': 'หมายเหตุค่าส่ง', 'pickup.on': 'รับที่ร้าน', 'pickup.place': 'จุดรับที่ร้าน', 'pay.promptpay.on': 'รับพร้อมเพย์', 'pay.promptpay.id': 'เลขพร้อมเพย์', 'pay.promptpay.name': 'ชื่อบัญชีพร้อมเพย์', 'pay.bank.on': 'รับโอนเข้าบัญชี', 'pay.bank.bank': 'ธนาคาร', 'pay.bank.no': 'เลขบัญชี', 'pay.bank.name': 'ชื่อบัญชี', 'pay.cod.on': 'เก็บเงินปลายทาง' };
function brandLook(b) {
  const out = {}; (function walk(x, at) { for (const k of Object.keys(x)) { const p = at + k; if (x[k] && typeof x[k] === 'object') walk(x[k], p + '.'); else if (p === 'shipping.mode') out[BRAND[p]] = x[k] === 'flat' ? 'อัตราเดียว' : 'ร้านแจ้งทีหลัง'; else if (BRAND[p]) out[BRAND[p]] = x[k]; else if (p.startsWith('shipping.byProvince.')) out['ค่าส่ง ' + k] = x[k]; } })(b, ''); return out;
}
function productLook(p, cats) {
  if (!p) return {}; const out = { ชื่อ: p.name, ประเภท: p.type, หมวด: (cats.find((c) => c.id === p.cat) || {}).name || p.cat, หน้าร้าน: p.hidden ? 'ซ่อน' : 'แสดง', วิธีใช้: (p.how || []).join(' / '), คำเตือน: (p.warn || []).join(' / ') };
  for (const v of p.variants || []) { out['ราคา ' + (v.label || v.id)] = baht(v.price); if (v.stock != null && v.stock !== '') out['จำนวน ' + (v.label || v.id)] = v.stock; } return out;
}
const flip = (r) => Object.fromEntries((r.rules || []).map((x) => ['คำว่า ' + x.k, x.a]));
// ทำคำสั่งกับข้อมูลร้าน แล้วคืนรายการที่ต้องจด
export function shopDo(s, me, fn, args) {
  const { S } = s, cats = s.CATS || [], id = args[0], list = [], add = (...x) => list.push(entry(me, ...x)), go = () => S[fn](...args);
  if (fn === 'saveBrand') { const a = S.brand(); go(); const b = S.brand(), c = diff(brandLook(a), brandLook(b)); if (a.logo !== b.logo) c.push(['โลโก้', b.logo ? 'เปลี่ยนรูป' : 'เอาออก']); if (c.length) add('settings', 'แก้ตั้งค่าร้าน', '', c); }
  else if (fn === 'saveProduct' || fn === 'resetProduct') {
    const a = S.product(id), la = productLook(a, cats); go(); const b = S.product(id), name = (b || a || {}).name || String(id);
    if (!b) { if (a) add('product', 'ลบสินค้า', name, [], 1); } else if (!a) add('product', 'เพิ่มสินค้า', name, Object.entries(productLook(b, cats)).filter(([, v]) => v));
    else if (fn === 'resetProduct') add('product', 'คืนค่าเดิมของสินค้า', name, diff(la, productLook(b, cats)), 1);
    else { const c = diff(la, productLook(b, cats)); if (a.img !== b.img) c.push(['รูปสินค้า', 'เปลี่ยนรูป']); const other = ({ cost, ...x }) => JSON.stringify({ ...x, variants: x.variants.map(({ cost, ...v }) => v) }); if (c.length || other(a) !== other(b)) add('product', 'แก้สินค้า', name, c.length ? c : [['รายละเอียด', 'แก้ไข']]); }
  } else if (fn === 'saveCosts') {
    const look = () => { const c = S.get('costs', {}); return Object.fromEntries(Object.keys(c).map((k) => { const [p, v] = k.split('/'), q = S.product(p), w = q && S.variant(q, v); return [q ? q.name + (w && w.label ? ' ' + w.label : '') : k, baht(c[k])]; })); };
    const a = look(); go(); const c = diff(a, look()); if (c.length) add('buy', 'แก้ต้นทุน', c.length > 1 ? c.length + ' รายการ' : c[0][0], c);
  } else if (fn === 'saveReplies') {
    const look = (r) => ({ คำทักทาย: r.hi, เมื่อไม่พบคำตอบ: r.none, ...flip(r) }), a = look(S.replies()); go(); const c = diff(a, look(S.replies())); if (c.length) add('settings', 'แก้คำตอบอัตโนมัติ', '', c, c.every((x) => !x[2]));
  } else if (fn === 'importAll') { go(); add('settings', 'กู้คืนข้อมูลจากไฟล์สำรอง', 'ข้อมูลร้านทั้งชุด', [], 1); }
  else if (fn === 'undoMigrate' || fn === 'keepNew') { const was = S.get('before'); go(); if (was) add('product', fn === 'keepNew' ? 'ลบค่าเดิมที่สำรองไว้' : 'นำค่าเดิมกลับมา', 'ชื่อ ราคา ต้นทุน และค่าส่ง', [], fn === 'keepNew'); }
  else if (fn === 'clearAsked') { const n = S.get('asked', []).length; go(); if (n) add('chat', 'ล้างรายการคำถามที่ตอบไม่ได้', n + ' รายการ', [], 1); }
  else { const a = JSON.stringify(S.get('askDone')); go(); if (a !== JSON.stringify(S.get('askDone'))) add('product', 'ติ๊กรายการรอข้อมูล', ''); }
  return list;
}

const ROUND = { ordered: 'สั่งต้นทางแล้ว', arrived: 'ของมาถึงแล้ว', done: 'ส่งลูกค้าครบแล้ว' }, day = (t) => new Date(Date.parse(t) + 7 * 3600e3).toISOString().slice(0, 10).split('-').reverse().join('/');
const KIND = {
  Round: ['rounds', 'รอบสั่งซื้อ', (r) => 'รอบวันที่ ' + (Date.parse(r.at) ? day(r.at) : r.id), (r) => ({ สถานะ: ROUND[r.status], คำสั่งซื้อในรอบ: r.orders.length + ' ใบ', จำนวนสินค้า: r.items.reduce((n, i) => n + i.qty, 0) + ' ชิ้น', ค่าส่งจากต้นทาง: baht(r.ship), ยอดที่จ่ายจริง: baht(r.paid), หมายเหตุ: r.note, ...Object.fromEntries(r.items.map((i) => ['ต้นทุน ' + i.name + (i.label ? ' ' + i.label : ''), baht(i.cost)])) })],
  Entry: ['ledger', 'รายการบัญชี', (e) => e.cat || 'รายการ', (e) => ({ วันที่: e.day, ประเภท: e.dir === 'in' ? 'เงินเข้า' : 'เงินออก', หมวด: e.cat, จำนวนเงิน: baht(e.amount), หมายเหตุ: e.note })],
  Source: ['sources', 'ร้านต้นทาง', (s) => s.name, (s) => ({ ชื่อ: s.name, ช่องทางติดต่อ: s.contact, หมายเหตุ: s.note })],
};
export function bookDo(S, me, fn, x) {
  const [, act, kind] = /^(save|remove)(\w+)$/.exec(fn), [where, label, name, look] = KIND[kind], id = act === 'save' ? x.id : x, find = () => S.book()[where].find((y) => y.id === id), a = find(); S[fn](x); const b = find();
  if (!a && !b) return []; if (!b) return [entry(me, 'buy', 'ลบ' + label, name(a), Object.entries(look(a)).filter(([, v]) => v), 1)]; if (!a) return [entry(me, 'buy', 'เพิ่ม' + label, name(b), Object.entries(look(b)).filter(([, v]) => v))];
  const c = diff(look(a), look(b)); return c.length ? [entry(me, 'buy', 'แก้' + label, name(b), c)] : [];
}
