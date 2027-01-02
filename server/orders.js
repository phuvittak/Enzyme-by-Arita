// รับคำสั่งซื้อและสลิป ใช้ชุดเดียวกันทั้งหน้าเว็บ (api/order.js, api/slip.js) และแชท LINE (server/line.js)
// คิดราคาใหม่จากราคาในร้านเสมอ ไม่เชื่อราคาที่ส่งมา
import { read, update } from './db.js';
import { later } from './drive.js';
import { dropImage, keepImage } from './images.js';
import { entry, orderName, put } from './log.js';
import { fileOf, months, open, plain, publicShop, thai } from './logic.js';
import { ask } from './slip-bank.js';
import { inspect } from './slip.js';
import { purge, Stop, text } from './web.js';

const DAY_MAX = 60, MONTH_MAX = 700; // กันคนกดสั่งรัว ๆ จนที่เก็บข้อมูลแบบฟรีเต็มโควตา

export function readForm(b) {
  const id = text(b.id, 20), file = fileOf(id), day = file && id.slice(4, 10), c = b.customer || {}, a = b.address || {};
  const near = [-1, 0, 1].some((n) => thai(new Date(Date.now() + n * 864e5)).slice(2, 10).replace(/-/g, '') === day);
  const phone = text(c.phone, 16).replace(/\D/g, ''), name = text(c.name, 80), fulfil = b.fulfil === 'pickup' ? 'pickup' : 'ship';
  const items = Array.isArray(b.items) ? b.items.slice(0, 40).map((i) => ({ pid: text(i && i.pid, 40), vid: text(i && i.vid, 40), qty: i && i.qty })) : [];
  const address = fulfil === 'pickup' ? null : { detail: text(a.detail, 160), subdistrict: text(a.subdistrict, 60), district: text(a.district, 60), province: text(a.province, 60), zip: text(a.zip, 5) };
  const once = new Set(items.map((i) => i.pid + '/' + i.vid)).size === items.length;
  if (!near || name.length < 2 || !/^0\d{8,9}$/.test(phone) || !items.length || !once || items.some((i) => !Number.isInteger(i.qty) || i.qty < 1 || i.qty > 999)) throw new Stop(400, 'form');
  if (address && (address.detail.length < 2 || !address.subdistrict || !address.district || !address.province || !/^\d{5}$/.test(address.zip))) throw new Stop(400, 'form');
  return { id, file, form: { customer: { name, phone }, fulfil, address, pay: text(b.pay, 12), note: typeof b.note === 'string' ? b.note.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').trim().slice(0, 300) : '' }, items, total: b.total };
}

// f มาจาก readForm, who คือสมาชิกของเว็บ, more คือข้อมูลที่ร้านเห็นแต่ลูกค้าไม่เห็น เช่น มาจาก LINE
export async function place(f, who, more = {}) {
  const now = new Date();

  const price = (doc) => {
    const { S, dump } = open(doc); if (S.brand().membersOnly && !who) throw new Stop(403, 'member');
    const q = S.quote(f.items, f.form.fulfil, f.form.address && f.form.address.province), brand = S.brand();
    if (q.bad.length || q.total !== f.total || (f.form.fulfil === 'pickup' && !brand.pickup.on) || !S.payOptions().some((p) => p.id === f.form.pay)) throw new Stop(409, 'changed', { bad: plain(q.bad), total: q.total, shop: publicShop(doc) });
    return { S, dump, q, counted: f.items.some((i) => S.stockOf(S.variant(S.product(i.pid), i.vid)) !== Infinity) };
  };
  const make = (p) => plain(p.S.makeOrder(f.form, p.q, f.id, now));

  let doc = await read('shop'), p = price(doc), order = make(p), took = false, sold = false;
  if (p.counted) { // ตัดสต็อกก่อน คนที่สั่งชิ้นสุดท้ายพร้อมกันจะได้ไปคนเดียว
    await update('shop', (d) => { p = price(d); order = make(p); const was = JSON.stringify(publicShop(d)); p.S.moveStock(order, -1); const next = p.dump(); sold = JSON.stringify(publicShop(next)) !== was; return next; });
    took = true;
  }
  // โอนก่อน คำสั่งซื้อจึงเข้าหลังร้าน: ระหว่างรอสลิปเก็บไว้ให้ลูกค้ากลับมาจ่ายได้จากทุกเครื่อง แต่ร้านยังไม่เห็น
  const hold = /^(promptpay|bank)$/.test(order.pay) && order.ship != null;
  let same = null;
  try {
    await update(f.file, (d) => {
      d = d || { n: 0, list: [] }; same = d.list.find((o) => o.id === f.id) || null;
      if (same) { if (same.customer.phone !== f.form.customer.phone) throw new Stop(409, 'id'); return; }
      const today = f.id.slice(0, 10); if (d.n >= MONTH_MAX || d.list.filter((o) => o.web && o.id.startsWith(today)).length >= DAY_MAX) throw new Stop(503, 'full');
      return { ...d, n: d.n + 1, list: [{ ...order, ...more, web: true, ...(hold ? { hold: true } : {}), ...(who ? { m: who.id } : {}) }, ...d.list] };
    });
  } catch (e) { if (took) await putBack(order); throw e; }
  if (same && took) await putBack(order);
  if (!hold || sold) await purge(...(hold ? [] : ['tick']), ...(sold ? ['shop'] : []));
  return same || { ...order, ...more, ...(hold ? { hold: true } : {}), ...(who ? { m: who.id } : {}) };
}

const putBack = (o) => update('shop', (d) => { const { S, dump } = open(d); S.moveStock(o, 1); return dump(); }).catch((e) => console.error('stock', o.id, e.message));

// ---------- สลิป ----------
const EACH = 3, SLIP_MAX = 300; // กันแนบรัว ๆ จนที่เก็บข้อมูลแบบฟรีเต็มโควตา
const ROBOT = { id: 'sys', name: 'ระบบตรวจสลิป' };
// ร้านยังไม่ได้ใส่กุญแจบริการตรวจสลิป ร้านเป็นคนตรวจเงินเข้าแล้วเปลี่ยนสถานะเอง ใส่แล้วและผ่านทุกข้อ เปลี่ยนเป็นชำระเงินแล้วให้ทันที
async function check(img, file, o) {
  const docs = await Promise.all(months(4).map(async (f) => [f, await read(f)])), pay = open(await read('shop')).S.brand().pay; // refs จำเลขอ้างอิงที่ใช้ไปแล้ว อยู่ต่อแม้ร้านลบคำสั่งซื้อ
  return inspect(img, o, (k) => docs.some(([, d]) => d && d.refs && d.refs[k] && d.refs[k] !== o.id), pay);
}
function settle(d, o, sc) {
  const { paid, ...keep } = sc; o.sc = keep; delete o.sc.key; if (sc.key) d.refs = { ...d.refs, [sc.key]: o.id };
  if (paid && o.status === 'new') { open(null).S.patchOrder(o, { status: 'paid' }); put(d, entry(ROBOT, 'order', 'ธนาคารยืนยันสลิปแล้ว', orderName(o), [['ยอดโอน', '฿' + sc.svc.amount.toLocaleString('en-US')]])); }
}
// เก็บสลิปกับคำสั่งซื้อที่ mine(o) เป็นจริง สลิปที่ไม่ผ่านไม่ถูกเก็บและไม่นับครั้ง
export async function attachSlip(file, mine, img) {
  const find = (d) => {
    const o = d && d.list.find(mine); if (!o) throw new Stop(404, 'gone');
    if (o.status !== 'new' || o.pay === 'cod') throw new Stop(409, 'slip-closed'); if ((o.slipN || 0) >= EACH) throw new Stop(429, 'slip-many'); if ((d.slips || 0) >= SLIP_MAX) throw new Stop(503, 'full'); return o;
  };
  const first = find(await read(file)), sc = await check(img, file, first), name = await keepImage(img, 5e5, true); let old = '', out;
  try { await update(file, (d) => { const o = find(d); if (sc.key && d.refs && d.refs[sc.key] && d.refs[sc.key] !== o.id) throw new Stop(409, 'slip-used'); old = o.slip || ''; delete o.hold; o.slip = name; o.slipAt = new Date().toISOString(); o.slipN = (o.slipN || 0) + 1; d.slips = (d.slips || 0) + 1; settle(d, o, sc); out = o; return d; }); } catch (e) { await dropImage(name); throw e; }
  if (old) await dropImage(old); await purge('tick'); if (out.status === 'paid') await later([file]); return out;
}
// ลูกค้ากดบันทึกรูป QR: จำครั้งแรกครั้งเดียว เวลาที่ใช้ตัดสินสลิปคือเวลาที่ออก QR (o.at) ซึ่งมาก่อนเสมอ
export async function savedQr(file, mine) {
  let at = ''; await update(file, (d) => { const o = d && d.list.find(mine); if (!o) throw new Stop(404, 'gone'); at = o.qrSave || ''; if (at || o.status !== 'new') return; at = o.qrSave = new Date().toISOString(); return d; }); return at;
}
// ร้านกดถามธนาคารอีกครั้ง เช่น ตอนส่งสลิปธนาคารยังไม่มีข้อมูล
export async function askAgain(id) {
  const file = fileOf(id), o = file && ((await read(file)) || { list: [] }).list.find((x) => x.id === id); if (!o || !o.sc || !o.sc.qr) throw new Stop(404, 'gone');
  const r = await ask(o.sc.qr, o, open(await read('shop')).S.brand().pay); if (!r) throw new Stop(409, 'slip-off');
  let paid = false; const d = await update(file, (d) => { const x = d.list.find((y) => y.id === id); if (!x || !x.sc || x.sc.qr !== o.sc.qr) return; const flags = [...r.flags, ...(r.stop ? [r.stop] : [])]; settle(d, x, { ...x.sc, svc: r.svc, flags, paid: !flags.length && !!r.svc.at }); paid = x.status === 'paid'; return d; });
  await purge('tick'); if (paid) await later([file]); return d;
}
