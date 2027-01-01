// ถามธนาคารว่าสลิปจริงไหม ผ่าน EasySlip (document.easyslip.com/en/v2) ใช้เมื่อเจ้าของร้านใส่กุญแจในหลังบ้านแล้วเท่านั้น
// ส่งไปแค่ข้อความใน QR บนสลิป ไม่ส่งรูปหรือข้อมูลลูกค้า กุญแจเก็บในที่เก็บข้อมูลส่วนตัว ไม่เคยส่งกลับไปหน้าเว็บ
import { dropFile, read, update } from './db.js';
import { thai } from './logic.js';
import { Stop, text } from './web.js';

const API = 'https://api.easyslip.com/v2', DOC = 'slipkey';
async function call(key, path, body) {
  const r = await fetch(API + path, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + key, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(8000) });
  const j = await r.json().catch(() => ({})); return r.ok && j.success ? { data: j.data || {} } : { error: (j.error && String(j.error.code)) || 'HTTP_' + r.status };
}
const left = (d) => { const a = (d && d.application) || {}, q = a.quota || {}; return { left: typeof q.remaining === 'number' ? q.remaining : null, until: (a.autoRenew && a.autoRenew.expiresAt) || '' }; };
export async function state() { const b = await read(DOC); if (!b) return { on: false }; const r = await call(b.key, '/info').catch(() => ({ error: 'NET' })); return { on: true, ok: !r.error, ...(r.error ? { why: r.error } : left(r.data)) }; }
// ลองถามบริการก่อน ใช้ได้จริงจึงบันทึก
export async function save(k) {
  const key = text(k, 200); if (!/^[\w.~+/=-]{16,200}$/.test(key)) throw new Stop(400, 'slip-key'); let r;
  try { r = await call(key, '/info'); } catch { throw new Stop(502, 'slip-net'); } if (r.error) throw new Stop(/API_KEY$/.test(r.error) ? 400 : 502, /API_KEY$/.test(r.error) ? 'slip-key' : 'slip-net');
  await update(DOC, () => ({ key, at: new Date().toISOString() })); return { on: true, ok: true, ...left(r.data) };
}
export const drop = async () => { await dropFile(DOC + '.json'); return { on: false }; };

// บัญชีผู้รับที่บริการส่งมาปิดเลขบางตัว เทียบเฉพาะตัวที่เห็น คืน true ตรง, false ไม่ตรง, null เทียบไม่ได้
export function same(masked, ours) {
  const a = String(masked || '').replace(/[-\s]/g, '').toLowerCase(), b = String(ours || '').replace(/\D/g, ''); if (!b || a.replace(/\D/g, '').length < 3) return null;
  if (a.length === b.length) return [...a].every((c, i) => !/\d/.test(c) || c === b[i]); const run = a.match(/\d+/g).sort((x, y) => y.length - x.length)[0]; return run.length < 3 ? null : b.includes(run.replace(/^(0066|66)/, ''));
}
function toUs(x, pay) {
  if (x.matchedAccount) return true; const a = ((x.rawSlip.receiver || {}).account) || {}, p = a.proxy, bank = (a.bank || {}).account, pp = pay.promptpay.on ? String(pay.promptpay.id).replace(/\D/g, '') : '', no = pay.bank.on ? pay.bank.no : '';
  const kind = pp.length === 10 ? 'MSISDN' : pp.length === 13 ? 'NATID' : '', byProxy = p && kind && p.type === kind ? same(p.account, pp) : null, byBank = no ? same(bank, no) : null;
  return byProxy || byBank ? true : byProxy === false && byBank !== null ? false : byProxy === false && !no ? false : null;
}
// คืน null ถ้ายังไม่มีกุญแจ ไม่งั้น { svc, flags, stop? } flags ว่าง = จริง ครบ เข้าบัญชีร้าน หลังเวลาสั่ง
export async function ask(qr, o, pay) {
  const b = await read(DOC); if (!b || !pay) return null; let r;
  try { r = await call(b.key, '/verify/bank', { payload: qr, matchAccount: true }); } catch (e) { console.error('slip bank', e.name); return { svc: { why: 'NET' }, flags: ['down'] }; }
  if (r.error) { if (r.error === 'SLIP_NOT_FOUND') return { svc: { why: r.error }, flags: [], stop: 'slip-fake' }; if (r.error !== 'SLIP_PENDING') console.error('slip bank', r.error); return { svc: { why: r.error }, flags: [r.error === 'SLIP_PENDING' ? 'wait' : 'down'] }; }
  const s = r.data.rawSlip || {}, at = new Date(s.date), amount = Number((s.amount || {}).amount); if (Number.isNaN(+at) || !(amount > 0)) { console.error('slip bank', 'shape'); return { svc: { why: 'SHAPE' }, flags: ['down'] }; }
  const name = (x) => { const n = ((x || {}).account || {}).name || {}; return String(n.th || n.en || '').slice(0, 80); }, svc = { at: at.toISOString(), amount, from: name(s.sender), to: name(s.receiver) }, flags = [], us = toUs({ ...r.data, rawSlip: s }, pay);
  if (thai(at).slice(0, 16) < thai(new Date(o.at)).slice(0, 16)) return { svc, flags, stop: 'slip-old' }; if (us === false) return { svc, flags, stop: 'slip-to' };
  if (us === null) flags.push('who'); if (amount < o.total) flags.push('less'); return { svc, flags };
}
