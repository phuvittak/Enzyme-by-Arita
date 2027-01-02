// หลังบ้าน: เข้าสู่ระบบ โหลดข้อมูล และทำตามคำสั่งแก้ไขด้วยโค้ดชุดเดียวกับหน้าเว็บ
import { read, ready, update } from '../server/db.js';
import { dropImage, keepImage } from '../server/images.js';
import * as M from '../server/members.js';
import { fileOf, months, open, plain, publicShop } from '../server/logic.js';
import { account, canSetup, change, cookie, everyoneOut, inside, login, noCookie, notes, ownerName, removeStaff, rename, saveStaff, setup, showStaff } from '../server/auth.js';
import * as Desk from '../server/line-desk.js';
import * as Line from '../server/line-setup.js';
import { askAgain } from '../server/orders.js';
import * as Bank from '../server/slip-bank.js';
import { dropBox, saveBox, state } from '../server/mail.js';
import { tiers } from '../server/costs.js';
import * as Drive from '../server/drive.js';
import { ever } from '../server/ledger.js';
import * as Log from '../server/log.js';
import { changedAt, seen } from '../server/online.js';
import { forget, ipOf, json, limit, post, purge, Stop } from '../server/web.js';

const SHOP = { saveBrand: 1, saveProduct: 1, resetProduct: 1, saveCosts: 1, undoMigrate: 1, keepNew: 1, setAskDone: 1, clearAsked: 1, importAll: 1, saveReplies: 1 };
const BOOK = { saveRound: 1, removeRound: 1, saveEntry: 1, removeEntry: 1, saveSource: 1, removeSource: 1 };
// คำสั่งไหนต้องมีสิทธิ์อะไร คำสั่งที่ไม่อยู่ในนี้ทำได้เฉพาะเจ้าของ เช่น ลบคำสั่งซื้อและกู้คืนข้อมูลสำรอง
const NEED = { saveBrand: ['settings'], saveProduct: ['products'], resetProduct: ['products'], setAskDone: ['products'], keepNew: ['products'], saveCosts: ['buy'], clearAsked: ['chat', 'products'], saveReplies: ['chat'], chatReply: ['chat'], chatRemove: ['chat'], chatClose: ['chat'], updateOrder: ['orders', 'buy'], takeOrder: ['orders'], importOrder: ['orders'], memberPass: ['customers'], memberRemove: ['customers'], ...Object.fromEntries(Object.keys(BOOK).map((k) => [k, ['buy']])) };
const may = (me, ...list) => me.owner || list.some((c) => me.can.includes(c));
// ตัดส่วนที่คนนี้ไม่มีสิทธิ์เห็นออกก่อนส่ง ต้นทุนเห็นเฉพาะคนที่ดูแลรอบสั่งซื้อและบัญชี
function only(me, out) {
  if (out.shop) out.shop = Log.bare(out.shop); if (out.book) out.book = Log.bare(out.book);
  const buy = may(me, 'buy'); if (buy && out.shop) out.shop = { ...out.shop, tiers: tiers() }; if (me.owner) return out; delete out.gd;
  // แดชบอร์ดอย่างเดียว: ส่งเฉพาะตัวเลข ไม่มีเบอร์ ที่อยู่ หรือสลิปของลูกค้า
  if (out.orders && !may(me, 'orders', 'buy', 'customers')) out.orders = may(me, 'dash') ? Object.fromEntries(Object.entries(out.orders).map(([f, l]) => [f, l.map(({ id, at, status, fulfil, items, subtotal, ship, total, pay, customer, slip }) => ({ id, at, status, fulfil, items, subtotal, ship, total, pay, customer: { name: customer.name, phone: '' }, log: [], ...(slip ? { slip: true } : {}) }))])) : {};
  if (!buy) {
    for (const f of Object.keys(out.orders || {})) out.orders[f] = out.orders[f].map((o) => ({ ...o, items: o.items.map(({ cost, ...i }) => i) }));
    if (out.shop) { const { costs, before, ...s } = out.shop; if (s.products) s.products = Object.fromEntries(Object.entries(s.products).map(([k, p]) => [k, p.variants ? { ...p, variants: p.variants.map(({ cost, ...v }) => v) } : p])); out.shop = s; }
    delete out.book;
  }
  if (!may(me, 'chat')) { delete out.chat; delete out.lines; } if (!may(me, 'customers')) delete out.members; delete out.notes; return out;
}
const obj = (x) => x && typeof x === 'object' && !Array.isArray(x);

