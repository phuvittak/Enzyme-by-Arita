// สมาชิกของร้าน: สมัคร เข้าสู่ระบบ เชื่อม Google แก้ข้อมูล และดูคำสั่งซื้อของตัวเองจากทุกเครื่อง
import { read, ready } from '../server/db.js';
import { forCustomer, months, open } from '../server/logic.js';
import { person } from '../server/google.js';
import * as M from '../server/members.js';
import { login, staffByGoogle, taken, works } from '../server/auth.js';
import { send, state } from '../server/mail.js';
import { beat } from '../server/online.js';
import { forget, ipOf, json, limit, post, Stop, text } from '../server/web.js';

const enter = (m, keep) => json({ me: M.show(m) }, 200, { 'Set-Cookie': M.cookie(m, keep !== false) });
const google = async (b) => person(b.credential, open(await read('shop')).S.brand().google);

const home = (req) => (process.env.VERCEL_ENV === 'production' ? 'https://enzymebyarita.vercel.app' : req.headers.get('origin'));
const mine = async (b) => { if (b.user && await taken(b.user)) throw new Stop(409, 'user-used'); };
// ไม่ใช่ลูกค้า: ถ้าเป็นชื่อของเจ้าของหรือพนักงาน เข้าระบบหลังร้านให้เลย จำกัดจำนวนครั้งเท่ากับหน้าหลังร้าน
async function office(b, ip, e) {
  if (e.message !== 'pass' || !(await works(b.name))) throw e;
  limit('login', 60, 15); limit('login ' + ip, 8, 15); const c = await login(b.password, b.name); forget('login ' + ip); return json({ office: true }, 200, { 'Set-Cookie': c });
}

