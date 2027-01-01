// สถานะคำสั่งซื้อ ต้องรู้ทั้งเลขคำสั่งซื้อและเบอร์โทรที่ใช้สั่ง
import { read, ready } from '../server/db.js';
import { fileOf, forCustomer } from '../server/logic.js';
import { ipOf, json, limit, post, Stop, text } from '../server/web.js';

export default post(async (b, req) => {
  if (!ready) throw new Stop(503, 'off');
  const ask = (Array.isArray(b.list) ? b.list : []).slice(0, 12).map((x) => ({ id: text(x && x.id, 20).toUpperCase(), phone: text(x && x.phone, 16).replace(/\D/g, '').replace(/^66/, '0') })).filter((x) => fileOf(x.id) && x.phone.length > 8);
  if (!ask.length) return json({ orders: [] });
  limit('track ' + ipOf(req), 20, 10); limit('track', 300, 60);
  const files = [...new Set(ask.map((x) => fileOf(x.id)))].slice(0, 3), docs = await Promise.all(files.map(read));
  const all = docs.flatMap((d) => (d ? d.list : []));
  const hit = (x) => all.find((o) => o.id === x.id && o.customer.phone.replace(/\D/g, '') === x.phone);
  // ใบที่ร้านลบไปแล้ว: นับเฉพาะเมื่ออ่านแฟ้มเดือนนั้นได้จริง
  const gone = ask.filter((x) => docs[files.indexOf(fileOf(x.id))] && !hit(x)).map((x) => x.id);
  return json({ orders: ask.map(hit).filter(Boolean).map(forCustomer), gone });
});