// ภาพที่อัปโหลดมาในคำสั่ง เก็บเป็นไฟล์แยก เหลือแต่ชื่อไว้ในข้อมูลร้าน
async function images(x) {
  if (typeof x === 'string') {
    return /^data:/.test(x) ? keepImage(x) : x;
  }
  if (Array.isArray(x)) { const out = []; for (const y of x) out.push(await images(y)); return out; }
  if (obj(x)) { const out = {}; for (const k of Object.keys(x)) if (k !== '__proto__') out[k] = await images(x[k]); return out; }
  return x;
}

// คำสั่งซื้อที่ลูกค้ายังไม่ได้โอน ร้านไม่เห็นและไม่นับ
const came = (d) => (d ? d.list.filter((o) => !o.hold) : []);
async function load(n, withNotes) {
  const now = Date.now(), files = months(n), [shop, extra, chat, lines, mem, book, ...docs] = await Promise.all([read('shop'), withNotes ? read('notes') : null, read('chat'), Desk.list(), M.all(), read('book'), ...files.map(read)]);
  // open() ปรับข้อมูลตามตารางราคาชุดล่าสุดให้ก่อน หลังบ้านกับหน้าร้านจึงเห็นชุดเดียวกัน
  return { shop: open(shop).dump(), notes: extra, chat: chat ? chat.t : [], lines, members: M.forShop(mem), book: book || {}, orders: Object.fromEntries(files.map((f, i) => [f, came(docs[i])])), months: n, now };
}

// ตั้งรหัสครั้งแรก: ลบคำสั่งซื้อที่ใช้ทดสอบก่อนเปิดร้าน
const tidy = () => Promise.all(months(2).map((f) => update(f, (d) => { const list = d ? d.list.filter((o) => !(o.customer.name === 'ทดสอบระบบ' && o.customer.phone === '0800000000')) : []; return d && list.length < d.list.length ? { ...d, n: list.length, list } : undefined; })).concat(update('chat', (d) => (d && d.t.some((t) => t.name === 'ทดสอบระบบ') ? { ...d, t: d.t.filter((t) => t.name !== 'ทดสอบระบบ') } : undefined)))).catch((e) => console.error('tidy', e.message));

