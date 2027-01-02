// คุยกับเซิร์ฟเวอร์ของ LINE: ขอกุญแจชั่วคราว ตอบข้อความ รับรูป ตั้ง webhook และเมนูล่างแชท
// Channel ID กับ Channel secret เจ้าของใส่ในหลังบ้าน เก็บในที่เก็บข้อมูลส่วนตัว ไม่เคยส่งกลับไปที่หน้าเว็บ
import { createHmac } from 'node:crypto';
import { read } from './db.js';

const API = 'https://api.line.me', DATA = 'https://api-data.line.me', WAIT = 8000;
export class LineError extends Error { constructor(status, text) { super(`LINE ${status} ${text}`); this.status = status; } }

// จำกุญแจไว้สั้น ๆ ไม่ต้องอ่านที่เก็บข้อมูลทุกข้อความ
let memo = null;
export async function box(age = 600e3) { if (!memo || memo.at < Date.now() - age) memo = { at: Date.now(), b: await read('line') }; return memo.b; }
export const keepBox = (b) => { memo = { at: Date.now(), b }; return b; };
export const signOf = (secret, body) => createHmac('sha256', secret).update(body).digest();

let pass = null; // กุญแจของ LINE แบบอายุ 15 นาที ขอใหม่ได้ไม่จำกัด
async function token(b) {
  if (pass && pass.id === b.id && pass.secret === b.secret && pass.until > Date.now()) return pass.t;
  const r = await fetch(API + '/oauth2/v3/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'client_credentials', client_id: b.id, client_secret: b.secret }).toString(), signal: AbortSignal.timeout(WAIT) });
  if (!r.ok) throw new LineError(r.status, 'token'); const x = await r.json();
  pass = { id: b.id, secret: b.secret, t: x.access_token, until: Date.now() + (x.expires_in - 120) * 1000 }; return pass.t;
}
async function send(b, method, url, body, type, head) {
  const r = await fetch(url, { method, headers: { Authorization: 'Bearer ' + (await token(b)), ...head, ...(body ? { 'Content-Type': type || 'application/json' } : {}) }, ...(body ? { body: type ? body : JSON.stringify(body) } : {}), signal: AbortSignal.timeout(WAIT) });
  if (!r.ok) throw new LineError(r.status, method + ' ' + new URL(url).pathname.replace(/U[0-9a-f]{32}/, 'U') + ' ' + (await r.text().catch(() => '')).slice(0, 400)); return r;
}
const json = async (r) => r.json().catch(() => ({}));

export const reply = (b, replyToken, messages) => send(b, 'POST', API + '/v2/bot/message/reply', { replyToken, messages });
// ส่งหาลูกค้าได้ทุกเวลา นับเป็นข้อความในโควตารายเดือนของบัญชี key กันส่งซ้ำเมื่อกดส่งอีกครั้ง
export const push = (b, to, messages, key) => send(b, 'POST', API + '/v2/bot/message/push', { to, messages }, '', { 'X-Line-Retry-Key': key });
export async function quota(b) { const [q, u] = await Promise.all(['quota', 'quota/consumption'].map(async (p) => json(await send(b, 'GET', API + '/v2/bot/message/' + p)))); return { max: q.type === 'limited' ? q.value : null, used: u.totalUsage || 0 }; }
// ชื่อและรูปโปรไฟล์ รับเฉพาะรูปที่อยู่กับ LINE เอง (ตรงกับ img-src ใน vercel.json)
export async function profile(b, user) { const p = await json(await send(b, 'GET', API + '/v2/bot/profile/' + user)), pic = String(p.pictureUrl || ''); return { name: String(p.displayName || '').slice(0, 60), pic: /^https:\/\/[\w-]+(\.[\w-]+)*\.(?:line-scdn\.net|line-apps\.com)\/[^\s"'<>]{1,400}$/.test(pic) ? pic : '' }; }
export const nameOf = async (b, user) => (await profile(b, user)).name;
export async function photo(b, id, max = 12e6) {
  const r = await send(b, 'GET', DATA + `/v2/bot/message/${encodeURIComponent(id)}/content`), buf = Buffer.from(await r.arrayBuffer());
  if (!buf.length || buf.length > max) throw new LineError(413, 'photo'); return buf;
}
export const about = async (b) => json(await send(b, 'GET', API + '/v2/bot/info'));
export const hook = async (b) => json(await send(b, 'GET', API + '/v2/bot/channel/webhook/endpoint'));
export const setHook = (b, endpoint) => send(b, 'PUT', API + '/v2/bot/channel/webhook/endpoint', { endpoint });
export const testHook = async (b) => json(await send(b, 'POST', API + '/v2/bot/channel/webhook/test', {}));
export async function makeMenu(b, menu, image) {
  const { richMenuId: id } = await json(await send(b, 'POST', API + '/v2/bot/richmenu', menu));
  await send(b, 'POST', DATA + `/v2/bot/richmenu/${id}/content`, image, 'image/jpeg'); await send(b, 'POST', API + '/v2/bot/user/all/richmenu/' + id); return id;
}
export const dropMenu = (b, id) => send(b, 'DELETE', API + '/v2/bot/richmenu/' + encodeURIComponent(id));
