// หลักฐานการโอน: แนบได้เมื่อรู้ทั้งเลขคำสั่งซื้อและเบอร์ที่ใช้สั่ง
import { ready } from '../server/db.js';
import { fileOf, forCustomer } from '../server/logic.js';
import { attachSlip, savedQr } from '../server/orders.js';
import { selfTest } from '../server/slip.js';
import { cached, ipOf, json, limit, post, Stop, text } from '../server/web.js';

const send = post(async (b, req) => {
  if (!ready) throw new Stop(503, 'off');
  const ip = ipOf(req), id = text(b.id, 20).toUpperCase(), file = fileOf(id), phone = text(b.phone, 16).replace(/\D/g, ''); limit('slip ' + ip, 10, 60); limit('slip', 80, 60);
  const mine = (o) => o.id === id && o.customer.phone.replace(/\D/g, '') === phone; if (!file || (b.op !== 'qr' && typeof b.img !== 'string')) throw new Stop(400, 'form');
  if (b.op === 'qr') return json({ at: await savedQr(file, mine) });
  return json({ order: forCustomer(await attachSlip(file, mine, b.img)) });
}, 7.5e5);
// ดูว่าตัวอ่านสลิปใช้ได้บนเซิร์ฟเวอร์จริง CDN จำคำตอบไว้หนึ่งชั่วโมง ใครเปิดกี่ครั้งก็ไม่เปลืองเครื่อง
export default { fetch: async (req) => { if (req.method !== 'GET') return send.fetch(req); if (new URL(req.url, 'http://x').search) return json({ error: 'form' }, 400); const r = await selfTest(); return json(r, 200, r.qr && r.time ? cached('slip-test', 3600) : {}); } };
