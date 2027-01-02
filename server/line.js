// ร้านในแชท LINE: เลือกหมวด เลือกสินค้าและจำนวน กรอกข้อมูลตามลำดับเดียวกับเว็บ โอนเงิน ส่งสลิป แล้วรอแอดมินตอบ
// ไม่ใช้ AI ราคาและคำสั่งซื้อเป็นชุดเดียวกับหน้าเว็บ (webapp/js/store.js, server/orders.js)
// สิ่งที่ลูกค้าเลือกค้างไว้เก็บใน Runtime Cache ไม่กินโควตาที่เก็บข้อมูล คำสั่งซื้อจริงเก็บเมื่อกดยืนยัน
import { createHash } from 'node:crypto';
import { getCache } from '@vercel/functions';
import { read } from './db.js';
import { ASKING, hello, look, nod, urgent } from './line-answers.js';
import * as C from './line-cards.js';
import { nameOf, photo, reply } from './line-api.js';
import { ASKED, gone, idOf, note, stateKey } from './line-desk.js';
import { qrPic, slipOf } from './line-pics.js';
import { fileOf, months, open, thai } from './logic.js';
import { attachSlip, place, readForm } from './orders.js';
import { districts, match, provinces, readAddress, readAll, readPhone, subdistricts, zipOf } from './thai.js';
import { limit, SHOP_COPY, Stop } from './web.js';

const DAY = 864e5, KEEP = 30 * 86400, GREET = 3 * DAY, LINES = 40;
// ช่วงที่แอดมินคุยเอง ระบบไม่ตอบแทรก: หลังส่งสลิป 7 วัน, หลังถามเรื่องที่ไม่มีคำตอบ 1 วันนับจากข้อความล่าสุดของลูกค้า, หลังขอคุยกับแอดมิน (req) หรือแอดมินรับแชทในหลังบ้าน (adm) จนกว่าแอดมินจะปิดแชท (server/line-desk.js)
// ลูกค้ากดเลือกสินค้าเมื่อไรระบบกลับมาตอบ ยกเว้นแอดมินรับแชทอยู่ ปุ่มยังใช้ได้แต่ข้อความที่พิมพ์เป็นของแอดมิน
const PAID = 7 * DAY, CHAT = DAY, held = (s) => s.until > Date.now(), hold = (s, span) => { s.until = Math.max(s.until || 0, Date.now() + span); };
const later = (s) => hold(s, s.adm || s.req ? ASKED : CHAT), wake = (s) => { if (!s.adm) { s.until = 0; s.req = false; } };

// ---------- ข้อมูลร้าน ----------
// ใช้สำเนาที่จำไว้ ไม่ต้องอ่านที่เก็บข้อมูลทุกข้อความ ร้านแก้ราคาแล้วสำเนาถูกล้างทันที (purge ใน server/web.js)
export async function shop(fresh) {
  const c = getCache(); let d = fresh ? null : await c.get(SHOP_COPY).catch(() => null);
  if (!d) { const { brand, products, replies, dataVersion } = open(await read('shop')).dump(); d = { brand, products, replies, dataVersion }; await c.set(SHOP_COPY, d, { ttl: 3600 }).catch((e) => console.error('line shop', e.message)); }
  return open(Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined)), true);
}

// ---------- ลำดับคำถาม ตรงกับหน้าสั่งซื้อบนเว็บ ----------
function steps(x, f) {
  const b = x.S.brand(), pays = x.S.payOptions(); if (!b.pickup.on) f.fulfil = 'ship'; const ship = f.fulfil !== 'pickup';
  return [['name', f.name], ['phone', f.phone], ...(b.pickup.on ? [['fulfil', f.fulfil]] : []), ...(ship ? ['detail', 'province', 'district', 'subdistrict'].map((k) => [k, f[k]]) : []), ...(pays.length > 1 ? [['pay', pays.some((p) => p.id === f.pay) && f.pay]] : [])];
}
const STOP = C.post('ยกเลิกการสั่งซื้อ', 'stop'), TALK = C.post('คุยกับแอดมิน', 'talk'), HOME = C.post('เลือกสินค้า', 'home'), MORE = C.post('ดูหมวดอื่น', 'home'), CART = C.post('ดูตะกร้า', 'cart'), NEW = C.post('ใช้ที่อยู่ใหม่', 'new');
const owes = (s) => (s.owe ? C.post('โอนเงินที่ค้างอยู่', 'owe') : null);

