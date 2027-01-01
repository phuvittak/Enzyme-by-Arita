// หลังบ้าน: เข้าสู่ระบบ โหลดข้อมูล และทำตามคำสั่งแก้ไขด้วยโค้ดชุดเดียวกับหน้าเว็บ
import { createHash } from 'node:crypto';
import { read, ready, saveFile, update } from '../server/db.js';
import { fileOf, months, open, plain, publicShop } from '../server/logic.js';
import { account, canSetup, change, cookie, everyoneOut, inside, login, noCookie, notes, setup } from '../server/auth.js';
import { forget, ipOf, json, limit, post, purge, Stop } from '../server/web.js';

const SHOP = { saveBrand: 1, saveProduct: 1, resetProduct: 1, saveCosts: 1, undoMigrate: 1, keepNew: 1, setAskDone: 1, clearAsked: 1, importAll: 1 };
const obj = (x) => x && typeof x === 'object' && !Array.isArray(x);

// ภาพที่อัปโหลดมาในคำสั่ง เก็บเป็นไฟล์แยก เหลือแต่ชื่อไว้ในข้อมูลร้าน
async function images(x) {
  if (typeof x === 'string') {
    const m = /^data:image\/(webp|png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(x); if (!m) { if (/^data:/.test(x)) throw new Stop(400, 'image'); return x; }
    const body = Buffer.from(m[2], 'base64'); if (body.length > 2e6) throw new Stop(413, 'big');
    const name = createHash('sha256').update(body).digest('hex').slice(0, 32) + '.' + (m[1] === 'jpeg' ? 'jpg' : m[1]);
    await saveFile('img/' + name, body, 'image/' + m[1]); return 'i/' + name;
  }
  if (Array.isArray(x)) { const out = []; for (const y of x) out.push(await images(y)); return out; }
  if (obj(x)) { const out = {}; for (const k of Object.keys(x)) if (k !== '__proto__') out[k] = await images(x[k]); return out; }
  return x;
}

async function load(n, withNotes) {
  const files = months(n), [shop, extra, chat, ...docs] = await Promise.all([read('shop'), withNotes ? read('notes') : null, read('chat'), ...files.map(read)]);
  // open() ปรับข้อมูลตามตารางราคาชุดล่าสุดให้ก่อน หลังบ้านกับหน้าร้านจึงเห็นชุดเดียวกัน
  return { shop: open(shop).dump(), notes: extra, chat: chat ? chat.t : [], orders: Object.fromEntries(files.map((f, i) => [f, docs[i] ? docs[i].list : []])), months: n };
}

// ตั้งรหัสครั้งแรก: ลบคำสั่งซื้อที่ใช้ทดสอบก่อนเปิดร้าน
const tidy = () => Promise.all(months(2).map((f) => update(f, (d) => { const list = d ? d.list.filter((o) => !(o.customer.name === 'ทดสอบระบบ' && o.customer.phone === '0800000000')) : []; return d && list.length < d.list.length ? { n: list.length, list } : undefined; })).concat(update('chat', (d) => (d && d.t.some((t) => t.name === 'ทดสอบระบบ') ? { ...d, t: d.t.filter((t) => t.name !== 'ทดสอบระบบ') } : undefined)))).catch((e) => console.error('tidy', e.message));

async function run(ops) {
  if (!Array.isArray(ops) || !ops.length || ops.length > 80) throw new Stop(400, 'ops');
  const todo = {}, shopOps = [], chatOps = []; const talk = (k, f) => chatOps.push((d) => { const t = d.t.find((x) => x.k === k); if (t) f(t, d); }); const at = (id) => { const f = fileOf(id); if (!f) throw new Stop(400, 'id'); return (todo[f] = todo[f] || []); };
  for (const op of ops) {
    const fn = op && op.fn, a = Array.isArray(op && op.args) ? op.args : [];
    if (fn === 'updateOrder' && obj(a[1])) at(a[0]).push((d, move) => { const o = d.list.find((x) => x.id === a[0]); if (!o) return; const p = {}; for (const k of ['status', 'ship', 'total', 'track', 'paid']) if (k in a[1]) p[k] = a[1][k]; move(o, p); });
    else if (fn === 'removeOrders' && Array.isArray(a[0])) for (const id of a[0]) at(id).push((d) => { d.list = d.list.filter((x) => x.id !== id); });
    else if (fn === 'importOrder' && obj(a[0])) at(a[0].id).push((d, move) => { if (d.list.some((x) => x.id === a[0].id)) return; d.list.unshift(a[0]); move(a[0], null); });
    else if (fn === 'chatReply' && typeof a[1] === 'string' && a[1].trim()) talk(a[0], (t, d) => { if (a[2] && t.m.some((x) => x.at === a[2])) return; t.m = [...t.m, { w: 's', t: a[1].trim().slice(0, 1000), at: a[2] || new Date().toISOString() }].slice(-100); t.at = t.m.at(-1).at; t.wait = 0; d.t = [t, ...d.t.filter((x) => x !== t)]; });
    else if (fn === 'chatRemove') talk(a[0], (t, d) => { d.t = d.t.filter((x) => x !== t); });
    else if (Object.hasOwn(SHOP, fn)) {
      if (fn === 'importAll') { // ข้อมูลสำรอง: คำสั่งซื้อแยกลงแฟ้มตามเดือน ที่เหลือเป็นข้อมูลร้าน
        let o; try { o = JSON.parse(a[0]); } catch { throw new Stop(400, 'ops'); } if (!obj(o)) throw new Stop(400, 'ops');
        for (const x of Array.isArray(o.orders) ? o.orders : []) if (x && !x.sample && fileOf(x.id)) at(x.id).push((d) => { d.list = [x, ...d.list.filter((y) => y.id !== x.id)]; });
        delete o.orders; shopOps.push({ fn, args: [JSON.stringify(await images(o))] });
      } else shopOps.push({ fn, args: await images(a) });
    } else throw new Stop(400, 'ops');
  }
  const out = { orders: {} }, stock = [], { S } = open(null);
  for (const f of Object.keys(todo)) {
    let moves; const d = await update(f, (d) => { moves = []; d = d || { n: 0, list: [] }; for (const t of todo[f]) t(d, (o, patch) => { const dir = patch ? S.patchOrder(o, patch) : -1; if (dir) moves.push([plain(o), dir]); }); return d; });
    stock.push(...moves); out.orders[f] = d.list;
  }
  if (chatOps.length) out.chat = ((await update('chat', (d) => { if (!d) return; for (const f of chatOps) f(d); return d; })) || { t: [] }).t;
  if (shopOps.length || stock.length) {
    let changed;
    out.shop = await update('shop', (d) => {
      const s = open(d), was = JSON.stringify(publicShop(d)); for (const op of shopOps) s.S[op.fn](...op.args); for (const [o, dir] of stock) s.S.moveStock(o, dir);
      const next = s.dump(); delete next.orders; changed = JSON.stringify(publicShop(next)) !== was; if (JSON.stringify(next).length > 1.5e6) throw new Stop(413, 'big'); return next;
    });
    if (changed) await purge('shop');
  }
  await purge('tick'); return out;
}

export default post(async (b, req) => {
  if (!ready) throw new Stop(503, 'off');
  const ip = ipOf(req), enter = (a) => json({ ok: true }, 200, { 'Set-Cookie': cookie(a) });
  switch (b.op) {
    case 'state': { limit('state ' + ip, 60, 10); const a = await account(); return json({ in: await inside(req), set: !!a, link: b.token ? await canSetup(b.token) : undefined }); }
    case 'setup': { limit('setup ' + ip, 10, 15); const first = !(await account(true)), a = await setup(b.token, b.password); if (first) await tidy(); try { const n = notes(b.token); if (n) await update('notes', () => n); } catch (e) { console.error('notes', e.message); } return enter(a); }
    case 'login': { limit('login', 60, 15); limit('login ' + ip, 8, 15); const a = await login(b.password); forget('login ' + ip); return enter(a); }
    case 'logout': return json({ ok: true }, 200, { 'Set-Cookie': noCookie });
  }
  if (!(await inside(req))) throw new Stop(401, 'login');
  switch (b.op) {
    case 'load': return json(await load(b.all ? 24 : 2, !!b.notes));
    case 'do': return json(await run(b.ops));
    case 'password': limit('password ' + ip, 8, 15); return enter(await change(b.old, b.password));
    case 'logoutAll': return enter(await everyoneOut());
  }
  throw new Stop(400, 'op');
}, 4.3e6);
