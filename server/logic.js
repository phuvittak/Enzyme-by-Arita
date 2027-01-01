// ใช้ webapp/js/store.js ชุดเดียวกับหน้าเว็บ ราคา ค่าจัดส่ง และสต็อกบนเซิร์ฟเวอร์จึงคิดตรงกับที่ลูกค้าเห็น
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import { createContext, Script } from 'node:vm';

const NS = 'ezshop1.';
const code = (f) => new Script(readFileSync(new URL('../webapp/' + f, import.meta.url), 'utf8'), { filename: f });
const files = [code('data/products.js'), code('data/brand.js'), code('js/qr.js'), code('js/store.js')];
const talk = [code('data/faq.js'), code('js/ui.js'), code('js/answers.js')]; // ใช้เฉพาะตอนตอบคำถามใน LINE

// เปิดร้านจากเอกสาร doc แล้วคืน Store กับ dump() ที่อ่านข้อมูลหลังแก้
export function open(doc, answers) {
  const box = new Map(Object.entries(doc || {}).map(([k, v]) => [NS + k, JSON.stringify(v)]));
  const win = {
    localStorage: { getItem: (k) => (box.has(k) ? box.get(k) : null), setItem: (k, v) => box.set(k, String(v)), removeItem: (k) => box.delete(k) },
    addEventListener() {}, dispatchEvent() {}, CustomEvent: class {}, crypto: webcrypto,
  };
  win.window = win; createContext(win); [...files, ...(answers ? talk : [])].forEach((f) => f.runInContext(win));
  return { S: win.Store, CATS: win.CATS, THEMES: win.THEMES, QR: win.MEQR, Answers: win.Answers, dump: () => Object.fromEntries([...box].map(([k, v]) => [k.slice(NS.length), JSON.parse(v)])) };
}
export const plain = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));

export function publicShop(doc) { const p = plain(open(doc).S.published()); delete p.brand.draft; delete p.brand.online; return p; }

// เวลาไทย ใช้กับเลขคำสั่งซื้อและยอดต่อวัน
export const thai = (d = new Date()) => new Date(d.getTime() + 7 * 3600e3).toISOString();
export const ID = /^ORD-(\d{4})\d{2}-[2-9A-HJ-NP-Z]{4}$/;
export const fileOf = (id) => { const m = ID.exec(id); return m && 'orders/' + m[1]; };
// แฟ้มคำสั่งซื้อแยกตามเดือน ตั้งแต่เดือนที่เปิดเว็บ
export function months(n) {
  const d = new Date(thai()), out = [];
  for (let i = 0; i < n; i++) { const k = d.toISOString().slice(2, 7).replace('-', ''); if (k < '2701') break; out.push('orders/' + k); d.setUTCDate(0); }
  return out;
}
// ส่วนของคำสั่งซื้อที่ลูกค้าเห็นได้
export function forCustomer(o) { const c = plain(o); c.items.forEach((i) => delete i.cost); delete c.log; delete c.line; delete c.sc; delete c.qrSave; if (c.slip) c.slip = true; c.mb = !!c.m; delete c.m; return c; }