// ถามช่องถัดไปที่ยังว่าง ครบแล้วแสดงใบสรุปให้ตรวจ
function next(x, s, lead) {
  const list = steps(x, s.f), i = list.findIndex(([, v]) => !v); if (i < 0) return review(x, s, lead);
  const k = list[i][0], at = `(${i + 1}/${list.length}) `, old = s.book && s.book.length ? C.post('เลือกที่อยู่เดิม', 'addr') : null, q = C.quick(old, STOP, TALK), pre = lead ? lead + '\n\n' : ''; s.step = k;
  switch (k) {
    case 'name': return [C.say(pre + at + 'ชื่อ-นามสกุลผู้รับ\nพิมพ์ชื่อแล้วกดส่งได้เลย', C.quick(names(s).map((a) => C.post(a.name, 'who|' + keyOf(a))), old, STOP, TALK))];
    case 'phone': return [C.say(pre + at + 'เบอร์โทรศัพท์ผู้รับ\nเช่น 0812345678', q)];
    case 'fulfil': return [C.say(pre + at + 'รับสินค้าอย่างไร', C.quick(C.post('จัดส่งตามที่อยู่', 'ful|ship'), C.post('รับที่ร้าน', 'ful|pickup'), STOP))];
    case 'detail': return [C.say(pre + at + 'ที่อยู่จัดส่ง: บ้านเลขที่ หมู่ ซอย ถนน\nหรือพิมพ์ที่อยู่เต็มพร้อมรหัสไปรษณีย์ในข้อความเดียวก็ได้', q)];
    case 'province': return [C.picker(x, 'เลือกจังหวัด', provinces(), (p) => 'pv|' + p), C.say(pre + at + 'จังหวัด\nพิมพ์ชื่อจังหวัด หรือเลื่อนเลือกด้านบน', q)];
    case 'district': return [C.picker(x, 'เลือกอำเภอ / เขต', districts(s.f.province), (d) => `ds|${s.f.province}|${d}`), C.say(pre + at + 'อำเภอ / เขต\nพิมพ์ชื่อ หรือกดเลือกด้านบน', q)];
    case 'subdistrict': return [C.picker(x, 'เลือกตำบล / แขวง', subdistricts(s.f.province, s.f.district), (t) => `sd|${s.f.province}|${s.f.district}|${t}`), C.say(pre + at + 'ตำบล / แขวง\nพิมพ์ชื่อ หรือกดเลือกด้านบน รหัสไปรษณีย์ระบบใส่ให้เอง', q)];
    default: return [C.say(pre + at + 'วิธีชำระเงิน', C.quick(x.S.payOptions().map((p) => C.post(p.label, 'pay|' + p.id)), STOP))];
  }
}
const quote = (x, s) => x.S.quote(s.cart, s.f.fulfil, s.f.province);
// รายการที่ร้านเลิกขายหรือมีไม่พอ ปรับตะกร้าให้ก่อน คืนข้อความบอกลูกค้า
function settle(x, s) {
  const bad = quote(x, s).bad; if (!bad.length) return '';
  s.cart = s.cart.map((l) => { const b = bad.find((i) => i.pid === l.pid && i.vid === l.vid); return b ? { ...l, qty: Math.min(l.qty, b.left || 0) } : l; }).filter((l) => l.qty > 0);
  return 'ปรับตะกร้าให้แล้ว: ' + bad.map((i) => `${i.name || 'สินค้าหนึ่งรายการ'} ${i.left ? `เหลือ ${i.left} ชิ้น` : 'ไม่พร้อมจำหน่าย'}`).join(', ');
}
function cart(x, s, lead) {
  const note = [lead, settle(x, s)].filter(Boolean).join('\n'); s.step = '';
  if (!s.cart.length) { s.addr = 0; return [C.empty(x, note), C.cats(x, C.quick(owes(s), TALK))]; }
  return [note && C.say(note), C.cart(x, x.S.quote(s.cart, 'ship', s.f.province), C.quick(MORE, C.post('ล้างตะกร้า', 'clear'), owes(s), TALK))].filter(Boolean);
}
function review(x, s, lead) {
  const note = [lead, settle(x, s)].filter(Boolean).join('\n'); if (!s.cart.length) return cart(x, s, note);
  s.step = 'review'; s.oid = x.S.newId(new Date(thai().slice(0, 19)));
  return [note && C.say(note), C.review(x, quote(x, s), s.f, s.oid, C.quick({ ...C.post('เพิ่มข้อความถึงร้าน', 'fix|note'), inputOption: 'openKeyboard' }, CART, STOP, TALK))].filter(Boolean);
}

// ---------- ที่อยู่เดิม ----------
// เอาจากคำสั่งซื้อของบัญชี LINE นี้เท่านั้น ไม่ค้นจากเบอร์โทรศัพท์ เพราะอาจเป็นที่อยู่ของคนอื่น ที่ใช้ล่าสุดอยู่ก่อน
const WHO = ['name', 'phone'], PLACE = ['detail', 'province', 'district', 'subdistrict', 'zip'], BOOK = 9;
const entry = (c, a) => Object.fromEntries([...WHO.map((k) => [k, c[k] || '']), ...PLACE.map((k) => [k, a[k] || ''])]);
const keyOf = (a) => createHash('sha256').update([...WHO, ...PLACE].map((k) => a[k]).join('|')).digest('hex').slice(0, 12);
const once = (list, key) => list.filter((a, i) => list.findIndex((b) => key(b) === key(a)) === i);
const names = (s) => once(s.book || [], (a) => a.name + a.phone).slice(0, 4);
const chosen = (s) => s.addr > Date.now() - DAY; // เลือกหรือกำลังกรอกที่อยู่ของการสั่งซื้อครั้งนี้อยู่ ไม่ต้องถามซ้ำ
async function book(s, user) {
  if (!s.book) try { const all = (await Promise.all(months(6).map(read))).flatMap((d) => (d ? d.list : [])).filter((o) => o.line && o.line.u === user && o.address); s.book = once(all.sort((a, b) => (a.at < b.at ? 1 : -1)).map((o) => entry(o.customer, o.address)), keyOf).slice(0, BOOK); } catch (e) { console.error('line book', e.message); return []; }
  return s.book;
}
function choose(x, s, lead) {
  const f = s.f; if ([...WHO, ...PLACE].every((k) => f[k])) s.book = once([entry(f, f), ...s.book], keyOf).slice(0, BOOK); s.step = 'addr';
  return [C.say((lead ? lead + '\n\n' : '') + 'จัดส่งที่ไหน กดเลือกที่อยู่เดิม หรือใช้ที่อยู่ใหม่'), C.addresses(x, s.book.map((a) => ({ ...a, key: keyOf(a) })), NEW, C.quick(NEW, x.S.brand().pickup.on ? C.post('รับที่ร้าน', 'ful|pickup') : null, STOP, TALK))];
}
function use(s, a) { const { pay, note } = s.f; s.f = { name: a.name, phone: a.phone, detail: a.detail, fulfil: 'ship', ...(pay ? { pay } : {}), ...(note ? { note } : {}) }; setPlace(s.f, a.province, a.district, a.subdistrict); s.addr = Date.now(); }
// ที่อยู่ใหม่: แก้ระหว่างสั่งอยู่ ชื่อกับเบอร์ที่กรอกไว้ยังใช้ต่อ เริ่มสั่งครั้งใหม่ กรอกใหม่ทั้งหมด
function blank(s) { wipe(s.f, ...(chosen(s) ? [] : WHO), ...PLACE); s.f.fulfil = 'ship'; s.addr = Date.now(); }