const MOVE = { paid: 'ยืนยันว่าได้รับเงินแล้ว', packing: 'เตรียมจัดส่ง', shipped: 'จัดส่งแล้ว', done: 'ส่งสำเร็จ' };
async function run(ops, me) {
  if (!Array.isArray(ops) || !ops.length || ops.length > 80) throw new Stop(400, 'ops');
  const { S } = open(null), slips = [], sold = new Set(), todo = {}, shopOps = [], chatOps = [], bookOps = [], mem = []; const talk = (k, f) => chatOps.push((d) => { const t = d.t.find((x) => x.k === k); if (t) f(t, d); }), log = (d, ...x) => Log.note(d, me, ...x), name = Log.orderName; const at = (id) => { const f = fileOf(id); if (!f) throw new Stop(400, 'id'); return (todo[f] = todo[f] || []); };
  for (const op of ops) {
    const fn = op && op.fn, a = Array.isArray(op && op.args) ? op.args : [];
    if (!me.owner && !(Object.hasOwn(NEED, fn) && may(me, ...NEED[fn]))) throw new Stop(403, 'can');
    if (fn === 'updateOrder' && obj(a[1])) at(a[0]).push((d, move) => { const o = d.list.find((x) => x.id === a[0]); if (!o) return; const p = {}; for (const k of ['status', 'ship', 'total', 'track', 'paid']) if (k in a[1]) p[k] = a[1][k]; const was = Log.orderLook(S, o), from = o.status, next = S.nextOf(o); move(o, p); const c = Log.diff(was, Log.orderLook(S, o)); if (ever(o) && c.some(([k]) => k !== 'เลขพัสดุ')) sold.add(fileOf(o.id)); if (c.length) log(d, 'order', o.status === from ? 'แก้คำสั่งซื้อ' : o.status === 'cancel' ? 'ยกเลิกคำสั่งซื้อ' : o.status === next ? MOVE[next] : 'ย้อนสถานะคำสั่งซื้อ', name(o), c); });
    else if (fn === 'takeOrder') at(a[0]).push((d) => { const o = d.list.find((x) => x.id === a[0] && x.hold); if (!o) return; delete o.hold; log(d, 'order', 'รับคำสั่งซื้อที่ยังไม่มีสลิปเข้าระบบ', name(o)); });
    else if (fn === 'removeOrders' && Array.isArray(a[0])) for (const id of a[0]) at(id).push((d) => { const o = d.list.find((x) => x.id === id); if (!o) return; if (o.slip) slips.push(o.slip); if (ever(o)) sold.add(fileOf(id)); d.list = d.list.filter((x) => x.id !== id); log(d, 'order', 'ลบคำสั่งซื้อ', name(o), [['สถานะก่อนลบ', S.orderLabel(o)], ['ยอดรวม', '฿' + (+o.total || 0).toLocaleString('en-US')]], 1); });
    else if (fn === 'importOrder' && obj(a[0])) at(a[0].id).push((d, move) => { if (d.list.some((x) => x.id === a[0].id)) return; d.list.unshift(a[0]); if (ever(a[0])) sold.add(fileOf(a[0].id)); move(a[0], null); log(d, 'order', 'นำเข้าคำสั่งซื้อ', name(a[0])); });
    else if (fn === 'chatReply' && typeof a[1] === 'string' && a[1].trim()) talk(a[0], (t, d) => { if (a[2] && t.m.some((x) => x.at === a[2])) return; t.m = [...t.m.map(({ n, ...m }) => m), { w: 's', t: a[1].trim().slice(0, 1000), at: a[2] || new Date().toISOString() }].slice(-100); t.at = t.m.at(-1).at; t.wait = 0; delete t.done; d.t = [t, ...d.t.filter((x) => x !== t)]; log(d, 'chat', 'ตอบลูกค้าในเว็บ', Log.chatName(t), [['ข้อความ', a[1]]]); });
    else if (fn === 'chatClose') talk(a[0], (t, d) => { if (t.done && !t.wait) return; t.wait = 0; t.done = true; t.m = t.m.map(({ n, ...m }) => m); log(d, 'chat', 'ปิดแชทในเว็บ', Log.chatName(t)); });
    else if (fn === 'chatRemove') talk(a[0], (t, d) => { d.t = d.t.filter((x) => x !== t); log(d, 'chat', 'ลบแชทในเว็บ', Log.chatName(t), [['จำนวนข้อความ', t.m.length]], 1); });
    else if (fn === 'memberPass') mem.push(() => M.reset(a[0], a[1], (d, m) => log(d, 'member', 'ตั้งรหัสผ่านใหม่ให้ลูกค้า', Log.memberName(m))));
    else if (fn === 'memberRemove') mem.push(() => M.remove(a[0], false, (d, m) => log(d, 'member', 'ลบบัญชีลูกค้า', Log.memberName(m), [], 1)));
    else if (Object.hasOwn(BOOK, fn) && (obj(a[0]) || typeof a[0] === 'string')) bookOps.push((s) => Log.bookDo(s, me, fn, a[0]));
    else if (Object.hasOwn(SHOP, fn)) {
      if (fn === 'importAll') { // ข้อมูลสำรอง: คำสั่งซื้อแยกลงแฟ้มตามเดือน ที่เหลือเป็นข้อมูลร้าน
        let o; try { o = JSON.parse(a[0]); } catch { throw new Stop(400, 'ops'); } if (!obj(o)) throw new Stop(400, 'ops');
        for (const x of Array.isArray(o.orders) ? o.orders : []) if (x && !x.sample && fileOf(x.id)) at(x.id).push((d) => { if (ever(x)) sold.add(fileOf(x.id)); d.list = [x, ...d.list.filter((y) => y.id !== x.id)]; });
        if (obj(o.book)) { const b = o.book; bookOps.push((s) => { s.wipe(['book']); for (const [k, f] of [['rounds', 'saveRound'], ['ledger', 'saveEntry'], ['sources', 'saveSource']]) for (const x of [...(Array.isArray(b[k]) ? b[k] : [])].reverse()) s[f](x); return []; }); } delete o.book;
        delete o.orders; shopOps.push({ fn, args: [JSON.stringify(await images(o))] });
      } else shopOps.push({ fn, args: await images(a) });
    } else throw new Stop(400, 'ops');
  }
  const out = { orders: {} }, stock = [];
  for (const f of Object.keys(todo)) {
    let moves; const d = await update(f, (d) => { moves = []; d = d || { n: 0, list: [] }; for (const t of todo[f]) t(d, (o, patch) => { const dir = patch ? S.patchOrder(o, patch) : -1; if (dir) moves.push([plain(o), dir]); }); return d; });
    stock.push(...moves); out.orders[f] = came(d);
  }
  for (const s of new Set(slips)) await dropImage(s);
  for (const f of mem) await f(); if (mem.length) out.members = M.forShop(await M.all());
  if (bookOps.length) out.book = await update('book', (d) => { const s = open(d ? { book: Log.bare(d) } : null), notes = bookOps.flatMap((f) => f(s.S)); return Log.put({ ...plain(s.S.book()), log: d && d.log }, ...notes.reverse()); });
  if (chatOps.length) out.chat = ((await update('chat', (d) => { if (!d) return; for (const f of chatOps) f(d); return d; })) || { t: [] }).t;
  if (shopOps.length || stock.length) {
    let changed;
    out.shop = await update('shop', (d) => {
      const s = open(d), was = JSON.stringify(publicShop(d)), notes = shopOps.flatMap((op) => Log.shopDo(s, me, op.fn, op.args)); for (const [o, dir] of stock) s.S.moveStock(o, dir);
      const next = s.dump(); delete next.orders; if (notes.length) Log.put(next, ...notes.reverse()); changed = JSON.stringify(publicShop(next)) !== was; if (JSON.stringify(next).length > 1.5e6) throw new Stop(413, 'big'); return next;
    });
    if (changed) await purge('shop');
  }
  await purge('tick'); if (bookOps.length) months(2).forEach((f) => sold.add(f)); if (sold.size) await Drive.later([...sold]); return out; // ลงบัญชีและเก็บสลิปหลังตอบไปแล้ว
}

