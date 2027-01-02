// สถานะคำสั่งซื้อ รู้ทั้งเลขและเบอร์เห็นทั้งใบ รู้แค่เบอร์เห็นเฉพาะวันที่ สินค้า ยอด และสถานะ
import { read, ready } from '../server/db.js';
import { fileOf, forCustomer, months } from '../server/logic.js';
import { ipOf, json, limit, post, Stop, text } from '../server/web.js';

const digits = (x) => text(x, 16).replace(/\D/g, '').replace(/^66/, '0');
// เลขคำสั่งซื้อปิดสี่ตัวท้ายไว้ เพราะเลขเต็มคู่กับเบอร์เปิดดูชื่อและที่อยู่ได้
async function byPhone(phone, ip) {
  if (phone.length < 9) return []; limit('phone ' + ip, 8, 10); limit('phone#' + phone, 15, 60); limit('phone', 90, 60);
  const docs = await Promise.all(months(3).map(read));
  return docs.flatMap((d) => (d ? d.list : [])).filter((o) => digits(o.customer.phone) === phone).sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 10)
    .map((o) => ({ id: o.id.slice(0, 11) + '••••', at: o.at, status: o.status, hold: !!o.hold, slip: !!o.slip, fulfil: o.fulfil, items: o.items.map((i) => ({ name: i.name, label: i.label, qty: i.qty })), total: o.total }));
}

export default post(async (b, req) => {
  if (!ready) throw new Stop(503, 'off');
  if (b.phone && !b.list) return json({ found: await byPhone(digits(b.phone), ipOf(req)) });
  const ask = (Array.isArray(b.list) ? b.list : []).slice(0, 12).map((x) => ({ id: text(x && x.id, 20).toUpperCase(), phone: digits(x && x.phone) })).filter((x) => fileOf(x.id) && x.phone.length > 8);
  if (!ask.length) return json({ orders: [] });
  limit('track ' + ipOf(req), 20, 10); limit('track', 300, 60);
  const files = [...new Set(ask.map((x) => fileOf(x.id)))].slice(0, 3), docs = await Promise.all(files.map(read));
  const all = docs.flatMap((d) => (d ? d.list : []));
  const hit = (x) => all.find((o) => o.id === x.id && o.customer.phone.replace(/\D/g, '') === x.phone);
  // ใบที่ร้านลบไปแล้ว: นับเฉพาะเมื่ออ่านแฟ้มเดือนนั้นได้จริง
  const gone = ask.filter((x) => docs[files.indexOf(fileOf(x.id))] && !hit(x)).map((x) => x.id);
  return json({ orders: ask.map(hit).filter(Boolean).map(forCustomer), gone });
});
