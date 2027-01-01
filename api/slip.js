// หลักฐานการโอน: แนบได้เมื่อรู้ทั้งเลขคำสั่งซื้อและเบอร์ที่ใช้สั่ง
import { ready } from '../server/db.js';
import { fileOf, forCustomer } from '../server/logic.js';
import { attachSlip, savedQr } from '../server/orders.js';
import { ipOf, json, limit, post, Stop, text } from '../server/web.js';

export default post(async (b, req) => {
  if (!ready) throw new Stop(503, 'off');
  const ip = ipOf(req), id = text(b.id, 20).toUpperCase(), file = fileOf(id), phone = text(b.phone, 16).replace(/\D/g, ''); limit('slip ' + ip, 10, 60); limit('slip', 80, 60);
  const mine = (o) => o.id === id && o.customer.phone.replace(/\D/g, '') === phone; if (!file || (b.op !== 'qr' && typeof b.img !== 'string')) throw new Stop(400, 'form');
  if (b.op === 'qr') return json({ at: await savedQr(file, mine) });
  return json({ order: forCustomer(await attachSlip(file, mine, b.img)) });
}, 7.5e5);