export default post(async (b, req) => {
  if (!ready) throw new Stop(503, 'off');
  const ip = ipOf(req), enter = (a) => json({ ok: true }, 200, { 'Set-Cookie': cookie(a) });
  switch (b.op) {
    case 'state': { limit('state ' + ip, 60, 10); const a = await account(); return json({ in: !!(await inside(req)), set: !!a, team: !!(a && (a.staff || []).length), link: b.token ? await canSetup(b.token) : undefined }); }
    case 'setup': { limit('setup ' + ip, 10, 15); const first = !(await account(true)), a = await setup(b.token, b.password); if (first) await tidy(); try { const n = notes(b.token); if (n) await update('notes', () => n); } catch (e) { console.error('notes', e.message); } return enter(a); }
    case 'login': { limit('login', 60, 15); limit('login ' + ip, 8, 15); const c = await login(b.password, b.name); forget('login ' + ip); return json({ ok: true }, 200, { 'Set-Cookie': c }); }
    // หน้าสรุปลูกค้าถามทุกนาที ใช้ข้อมูลบัญชีที่จำไว้ได้ครึ่งชั่วโมง จะได้ไม่อ่านที่เก็บข้อมูลทุกครั้ง
    case 'online': { const me = await inside(req, 30 * 60e3); if (!me) throw new Stop(401, 'login'); if (!may(me, 'customers')) throw new Stop(403, 'can'); return json({ ...(await seen().catch(() => ({ now: Date.now(), on: {} }))), v: await changedAt().catch(() => 0) }); }
    // แชท LINE: รายชื่อถูกถามเมื่อมีข้อความใหม่ ไม่แตะที่เก็บข้อมูล (server/line-desk.js)
    case 'lines': case 'linePic': case 'lineRest': { const me = await inside(req, 30 * 60e3); if (!me) throw new Stop(401, 'login'); if (!may(me, 'chat')) throw new Stop(403, 'can'); return json(b.op === 'lines' ? { lines: await Desk.list() } : b.op === 'linePic' ? await Desk.pic(b.k, b.id) : await Desk.rest()); }
    case 'logout': return json({ ok: true }, 200, { 'Set-Cookie': noCookie });
  }
  const me = await inside(req); if (!me) throw new Stop(401, 'login');
  switch (b.op) {
    case 'load': return json({ ...only(me, { ...(await load(b.all ? 24 : 2, me.owner && !!b.notes)), ...(me.owner ? { gd: await Drive.flag() } : {}) }), me: { owner: me.owner, name: me.name, can: me.can, ...(me.owner ? { user: ownerName(await account()) } : {}) } });
    case 'do': return json(only(me, await run(b.ops, me)));
  }
  if (/^line(Say|Take|Free|Done|Remove)$/.test(b.op)) { if (!may(me, 'chat')) throw new Stop(403, 'can'); 
    const who = b.op === 'lineRemove' ? await Desk.nameIn(b.k) : '', r = b.op === 'lineSay' ? await Desk.say(b.k, b.text, b.id) : await { lineTake: Desk.take, lineFree: Desk.free, lineDone: Desk.done, lineRemove: Desk.remove }[b.op](b.k);
    if (!r.again) await Log.line(me, { lineSay: 'ตอบลูกค้าใน LINE', lineTake: 'รับแชท LINE มาคุยเอง', lineFree: 'ปิดแชท LINE ให้ระบบตอบต่อ', lineDone: 'กดว่าตอบ LINE แล้ว', lineRemove: 'ลบแชท LINE จากหลังร้าน' }[b.op], who || (r.t && Log.chatName(r.t)), b.op === 'lineSay' ? [['ข้อความ', b.text]] : [], b.op === 'lineRemove'); delete r.again; return json(r); }
  if (b.op === 'slipAgain') { if (!may(me, 'orders')) throw new Stop(403, 'can'); limit('slipagain', 60, 60); const id = String(b.id || ''), d = await askAgain(id); return json(only(me, { orders: { [fileOf(id)]: came(d) } })); }
  if (!me.owner) throw new Stop(403, 'can');
  switch (b.op) {
    case 'log': limit('log ' + ip, 60, 10); return json({ log: await Log.list(showStaff(await account()).map((s) => s.id)) });
    case 'staff': return json({ staff: showStaff(await account(true)) });
    case 'staffSave': limit('staff ' + ip, 30, 15); { const staff = await saveStaff(b); await purge('tick'); return json({ staff }); }
    case 'rename': limit('staff ' + ip, 30, 15); return json({ user: await rename(b.user, async (n) => !((await M.all()) || { list: [] }).list.some((m) => m.user === n)) });
    case 'staffRemove': { await Log.settle(b.id); const staff = await removeStaff(b.id); await purge('tick'); return json({ staff }); } // หน้าที่คนนั้นเปิดค้างอยู่ออกเองในรอบถามถัดไป
    case 'password': limit('password ' + ip, 8, 15); return enter(await change(b.old, b.password));
    case 'mail': return json(await state());
    case 'mailSave': limit('mailsave ' + ip, 8, 15); { const r = await saveBox(open(await read('shop')).S.brand().name, b); await Log.alone(Log.entry(me, 'settings', 'ตั้งอีเมลของร้าน', r.user)); return json(r); }
    case 'mailDrop': { const r = await dropBox(); await Log.alone(Log.entry(me, 'settings', 'เลิกใช้อีเมลของร้าน', '', [], 1)); return json(r); }
    case 'slipKey': return json(await Bank.state());
    case 'slipKeySave': limit('slipkey ' + ip, 8, 15); { const r = await Bank.save(b.key); await Log.alone(Log.entry(me, 'settings', 'เปิดใช้บริการตรวจสลิป', 'EasySlip')); return json(r); }
    case 'slipKeyDrop': { const r = await Bank.drop(); await Log.alone(Log.entry(me, 'settings', 'เลิกใช้บริการตรวจสลิป', '', [], 1)); return json(r); }
    case 'line': return json(await Line.state(!!b.check));
    case 'lineSave': limit('linesave ' + ip, 10, 15); { const r = await Line.connect(new URL(req.headers.get('origin')).host, b); await Log.alone(Log.entry(me, 'settings', 'เชื่อมบัญชี LINE ของร้าน', [r.name, r.basic].filter(Boolean).join(' '))); return json(r); }
    case 'lineDrop': { const r = await Line.disconnect(); await Log.alone(Log.entry(me, 'settings', 'เลิกเชื่อมบัญชี LINE', '', [], 1)); return json(r); }
    case 'gd': return json(await Drive.state());
    case 'gdSave': limit('gdsave ' + ip, 12, 15); { const r = await Drive.connect(b.code, b.secret, new URL(req.headers.get('origin')).origin); await Log.alone(Log.entry(me, 'settings', 'เชื่อม Google Drive', r.email)); return json(r); }
    case 'gdFill': limit('gdfill ' + ip, 60, 15); { const r = await Drive.fill(); if (!r.left && !r.err) await Log.alone(Log.entry(me, 'settings', 'ตรวจบัญชีและสลิปใน Google ให้ครบ', r.email)); return json(r); }
    case 'gdDrop': { const r = await Drive.drop(); await Log.alone(Log.entry(me, 'settings', 'เลิกเชื่อม Google Drive', '', [], 1)); return json(r); }
    case 'logoutAll': return enter(await everyoneOut());
  }
  throw new Stop(400, 'op');
}, 4.3e6);
