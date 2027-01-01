// รหัสผ่านหลังบ้าน: ตั้งครั้งแรกด้วยลิงก์ใช้ครั้งเดียว ในโค้ดมีเพียงค่าแฮชของลิงก์ ไม่มีรหัสผ่านหรือลิงก์จริง
import { createDecipheriv, createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { read, update } from './db.js';
import { diff, note, OWNER } from './log.js';
import { authAt, markAuth } from './online.js';
import { Stop } from './web.js';

const DAYS = 30, sha = (s) => createHash('sha256').update(s).digest('hex');
export const same = (a, b) => { a = Buffer.from(a); b = Buffer.from(b); return a.length === b.length && timingSafeEqual(a, b); };
const key = () => randomBytes(32).toString('base64url');
const SETUP = JSON.parse(readFileSync(process.env.SHOP_SETUP || new URL('./setup.json', import.meta.url), 'utf8'));

export const hashPass = (p) => { const salt = randomBytes(16).toString('hex'); return { salt, hash: scryptSync(p, salt, 64).toString('hex') }; };
export const isPass = (p, x) => typeof p === 'string' && !!x && same(scryptSync(p.slice(0, 200), x.salt, 64), Buffer.from(x.hash, 'hex'));
export function good(p) { if (typeof p !== 'string' || p.length < 8 || p.length > 200) throw new Stop(400, 'weak'); return p; }

// จำค่าไว้สั้น ๆ ไม่ต้องอ่านที่เก็บทุกครั้ง อ่านใหม่ทันทีเมื่อบัญชีเปลี่ยน ถ้าแคชของ Vercel ใช้ไม่ได้จะมีผลภายใน 1 นาที
let memo = null;
export async function account(fresh, age = 60e3) {
  const mark = await authAt(); // อ่านเครื่องหมายก่อนข้อมูล ถ้ามีคนเขียนแทรก รอบหน้าจะอ่านใหม่เอง
  if (fresh || !memo || memo.at < Date.now() - age || memo.mark !== mark) memo = { at: Date.now(), mark, a: await read('auth') };
  return memo.a;
}
const keep = async (a) => { memo = { at: Date.now(), mark: await markAuth(), a }; return a; };

const sign = (a, exp) => createHmac('sha256', a.secret).update('admin.' + exp).digest('base64url');
export const cookie = (a) => { const exp = Date.now() + DAYS * 864e5; return `ez=${exp}.${sign(a, exp)}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Strict`; };
export const noCookie = 'ez=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict';
// ทีมงาน: แต่ละคนมีชื่อผู้ใช้ รหัส และสิทธิ์ของตัวเอง เจ้าของทำได้ทุกอย่าง
export const CAN = ['dash', 'orders', 'buy', 'chat', 'products', 'customers', 'settings'];
const signStaff = (a, x) => createHmac('sha256', a.secret).update('staff.' + x).digest('base64url');
export const staffCookie = (a, s) => { const x = `${Date.now() + DAYS * 864e5}.${s.id}.${s.v}`; return `ez=${x}.${signStaff(a, x)}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Strict`; };
// แดชบอร์ดแยกเป็นสิทธิ์ของตัวเองตั้งแต่ 1 ม.ค. 2570 (d) คนที่ตั้งไว้ก่อนหน้านั้นเห็นตามสิทธิ์คำสั่งซื้อเหมือนเดิม
const canOf = (s) => (s.d || !s.can.includes('orders') ? s.can : ['dash', ...s.can]);
export const showStaff = (a) => ((a && a.staff) || []).map((s) => ({ id: s.id, name: s.name, user: s.user || '', gmail: s.gmail || '', can: canOf(s), at: s.at }));
export async function inside(req, age) {
  const t = /(?:^|;\s*)ez=((\d{13})\.(\w{12})\.(\d+))\.([\w-]{43})(?:;|$)/.exec(req.headers.get('cookie') || '');
  if (t) {
    if (+t[2] < Date.now()) return false;
    const a = await account(false, age), s = a && (a.staff || []).find((x) => x.id === t[3] && x.v === +t[4]); return s && same(t[5], signStaff(a, t[1])) ? { owner: false, id: s.id, name: s.name, can: canOf(s) } : false;
  }
  const m = /(?:^|;\s*)ez=(\d{13})\.([\w-]{43})(?:;|$)/.exec(req.headers.get('cookie') || ''); if (!m || +m[1] < Date.now()) return false;
  const a = await account(false, age); return !!a && same(m[2], sign(a, m[1])) ? { owner: true, name: '', can: CAN } : false;
}

const usable = (token, a) => typeof token === 'string' && SETUP.hash && same(sha(token), SETUP.hash) && Date.now() < Date.parse(SETUP.until) && !(a && (a.used || []).includes(SETUP.hash));
export async function canSetup(token) { return usable(token, await account(true)); }
export async function setup(token, pass) {
  good(pass); let a;
  await update('auth', (old) => { if (!usable(token, old)) throw new Stop(403, 'link'); return (a = { ...(old && old.staff ? { staff: old.staff } : {}), ...(old && old.user ? { user: old.user } : {}), ...(old && old.log ? { log: old.log } : {}), secret: key(), pass: hashPass(pass), used: [...((old && old.used) || []), SETUP.hash] }); });
  return keep(a);
}
// บันทึกภายในของร้านที่ล็อกไว้ในไฟล์ เปิดได้ด้วยลิงก์ตั้งรหัสเท่านั้น
export function notes(token) {
  if (!SETUP.notes) return null; const [iv, tag, body] = SETUP.notes.split('.').map((x) => Buffer.from(x, 'base64url'));
  const d = createDecipheriv('aes-256-gcm', createHash('sha256').update('notes.' + token).digest(), iv); d.setAuthTag(tag);
  return JSON.parse(Buffer.concat([d.update(body), d.final()]).toString('utf8'));
}
const NOBODY = hashPass(randomBytes(8).toString('hex')), nameOf = (x) => (typeof x === 'string' ? x.trim().normalize('NFC').toLowerCase().slice(0, 40) : '');
// ชื่อเข้าสู่ระบบของเจ้าของร้าน ตั้งเองได้ในหลังบ้าน ตั้งแล้วชื่อเริ่มต้นใช้ไม่ได้อีก แต่หน้าหลังบ้านเว้นชื่อว่างได้เสมอ
const FIRST = /^(admin|แอดมิน|เจ้าของร้าน)$/, isOwner = (a, n) => (a && a.user ? n === a.user : FIRST.test(n));
export const ownerName = (a) => (a && a.user) || 'เจ้าของร้าน';
const known = (a, n) => !!a && !!n && (isOwner(a, n) || (a.staff || []).some((s) => s.user === n));
// ชื่อนี้เป็นของเจ้าของหรือพนักงาน ลูกค้าใช้ไม่ได้
export async function taken(name) { const n = nameOf(name); return FIRST.test(n) || known(await account(), n); }
export async function works(name) { return known(await account(true), nameOf(name)); }
export async function rename(name, free) {
  const n = nameOf(name); if (!/^[\p{L}\p{M}\p{N}._-]{3,30}$/u.test(n) || /^[\d._-]+$/.test(n)) throw new Stop(400, 'user'); if (!(await free(n))) throw new Stop(409, 'user-used'); let a;
  await update('auth', (x) => { if ((x.staff || []).some((s) => s.user === n)) throw new Stop(409, 'user-used'); return (a = note({ ...x, user: n }, OWNER, 'team', 'เปลี่ยนชื่อเข้าสู่ระบบของเจ้าของร้าน', '', [['ชื่อ', ownerName(x), n]])); }); await keep(a); return n;
}
// เจ้าของไม่ต้องใส่ชื่อ ทีมงานใส่ชื่อผู้ใช้ คืนคุกกี้ของคนนั้น
export async function login(pass, name) {
  const a = await account(true), n = nameOf(name); if (!n || isOwner(a, n)) { if (!a || !isPass(pass, a.pass)) throw new Stop(403, 'pass'); return cookie(a); }
  const s = a && (a.staff || []).find((x) => x.user === n), ok = isPass(pass, (s && s.pass) || NOBODY); if (!s || !s.pass || !ok) throw new Stop(403, 'pass'); return staffCookie(a, s);
}
// Gmail ไม่สนจุดและส่วนหลังเครื่องหมายบวก a.b+x@gmail.com คือกล่องเดียวกับ ab@gmail.com รับเฉพาะ Gmail เพราะ Google เป็นผู้ยืนยันเจ้าของได้เอง
const gmailKey = (x) => { const m = /^([a-z0-9][a-z0-9._+-]{0,63})@(?:gmail|googlemail)\.com$/.exec(String(x || '').trim().toLowerCase()); return m ? m[1].split('+')[0].replace(/\./g, '') + '@gmail.com' : ''; };
// email มาจากใบยืนยันของ Google ที่ตรวจลายเซ็นแล้วเท่านั้น ห้ามเรียกด้วยอีเมลที่ลูกค้าพิมพ์
export async function staffByGoogle(email) { const k = gmailKey(email); if (!k) return null; const a = await account(true), s = a && (a.staff || []).find((x) => x.gmail && gmailKey(x.gmail) === k); return s ? { name: s.name, cookie: staffCookie(a, s) } : null; }
const PAGE = { dash: 'แดชบอร์ด', orders: 'คำสั่งซื้อ', buy: 'รอบสั่งซื้อ', chat: 'กล่องข้อความ', products: 'สินค้า', customers: 'ลูกค้า', settings: 'ตั้งค่าร้าน' };
const look = (s) => ({ ชื่อ: s.name, ชื่อผู้ใช้: s.user, Gmail: s.gmail, สิทธิ์: canOf(s).map((c) => PAGE[c]).join(', ') });
export async function saveStaff(b) {
  const gmail = String(b.gmail || '').trim().toLowerCase(), gk = gmailKey(gmail); if (gmail && !gk) throw new Stop(400, 'gmail');
  const name = String(b.name || '').trim().slice(0, 60), user = nameOf(b.user), can = CAN.filter((c) => Array.isArray(b.can) && b.can.includes(c)), pass = b.password ? hashPass(good(b.password)) : null; let a;
  if (!name) throw new Stop(400, 'name'); if ((user || !gmail) && (!/^[a-z0-9._-]{3,30}$/.test(user) || user === 'admin')) throw new Stop(400, 'user'); if (!can.length) throw new Stop(400, 'can');
  await update('auth', (x) => {
    const list = [...((x && x.staff) || [])], i = list.findIndex((s) => s.id === b.id); if (user && ((x && x.user === user) || list.some((s, n) => n !== i && s.user === user))) throw new Stop(409, 'user-used');
    if (gmail && list.some((s, n) => n !== i && s.gmail && gmailKey(s.gmail) === gk)) throw new Stop(409, 'gmail-used');
    const was = list[i], key = !user ? null : pass || (was && was.pass); if (user && !key) throw new Stop(400, 'weak'); // มีชื่อผู้ใช้ต้องมีรหัสผ่าน ใช้ Gmail อย่างเดียวไม่ต้องมี
    if (i < 0) { if (list.length >= 20) throw new Stop(409, 'many'); list.push({ id: randomBytes(6).toString('hex'), v: 1, name, user, gmail, pass: key, can, d: 1, at: new Date().toISOString() }); }
    else list[i] = { ...was, name, user, gmail, can, d: 1, pass: key, v: was.v + (pass || (was.pass && !key) || gmailKey(was.gmail) !== gk ? 1 : 0) }; // เปลี่ยนรหัสหรือ Gmail แล้ว เครื่องเดิมต้องเข้าใหม่
    const now = look(list.at(i < 0 ? -1 : i)), c = was ? diff(look(was), now) : Object.entries(now).filter(([, v]) => v); if (pass) c.push(['รหัสผ่าน', was ? 'ตั้งใหม่' : 'ตั้งแล้ว']); // ไม่จดตัวรหัส
    a = { ...x, staff: list }; return c.length ? note(a, OWNER, 'team', was ? 'แก้ข้อมูลทีมงาน' : 'เพิ่มทีมงาน', name, c) : a;
  }); return showStaff(await keep(a));
}
export async function removeStaff(id) { let a; await update('auth', (x) => { const s = (x.staff || []).find((y) => y.id === id); a = { ...x, staff: (x.staff || []).filter((y) => y !== s) }; return s ? note(a, OWNER, 'team', 'ลบทีมงาน', s.name, [], 1) : a; }); return showStaff(await keep(a)); }
export async function change(old, pass) { good(pass); let a; await update('auth', (x) => { if (!x || !isPass(old, x.pass)) throw new Stop(403, 'pass'); return (a = note({ ...x, secret: key(), pass: hashPass(pass) }, OWNER, 'team', 'เปลี่ยนรหัสผ่านของเจ้าของร้าน', '')); }); return keep(a); }
export async function everyoneOut() { let a; await update('auth', (x) => (a = note({ ...x, secret: key() }, OWNER, 'team', 'ให้ทุกเครื่องออกจากระบบ', ''))); return keep(a); }
