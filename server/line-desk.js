// กล่องข้อความหลังบ้านฝั่ง LINE: จำบทสนทนา ส่งคำตอบของแอดมินเข้า LINE และสลับว่าแอดมินหรือระบบเป็นคนตอบ
// เก็บใน Runtime Cache ไม่แตะที่เก็บข้อมูลหลัก จึงไม่กินโควตา อยู่ 30 วันนับจากข้อความล่าสุด ประวัติเต็มอยู่ในแอป LINE Official Account เสมอ
// ข้อความที่แอดมินพิมพ์ในแอป LINE นั้น LINE ไม่ส่งมาที่เว็บ หลังบ้านจึงมีปุ่มบอกว่าตอบแล้วและปุ่มปิดแชท
import { createHash } from 'node:crypto';
import { getCache } from '@vercel/functions';
import { box, LineError, photo, profile, push, quota, reply } from './line-api.js';
import { shrink } from './line-pics.js';
import { limit, purge, Stop, text } from './web.js';

const KEEP = 30 * 86400, MAX = 80, LONG = 60, LIST = 'eba-line-list-1', FRESH = 15 * 60e3;
// แอดมินรับแชทไว้ หรือลูกค้าขอคุยกับแอดมิน: ระบบเงียบจนกดปิดแชท ถ้าลืมปิด กลับมาตอบเองเมื่อลูกค้าเงียบไป 3 วัน
export const ASKED = 3 * 864e5;
export const idOf = (user) => createHash('sha256').update(user).digest('hex').slice(0, 32);
export const stateKey = (h) => 'eba-line-1-' + h;
const talkKey = (h) => 'eba-line-talk-1-' + h, get = async (h) => upgrade(await getCache().get(talkKey(h))), cut = (t, n) => (t.length > n ? t.slice(0, n - 1) + '…' : t);
const hashOf = (k) => { const m = /^line-([0-9a-f]{32})$/.exec(typeof k === 'string' ? k : ''); if (!m) throw new Stop(400, 'id'); return m[1]; };
// n ที่ข้อความ = ยังไม่มีใครตอบ เลขแดงในหลังบ้านคือจำนวนข้อความพวกนี้ (1 ข้อความ, 2 แค่กดขอคุยกับแอดมิน ยังไม่ได้พิมพ์อะไร)
const answered = (m) => m.map(({ n, ...x }) => x), waits = (t) => t.m.filter((m) => m.n).length;
// แชทที่เก็บไว้ก่อน 2 ม.ค. 2570 นับเป็นตัวเลขรวม ซึ่งนับสลิปและปุ่มที่ระบบตอบไปแล้วด้วย เหลือเฉพาะข้อความที่ยังไม่มีคำตอบหลังร้านตอบครั้งล่าสุด
function upgrade(t) { if (!t || t.wait === undefined) return t; const { wait, ...x } = t, last = x.m.findLastIndex((m) => m.w === 's'); return { ...x, m: wait ? x.m.map((m, i) => (i > last ? m : answered([m])[0])) : answered(x.m) }; }
// อ่านแล้วเขียนติดกัน แชทแยกคนละช่อง จึงแทบไม่มีจังหวะเขียนทับกัน
async function edit(h, f) { const t = f((await get(h)) || null); if (t) await getCache().set(talkKey(h), t, { ttl: KEEP }); return t; }
// รายชื่อแชทใช้ช่องเดียวร่วมกัน เขียนแล้วอ่านทวน ถ้าถูกคนอื่นเขียนทับให้ใส่ใหม่
async function enlist(h) {
  const c = getCache();
  for (let i = 0; i < 4; i++) {
    const l = (await c.get(LIST)) || {}, now = Date.now(); if (l[h] > now - 6 * 36e5) return; l[h] = now;
    await c.set(LIST, Object.fromEntries(Object.entries(l).sort((a, b) => b[1] - a[1]).slice(0, MAX)), { ttl: KEEP }); await new Promise((ok) => setTimeout(ok, 60 + Math.random() * 120));
  }
}

