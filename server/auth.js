// รหัสผ่านหลังบ้าน: ตั้งครั้งแรกด้วยลิงก์ใช้ครั้งเดียว ในโค้ดมีเพียงค่าแฮชของลิงก์ ไม่มีรหัสผ่านหรือลิงก์จริง
import { createDecipheriv, createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { read, update } from './db.js';
import { Stop } from './web.js';

const DAYS = 30, sha = (s) => createHash('sha256').update(s).digest('hex');
export const same = (a, b) => { a = Buffer.from(a); b = Buffer.from(b); return a.length === b.length && timingSafeEqual(a, b); };
const key = () => randomBytes(32).toString('base64url');
const SETUP = JSON.parse(readFileSync(process.env.SHOP_SETUP || new URL('./setup.json', import.meta.url), 'utf8'));

export const hashPass = (p) => { const salt = randomBytes(16).toString('hex'); return { salt, hash: scryptSync(p, salt, 64).toString('hex') }; };
export const isPass = (p, x) => typeof p === 'string' && !!x && same(scryptSync(p.slice(0, 200), x.salt, 64), Buffer.from(x.hash, 'hex'));
export function good(p) { if (typeof p !== 'string' || p.length < 8 || p.length > 200) throw new Stop(400, 'weak'); return p; }

// จำค่าไว้สั้น ๆ ไม่ต้องอ่านที่เก็บทุกครั้ง ออกจากระบบทุกเครื่องจึงมีผลภายใน 1 นาที
let memo = null;
export async function account(fresh) { if (fresh || !memo || memo.at < Date.now() - 60e3) memo = { at: Date.now(), a: await read('auth') }; return memo.a; }
const keep = (a) => { memo = { at: Date.now(), a }; return a; };

const sign = (a, exp) => createHmac('sha256', a.secret).update('admin.' + exp).digest('base64url');
export const cookie = (a) => { const exp = Date.now() + DAYS * 864e5; return `ez=${exp}.${sign(a, exp)}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Strict`; };
export const noCookie = 'ez=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict';
export async function inside(req) {
  const m = /(?:^|;\s*)ez=(\d{13})\.([\w-]{43})(?:;|$)/.exec(req.headers.get('cookie') || ''); if (!m || +m[1] < Date.now()) return false;
  const a = await account(); return !!a && same(m[2], sign(a, m[1]));
}

const usable = (token, a) => typeof token === 'string' && SETUP.hash && same(sha(token), SETUP.hash) && Date.now() < Date.parse(SETUP.until) && !(a && (a.used || []).includes(SETUP.hash));
export async function canSetup(token) { return usable(token, await account(true)); }
export async function setup(token, pass) {
  good(pass); let a;
  await update('auth', (old) => { if (!usable(token, old)) throw new Stop(403, 'link'); return (a = { secret: key(), pass: hashPass(pass), used: [...((old && old.used) || []), SETUP.hash] }); });
  return keep(a);
}
// บันทึกภายในของร้านที่ล็อกไว้ในไฟล์ เปิดได้ด้วยลิงก์ตั้งรหัสเท่านั้น
export function notes(token) {
  if (!SETUP.notes) return null; const [iv, tag, body] = SETUP.notes.split('.').map((x) => Buffer.from(x, 'base64url'));
  const d = createDecipheriv('aes-256-gcm', createHash('sha256').update('notes.' + token).digest(), iv); d.setAuthTag(tag);
  return JSON.parse(Buffer.concat([d.update(body), d.final()]).toString('utf8'));
}
export async function login(pass) { const a = await account(true); if (!a || !isPass(pass, a.pass)) throw new Stop(403, 'pass'); return a; }
export async function change(old, pass) { good(pass); let a; await update('auth', (x) => { if (!x || !isPass(old, x.pass)) throw new Stop(403, 'pass'); return (a = { ...x, secret: key(), pass: hashPass(pass) }); }); return keep(a); }
export async function everyoneOut() { let a; await update('auth', (x) => (a = { ...x, secret: key() })); return keep(a); }