// ---------- โอนเงิน ----------
function payWays(x, o) { // เหมือน payWays ใน webapp/js/shop.js
  const p = x.S.brand().pay; if (o.ship == null) return [];
  return [p.promptpay.on && x.QR.isValidId(p.promptpay.id) && o.pay !== 'bank' && 'promptpay', p.bank.on && p.bank.no && o.pay !== 'promptpay' && 'bank'].filter(Boolean);
}
function pay(x, s, o, lead) {
  const ways = payWays(x, o), q = C.quick({ type: 'cameraRoll', label: 'เลือกรูปสลิป' }, HOME, TALK); s.step = 'slip'; s.owe = o.id;
  if (!ways.length) return [C.say(`${lead || 'คำสั่งซื้อ ' + o.id} ยอดรวม ${C.baht(o.total)} บาท${o.ship == null ? ' (ยังไม่รวมค่าจัดส่ง)' : ''}\nแอดมินจะแจ้งเลขบัญชีในแชทนี้ โอนแล้วส่งรูปสลิปกลับมาได้เลย`, q)];
  return [lead && C.say(lead), C.pay(x, o, ways, ways.includes('promptpay') ? null : q), ways.includes('promptpay') && C.image(`${x.base}/l/${qrPic(x.box.secret, x.QR.promptPayPayload(x.S.brand().pay.promptpay.id, o.total))}`, q)].filter(Boolean);
}
const waiting = (o) => o.status === 'new' && o.pay !== 'cod' && !o.slip;
// คำสั่งซื้อล่าสุดของลูกค้าคนนี้ที่ตรงเงื่อนไข ใช้เมื่อสิ่งที่จำไว้หายไป
async function lastOrder(user, ok) { for (const d of await Promise.all(months(2).map(read))) { const o = d && d.list.find((y) => y.line && y.line.u === user && ok(y)); if (o) return o; } return null; }

