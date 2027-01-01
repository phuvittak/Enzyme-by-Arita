// ตรวจสลิปก่อนรับ: ต้องมี QR ของสลิป ไม่เคยใช้กับคำสั่งซื้ออื่น และโอนหลังเวลาที่ระบบออก QR ให้คำสั่งซื้อนั้น
// QR บนสลิปมีแค่ธนาคารกับเลขอ้างอิง ไม่มียอด ผู้รับ หรือว่าสแกนจาก QR ไหน เวลาโอนจึงอ่านจากตัวหนังสือในรูป
// อ่านไม่ชัดไม่เดา รับไว้แล้วติดป้ายให้ร้านตรวจเอง ถ้าร้านใส่กุญแจบริการตรวจสลิปแล้ว ใช้คำตอบของธนาคารแทน (server/slip-bank.js)
import { readFileSync } from 'node:fs';
import { thai } from './logic.js';
import { ask } from './slip-bank.js';
import { codes, texts } from './slip-read.js';
import { Stop } from './web.js';

// ---------- QR บนสลิป ----------
const crc = (s) => { let c = 0xffff; for (const b of Buffer.from(s)) { c ^= b << 8; for (let i = 0; i < 8; i++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff; } return c; };
function tags(s) { const out = {}; for (let i = 0; i < s.length;) { const n = +s.slice(i + 2, i + 4); if (!/^\d{4}$/.test(s.slice(i, i + 4)) || i + 4 + n > s.length) return null; out[s.slice(i, i + 2)] = s.slice(i + 4, i + 4 + n); i += 4 + n; } return out; }
// คืน { qr, bank, ref, day? } หรือ null ถ้าไม่ใช่ QR ของสลิป เช่น เป็น QR รับเงินของร้าน
export function mini(text, now = new Date()) {
  const s = String(text).trim(), m = /^(.*91\d\d)([0-9a-f]{1,4})$/i.exec(s); if (s.length > 128 || !m || !/^00\d\d/.test(s)) return null;
  if (![m[1], m[1].slice(0, -2) + '04'].some((x) => crc(x) === parseInt(m[2], 16))) return null; // บางธนาคารตัดเลขศูนย์หน้าของเลขตรวจทิ้ง
  const n = +s.slice(2, 4), head = tags(s.slice(4, 4 + n)); if (!head) return null;
  if (head['00'] === '01' && head['01'] === '01' && head['03']) { const d = /^(\d\d)(\d\d)(\d{4})$/.exec(head['04'] || ''); return { qr: s, bank: 'TMN', ref: head['03'], ...(d ? real(`${d[3]}-${d[2]}-${d[1]}`, now) : {}) }; }
  if (!head['02'] || (head['00'] && head['00'] !== '000001')) return null; const ref = head['02'], d = /^(20\d\d)(\d\d)(\d\d)/.exec(ref);
  return { qr: s, bank: head['01'] || '014', ref, ...(d ? real(`${d[1]}-${d[2]}-${d[3]}`, now) : {}) }; // เลขอ้างอิงที่ขึ้นต้นด้วยวันที่จริงเท่านั้นจึงนับเป็นวันโอน
}
const ymd = (d) => thai(d).slice(0, 10);
function real(day, now) { const d = new Date(day + 'T00:00:00Z'); return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === day && day >= '2018-01-01' && day <= ymd(new Date(+now + 864e5)) ? { day } : {}; }
export const keyOf = (m) => m.bank + ' ' + m.ref;
const BANK = { '002': 'กรุงเทพ', '004': 'กสิกรไทย', '006': 'กรุงไทย', '011': 'ทีทีบี', '014': 'ไทยพาณิชย์', '022': 'ซีไอเอ็มบี', '024': 'ยูโอบี', '025': 'กรุงศรี', '030': 'ออมสิน', '033': 'ธอส.', '034': 'ธ.ก.ส.', '066': 'อิสลาม', '067': 'ทิสโก้', '069': 'เกียรตินาคินภัทร', '070': 'ไอซีบีซี', '071': 'ไทยเครดิต', '073': 'แลนด์ แอนด์ เฮ้าส์', TMN: 'ทรูมันนี่' };

// ---------- วันที่และเวลาในรูป ----------
const D = '[\\s.ุู]{0,5}', MONTHS = [['มกราคม', `ม${D}ค`, 'jan'], ['กุมภาพันธ์', `ก${D}พ`, 'feb'], ['มีนาคม', `มี${D}ค`, 'mar'], ['เมษายน', `เม${D}ย`, 'apr'], ['พฤษภาคม', `พ${D}ค`, 'may'], ['มิถุนายน', `มิ${D}ย`, 'jun'], ['กรกฎาคม', `ก${D}ค`, 'jul'], ['สิงหาคม', `ส${D}ค`, 'aug'], ['กันยายน', `ก${D}ย`, 'sep'], ['ตุลาคม', `ต${D}ค`, 'oct'], ['พฤศจิกายน', `พ${D}ย`, 'nov'], ['ธันวาคม', `ธ${D}ค`, 'dec']];
const YEAR = '(\\d{4}|\\d{2})(?!\\d)', TIME = '[^\\d]{0,14}?(\\d{1,2})\\s?[:.]\\s?(\\d{2})(?!\\d)(?:\\s?[:.]\\s?\\d{2}(?!\\d))?\\s*([ap]\\.?m)?';
const SHAPES = [
  ...MONTHS.map(([full, short, en], i) => [new RegExp(`(?<!\\d)(\\d{1,2})[^\\da-z\\u0e01-\\u0e2e]{0,3}(?:${full}|${short}|${en}[a-z]*)[\\s.,'-]{0,4}${YEAR}(?:${TIME})?`, 'gi'), (m) => [m[2], i + 1, m[1], m[3], m[4], m[5]]]),
  ...MONTHS.map(([, , en], i) => [new RegExp(`\\b${en}[a-z]*[\\s.]{0,3}(\\d{1,2})[\\s,]{1,3}${YEAR}(?:${TIME})?`, 'gi'), (m) => [m[2], i + 1, m[1], m[3], m[4], m[5]]]),
  [new RegExp(`(?<!\\d)(\\d{1,2})\\s?[/-]\\s?(\\d{1,2})\\s?[/-]\\s?${YEAR}(?:${TIME})?`, 'gi'), (m) => [m[3], +m[2], m[1], m[4], m[5], m[6]]],
  [new RegExp(`(?<!\\d)(20\\d\\d)-(\\d\\d)-(\\d\\d)(?!\\d)(?:${TIME})?`, 'gi'), (m) => [m[1], +m[2], m[3], m[4], m[5], m[6]]],
];
// วันที่ทุกตัวในข้อความหนึ่งรอบ [{ day, min }] min = นาทีนับจากเที่ยงคืน หรือ null ถ้าไม่มีเวลาต่อท้าย
export function dates(lines, now = new Date()) {
  const out = new Map(), tidy = (t) => t.replace(/[๐-๙]/g, (c) => c.charCodeAt(0) - 0xe50).replace(/[\u200b-\u200d\ufeff]/g, '').replace(/(^|[\s\d])ไ\s?(?=ม\.?\s?ค)/g, '$1').replace(/\s+(?=[\u0e31\u0e34-\u0e3a\u0e47-\u0e4e])/g, '').replace(/\s+/g, ' ');
  const from = ymd(new Date(+now - 400 * 864e5)), to = ymd(new Date(+now + 864e5)), all = lines.map(tidy), lone = all.map((l) => new RegExp(`(?:เวลา|time)${TIME}`, 'i').exec(l)).find(Boolean);
  const clock = (h, m, p) => { h = +h; m = +m; if (p) { if (h < 1 || h > 12) return null; h = (h % 12) + (/p/i.test(p) ? 12 : 0); } return h < 24 && m < 60 ? h * 60 + m : null; };
  for (const l of all) for (const [re, pick] of SHAPES) for (const m of l.matchAll(re)) {
    let [y, mo, d, h, mi, p] = pick(m); y = +y; if (y < 100) y += y >= 60 ? 2500 : 2000; if (y > 2400) y -= 543; const day = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`, ok = new Date(day + 'T00:00:00Z');
    if (Number.isNaN(+ok) || ok.toISOString().slice(0, 10) !== day || day < from || day > to) continue; const min = h ? clock(h, mi, p) : lone ? clock(lone[1], lone[2], lone[3]) : null; out.set(day + min, { day, min });
  }
  return [...out.values()];
}
// ชัด (sure) เมื่ออ่านสองรอบได้วันและเวลาเดียวกัน และไม่มีวันอื่นปนในรูป
export function agree(a, b) {
  const one = a.length === 1 ? a[0] : null, two = b.length === 1 ? b[0] : null; if (one && two && one.day === two.day && one.min === two.min) return { ...one, sure: true };
  if (one && two && one.day === two.day) return { day: one.day, min: null, sure: true }; const x = one && !b.length ? one : two && !a.length ? two : null; return x ? { ...x, sure: false } : null;
}
async function seen(img, now) {
  const [a, b] = (await texts(img)).map((t) => dates(t, now)); if (a.length || b.length) return agree(a, b);
  const [c, d] = (await texts(img, 'eng')).map((t) => dates(t, now)); return agree(c, d); // แอปที่ตั้งเป็นภาษาอังกฤษ
}

// ตรวจตัวอ่านบนเซิร์ฟเวอร์จริงด้วยสลิปจำลองใบเดียว ไม่แตะข้อมูลร้าน (GET /api/slip)
export async function selfTest() {
  const img = readFileSync(new URL('./slip-sample.jpg', import.meta.url)), t = Date.now(), out = { qr: false, time: false }, why = (e) => { console.error('slip self-test', e.message); return null; };
  const c = await codes(img).catch(why), a = Date.now(), d = await seen(img, new Date('2027-01-02T00:00:00Z')).catch(why); out.qr = !!c && (mini(c[0] || '') || {}).ref === 'SAMPLE0001'; out.time = !!d && d.day === '2027-01-01' && d.min === 992; return { ...out, ms: [a - t, Date.now() - a] };
}
// ---------- กฎ ----------
const minute = (iso) => thai(new Date(iso)).slice(0, 16);
export const bodyOf = (img) => { const m = /^data:image\/(?:webp|png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(img); if (!m) throw new Stop(400, 'image'); return Buffer.from(m[1], 'base64'); };
// used(key) = สลิปนี้เคยใช้กับคำสั่งซื้ออื่นไหม คืนสิ่งที่เก็บไว้กับคำสั่งซื้อ หรือโยน Stop พร้อมเหตุผลให้ลูกค้าเห็น
export async function inspect(img, o, used, pay) {
  const body = bodyOf(img), now = new Date(), flags = []; let list;
  try { const { width } = await (await import('sharp')).default(body).metadata(); if (!width) throw new Error(); } catch { throw new Stop(400, 'image'); }
  try { list = await codes(body); } catch (e) { console.error('slip read', e.message); return { flags: ['noread'] }; } // ตัวอ่านของเราพังเอง ไม่ใช่ความผิดลูกค้า
  const m = list.map((t) => mini(t, now)).find(Boolean); if (!m) throw new Stop(422, 'slip-noqr'); if (await used(keyOf(m))) throw new Stop(409, 'slip-used');
  const out = { qr: m.qr, key: keyOf(m), ref: m.ref, bank: BANK[m.bank] || m.bank, flags }, late = (at) => { throw new Stop(409, 'slip-old', { slipAt: at, orderAt: o.at }); }, start = minute(o.at);
  if (m.day && m.day < start.slice(0, 10)) late(m.day);
  const r = await ask(m.qr, o, pay); if (r) { out.svc = r.svc; if (r.stop) { if (r.stop === 'slip-old') late(minute(r.svc.at)); throw new Stop(409, r.stop); } flags.push(...r.flags); if (r.svc.at) return { ...out, paid: !r.flags.length }; }
  let t = null; try { t = await seen(body, now); } catch (e) { console.error('slip text', e.message); }
  if (t) {
    const at = t.min == null ? t.day : `${t.day}T${String(Math.floor(t.min / 60)).padStart(2, '0')}:${String(t.min % 60).padStart(2, '0')}`; out.seen = at;
    if (m.day && m.day !== t.day) flags.push('day'); // วันในรูปไม่ตรงกับวันในเลขอ้างอิง รูปอาจถูกแก้
    else if (at < start.slice(0, at.length)) { if (t.sure) late(at); flags.push('early'); }
    else if (at > minute(now.getTime() + 5 * 60e3).slice(0, at.length)) flags.push('ahead');
    else if (!t.sure || t.min == null) flags.push('time');
  } else flags.push('time');
  return out;
}