// ---------- จดข้อความ ----------
const KIND = { sticker: 'สติกเกอร์', video: 'วิดีโอ', audio: 'ข้อความเสียง', file: 'ไฟล์', location: 'ตำแหน่งที่ตั้ง' };
const TAP = { home: 'เลือกสินค้า', cart: 'ดูตะกร้า', clear: 'ล้างตะกร้า', go: 'สั่งซื้อ', track: 'ติดตามคำสั่งซื้อ', ok: 'ยืนยันคำสั่งซื้อ', owe: 'โอนเงินที่ค้างอยู่', again: 'ส่งสลิปใหม่', stop: 'หยุดการสั่งซื้อ', talk: 'คุยกับแอดมิน', fix: 'แก้ไขข้อมูล', nonote: 'ไม่มีข้อความถึงร้าน', addr: 'เลือกที่อยู่เดิม', use: 'ใช้ที่อยู่เดิม', new: 'ใช้ที่อยู่ใหม่', who: 'ใช้ชื่อเดิม' };
// LINE ส่งมาแต่รหัสของปุ่ม แปลงกลับเป็นคำที่แอดมินอ่านเข้าใจ
function tapped(x, data) {
  const [act, a, b, c] = data.split('|'), p = x.S && /^(see|add|set|ask|edit)$/.test(act) ? x.S.product(a) : null, v = p && x.S.variant(p, b), name = p ? [p.name, v && v.label].filter(Boolean).join(' ') : 'สินค้า';
  switch (act) {
    case 'cat': return ((x.CATS || []).find((k) => k.id === a) || {}).name || 'หมวดสินค้า';
    case 'see': return 'ดู ' + name; case 'add': return `ใส่ตะกร้า ${name} จำนวน ${c}`; case 'set': return `แก้จำนวน ${name} เป็น ${c}`; case 'ask': case 'edit': return 'ระบุจำนวน ' + name;
    case 'pv': return a; case 'ds': return b; case 'sd': return c; case 'ful': return a === 'pickup' ? 'รับที่ร้าน' : 'จัดส่งตามที่อยู่'; case 'pay': return a === 'bank' ? 'โอนเข้าบัญชี' : 'พร้อมเพย์';
  }
  return Object.hasOwn(TAP, act) ? TAP[act] : 'ปุ่มในแชท';
}
function heard(x, e) {
  const at = new Date(e.timestamp > Date.now() - 864e5 && e.timestamp <= Date.now() ? e.timestamp : Date.now()).toISOString(), m = e.message || {};
  if (e.type === 'follow') return { w: 'c', t: 'เพิ่มร้านเป็นเพื่อน', tap: 1, at };
  if (e.type === 'postback') return { w: 'c', t: 'กด ' + cut(tapped(x, String((e.postback && e.postback.data) || '')), 200), tap: 1, at };
  const id = text(m.id, 40); if (m.type === 'text') return { w: 'c', t: cut(text(m.text, 5000), 1000), at, id };
  if (m.type === 'image') return { w: 'c', t: '', at, id, pic: id };
  return { w: 'c', t: 'ส่ง' + (KIND[m.type] || 'ข้อความ') + [m.fileName, m.title, m.address].map((t) => text(t, 200)).filter(Boolean).map((t) => ' ' + t).join('') + (m.type === 'sticker' ? '' : ' เปิดดูได้ในแอป LINE'), tap: 1, at, id };
}
const said = (out) => cut(out.map((m) => (m.type === 'text' ? m.text : m.type === 'flex' ? `[การ์ด] ${m.altText}` : '[รูป QR สำหรับโอนเงิน]')).join('\n'), 1000);