async function confirm(x, s, user, id, total) {
  if (!id || id !== s.oid) { const o = id && fileOf(id) && (((await read(fileOf(id))) || { list: [] }).list.find((y) => y.id === id && y.line && y.line.u === user)); if (o) return waiting(o) ? pay(x, s, o) : [C.say(`ร้านได้รับคำสั่งซื้อ ${id} แล้ว`, C.quick(HOME, TALK))]; return s.cart.length ? start(x, s, user, 'ใบสรุปนี้เก่าแล้ว กรุณาตรวจใบล่าสุด') : cart(x, s); }
  if (!s.cart.length || steps(x, s.f).some(([, v]) => !v)) return next(x, s);
  limit('line order ' + user, 8, 60); const f = s.f, pays = x.S.payOptions();
  try {
    const o = await place(readForm({ id, customer: { name: f.name, phone: f.phone }, fulfil: f.fulfil, address: f, pay: pays.length > 1 ? f.pay : pays[0].id, note: f.note, items: s.cart, total: +total }), null, { line: { u: user, n: await nameOf(x.box, user).catch(() => '') } });
    s.cart = []; s.oid = ''; s.addr = 0; f.note = ''; if (o.address) { if (s.book) s.book = once([entry(f, f), ...s.book], keyOf).slice(0, BOOK); s.f = f.pay ? { pay: f.pay } : {}; }
    return pay(x, s, o, 'รับคำสั่งซื้อแล้ว ร้านจะเริ่มจัดเตรียมหลังได้รับเงินและสลิป');
  } catch (e) {
    if (!(e instanceof Stop)) throw e;
    if (e.message === 'changed') { Object.assign(x, await shop(true)); return next(x, s, 'ร้านเพิ่งปรับราคาหรือรายการสินค้า กรุณาตรวจอีกครั้ง'); }
    if (e.message === 'member') return members(x);
    if (e.message === 'full') return talk(x, s, 'ตอนนี้ระบบรับคำสั่งซื้อเต็มแล้ว แอดมินจะรับคำสั่งซื้อให้ในแชทนี้');
    if (e.message === 'form') { s.f = {}; return next(x, s, 'ข้อมูลยังไม่ครบ กรุณากรอกใหม่อีกครั้ง'); } throw e;
  }
}
async function slip(x, s, user, msg) {
  if (msg.contentProvider && msg.contentProvider.type !== 'line') return [];
  let id = s.owe; if (!id) { if (s.sent && Date.now() - s.sent.at < DAY && s.step !== 'slip') return pass(x, s); // รูปอื่นที่ส่งคุยกับแอดมิน
    limit('line photo ' + user, 6, 60); const o = await lastOrder(user, waiting); if (!o) return pass(x, s); id = o.id; }
  limit('line slip ' + user, 10, 60); limit('line slip', 80, 60);
  let o; try { o = await attachSlip(fileOf(id), (y) => y.id === id && !!y.line && y.line.u === user, await slipOf(await photo(x.box, msg.id))); } catch (e) {
    if (!(e instanceof Stop)) { console.error('line slip', e.message); return [C.say('รับรูปไม่สำเร็จ กรุณาส่งรูปสลิปอีกครั้ง', C.quick({ type: 'cameraRoll', label: 'เลือกรูปสลิป' }, TALK))]; }
    // สลิปไม่ผ่าน บอกเหตุผล ส่งใหม่ได้ทันที และแอดมินเห็นรูปนี้ในแชทอยู่แล้ว
    const no = { 'slip-noqr': 'ไม่พบ QR ของสลิปในรูปนี้ กรุณาส่งรูปสลิปเต็มใบจากแอปธนาคารที่ไม่ถูกตัดหรือเบลอ', 'slip-used': 'สลิปใบนี้เคยใช้กับคำสั่งซื้ออื่นแล้ว', 'slip-old': () => `สลิปนี้โอนก่อนเวลาที่จองไว้\nสลิปโอน ${C.stamp(e.more.slipAt)}\nคำสั่งซื้อจองเวลาไว้ ${C.stamp(e.more.orderAt)}`, 'slip-fake': 'ธนาคารไม่พบรายการโอนของสลิปนี้', 'slip-to': 'สลิปนี้โอนเข้าบัญชีอื่น ไม่ใช่บัญชีของร้าน' }[e.message];
    if (no) { s.owe = id; s.step = 'slip'; return [C.say(`${typeof no === 'function' ? no() : no}\n\nถ้าโอนให้คำสั่งซื้อ ${id} แล้วจริง กดคุยกับแอดมิน แอดมินจะตรวจรูปนี้ให้`, C.quick({ type: 'cameraRoll', label: 'เลือกรูปสลิป' }, TALK, HOME))]; }
    s.owe = ''; s.step = ''; hold(s, CHAT);
    return [C.say(e.message === 'slip-closed' ? `ร้านยืนยันคำสั่งซื้อ ${id} แล้ว ไม่ต้องส่งสลิปเพิ่ม` : e.message === 'gone' ? 'ไม่พบคำสั่งซื้อนี้ในระบบ แอดมินจะตรวจรูปนี้ให้ในแชท' : `แอดมินจะตรวจสลิปของคำสั่งซื้อ ${id} จากรูปในแชทนี้ กรุณารอสักครู่`, C.quick(HOME))];
  }
  s.owe = ''; s.step = ''; s.sent = { id, at: Date.now() }; hold(s, PAID);
  if (o.status === 'paid') return [C.say(`ได้รับเงินแล้ว\nคำสั่งซื้อ ${id}\nยอดรวม ${C.baht(o.total)} บาท\n\nร้านจะเริ่มจัดเตรียมสินค้าให้`, C.quick(C.post('เลือกซื้อเพิ่ม', 'home'), TALK))];
  return [C.say(`ได้รับสลิปแล้ว\nคำสั่งซื้อ ${id}\nยอดรวม ${C.baht(o.total)} บาท\n\nกรุณารอแอดมินตรวจยอดและตอบกลับในแชทนี้`, C.quick(o.slipN < 3 ? C.post('ส่งรูปผิด ส่งใหม่', 'again') : null, C.post('เลือกซื้อเพิ่ม', 'home'), TALK))];
}

// สถานะคำสั่งซื้อที่สั่งในแชทนี้ ไม่ต้องพิมพ์เลขคำสั่งซื้อ
async function track(x, s, user) {
  limit('line track ' + user, 10, 60); const list = (await Promise.all(months(2).map(read))).flatMap((d) => (d ? d.list : [])).filter((o) => o.line && o.line.u === user).slice(0, 3);
  if (!list.length) return [C.visit('ยังไม่มีคำสั่งซื้อจากแชทนี้ ถ้าสั่งทางเว็บ ดูได้ที่หน้าติดตามคำสั่งซื้อ หรือส่งเลขคำสั่งซื้อไว้ในแชท แอดมินจะตรวจให้', 'เปิดหน้าติดตาม', x.base + '/#track')];
  return [C.orders(x, list, C.quick(list.some(waiting) ? C.post('โอนเงินที่ค้างอยู่', 'owe') : null, HOME, TALK))];
}

