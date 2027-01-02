// สมาชิกของร้าน: เข้าด้วยเบอร์ อีเมล หรือชื่อผู้ใช้ เก็บรหัสผ่านเป็นค่าแฮชเท่านั้น
import { createHmac, randomBytes } from 'node:crypto';
import { dropFile, read, update } from './db.js';
import { keepImage } from './images.js';
import { good, hashPass, isPass, same } from './auth.js';
import { touch } from './online.js';
import { purge, Stop, text } from './web.js';
import { thai } from './logic.js';

const DAYS = 90, MAX = 5000, DAY_MAX = 80;
const NOBODY = hashPass(randomBytes(8).toString('hex')); // ใช้เทียบเมื่อไม่พบบัญชี เวลาตอบจะได้ไม่ต่างกัน

// กุญแจเซ็นคุกกี้ไม่เคยเปลี่ยน จึงจำไว้ได้
let secret = null;
const learn = (d) => { if (d) secret = d.secret; return d; };
export const all = async () => learn(await read('members'));
const sign = (s, x) => createHmac('sha256', s).update('member.' + x).digest('base64url');
// ไม่จดจำ: ไม่มี Max-Age เบราว์เซอร์ทิ้งเมื่อปิด และใช้ได้ไม่เกินหนึ่งวัน
export const cookie = (m, stay = true) => { const x = `${m.id}.${m.v}.${Date.now() + (stay ? DAYS : 1) * 864e5}`; return `em=${x}.${sign(secret, x)}; Path=/;${stay ? ` Max-Age=${DAYS * 86400};` : ''} HttpOnly; Secure; SameSite=Strict`; };
export const noCookie = 'em=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict';
const COOKIE = /(?:^|;\s*)em=((\w{16})\.(\d+)\.(\d{13}))\.([\w-]{43})(?:;|$)/;
// อ่านจากคุกกี้อย่างเดียว ใช้ติดชื่อสมาชิกกับคำสั่งซื้อ
export async function whoId(req) {
  const c = COOKIE.exec(req.headers.get('cookie') || ''); if (!c || +c[4] < Date.now()) return null;
  if (!secret) await all(); return secret && same(c[5], sign(secret, c[1])) ? { id: c[2], v: +c[3] } : null;
}
// สัญญาณออนไลน์: ไม่อ่านที่เก็บข้อมูลเลย เซิร์ฟเวอร์ที่เพิ่งตื่นยังไม่รู้กุญแจจึงเชื่อรหัสสมาชิกในคุกกี้ไปก่อน ปลอมได้แค่จุดสถานะของรหัสที่เดาไม่ได้
export async function hereId(req) {
  const c = COOKIE.exec(req.headers.get('cookie') || ''); if (!c || +c[4] < Date.now()) return ''; if (secret && !same(c[5], sign(secret, c[1]))) return ''; return c[2];
}
export async function who(req) {
  const w = await whoId(req), d = w && await all(), m = d && d.list.find((x) => x.id === w.id && x.v === w.v);
  if (!m) throw new Stop(401, 'login'); return m;
}

export const phoneOf = (x) => text(x, 20).replace(/\D/g, '').replace(/^66(?=\d{8,9}$)/, '0');
const low = (x, max) => text(x, max).normalize('NFC').toLowerCase();
// ชื่อผู้ใช้ห้ามเป็นตัวเลขล้วนหรือมี @ จะได้ไม่ปนกับเบอร์และอีเมลของคนอื่น
function clean(b) {
  const m = { title: text(b.title, 20), first: text(b.first, 60), last: text(b.last, 60), phone: phoneOf(b.phone), user: low(b.user, 40), email: low(b.email, 120) };
  if (!m.first || !m.last) throw new Stop(400, 'name'); if (!/^0\d{8,9}$/.test(m.phone)) throw new Stop(400, 'phone');
  if (m.user && (!/^[\p{L}\p{M}\p{N}._-]{3,30}$/u.test(m.user) || /^[\d._-]+$/.test(m.user) || /^(admin|แอดมิน|เจ้าของร้าน)$/i.test(m.user))) throw new Stop(400, 'user');
  if (m.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(m.email)) throw new Stop(400, 'email'); return m;
}
function free(list, m, id) { for (const k of ['phone', 'user', 'email']) if (m[k] && list.some((x) => x.id !== id && x[k] === m[k])) throw new Stop(409, k + '-used'); }

