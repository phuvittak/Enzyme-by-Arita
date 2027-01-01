// หลักฐานการโอน: แนบได้เมื่อรู้ทั้งเลขคำสั่งซื้อและเบอร์ที่ใช้สั่ง ร้านเป็นคนตรวจเงินเข้าแล้วเปลี่ยนสถานะเอง
import { read, ready, update } from '../server/db.js';
import { dropImage, keepImage } from '../server/images.js';
import { fileOf, forCustomer } from '../server/logic.js';
import { ipOf, json, limit, post, purge, Stop, text } from '../server/web.js';

const EACH = 3, MONTH_MAX = 300; // กันแนบรัว ๆ จนที่เก็บข้อมูลแบบฟรีเต็มโควตา

export default post(async (b, req) => {
  if (!ready) throw new Stop(503, 'off');
  const ip = ipOf(req), id = text(b.id, 20).toUpperCase(), file = fileOf(id), phone = text(b.phone, 16).replace(/\D/g, ''); limit('slip ' + ip, 10, 60); limit('slip', 80, 60);
  if (!file || typeof b.img !== 'string') throw new Stop(400, 'form');
  const find = (d) => {
    const o = d && d.list.find((x) => x.id === id && x.customer.phone.replace(/\D/g, '') === phone); if (!o) throw new Stop(404, 'gone');
    if (o.status !== 'new' || o.pay === 'cod') throw new Stop(409, 'slip-closed'); if ((o.slipN || 0) >= EACH) throw new Stop(429, 'slip-many'); if ((d.slips || 0) >= MONTH_MAX) throw new Stop(503, 'full'); return o;
  };
  find(await read(file)); const name = await keepImage(b.img, 5e5, true); let old = '', out;
  try { await update(file, (d) => { const o = find(d); old = o.slip || ''; delete o.hold; o.slip = name; o.slipAt = new Date().toISOString(); o.slipN = (o.slipN || 0) + 1; d.slips = (d.slips || 0) + 1; out = o; return d; }); } catch (e) { await dropImage(name); throw e; }
  if (old) await dropImage(old); await purge('tick'); return json({ order: forCustomer(out) });
}, 7.5e5);