// ---------- ตอบคำถามทั่วไป ----------
// คืน null เมื่อไม่มีคำตอบที่ตรง
async function ask(x, s, user, t) {
  const r = look(x, t); if (!r || r.mute) return null; if (r.track) return track(x, s, user); if (r.hand) { x.need = true; hold(s, CHAT); }
  if (r.care) return [C.say(r.text, C.quick(TALK))]; const q = C.quick(s.cart.length ? CART : null, r.quick || HOME, TALK);
  if (r.list || r.cats) s.hi = Date.now(); return r.list ? [C.say(r.text), ...C.items(x, r.list, 'สินค้า', q)] : r.cats ? [C.say(r.text), C.cats(x, q)] : [C.say(r.text, q)];
}
// ไม่มีคำตอบ บอกครั้งเดียวว่าแอดมินจะตอบ แล้วเงียบให้แอดมินคุย
function pass(x, s, ...buttons) { const on = held(s); x.need = true; later(s); return on ? [] : [C.say(x.S.replies().none.trim() || 'ขอบคุณสำหรับข้อความ แอดมินจะตอบกลับในแชทนี้', C.quick(...buttons, HOME))]; }
// ถามระหว่างกรอกข้อมูล ตอบสั้น ๆ แล้วถามข้อเดิมต่อ การสั่งซื้อไม่หลุด
function aside(x, t) { const r = ASKING.test(t) && look(x, t); if (r && (r.hand || r.mute)) x.need = true; if (r && r.mute) return 'เรื่องนี้แอดมินจะตอบในแชทนี้'; return r && !r.track && (!r.list || r.price) ? r.text : ''; }

// ---------- หน้าแรก แอดมิน สมาชิก ----------
function home(x, s, hi) {
  s.step = ''; wake(s); s.hi = Date.now(); const own = x.S.replies().hi.trim(), n = s.cart.reduce((a, l) => a + l.qty, 0);
  return [hi ? C.welcome(x, own || `ยินดีต้อนรับสู่${/^ร้าน/.test(x.S.brand().name) ? '' : 'ร้าน '}${x.S.brand().name}\nเลือกหมวดสินค้าได้เลย เลื่อนซ้ายหรือขวาเพื่อดูหมวดอื่น หรือพิมพ์คำถามในแชทนี้`) : C.say('เลือกหมวดสินค้า เลื่อนซ้ายหรือขวาได้'), C.cats(x, C.quick(n ? C.post(`ตะกร้า ${n} ชิ้น`, 'cart', 'ดูตะกร้า') : null, owes(s), TALK))];
}
function talk(x, s, text) { s.step = s.owe ? 'slip' : ''; s.req = true; x.need = true; hold(s, ASKED); const tel = x.S.brand().phone; return [C.say(text || `พิมพ์ข้อความไว้ในแชทนี้ได้เลย แอดมินจะตอบกลับที่นี่${tel ? `\nหรือโทร ${tel}` : ''}`, C.quick(HOME, s.cart.length ? CART : null, owes(s)))]; }
const members = (x) => [C.visit('ร้านเปิดให้สั่งซื้อเฉพาะสมาชิก กรุณาสมัครและสั่งซื้อที่เว็บไซต์ของร้าน', 'เปิดเว็บไซต์', x.base + '/#shop')];

const good = (x, pid, vid) => { const p = x.S.product(pid), v = x.S.variant(p, vid); return p && !p.hidden && x.S.canBuy(p, v) ? { p, v } : null; };
const label = ({ p, v }) => `${p.name} ${[v.group, v.label].filter(Boolean).join(' ')}`;
function put(x, s, pid, vid, n, add) {
  const g = good(x, pid, vid); if (!g) return cart(x, s, 'สินค้านี้ไม่พร้อมจำหน่ายแล้ว');
  const had = s.cart.find((l) => l.pid === pid && l.vid === vid), want = Math.min((add && had ? had.qty : 0) + n, 999), qty = Math.min(want, x.S.stockOf(g.v));
  if (!had && qty > 0 && s.cart.length >= LINES) return cart(x, s, `ตะกร้าใส่ได้ไม่เกิน ${LINES} รายการ`);
  if (had) had.qty = qty; else if (qty > 0) s.cart.push({ pid, vid, qty }); s.cart = s.cart.filter((l) => l.qty > 0);
  return cart(x, s, qty < want ? `${label(g)} เหลือ ${qty} ชิ้น` : add ? `ใส่ตะกร้าแล้ว ${label(g)} จำนวน ${n}` : '');
}
function askQty(x, s, pid, vid, add) {
  const g = good(x, pid, vid); if (!g) return cart(x, s, 'สินค้านี้ไม่พร้อมจำหน่ายแล้ว'); s.step = 'qty'; s.want = { pid, vid, add };
  return [C.say(`${label(g)}\nพิมพ์จำนวนที่ต้องการเป็นตัวเลข${add ? '' : ' พิมพ์ 0 เพื่อลบ'}`, C.quick((add ? [4, 6, 7, 8, 9, 10, 12, 20] : [0, 1, 2, 3, 4, 5, 6, 10]).map((n) => C.post(n ? String(n) : 'ลบรายการนี้', `${add ? 'add' : 'set'}|${pid}|${vid}|${n}`)), CART))];
}

async function start(x, s, user, lead) {
  if (x.S.brand().membersOnly) return members(x); const gone = [lead, settle(x, s)].filter(Boolean).join('\n'); if (!s.cart.length) return cart(x, s, gone);
  if (!chosen(s)) { if ((await book(s, user)).length) return choose(x, s, gone); s.addr = Date.now(); }
  return next(x, s, gone || (steps(x, s.f).every(([, v]) => !v) ? 'กรอกข้อมูลผู้รับทีละข้อ' : ''));
}
const wipe = (f, ...ks) => ks.forEach((k) => { delete f[k]; });
function setPlace(f, p, d, t) {
  if (!provinces().includes(p) || (d && !districts(p).includes(d)) || (t && !subdistricts(p, d).includes(t))) return;
  wipe(f, 'province', 'district', 'subdistrict', 'zip'); f.province = p; if (d) f.district = d; if (t) { f.subdistrict = t; f.zip = zipOf(p, d, t); }
}