export default post(async (b, req) => {
  if (!ready) throw new Stop(503, 'off');
  const ip = ipOf(req);
  switch (b.op) {
    case 'register': limit('reg ' + ip, 8, 60); if (b.web) throw new Stop(400, 'name'); await mine(b); return enter(await M.add(b));
    case 'login': { const who = 'mem ' + text(b.name, 120).toLowerCase(); limit('mem', 300, 15); limit('mem ip ' + ip, 20, 15); limit(who, 10, 15); let m; try { m = await M.enter(b.name, b.password); } catch (e) { const r = await office(b, ip, e); forget(who); return r; } forget(who); return enter(m, b.keep); }
    case 'canmail': limit('canmail ' + ip, 30, 10); return json({ on: !!(await state()).user });
    case 'forgot': { // ตอบเหมือนกันทุกครั้ง คนอื่นจะได้ไม่รู้ว่าใครเป็นสมาชิก
      if (!text(b.name, 120)) throw new Stop(400, 'name'); limit('forgot ' + ip, 5, 15); limit('forgot', 60, 60); if (!(await state()).user) throw new Stop(409, 'mail-off');
      const r = await M.forgot(b.name); if (!r) return json({ ok: true });
      try { limit('forgot ' + r.id, 3, 60); } catch { return json({ ok: true }); }
      const shop = open(await read('shop')).S.brand().name;
      await send(shop, r.email, 'ตั้งรหัสผ่านใหม่ ' + shop, ['มีการขอตั้งรหัสผ่านใหม่สำหรับบัญชีที่ใช้อีเมลนี้ กดลิงก์ด้านล่างภายใน 30 นาที', 'ถ้าคุณไม่ได้ขอ ไม่ต้องทำอะไร รหัสผ่านเดิมยังใช้ได้'], home(req) + '/#reset-' + r.token, 'ตั้งรหัสผ่านใหม่');
      return json({ ok: true });
    }
    case 'reset': limit('reset ' + ip, 10, 15); return enter(await M.useReset(b.token, b.password));
    case 'mail-use': limit('mailuse ' + ip, 10, 15); return json({ email: await M.useMail(b.token) });
    case 'here': { limit('here ' + ip, 400, 15); limit('here', 3000, 15); const id = await M.hereId(req); return json({ ok: !!id, was: id ? await beat(id).catch(() => false) : false }); }
    case 'logout': return json({ ok: true }, 200, { 'Set-Cookie': M.noCookie });
    case 'google': {
      limit('goog ' + ip, 20, 15); const g = await google(b), m = await M.byGoogle(g.sub);
      // Gmail ตรงกับทีมงาน: เข้าหลังร้าน และถ้ามีบัญชีลูกค้าอยู่ก็เข้าให้ด้วย
      const s = b.phone ? null : await staffByGoogle(g.email); if (s) { const r = json({ office: true, name: s.name, me: m ? M.show(m) : undefined }, 200, { 'Set-Cookie': s.cookie }); if (m) r.headers.append('Set-Cookie', M.cookie(m)); return r; }
      if (m) return enter(m);
      if (!b.phone) return json({ need: { first: g.first, last: g.last, email: g.email } }); // สมัครครั้งแรก ถามเบอร์ก่อน
      return enter(await M.add({ title: b.title, first: b.first, last: b.last, phone: b.phone, email: g.email }, g));
    }
  }
  const m = await M.who(req); limit('me ' + m.id, 60, 10);
  switch (b.op) {
    case 'me': return json({ me: M.show(m) });
    case 'save': if (b.user !== m.user) await mine(b); return json({ me: M.show(await M.save(m.id, b)) });
    case 'mail-google': return json({ me: M.show(await M.linkMail(m.id, await google(b))) });
    case 'mail-send': {
      if (!(await state()).user) throw new Stop(409, 'mail-off'); limit('mailsend ' + m.id, 4, 60); limit('mailsend ip ' + ip, 8, 60); const r = await M.askMail(m, b.email), shop = open(await read('shop')).S.brand().name;
      await send(shop, r.email, 'ยืนยันอีเมลใหม่ ' + shop, ['มีการขอเปลี่ยนอีเมลของบัญชีสมาชิกมาเป็นอีเมลนี้ กดลิงก์ด้านล่างภายใน 30 นาทีเพื่อยืนยัน', 'ถ้าคุณไม่ได้ขอ ไม่ต้องทำอะไร อีเมลเดิมยังใช้อยู่'], home(req) + '/#mail-' + r.token, 'ยืนยันอีเมลนี้'); return json({ ok: true });
    }
    case 'photo': limit('photo ' + ip, 10, 60); limit('photo', 60, 60); return json({ me: M.show(await M.photo(m, b.img)) });
    case 'address': return json({ me: M.show(await M.saveAddress(m.id, b.address)) });
    case 'addr-put': return json({ me: M.show(await M.putAddress(m.id, b.address, text(b.id, 20), b.top === true)) });
    case 'addr-top': return json({ me: M.show(await M.topAddress(m.id, text(b.id, 20))) });
    case 'addr-drop': return json({ me: M.show(await M.dropAddress(m.id, text(b.id, 20))) });
    case 'password': limit('mempass ' + m.id, 8, 15); return enter(await M.password(m.id, b.old, b.password), b.keep);
    case 'link': return json({ me: M.show(await M.link(m.id, await google(b))) });
    // เคยซื้อ = มีคำสั่งซื้อที่ถึงร้านแล้วและไม่ได้ยกเลิก อย่างน้อยหนึ่งใบ
    case 'remove': { const docs = await Promise.all(months(24).map(read)), kept = docs.some((d) => d && d.list.some((o) => !o.hold && o.status !== 'cancel' && (o.m === m.id || M.phoneOf(o.customer.phone) === m.phone))); await M.remove(m.id, kept); return json({ ok: true }, 200, { 'Set-Cookie': M.noCookie }); }
    case 'orders': { const docs = await Promise.all(months(6).map(read)); return json({ orders: docs.flatMap((d) => (d ? d.list : [])).filter((o) => o.m === m.id).slice(0, 40).map(forCustomer) }); }
  }
  throw new Stop(400, 'op');
}, 3e5);
