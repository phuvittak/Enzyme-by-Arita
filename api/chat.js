// ข้อความจากลูกค้าถึงร้าน กุญแจของบทสนทนาสุ่มและเก็บในเครื่องลูกค้า ใครไม่มีกุญแจอ่านไม่ได้
import { read, ready, update } from '../server/db.js';
import { keepImage } from '../server/images.js';
import { thai } from '../server/logic.js';
import { nod, webReply } from '../server/line-answers.js';
import { whoId } from '../server/members.js';
import { shop } from '../server/shop.js';
import { ipOf, json, limit, post, purge, Stop, text } from '../server/web.js';

const DAY_MAX = 80, MONTH_MAX = 600, THREADS = 200, LONG = 100; // กันข้อความรัว ๆ จนที่เก็บข้อมูลแบบฟรีเต็มโควตา
// คำตอบอัตโนมัติ (w: 'b') และเครื่องหมายว่ายังไม่ได้ตอบ (n) เก็บไว้ให้หลังบ้านดู ฝั่งลูกค้าแสดงคำตอบอัตโนมัติเอง
const show = (t) => json({ m: t ? t.m.filter((m) => m.w !== 'b').map(({ n, ...m }) => m) : [] });

export default post(async (b, req) => {
  if (!ready) throw new Stop(503, 'off');
  const key = text(b.key, 40), ip = ipOf(req); if (!/^[\w-]{22,40}$/.test(key)) throw new Stop(400, 'form');
  const mine = (d) => ((d && d.t) || []).find((t) => t.k === key);
  if (b.op === 'get') { limit('chat get ' + ip, 60, 10); limit('chat get', 400, 60); return show(mine(await read('chat'))); }
  const msg = typeof b.text === 'string' ? b.text.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').trim().slice(0, 400) : ''; if ((!msg && !b.img) || b.web) throw new Stop(400, 'form');
  limit('chat ' + ip, 20, 60); if (b.img) { limit('chat img ' + ip, 8, 60); limit('chat img', 60, 60); } const img = b.img ? await keepImage(b.img, 5e5) : '';
  const now = new Date(), day = thai(now).slice(0, 10), month = day.slice(0, 7), who = await whoId(req).catch(() => null); const auto = msg && !img ? await shop().then((x) => webReply(x, msg)).catch((e) => { console.error('chat auto', e.message); return { text: '', ok: false }; }) : { text: '', ok: false }; let t; // สมาชิกที่เข้าสู่ระบบอยู่ หลังบ้านจะขึ้นรูปของสมาชิกคนนั้น
  await update('chat', (d) => {
    d = d || { t: [] }; const n = d.n && d.n.month === month ? d.n : { month, all: 0, day, today: 0 }; if (n.day !== day) { n.day = day; n.today = 0; }
    if (n.all >= MONTH_MAX || n.today >= DAY_MAX) throw new Stop(503, 'full'); n.all++; n.today++;
    t = mine(d) || { k: key, m: [] }; const name = text(b.name, 60), phone = text(b.phone, 16); if (name) t.name = name; if (phone) t.phone = phone; if (who) t.mid = who.id;
    // รอร้านตอบเมื่อระบบตอบไม่ตรงเรื่อง หรือลูกค้ากำลังคุยกับร้านอยู่ (ร้านตอบไว้ใน 3 วันและยังไม่ปิดแชท)
    const live = !t.done && t.m.some((m) => m.w === 's' && new Date(m.at) > now - 3 * 864e5), need = live || !(auto.ok || (!img && nod(msg)));
    t.m = [...t.m, { w: 'c', t: msg, ...(img ? { img } : {}), at: now.toISOString(), ...(need ? { n: 1 } : {}) }, ...(auto.text ? [{ w: 'b', t: auto.text.slice(0, 1000), at: now.toISOString() }] : [])].slice(-LONG); t.at = now.toISOString(); if (need) { t.wait = (t.wait || 0) + 1; delete t.done; }
    return { ...d, n, t: [t, ...d.t.filter((x) => x !== t)].slice(0, THREADS) };
  });
  await purge('tick'); return show(t);
}, 7.5e5);