export async function add(b, google) {
  const m = clean(b); if (!google && !m.email) throw new Stop(400, 'email'); if (!google && !m.user) throw new Stop(400, 'user'); const pass = google ? null : hashPass(good(b.password)); let made;
  await update('members', (d) => {
    d = d || { secret: randomBytes(32).toString('base64url'), list: [] }; const day = thai().slice(0, 10), n = d.day === day ? d.n : 0;
    if (google && d.list.some((x) => x.g === google.sub)) throw new Stop(409, 'google-used'); free(d.list, m);
    if (d.list.length >= MAX || n >= DAY_MAX) throw new Stop(503, 'full');
    made = { id: randomBytes(8).toString('hex'), v: 1, ...m, pass, ...(google ? { g: google.sub, ge: google.email } : {}), at: new Date().toISOString() };
    return learn({ ...d, day, n: n + 1, list: [made, ...d.list] });
  });
  await touch(); return made;
}
export async function enter(name, pass) {
  const d = await all(), l = d ? d.list : [], n = low(name, 120), p = phoneOf(name), m = l.find((x) => (n.includes('@') ? x.email === n : /^[\d\s+()-]+$/.test(n) ? x.phone === p : x.user === n));
  const ok = isPass(pass, (m && m.pass) || NOBODY); if (!m || !m.pass || !ok) throw new Stop(403, 'pass'); return m;
}
export async function byGoogle(sub) { const d = await all(); return (d && d.list.find((x) => x.g === sub)) || null; }
export async function edit(id, fn) {
  let out; await update('members', (d) => { const m = d && d.list.find((x) => x.id === id); if (!m) throw new Stop(401, 'login'); out = fn(m, d) || m; return learn(d); }); await touch(); return out;
}
// อีเมลเปลี่ยนจากฟอร์มตรง ๆ ไม่ได้ ต้องยืนยันว่าเป็นของจริงก่อน (useMail, linkMail)
export const save = (id, b) => edit(id, (m, d) => { const n = clean({ ...b, email: m.email }); free(d.list, n, id); Object.assign(m, n); });
// สมุดที่อยู่: รายการแรกคือค่าเริ่มต้น บัญชีเก่าที่มีที่อยู่เดียวอ่านเป็นรายการแรก
const BOOK_MAX = 10, PART = [['name', 80], ['phone', 20], ['detail', 160], ['subdistrict', 60], ['district', 60], ['province', 60], ['zip', 5]];
const book = (m) => m.addrs || (m.addr ? [{ id: 'first', name: (m.title || '') + m.first + ' ' + m.last, phone: m.phone, ...m.addr }] : []);
const keepBook = (m, l) => { m.addrs = l; delete m.addr; };
const parts = (a, m) => { const o = Object.fromEntries(PART.map(([k, n]) => [k, text(a && a[k], n)])); o.name = o.name || m.title + m.first + ' ' + m.last; o.phone = phoneOf(o.phone) || m.phone; return o; };
const sameAddress = (a, b) => PART.every(([k]) => a[k] === b[k]);
// จำที่อยู่จากคำสั่งซื้อ เฉพาะที่ยังไม่มีในสมุด ค่าเริ่มต้นเดิมไม่เปลี่ยน
export const saveAddress = (id, a) => edit(id, (m) => { const l = book(m), n = parts(a, m); if (n.detail && l.length < BOOK_MAX && !l.some((x) => sameAddress(x, n))) keepBook(m, [...l, { id: randomBytes(6).toString('hex'), ...n }]); });
export const putAddress = (id, a, key, top) => edit(id, (m) => {
  const n = parts(a, m), l = book(m).slice(), i = l.findIndex((x) => x.id === key);
  if (n.name.length < 2 || !/^0\d{8,9}$/.test(n.phone) || n.detail.length < 2 || !n.subdistrict || !n.district || !n.province || !/^\d{5}$/.test(n.zip)) throw new Stop(400, 'address');
  if (key && i < 0) throw new Stop(404, 'address-gone'); if (!key && l.length >= BOOK_MAX) throw new Stop(409, 'address-full');
  const row = { id: key || randomBytes(6).toString('hex'), ...n }; if (key) l[i] = row; else l.push(row);
  keepBook(m, top ? [row, ...l.filter((x) => x !== row)] : l);
});
export const topAddress = (id, key) => edit(id, (m) => { const l = book(m), a = l.find((x) => x.id === key); if (!a) throw new Stop(404, 'address-gone'); keepBook(m, [a, ...l.filter((x) => x !== a)]); });
export const dropAddress = (id, key) => edit(id, (m) => keepBook(m, book(m).filter((x) => x.id !== key)));
export const password = (id, old, pass) => { good(pass); return edit(id, (m) => { if (m.pass && !isPass(old, m.pass)) throw new Stop(403, 'pass'); m.pass = hashPass(pass); m.pw = new Date().toISOString(); m.v++; }); };
// ลิงก์ตั้งรหัสใหม่: เซ็นชื่อไว้ ไม่ต้องเก็บ ใช้ได้ 30 นาที และครั้งเดียว เพราะเปลี่ยนรหัสแล้ว v เปลี่ยน
const signReset = (m, x) => createHmac('sha256', secret).update(`reset.${x}.${m.v}.${m.email}`).digest('base64url');
export async function forgot(name) {
  const d = await all(), n = low(name, 120), p = phoneOf(name), m = d && d.list.find((x) => (n.includes('@') ? x.email === n : /^[\d\s+()-]+$/.test(n) ? x.phone === p : x.user === n)); if (!m || !m.email) return null;
  const x = `${m.id}.${Date.now() + 30 * 60e3}`; return { id: m.id, email: m.email, token: `${x}.${signReset(m, x)}` };
}
export async function useReset(token, pass) {
  const t = /^((\w{16})\.(\d{13}))\.([\w-]{43})$/.exec(text(token, 120)), pw = hashPass(good(pass)); if (!t || +t[3] < Date.now()) throw new Stop(403, 'reset-old'); await all();
  let out; await update('members', (d) => { const m = d && d.list.find((x) => x.id === t[2]); if (!m || !same(t[4], signReset(m, t[1]))) throw new Stop(403, 'reset-old'); m.pass = pw; m.pw = new Date().toISOString(); m.v++; out = m; return learn(d); }); await touch(); return out;
}
// เปลี่ยนอีเมล: ส่งลิงก์ไปที่อีเมลใหม่ อีเมลเดิมใช้ต่อจนกว่าจะกดลิงก์ ใช้ได้ 30 นาทีและครั้งเดียว เพราะเปลี่ยนแล้ว m.email ไม่ตรงกับที่เซ็นไว้
const signMail = (m, x) => createHmac('sha256', secret).update(`mail.${x}.${m.v}.${m.email}`).digest('base64url');
const isMail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e), freeMail = (d, id, email) => { if (d.list.some((x) => x.id !== id && x.email === email)) throw new Stop(409, 'email-used'); };
export async function askMail(m, to) {
  const email = low(to, 120); if (!isMail(email)) throw new Stop(400, 'email'); if (email === m.email) throw new Stop(409, 'email-same'); freeMail(await all(), m.id, email);
  const x = `${m.id}.${Date.now() + 30 * 60e3}.${Buffer.from(email).toString('base64url')}`; return { email, token: `${x}.${signMail(m, x)}` };
}
export async function useMail(token) {
  const t = /^((\w{16})\.(\d{13})\.([\w-]{6,200}))\.([\w-]{43})$/.exec(text(token, 300)), old = () => new Stop(403, 'mail-old'); if (!t || +t[3] < Date.now()) throw old(); await all();
  const email = Buffer.from(t[4], 'base64url').toString('utf8'); await update('members', (d) => { const m = d && d.list.find((x) => x.id === t[2]); if (!m || !same(t[5], signMail(m, t[1]))) throw old(); freeMail(d, m.id, email); m.email = email; return learn(d); }); await touch(); return email;
}
// เชื่อม Gmail ใหม่ด้วยปุ่ม Google: Google ยืนยันให้แล้ว บัญชี Google เดิมที่เคยผูกไว้เข้าไม่ได้อีก
export const linkMail = (id, g) => edit(id, (m, d) => { if (!g.email) throw new Stop(403, 'google'); if (d.list.some((x) => x.id !== id && x.g === g.sub)) throw new Stop(409, 'google-used'); freeMail(d, id, g.email); m.g = g.sub; m.ge = g.email; m.email = g.email; });
// ร้านตั้งรหัสชั่วคราวให้ลูกค้าที่ลืม เครื่องที่เข้าค้างไว้ออกทั้งหมด
export const reset = (id, pass, log) => { const pw = hashPass(good(pass)); return edit(id, (m, d) => { m.pass = pw; m.pw = new Date().toISOString(); m.v++; if (log) log(d, m); }); };
export const link = (id, g) => edit(id, (m, d) => { if (d.list.some((x) => x.id !== id && x.g === g.sub)) throw new Stop(409, 'google-used'); m.g = g.sub; m.ge = g.email; });
async function drop(photo) { if (!photo) return; try { await dropFile('img/' + photo.slice(2)); } catch (e) { console.error('photo', e.message); } await purge('img-' + photo.slice(2, 34)); }
// keep: เคยซื้อของ เหลือไว้เฉพาะชื่อและช่องทางติดต่อใน past แยกจาก list จึงเข้าสู่ระบบไม่ได้ และสมัครใหม่ด้วยเบอร์หรืออีเมลเดิมได้
export async function remove(id, keep, log) {
  let old = ''; await update('members', (d) => {
    if (!d) return; const m = d.list.find((x) => x.id === id); old = (m && m.photo) || ''; const past = (d.past || []).filter((x) => x.id !== id);
    if (m && keep) past.unshift({ id: m.id, title: m.title, first: m.first, last: m.last, phone: m.phone, email: m.email, at: m.at, gone: new Date().toISOString() });
    const gone = m || (d.past || []).find((x) => x.id === id), next = { ...d, list: d.list.filter((x) => x !== m), past }; if (log && gone) log(next, gone); return next;
  }); await touch(); await drop(old);
}
// รูปโปรไฟล์: ส่งค่าว่างเพื่อลบ เปลี่ยนได้วันละ 5 ครั้ง กันพื้นที่เก็บข้อมูลแบบฟรีเต็ม
export async function photo(m, img) {
  const day = thai().slice(0, 10), full = (x) => { if (img && x.pd === day && x.pn >= 5) throw new Stop(429, 'photo-slow'); }; full(m);
  const name = img ? await keepImage(img, 2e5, true) : ''; let old = '', out;
  try { out = await edit(m.id, (x) => { full(x); old = x.photo || ''; if (name) { x.photo = name; x.pn = x.pd === day ? x.pn + 1 : 1; x.pd = day; } else delete x.photo; }); } catch (e) { await drop(name); throw e; }
  await drop(old); return out;
}

export const show = (m) => ({ title: m.title || '', photo: m.photo || '', first: m.first, last: m.last, phone: m.phone, user: m.user, email: m.email, google: m.g ? m.ge || true : '', pass: !!m.pass, addrs: book(m) });
// รายชื่อสำหรับหลังบ้าน ไม่มีรหัสผ่าน key บอกแค่ว่ามีหรือไม่มี
export const forShop = (d) => (d ? d.list.map((m) => ({ id: m.id, name: (m.title || '') + m.first + ' ' + m.last, photo: m.photo || '', phone: m.phone, user: m.user, email: m.email, google: !!m.g, gmail: m.g ? m.ge || '' : '', key: !!m.pass, at: m.at, pw: m.pw || '' })).concat((d.past || []).map((m) => ({ id: m.id, name: (m.title || '') + m.first + ' ' + m.last, photo: '', phone: m.phone, user: '', email: m.email, google: false, at: m.at, pw: '', gone: m.gone }))) : []);