// ---------- ปุ่ม ----------
async function press(x, s, user, data) {
  const [act, a, b, c] = data.split('|'), n = Math.floor(+c);
  switch (act) {
    case 'home': return home(x, s);
    case 'cat': s.step = ''; wake(s); s.hi = Date.now(); return C.shownCats(x).some((k) => k.id === a) ? C.products(x, a, C.quick(MORE, s.cart.length ? CART : null, TALK)) : home(x, s);
    case 'see': { const p = x.S.product(a); s.step = ''; wake(s); s.hi = Date.now(); return p && !p.hidden ? C.items(x, [p], 'สินค้า', C.quick(MORE, s.cart.length ? CART : null, TALK)) : home(x, s); }
    case 'track': return track(x, s, user);
    case 'add': case 'set': return n >= (act === 'add' ? 1 : 0) && n <= 999 ? put(x, s, a, b, n, act === 'add') : cart(x, s);
    case 'ask': case 'edit': return askQty(x, s, a, b, act === 'ask');
    case 'cart': return cart(x, s);
    case 'clear': s.cart = []; return cart(x, s, 'ล้างตะกร้าแล้ว');
    case 'go': return start(x, s, user);
    case 'fix': if (!s.cart.length) return cart(x, s); if (a === 'note') { s.step = 'note'; return [C.say('พิมพ์ข้อความถึงร้านได้เลย', C.quick(C.post('ไม่มีข้อความ', 'nonote')))]; } if (a !== 'who' && (await book(s, user)).length) return choose(x, s); wipe(s.f, ...(a === 'who' ? WHO : [...PLACE, 'fulfil'])); return next(x, s);
    case 'addr': if (!s.cart.length) return cart(x, s); return (await book(s, user)).length ? choose(x, s) : next(x, s);
    case 'use': case 'who': { if (!s.cart.length) return cart(x, s); const hit = (await book(s, user)).find((y) => keyOf(y) === a); if (!hit) return start(x, s, user); if (act === 'use') use(s, hit); else Object.assign(s.f, { name: hit.name, phone: hit.phone }); return next(x, s); }
    case 'new': if (!s.cart.length) return cart(x, s); blank(s); return next(x, s);
    case 'nonote': s.f.note = ''; return next(x, s);
    case 'ful': if (!s.cart.length) return cart(x, s); s.f.fulfil = a === 'pickup' ? 'pickup' : 'ship'; if (a === 'pickup' && !s.f.name && names(s)[0]) Object.assign(s.f, { name: s.book[0].name, phone: s.book[0].phone }); s.addr = Date.now(); return next(x, s);
    case 'pv': case 'ds': case 'sd': if (!s.cart.length) return cart(x, s); setPlace(s.f, a, b, c); return next(x, s);
    case 'pay': s.f.pay = a; return s.cart.length ? next(x, s) : cart(x, s);
    case 'ok': return confirm(x, s, user, a, b);
    case 'owe': { const o = await lastOrder(user, (y) => waiting(y) && (!s.owe || y.id === s.owe)); if (o) return pay(x, s, o); s.owe = ''; return [C.say('ไม่มีรายการที่รอโอนเงิน', C.quick(HOME, TALK))]; }
    case 'again': if (s.sent) { s.owe = s.sent.id; s.step = 'slip'; } return [C.say('ส่งรูปสลิปที่ถูกต้องมาได้เลย', C.quick({ type: 'cameraRoll', label: 'เลือกรูปสลิป' }, TALK))];
    case 'stop': s.step = ''; return [C.say(s.cart.length ? 'หยุดการสั่งซื้อไว้ก่อน สินค้ายังอยู่ในตะกร้า' : 'ยกเลิกแล้ว', C.quick(s.cart.length ? CART : null, HOME, TALK))];
    case 'talk': return talk(x, s);
  }
  return [];
}

// ตรวจใบสรุปหรือรอโอนอยู่: ตอบเฉพาะที่ถามชัดเจน นอกนั้นส่งต่อแอดมินครั้งเดียว
function extra(x, s, t, back) { if (held(s) || nod(t)) return held(s) ? pass(x, s) : []; const tell = aside(x, t); return tell ? [C.say(tell, C.quick(back, TALK))] : pass(x, s, back); }

