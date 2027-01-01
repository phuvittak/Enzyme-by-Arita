// รับคำสั่งซื้อจากหน้าร้าน การคิดราคาและบันทึกอยู่ใน server/orders.js
import { ready } from '../server/db.js';
import { forCustomer } from '../server/logic.js';
import { whoId } from '../server/members.js';
import { place, readForm } from '../server/orders.js';
import { ipOf, json, limit, post, Stop } from '../server/web.js';

export default post(async (b, req) => {
  if (!ready) throw new Stop(503, 'off');
  if (b.web) throw new Stop(400, 'form'); // ช่องที่คนมองไม่เห็น มีแต่โปรแกรมกรอก
  limit('order ' + ipOf(req), 12, 60);
  const f = readForm(b); return json({ order: forCustomer(await place(f, await whoId(req))) });
});