// ชื่อและรูปของลูกค้าถาม LINE ใหม่วันละครั้ง เผื่อลูกค้าเปลี่ยนรูป
function faced(t, who) { if (who) { if (who.name) t.name = who.name; t.face = who.pic; t.pa = Date.now(); } return t; }

// เรียกหลังระบบตอบแล้ว out คือสิ่งที่ตอบไป need คือเรื่องที่ต้องให้แอดมินตอบ
export async function note(x, e, s, out, need) {
  const user = e.source.userId, h = idOf(user), old = await get(h), who = old && old.pa > Date.now() - 864e5 ? null : await profile(x.box, user).catch(() => null);
  await edit(h, (t) => {
    t = t || { u: user, m: [] }; const now = Date.now(); faced(t, who); if (s.f && s.f.phone) t.tel = s.f.phone;
    // ขอคุยกับแอดมินแล้วพิมพ์ต่อ นับเฉพาะที่พิมพ์ กดขอแล้วกลับไปใช้ระบบเอง ถือว่าไม่ต้องตอบแล้ว
    const on = !need && (s.req || s.adm), m = t.m.map((y) => (y.n === 2 && !on ? answered([y])[0] : y));
    t.m = [...m, { ...heard(x, e), ...(need ? { n: need === 'talk' ? 2 : 1 } : {}) }, ...(out.length ? [{ w: 'b', t: said(out), at: new Date(now).toISOString() }] : [])].slice(-LONG);
    return Object.assign(t, { at: new Date(now).toISOString(), until: s.until || 0, off: false, rt: !out.length && e.replyToken ? { t: e.replyToken, at: now } : null });
  });
  await enlist(h); await purge('line');
}
// ลูกค้ายกเลิกข้อความที่ส่ง ให้หายจากหลังบ้านด้วย ลูกค้าบล็อกร้าน บอกแอดมินว่าส่งไม่ถึง
export async function gone(e) {
  const h = idOf(e.source.userId), id = e.type === 'unsend' && e.unsend && e.unsend.messageId;
  const t = await edit(h, (t) => (!t ? null : e.type === 'unfollow' ? { ...t, off: true } : { ...t, m: t.m.filter((m) => !id || m.id !== id) })); if (t) await purge('line');
}

// ---------- หลังบ้าน ----------
// ไอดี LINE ของลูกค้าและกุญแจตอบกลับอยู่ที่เซิร์ฟเวอร์ ไม่ส่งไปหน้าเว็บ
const view = (h, t) => ({ k: 'line-' + h, src: 'line', name: t.name || '', phone: t.tel || '', face: t.face || '', at: t.at, wait: waits(t), hold: t.until > Date.now(), ...(t.off ? { off: true } : {}), m: t.m.map(({ id, ...m }) => m) });
// null = ยังไม่ได้เชื่อม LINE
export async function list() {
  try {
    const b = (await box()) || (await box(20e3)); if (!b) return null;
    const ids = Object.keys((await getCache().get(LIST)) || {}), all = await Promise.all(ids.map((h) => get(h)));
    // แชทที่เก็บไว้ก่อนมีรูป: ขอรูปให้ครั้งละ 10 แชท แชทละครั้งเดียว
    await Promise.all(all.map((t, i) => [t, i]).filter(([t]) => t && !t.pa).slice(0, 10).map(async ([t, i]) => { const who = (await profile(b, t.u).catch(() => null)) || { name: '', pic: '' }; all[i] = (await edit(ids[i], (x) => x && faced(x, who))) || t; }));
    return all.map((t, i) => t && view(ids[i], t)).filter(Boolean).sort((a, b) => (a.at < b.at ? 1 : -1));
  } catch (e) { console.error('line desk', e.message); return []; }
}
const need = async (h) => { const t = await get(h); if (!t) throw new Stop(404, 'gone'); return t; };
const ready = async () => { const b = await box(); if (!b) throw new Stop(409, 'line-off'); return b; };
async function turn(h, on) { const c = getCache(), s = (await c.get(stateKey(h))) || {}, until = on ? Date.now() + ASKED : 0; await c.set(stateKey(h), { ...s, adm: on, req: false, until }, { ttl: KEEP }); return until; }
async function change(h, f, over) { await need(h); const t = await edit(h, (x) => x && Object.assign(x, f, over ? { m: answered(x.m) } : {})); if (!t) throw new Stop(404, 'gone'); await purge('line'); return { t: view(h, t) }; }

