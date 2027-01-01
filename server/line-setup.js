// เชื่อมบัญชี LINE ของร้านจากหลังบ้าน: เจ้าของใส่ Channel ID กับ Channel secret ที่เหลือเว็บตั้งให้เอง (ที่อยู่รับข้อความ และเมนูล่างแชท)
import { dropFile, read, update } from './db.js';
import { about, dropMenu, hook, keepBox, LineError, makeMenu, setHook, testHook } from './line-api.js';
import { menuImage } from './line-pics.js';
import { open } from './logic.js';
import { purge, Stop, text } from './web.js';

// ภาพเมนู webapp/img/line-menu.jpg แถบบนและชั้นสินค้าสี่หมวดเหมือนหน้าแรกของเว็บ ปุ่มล่างสามปุ่ม เปลี่ยนภาพหรือปุ่มแล้วเพิ่มเลข LOOK บัญชีที่เชื่อมไว้แล้วจะได้เมนูใหม่เอง
const LOOK = 2, MENU_W = 2500, TOP = 236, WALLS = 1020, MENU_H = 1686;
function menuOf() {
  const tap = (label, data, more) => ({ type: 'postback', label, data, displayText: label, ...more });
  const shut = { inputOption: 'closeRichMenu' }, row = (y, height, list) => list.map((action, i) => { const x = Math.round(MENU_W * i / list.length); return { bounds: { x, y, width: Math.round(MENU_W * (i + 1) / list.length) - x, height }, action }; }); // กดแล้วเมนูย่อลง เห็นสินค้าเต็มจอ
  return { size: { width: MENU_W, height: MENU_H }, selected: true, name: 'enzyme-by-arita', chatBarText: 'เมนูร้าน',
    areas: [...row(0, TOP, [tap('เลือกสินค้า', 'home', shut)]), ...row(TOP, WALLS - TOP, [['k5', 'เสริมอาหาร K5'], ['care', 'ดูแลผิวพรรณ'], ['drink', 'เครื่องดื่ม'], ['home', 'ดูแลบ้าน']].map(([id, t]) => tap(t, 'cat|' + id, shut))), ...row(WALLS, MENU_H - WALLS, [tap('ดูตะกร้า', 'cart', shut), tap('ติดตามคำสั่งซื้อ', 'track', shut), tap('คุยกับแอดมิน', 'talk', { inputOption: 'openKeyboard' })])] };
}
// ส่วนที่หน้าเว็บเห็นได้ ไม่มีรหัส
async function show(b, check) {
  if (!b) return { on: false }; const out = { on: true, id: b.id, name: b.name, basic: b.basic, premium: b.premium || '', menu: !!b.menu, at: b.at }; if (!check) return out;
  try { const [me, h] = await Promise.all([about(b), hook(b).catch(() => ({}))]); return { ...out, ok: true, hook: h.active === true && h.endpoint === b.base + '/api/line', chat: me.chatMode === 'chat' }; }
  catch (e) { console.error('line check', e.message); return { ...out, ok: false }; }
}
export const state = async (check) => { const b = keepBox(await read('line')); await freshMenu(b); return show(b, check); };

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
  try { b.menu = await makeMenu(b, menuOf(), await menuImage()); b.look = LOOK; await update('line', () => b); keepBox(b); } catch (e) { console.error('line menu', e.message); }
  // ยังไม่ได้ใส่ไอดี LINE ในเว็บ ใส่ให้เลย ปุ่มทัก LINE ทั้งเว็บจะใช้บัญชีเดียวกัน
  if (b.basic && !open(await read('shop')).S.brand().line) { await update('shop', (d) => { const s = open(d); s.S.saveBrand({ line: b.basic }); return s.dump(); }); await purge('shop', 'tick'); }
  return show(b, true);
}
// เว็บเปลี่ยนเมนูใหม่หลังจากเชื่อมไว้แล้ว เปลี่ยนให้ครั้งเดียวเมื่อมีคนทักหรือเจ้าของเปิดหน้าแชท LINE
export async function freshMenu(b) {
  if (!b || !b.menu || b.look === LOOK) return; const was = b.menu;
  const mine = await update('line', (d) => (!d || d.look === LOOK || d.menu !== was ? undefined : { ...d, look: LOOK })); keepBox(mine || (await read('line'))); if (!mine) return;
  try { const menu = await makeMenu(mine, menuOf(), await menuImage()); keepBox(await update('line', (d) => (d ? { ...d, menu } : undefined))); await dropMenu(mine, was); } catch (e) { console.error('line menu', e.message); }
}
export async function disconnect() { const b = await read('line'); if (b && b.menu) await dropMenu(b, b.menu).catch((e) => console.error('line menu', e.message)); await dropFile('line.json'); keepBox(null); return { on: false }; }