// ---------- ข้อความที่พิมพ์ ----------
const WORD = [[/^(เมนู|หน้าแรก|เริ่ม|สินค้า|ดูสินค้า|เลือกสินค้า|สินค้าทั้งหมด|หมวด|หมวดหมู่|สั่ง|สั่งซื้อ|สั่งซื้อสินค้า|สั่งของ|ซื้อของ|menu|shop|start)$/i, 'home'], [/^(ตะกร้า|ดูตะกร้า|ตะกร้าสินค้า|cart)$/i, 'cart'], [/^(ติดตามคำสั่งซื้อ|ติดตามพัสดุ|เช็[คก]สถานะ|สถานะคำสั่งซื้อ|คำสั่งซื้อของฉัน)$/, 'track'], [/^(ยกเลิกการสั่งซื้อ|หยุด|cancel)$/i, 'stop'], [/^(แอดมิน|เจ้าหน้าที่|admin|(ขอ|อยาก|ต้องการ|รบกวน|ช่วย|ให้|\s)*(ขอ|คุย|ติดต่อ|สอบถาม|ปรึกษา|ถาม|เรียก|ตาม)\s*(กับ|กะ)?\s*(แอดมิน|เจ้าหน้าที่|พนักงาน|admin)(หน่อย|ได้ไหม|ได้มั้ย|ด้วย|ที|ค่ะ|คะ|ครับ|คับ|นะ|\s)*)$/i, 'talk']];
const digits = (t) => t.replace(/[๐-๙]/g, (d) => '๐๑๒๓๔๕๖๗๘๙'.indexOf(d));
function typed(x, s, t) {
  const f = s.f, list = { province: () => provinces(), district: () => districts(f.province), subdistrict: () => subdistricts(f.province, f.district) }[s.step];
  if (list) {
    const whole = readAddress(t); if (whole) { const d = f.detail; setPlace(f, whole.province, whole.district, whole.subdistrict); f.detail = whole.detail.length > 1 ? whole.detail : d; return next(x, s); }
    const r = match(s.step, t, list(), f.province), data = { province: (v) => 'pv|' + v, district: (v) => `ds|${f.province}|${v}`, subdistrict: (v) => `sd|${f.province}|${f.district}|${v}` }[s.step], head = { province: 'จังหวัด', district: 'อำเภอ / เขต', subdistrict: 'ตำบล / แขวง' }[s.step];
    if (r.hit) { if (s.step === 'province') setPlace(f, r.hit); else if (s.step === 'district') setPlace(f, f.province, r.hit); else setPlace(f, f.province, f.district, r.hit); return next(x, s); }
    const tell = r.near.length ? '' : aside(x, t); if (tell) return next(x, s, tell);
    return [C.say(r.near.length ? `หมายถึง${head}ไหน กดเลือกด้านล่างได้เลย` : `ไม่พบ${head} "${t.slice(0, 40)}" กรุณาพิมพ์ใหม่ หรือกดเลือกจากรายชื่อด้านบน`, C.quick(r.near.map((v) => C.post(v, data(v))), STOP, TALK))];
  }
  switch (s.step) {
    case 'addr': { // พิมพ์เลขลำดับ พิมพ์ว่าใช้ที่อยู่ใหม่ หรือพิมพ์ที่อยู่ใหม่มาทั้งหมดเลยก็ได้
      const b = s.book || [], m = /^\D{0,12}(\d{1,2})\D{0,6}$/.exec(digits(t)), hit = m && b[m[1] - 1]; if (hit) { use(s, hit); return next(x, s); }
      const all = readAll(t); if (all || /ใหม่/.test(t)) { blank(s); if (!all) return next(x, s); s.step = 'name'; return typed(x, s, t); }
      return choose(x, s, aside(x, t) || (ASKING.test(t) ? 'ถ้าต้องการสอบถาม กด "คุยกับแอดมิน" ด้านล่างได้เลย' : ''));
    }
    case 'name': {
      const all = readAll(t); if (all) { const { name, phone, detail, ...place } = all; if (name) f.name = name; if (phone) f.phone = phone; if (detail.length > 1) f.detail = detail; setPlace(f, place.province, place.district, place.subdistrict); return next(x, s, name ? '' : 'ได้ที่อยู่แล้ว'); }
      const tel = /(?:\+?66|0)[\d\s-]{7,12}\d/.exec(t), name = (tel ? t.replace(tel[0], ' ') : t).replace(/\s+/g, ' ').trim().slice(0, 80);
      if (ASKING.test(t) || name.length < 2 || !/\p{L}{2}/u.test(name)) return next(x, s, aside(x, t) || (ASKING.test(t) ? 'ถ้าต้องการสอบถาม กด "คุยกับแอดมิน" ด้านล่างได้เลย' : 'กรุณาพิมพ์ชื่อผู้รับ'));
      f.name = name; if (tel && readPhone(tel[0])) f.phone = readPhone(tel[0]); return next(x, s);
    }
    case 'phone': { const p = readPhone(t); if (!p) return next(x, s, aside(x, t) || 'กรุณาพิมพ์เบอร์โทรศัพท์ 9–10 หลัก ขึ้นต้นด้วย 0'); f.phone = p; return next(x, s); }
    case 'detail': { const tell = /\d/.test(t) ? '' : aside(x, t); if (tell) return next(x, s, tell); const a = readAddress(t); if (a) { setPlace(f, a.province, a.district, a.subdistrict); if (a.detail.length < 2) return next(x, s, 'ขอบ้านเลขที่ หมู่ หรือถนนเพิ่มอีกนิด'); f.detail = a.detail; return next(x, s); } const d = t.replace(/\s+/g, ' ').trim().slice(0, 160); if (d.length < 2) return next(x, s, 'กรุณาพิมพ์บ้านเลขที่ และถนนหรือหมู่'); f.detail = d; return next(x, s); }
    case 'note': f.note = t.slice(0, 300); return next(x, s);
    case 'qty': { const m = /^\D{0,12}(\d{1,3})\D{0,12}$/.exec(digits(t)), w = s.want; if (!w) return cart(x, s); if (!m && ASKING.test(t)) { s.step = ''; return null; } if (!m || (w.add && !+m[1])) return askQty(x, s, w.pid, w.vid, w.add); return put(x, s, w.pid, w.vid, +m[1], w.add); }
    case 'fulfil': case 'pay': return next(x, s, aside(x, t) || 'กดเลือกจากปุ่มด้านล่างได้เลย');
    case 'review': return /^(ยืนยัน|ตกลง|โอเค|ถูกต้อง|ok)/i.test(t) ? next(x, s, 'กดปุ่มยืนยันในใบสรุปด้านล่างได้เลย') : extra(x, s, t, C.post('กลับไปยืนยัน', 'go'));
    case 'slip': return /(โอน|จ่าย|ชำระ|ส่ง).{0,8}แล้ว/.test(t) ? [C.say('โอนแล้วส่งรูปสลิปในแชทนี้ได้เลย', C.quick({ type: 'cameraRoll', label: 'เลือกรูปสลิป' }, C.post('ดู QR อีกครั้ง', 'owe'), TALK))] : extra(x, s, t, C.post('ดู QR อีกครั้ง', 'owe'));
  }
  return null;
}