export const take = async (k) => { const h = hashOf(k); await need(h); return change(h, { until: await turn(h, true) }); };
// ปิดแชท: ระบบกลับมาตอบลูกค้าคนนี้ตั้งแต่ข้อความถัดไป
export const free = async (k) => { const h = hashOf(k); await need(h); return change(h, { until: await turn(h, false) }, true); };
export const done = async (k) => change(hashOf(k), {}, true);
export const nameIn = async (k) => { const t = await get(hashOf(k)); return t ? t.name || t.tel || 'ลูกค้าใน LINE' : ''; };
export async function remove(k) {
  const h = hashOf(k), c = getCache(); await c.delete(talkKey(h)); const l = (await c.get(LIST)) || {}; delete l[h]; await c.set(LIST, l, { ttl: KEEP }); await purge('line'); return { gone: k };
}
function why(e) {
  if (!(e instanceof LineError)) return new Stop(502, 'line-fail');
  return new Stop(502, e.status === 429 && /monthly limit/i.test(e.message) ? 'line-quota' : e.status === 401 || / token$/.test(e.message) ? 'line-auth' : 'line-fail');
}
// ตอบด้วยกุญแจตอบกลับของข้อความล่าสุดก่อน เพราะไม่นับโควตา กุญแจหมดอายุใน 1 นาทีโดยประมาณ ใช้ไม่ได้แล้วจึงส่งแบบนับโควตา
export async function say(k, x, id) {
  const h = hashOf(k), t = await need(h), b = await ready(), msg = text(x, 1000); if (!msg || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) throw new Stop(400, 'form'); limit('line say', 120, 10);
  if (t.m.some((m) => m.key === id)) return { t: view(h, t), again: true }; // กดส่งซ้ำหลังเน็ตสะดุด
  const list = [{ type: 'text', text: msg }]; let free = false;
  if (t.rt && t.rt.at > Date.now() - FRESH) { try { await reply(b, t.rt.t, list); free = true; } catch (e) { if (!(e instanceof LineError) || e.status !== 400) { console.error('line say', e.message); throw why(e); } } }
  if (!free) { try { await push(b, t.u, list, id); } catch (e) { if (!(e instanceof LineError && e.status === 409)) { console.error('line say', e.message); throw why(e); } } left = null; }
  const until = await turn(h, true), at = new Date().toISOString();
  const n = await edit(h, (y) => { y = y || t; return Object.assign(y, { at, until, rt: null, m: [...answered(y.m), { w: 's', t: msg, at, key: id }].slice(-LONG) }); });
  await purge('line'); return { t: view(h, n), free };
}
// LINE เก็บรูปไว้ระยะหนึ่ง หลังบ้านขอมาดูเมื่อเปิดแชท ไม่เก็บซ้ำในเว็บ
export async function pic(k, id) {
  const t = await need(hashOf(k)); if (typeof id !== 'string' || !t.m.some((m) => m.pic && m.pic === id)) throw new Stop(404, 'gone');
  try { return { img: await shrink(await photo(await ready(), id)) }; } catch (e) { if (!(e instanceof Stop)) console.error('line pic', e.message); throw new Stop(404, 'gone'); }
}
let left = null;
export async function rest() { const b = await ready(); if (!left || left.at < Date.now() - 5 * 60e3) { try { left = { at: Date.now(), ...(await quota(b)) }; } catch (e) { throw why(e); } } return { max: left.max, used: left.used }; }
