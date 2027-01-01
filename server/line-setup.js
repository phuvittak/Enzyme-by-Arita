// เชื่อมบัญชี LINE ของร้านจากหลังบ้าน: เจ้าของใส่ Channel ID กับ Channel secret ที่เหลือเว็บตั้งให้เอง (ที่อยู่รับข้อความ และเมนูล่างแชท)
import { dropFile, read, update } from './db.js';
import { about, dropMenu, hook, keepBox, LineError, makeMenu, setHook, testHook } from './line-api.js';
import { menuImage } from './line-pics.js';
import { open } from './logic.js';
import { purge, Stop, text } from './web.js';

const MENU_W = 2500, MENU_H = 843, Q = MENU_W / 4;
function menuOf(base) {
  const tap = (label, data, more) => ({ type: 'postback', label, data, displayText: label, ...more });
  return { size: { width: MENU_W, height: MENU_H }, selected: true, name: 'enzyme-by-arita', chatBarText: 'เลือกสินค้า',
    areas: [tap('เลือกสินค้า', 'home'), tap('ดูตะกร้า', 'cart'), { type: 'uri', label: 'ติดตามคำสั่งซื้อ', uri: base + '/#track' }, tap('คุยกับแอดมิน', 'talk', { inputOption: 'openKeyboard' })].map((action, i) => ({ bounds: { x: i * Q, y: 0, width: Q, height: MENU_H }, action })) };
}
// ส่วนที่หน้าเว็บเห็นได้ ไม่มีรหัส
async function show(b, check) {
  if (!b) return { on: false }; const out = { on: true, id: b.id, name: b.name, basic: b.basic, premium: b.premium || '', menu: !!b.menu, at: b.at }; if (!check) return out;
  try { const [me, h] = await Promise.all([about(b), hook(b).catch(() => ({}))]); return { ...out, ok: true, hook: h.active === true && h.endpoint === b.base + '/api/line', chat: me.chatMode === 'chat' }; }
  catch (e) { console.error('line check', e.message); return { ...out, ok: false }; }
}
export const state = async (check) => show(keepBox(await read('line')), check);

export async function connect(host, x) {
  const old = await read('line'), id = text(x.id, 20).replace(/\D/g, ''), secret = text(x.secret, 60).replace(/\s/g, '').toLowerCase() || (old && old.id === id ? old.secret : '');
  if (!/^\d{8,12}$/.test(id)) throw new Stop(400, 'line-id'); if (!/^[0-9a-f]{32}$/.test(secret)) throw new Stop(400, 'line-secret');
  const b = { id, secret, base: 'https://' + host, at: new Date().toISOString(), menu: '' }; let me;
  try { me = await about(b); } catch (e) { console.error('line connect', e.message); throw new Stop(502, e instanceof LineError && e.status >= 400 && e.status < 500 ? 'line-auth' : 'line-fail'); }
  Object.assign(b, { basic: me.basicId || '', premium: me.premiumId || '', name: String(me.displayName || '').slice(0, 60) });
  // บันทึกก่อนตั้ง webhook เพราะ LINE จะทดสอบส่งข้อความกลับมาทันที
  await update('line', () => b); keepBox(b);
  try { await setHook(b, b.base + '/api/line'); await testHook(b); } catch (e) { console.error('line hook', e.message); throw new Stop(502, 'line-hook'); }
  if (old && old.menu && old.id === id) await dropMenu(b, old.menu).catch((e) => console.error('line menu', e.message));
  try { b.menu = await makeMenu(b, menuOf(b.base), await menuImage()); await update('line', () => b); keepBox(b); } catch (e) { console.error('line menu', e.message); }
  // ยังไม่ได้ใส่ไอดี LINE ในเว็บ ใส่ให้เลย ปุ่มทัก LINE ทั้งเว็บจะใช้บัญชีเดียวกัน
  if (b.basic && !open(await read('shop')).S.brand().line) { await update('shop', (d) => { const s = open(d); s.S.saveBrand({ line: b.basic }); return s.dump(); }); await purge('shop', 'tick'); }
  return show(b, true);
}
export async function disconnect() { const b = await read('line'); if (b && b.menu) await dropMenu(b, b.menu).catch((e) => console.error('line menu', e.message)); await dropFile('line.json'); keepBox(null); return { on: false }; }