// คืนข้อความที่จะตอบ อาร์เรย์ว่างคือเงียบไว้ให้แอดมินคุยเอง
export async function answer(x, s, e) {
  const user = e.source.userId, now = Date.now();
  if (e.type === 'follow') return home(x, s, true);
  if (e.type === 'postback') return press(x, s, user, String((e.postback && e.postback.data) || ''));
  if (e.type !== 'message') return []; const m = e.message || {};
  if (m.type === 'image') { x.need = true; return slip(x, s, user, m); } if (['audio', 'video', 'file', 'location'].includes(m.type)) return pass(x, s); if (m.type !== 'text') return [];
  const t = String(m.text || '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').trim(); if (!t) return [];
  const sos = urgent(x, t); if (sos) { x.need = true; later(s); return [C.say(sos, C.quick(s.step && s.step !== 'slip' ? C.post('กลับไปสั่งซื้อ', 'go') : null, TALK))]; }
  const word = WORD.find(([re]) => re.test(t)); if (word) return press(x, s, user, word[1]); if (t === 'ยกเลิก' && s.step && s.step !== 'slip') return press(x, s, user, 'stop');
  const c = C.shownCats(x).find((k) => k.name === t); if (c) return press(x, s, user, 'cat|' + c.id);
  const r = s.step ? typed(x, s, t) : null; if (r) return r;
  if (held(s)) return pass(x, s); const first = !s.hi || now - s.hi > GREET; if (hello(t)) return home(x, s, first); if (nod(t)) return first ? home(x, s, true) : [];
  const out = await ask(x, s, user, t); if (out) return out;
  // ทักมาครั้งแรกด้วยเรื่องที่ไม่มีคำตอบ ส่งต่อแอดมินและแนะนำหมวดสินค้าระหว่างรอ
  const wait = pass(x, s); if (!first) return wait; s.hi = now; return [C.say(wait[0].text + '\nระหว่างรอ เลือกดูสินค้าตามหมวดได้เลย'), C.cats(x, C.quick(owes(s), TALK))];
}

// ข้อความของลูกค้าคนเดียวกันทำทีละข้อความ กดรัว ๆ แล้วตะกร้าไม่หาย
const line = new Map();
function inTurn(k, job) { const p = (line.get(k) || Promise.resolve()).then(job, job); line.set(k, p); p.finally(() => { if (line.get(k) === p) line.delete(k); }).catch(() => {}); return p; }
const fresh = () => ({ step: '', cart: [], f: {}, oid: '', owe: '', hi: 0, until: 0, ev: [] });
async function one(box, base, e) {
  if (e.type === 'unsend' || e.type === 'unfollow') return gone(e);
  const user = e.source.userId, k = stateKey(idOf(user)), c = getCache(); let out, s = fresh(), x = { box };
  try {
    limit('line ' + user, 120, 10); Object.assign(s, (await c.get(k).catch(() => null)) || {}); const was = JSON.stringify(s); if (e.webhookEventId && s.ev.includes(e.webhookEventId)) return;
    if (!held(s)) s.adm = s.req = false; x = { ...(await shop()), box, base }; out = await answer(x, s, e);
    if (out.length || JSON.stringify(s) !== was) { if (e.webhookEventId) s.ev = [...s.ev, e.webhookEventId].slice(-10); await c.set(k, s, { ttl: KEEP }); }
  } catch (err) {
    if (err instanceof Stop && err.message === 'slow') return; console.error('line', err.name, err.message);
    out = [C.say('ระบบขัดข้องชั่วคราว กรุณากดอีกครั้ง หรือพิมพ์ข้อความไว้ แอดมินจะตอบกลับ', C.quick(HOME, TALK))]; x.need = true;
  }
  out = e.replyToken ? out.slice(0, 5) : []; if (out.length) await reply(box, e.replyToken, out).catch((err) => { console.error('line reply', err.message); out = []; x.need = true; }); // ตอบไม่สำเร็จ ให้แอดมินเห็นและตอบแทน
  await note(x, e, s, out, !!x.need);
}
export async function work(box, base, events) {
  await Promise.all((Array.isArray(events) ? events : []).filter((e) => e && e.mode !== 'standby' && e.source && e.source.type === 'user' && /^U[0-9a-f]{32}$/.test(e.source.userId || '') && ['message', 'postback', 'follow', 'unsend', 'unfollow'].includes(e.type))
    .map((e) => inTurn(e.source.userId, () => one(box, base, e)).catch((err) => console.error('line note', err.message))));
}
