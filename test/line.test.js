// ทดสอบร้านใน LINE ตั้งแต่ทักครั้งแรกจนส่งสลิป ใช้เซิร์ฟเวอร์ LINE จำลอง ไม่ส่งออกไปจริง
import test from 'node:test';
import assert from 'node:assert/strict';
import { getCache } from '@vercel/functions';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { appendFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';

const dir = mkdtempSync(join(tmpdir(), 'line-')), token = randomBytes(24).toString('base64url'), PASS = randomBytes(9).toString('hex');
process.env.SHOP_DB = dir; process.env.SHOP_SETUP = join(dir, 'setup.json');
writeFileSync(process.env.SHOP_SETUP, JSON.stringify({ hash: createHash('sha256').update(token).digest('hex'), until: '2099-01-01' }));
const api = Object.fromEntries(await Promise.all(['order', 'track', 'admin', 'line', 'slip', 'chat', 'tick'].map(async (n) => [n, (await import(`../api/${n}.js`)).default])));
const { slipPic } = await import('./slip-kit.js'), slipBuf = async (x) => sharp(Buffer.from((await slipPic(x)).split(',')[1], 'base64')).resize(1800, 2600).jpeg().toBuffer(), db = await import('../server/db.js'), T = await import('../server/thai.js');

const ID = '2001234567', SECRET = randomBytes(16).toString('hex'), sent = [], calls = [], pushed = [], dead = new Set();
let menus = 0, pushFail = null, slipImage, auth = true;
globalThis.fetch = async (url, o = {}) => {
  const u = new URL(url), p = u.pathname, ok = (x) => new Response(JSON.stringify(x), { status: 200 }); calls.push(`${o.method} ${u.host}${p}`);
  if (p === '/oauth2/v3/token') { const f = new URLSearchParams(o.body); return auth && f.get('client_id') === ID && f.get('client_secret') === SECRET ? ok({ access_token: 'T', expires_in: 899 }) : new Response('{}', { status: 400 }); }
  assert.equal(o.headers.Authorization, 'Bearer T');
  if (p === '/v2/bot/message/reply') { const b = JSON.parse(o.body); if (dead.has(b.replyToken)) return new Response('{"message":"Invalid reply token"}', { status: 400 }); dead.add(b.replyToken); check(b.messages); sent.push(...b.messages); if (process.env.LINE_LOG) appendFileSync(process.env.LINE_LOG, JSON.stringify(b.messages) + '\n'); return ok({}); }
  if (p === '/v2/bot/info') return ok({ basicId: '@174test', displayName: 'ร้านทดสอบ', chatMode: 'chat' });
  if (p === '/v2/bot/channel/webhook/endpoint') return ok(o.method === 'GET' ? { endpoint: 'https://shop.test/api/line', active: true } : {});
  if (p.startsWith('/v2/bot/profile/')) return ok({ displayName: 'อุ๋ย ไลน์', pictureUrl: p.endsWith('e') ? 'https://evil.test/a.jpg' : 'https://profile.line-scdn.net/0abc' });
  if (/^\/v2\/bot\/message\/\d+\/content$/.test(p)) return new Response(slipImage, { status: 200 });
  if (p === '/v2/bot/richmenu' && o.method === 'POST') { const m = JSON.parse(o.body); assert.equal(m.areas.length, 8); assert.equal(m.areas.reduce((n, a) => n + a.bounds.width * a.bounds.height, 0), m.size.width * m.size.height, 'ปุ่มเต็มภาพไม่ทับกัน'); assert.ok(m.chatBarText.length <= 14); return ok({ richMenuId: 'richmenu-' + ++menus }); }
  if (p === '/v2/bot/message/push') { const b = JSON.parse(o.body); if (pushFail) return new Response(pushFail[1], { status: pushFail[0] }); check(b.messages); pushed.push({ ...b, key: o.headers['X-Line-Retry-Key'] }); return ok({}); }
  if (p === '/v2/bot/message/quota') return ok({ type: 'limited', value: 300 }); if (p === '/v2/bot/message/quota/consumption') return ok({ totalUsage: 12 });
  return ok({});
};
// ข้อจำกัดของ LINE ที่ทำให้ทั้งข้อความถูกปฏิเสธ
function check(list) {
  assert.ok(list.length && list.length <= 5);
  const act = (a) => { if (a.label != null) assert.ok(a.label.length >= 1 && a.label.length <= 20, a.label); if (a.type === 'postback') { assert.ok(a.data.length && a.data.length <= 300); if (a.displayText != null) assert.ok(a.displayText.length && a.displayText.length <= 300); } if (a.type === 'uri') assert.match(a.uri, /^https:\/\//); };
  const walk = (n) => { if (Array.isArray(n)) return n.forEach(walk); if (!n || typeof n !== 'object') return; if (n.type === 'text' && !n.contents) assert.ok(typeof n.text === 'string' && n.text.trim().length, JSON.stringify(n)); if (n.type === 'image' && n.url) assert.match(n.url, /^https:\/\/\S+\.(jpg|png)$/); if (n.action) act(n.action); Object.values(n).forEach(walk); };
  for (const m of list) {
    if (m.quickReply) { assert.ok(m.quickReply.items.length >= 1 && m.quickReply.items.length <= 13); m.quickReply.items.forEach((i) => act(i.action)); }
    if (m.type === 'text') assert.ok(m.text.trim().length && m.text.length <= 5000); if (m.type !== 'flex') continue;
    assert.ok(m.altText.length && m.altText.length <= 400); const size = (x) => Buffer.byteLength(JSON.stringify(x)), c = m.contents; walk(c); assert.ok(size(c) < 50e3, `${m.altText} ${size(c)}`);
    if (c.type === 'carousel') { assert.ok(c.contents.length >= 1 && c.contents.length <= 12); assert.equal(new Set(c.contents.map((b) => b.size)).size, 1); } for (const b of c.contents && c.type === 'carousel' ? c.contents : [c]) assert.ok(size(b) < 30e3);
  }
}

let jar = '', n = 0; const U = 'U' + '1'.repeat(32), V = 'U' + '2'.repeat(32);
async function admin(op, more) {
  const r = await api.admin.fetch(new Request('http://shop.test/api/admin', { method: 'POST', headers: { host: 'shop.test', origin: 'http://shop.test', 'content-type': 'application/json', 'x-real-ip': '10.1.0.' + ++n, cookie: jar }, body: JSON.stringify({ op, ...more }) }));
  const c = r.headers.get('set-cookie'); if (c) jar = c.split(';')[0]; return { status: r.status, ...(await r.json()) };
}
const act = (...ops) => admin('do', { ops: ops.map(([fn, ...args]) => ({ fn, args })) });
async function hook(events, secret = SECRET) { const body = JSON.stringify({ destination: 'x', events }), r = await api.line.fetch(new Request('http://shop.test/api/line', { method: 'POST', headers: { host: 'shop.test', 'x-line-signature': createHmac('sha256', secret).update(body).digest('base64') }, body })); return r.status; }
let ev = 0; const event = (x, user = U) => ({ mode: 'active', timestamp: Date.now(), source: { type: 'user', userId: user }, replyToken: 'r' + ++ev, webhookEventId: 'e' + ev, deliveryContext: { isRedelivery: false }, ...x });
async function got(x, user) { sent.length = 0; assert.equal(await hook([event(x, user)]), 200); return [...sent]; }
const type = (text, user) => got({ type: 'message', message: { type: 'text', id: '1', text } }, user), tap = (data, user) => got({ type: 'postback', postback: { data } }, user), photo = async (user, x) => { slipImage = await slipBuf(x); return got({ type: 'message', message: { type: 'image', id: '77', contentProvider: { type: 'line' } } }, user); };
const all = (x) => JSON.stringify(x), datas = (x) => [...all(x).matchAll(/"data":"([^"]+)"/g)].map((m) => m[1]), orders = async () => Object.values((await admin('load')).orders).flat();
const text = (r) => r.map((m) => m.text || m.altText).join('\n');
const ADDR = { name: 'สมชาย ใจดี', phone: '0812345678' };

test('เชื่อมบัญชี: ต้องเป็นเจ้าของ รหัสผิดไม่บันทึก ต่อแล้วตั้ง webhook เมนู และไอดีให้', async () => {
  assert.equal((await admin('lineSave', { id: ID, secret: SECRET })).status, 401); await admin('setup', { token, password: PASS });
  assert.equal(await hook([event({ type: 'follow' })]), 403); assert.equal((await admin('line')).on, false);
  assert.equal((await admin('lineSave', { id: 'x', secret: SECRET })).error, 'line-id'); assert.equal((await admin('lineSave', { id: ID, secret: 'zz' })).error, 'line-secret');
  assert.equal((await admin('lineSave', { id: ID, secret: 'a'.repeat(32) })).error, 'line-auth'); assert.equal(await db.read('line'), null);
  await act(['saveBrand', { pay: { promptpay: { on: true, id: '0812345678', name: 'ร้านทดสอบ' } } }], ['saveCosts', { 'k5-2/20': 641973 }]);
  const r = await admin('lineSave', { id: ID, secret: SECRET }); assert.deepEqual([r.on, r.ok, r.hook, r.chat, r.menu, r.basic], [true, true, true, true, true, '@174test'], all(r)); assert.ok(!all(r).includes(SECRET));
  for (const c of ['PUT api.line.me/v2/bot/channel/webhook/endpoint', 'POST api-data.line.me/v2/bot/richmenu/richmenu-1/content', 'POST api.line.me/v2/bot/user/all/richmenu/richmenu-1']) assert.ok(calls.includes(c), c);
  assert.equal((await admin('load')).shop.brand.line, '@174test'); assert.ok(!all(await admin('load')).includes(SECRET));
});
test('ลายเซ็นผิดไม่ทำ กลุ่มไม่ตอบ ข้อความซ้ำไม่ทำซ้ำ', async () => {
  assert.equal(await hook([event({ type: 'follow' })], 'b'.repeat(32)), 403); assert.equal(await hook([]), 200); sent.length = 0;
  await hook([{ ...event({ type: 'message', message: { type: 'text', text: 'เมนู' } }), source: { type: 'group', groupId: 'C1', userId: U } }]); assert.equal(sent.length, 0);
  const e = event({ type: 'postback', postback: { data: 'add|k5-2|20|2' } }, V); await hook([e]); await hook([{ ...e, deliveryContext: { isRedelivery: true } }]); assert.ok(all(await tap('cart', V)).includes('จำนวน 2')); await tap('clear', V);
});
test('ทักครั้งแรกเห็นหมวดก่อน กดหมวดเห็นสินค้า ราคา และจำนวน ต้นทุนไม่หลุด', async () => {
  const hi = await type('สวัสดีครับ'); assert.match(hi[0].altText, /ยินดีต้อนรับ/); assert.match(hi[0].contents.hero.url, /^https:\/\/shop\.test\/img\/line-hi\.jpg$/); assert.equal(hi[1].contents.type, 'carousel'); assert.deepEqual([...new Set(datas(hi[1].contents))], ['cat|k5', 'cat|care', 'cat|drink', 'cat|home']);
  const k5 = (await tap('cat|k5'))[0]; assert.equal(k5.contents.contents.length, 7); assert.ok(all(k5).includes('1,290 บาท') && datas(k5).includes('add|k5-2|20|3') && all(k5).includes('ไม่มีผลในการป้องกัน หรือรักษาโรค')); assert.ok(!all(k5).includes('641'));
});
test('สั่งซื้อครบขั้นตอน: ตะกร้า ชื่อ เบอร์ ที่อยู่ ตรวจ โอน สลิป แล้วรอแอดมิน', async () => {
  let r = await tap('add|k5-2|20|2'); assert.ok(all(r).includes('2,580 บาท') && all(r).includes('2,630 บาท') && datas(r).includes('go'));
  await tap('ask|neo-sci|1'); r = await type('๔ หลอด'); assert.ok(all(r).includes('3,426 บาท')); await tap('edit|neo-sci|1'); r = await type('0'); assert.ok(!all(r).includes('นีโอชายน์ 80')); 
  r = await tap('go'); assert.match(r[0].text, /\(1\/6\) ชื่อ/); assert.match((await type('ส่งฟรีไหมคะ'))[0].text, /50 บาท[\s\S]*\(1\/6\) ชื่อ/);
  assert.match((await type(ADDR.name))[0].text, /\(2\/6\) เบอร์/); assert.match((await type('12345'))[0].text, /กรุณาพิมพ์เบอร์/); assert.match((await type('+66 81-234-5678'))[0].text, /\(3\/6\) ที่อยู่/);
  r = await type('99/1 หมู่ 5'); assert.match(r.at(-1).text, /\(4\/6\) จังหวัด/); assert.equal(datas(r).filter((d) => d.startsWith('pv|')).length, 77);
  r = await type('นครสวรรณ'); assert.ok(datas(r).includes('pv|นครสวรรค์')); assert.match((await type('ขอนแก่น')).at(-1).text, /\(5\/6\) อำเภอ/); r = await tap('ds|ขอนแก่น|เมืองขอนแก่น'); assert.match(r.at(-1).text, /\(6\/6\) ตำบล/);
  r = await type('ต.ในเมือง'); const ok = datas(r).find((d) => d.startsWith('ok|')); assert.ok(all(r).includes('99/1 หมู่ 5 ต.ในเมือง อ.เมืองขอนแก่น จ.ขอนแก่น 40000'), all(r)); assert.match(ok, /^ok\|ORD-\d{6}-\w{4}\|2630$/);
  await tap('fix|note'); r = await type('ฝากป้อมยาม'); assert.ok(all(r).includes('ฝากป้อมยาม')); const now = datas(r).find((d) => d.startsWith('ok|')), id = now.split('|')[1]; assert.match((await tap(ok))[0].text, /ใบสรุปนี้เก่า/);
  const last = datas(sent).find((d) => d.startsWith('ok|')) || now, real = last.split('|')[1]; r = await tap(last); assert.ok(r.some((m) => m.type === 'image'), all(r)); assert.ok(all(r).includes('2,630 บาท') && all(r).includes(real)); assert.ok(!(await orders()).some((o) => o.id === real || o.id === id), 'ยังไม่แนบสลิป หลังร้านต้องไม่เห็น');
  assert.ok((await tap(last)).some((m) => m.type === 'image')); assert.equal((await db.read('orders/' + real.slice(4, 8))).list.length, 1, 'กดยืนยันซ้ำไม่เกิดสองใบ');
  const qr = r.find((m) => m.type === 'image').originalContentUrl, g = await api.line.fetch(new Request('http://shop.test/api/line?pic=' + qr.split('/l/')[1])); assert.equal(g.status, 200); assert.equal(g.headers.get('content-type'), 'image/png'); assert.equal((await api.line.fetch(new Request('http://shop.test/api/line?pic=' + qr.split('/l/')[1].replace(/.(\.png)$/, (m, p) => (m[0] === '0' ? '1' : '0') + p)))).status, 404);
  assert.match((await type('โอนแล้วค่ะ'))[0].text, /ส่งรูปสลิป/); r = await photo(); assert.match(r[0].text, /ได้รับสลิปแล้ว[\s\S]*รอแอดมิน/);
  const o = (await orders()).find((x) => x.id === real); assert.deepEqual([o.total, o.customer.name, o.customer.phone, o.address.zip, o.line.n, o.pay, o.status, !!o.hold, o.items[0].cost], [2630, ADDR.name, ADDR.phone, '40000', 'อุ๋ย ไลน์', 'promptpay', 'new', false, 641973]);
  const s = await db.readFile('img/' + o.slip.slice(2)); assert.ok(s.body.length < 5e5); assert.equal((await sharp(s.body).metadata()).height, 1400);
  assert.equal((await type('เมื่อไหร่ส่งคะ')).length, 0); assert.equal((await photo()).length, 0, 'หลังส่งสลิปแล้ว ให้แอดมินคุยเอง'); await tap('again'); assert.match((await photo())[0].text, /ได้รับสลิปแล้ว/);
  const t = await (await api.track.fetch(new Request('http://shop.test/api/track', { method: 'POST', headers: { host: 'shop.test', origin: 'http://shop.test', 'content-type': 'application/json' }, body: JSON.stringify({ list: [{ id: real, phone: ADDR.phone }] }) }))).json(); assert.equal(t.orders[0].id, real); assert.ok(!all(t).includes(U) && !all(t).includes('อุ๋ย'));
});
test('ซื้อซ้ำไม่ต้องกรอกใหม่ ราคาเปลี่ยนระหว่างสั่งต้องให้ตรวจก่อน', async () => {
  await tap('add|k5-3|7|1'); let r = await tap('go'); assert.match(text(r), /จัดส่งที่ไหน/); assert.ok(all(r).includes('99/1 หมู่ 5 ต.ในเมือง') && all(r).includes(ADDR.phone)); r = await tap(datas(r).find((d) => d.startsWith('use|'))); assert.ok(all(r).includes(ADDR.name) && all(r).includes('1,100 บาท')); const ok = datas(r).find((d) => d.startsWith('ok|'));
  await act(['saveProduct', 'k5-3', { variants: [{ id: '7', label: '7 ซอง', price: 1111 }, { id: '30', label: '30 ซอง', price: 4500 }] }]); r = await tap(ok); assert.match(r[0].text, /ร้านเพิ่งปรับราคา/); assert.ok(all(r).includes('1,161 บาท'));
  await act(['saveProduct', 'k5-3', { hidden: true }]); r = await tap(datas(r).find((d) => d.startsWith('ok|'))); assert.ok(all(r).includes('ไม่พร้อมจำหน่าย')); assert.ok(!all(await tap('cat|k5')).includes('k5-3'));
});
test('ลูกค้าใหม่ส่งชื่อ เบอร์ ที่อยู่มาข้อความเดียว สิ่งที่จำไว้หายก็ยังรับสลิปได้ คนอื่นแตะคำสั่งซื้อไม่ได้', async () => {
  await tap('add|chimi-ok|1|1', V); await tap('go', V); let r = await type('นางสาวสมหญิง รักดี\n081 234 9999\n12/3 ซอยลาดพร้าว 10 แขวงจอมพล เขตจตุจักร กทม 10900', V); assert.ok(all(r).includes('12/3 ซอยลาดพร้าว 10 แขวงจอมพล เขตจตุจักร กรุงเทพมหานคร 10900') && all(r).includes('0812349999'), all(r));
  const ok = datas(r).find((d) => d.startsWith('ok|')), id = ok.split('|')[1]; await tap(ok, V); assert.ok(!all(await tap(ok, U)).includes(id));
  await getCache().delete('eba-line-1-' + createHash('sha256').update(V).digest('hex').slice(0, 32));
  assert.match((await photo(V))[0].text, new RegExp(id)); assert.ok((await orders()).some((o) => o.id === id && o.slip));
});
const W = 'U' + '7'.repeat(32);
test('มีที่อยู่เดิม: กดเลือกได้ เพิ่มที่อยู่ใหม่ได้ เห็นเฉพาะที่อยู่ของตัวเอง', async () => {
  const P = 'U' + 'e'.repeat(32), use = (r) => [...new Set(datas(r).filter((d) => d.startsWith('use|')))], okOf = (r) => datas(r).find((d) => d.startsWith('ok|')), home = '12/3 ซอยลาดพร้าว 10 แขวงจอมพล เขตจตุจักร กทม 10900';
  await tap('add|chimi-ok|1|1', P); let r = await tap('go', P); assert.match(text(r), /\(1\/6\) ชื่อ/, 'ยังไม่เคยสั่ง ถามตามปกติ'); assert.equal(use(r).length, 0);
  r = await type('นภา ทดสอบ\n' + ADDR.phone + '\n' + home, P); await tap(okOf(r), P); // เบอร์เดียวกับลูกค้าอีกคน ต้องไม่เห็นที่อยู่ของคนนั้น
  await tap('add|chimi-ok|1|2', P); r = await tap('go', P); assert.equal(use(r).length, 1); assert.ok(all(r).includes('ซอยลาดพร้าว 10') && datas(r).includes('new')); assert.ok(!all(r).includes(ADDR.name) && !all(r).includes('ขอนแก่น'));
  const other = use(await (async () => { await tap('add|chimi-ok|1|1'); return tap('go'); })())[0]; assert.match(other, /^use\|\w{12}$/); r = await tap(other, P); assert.ok(!all(r).includes(ADDR.name), 'ปุ่มของคนอื่นใช้ไม่ได้'); await tap('clear');
  r = await tap('new', P); assert.match(text(r), /\(1\/6\) ชื่อ/); assert.ok(datas(r).includes('addr')); r = await tap(datas(r).find((d) => d.startsWith('who|')), P); assert.match(text(r), /\(3\/6\) ที่อยู่/, 'ชื่อและเบอร์เดิมกดใช้ได้');
  r = await type('99/1 หมู่ 5 ต.ในเมือง อ.เมือง จ.ขอนแก่น 40000', P); assert.ok(okOf(r) && all(r).includes('นภา ทดสอบ')); r = await tap('cart', P); r = await tap('go', P); assert.ok(okOf(r), 'เลือกแล้วไม่ถามซ้ำ'); await tap(okOf(r), P);
  await getCache().delete('eba-line-1-' + createHash('sha256').update(P).digest('hex').slice(0, 32)); await tap('add|chimi-ok|1|1', P); r = await tap('go', P); assert.equal(use(r).length, 2, 'สิ่งที่จำไว้หาย ยังเห็นที่อยู่จากคำสั่งซื้อเดิม'); assert.ok(all(r).indexOf('ขอนแก่น') < all(r).indexOf('ลาดพร้าว'), 'ที่ใช้ล่าสุดอยู่ก่อน');
  r = await type('อันที่ 2 ค่ะ', P); assert.ok(okOf(r) && all(r).includes('ซอยลาดพร้าว 10')); r = await tap('fix|address', P); assert.equal(use(r).length, 2); r = await type('สมศรี ใหม่มาก\n0891112222\n' + home, P); assert.ok(okOf(r) && all(r).includes('สมศรี') && all(r).includes('0891112222'), all(r)); await tap('clear', P);
});
test('ตอบคำถามทั่วไปด้วยคำตอบชุดเดียวกับเว็บ คำตอบที่ร้านตั้งเองมาก่อน', async () => {
  let r = await type('ค่าส่งเท่าไหร่คะ', W); assert.match(r[0].text, /ค่าจัดส่ง 50 บาท/);
  r = await type('k5-2 ราคา', W); assert.ok(r[0].text.includes('1,290 บาท') && datas(r).includes('add|k5-2|20|1'));
  r = await type('อยากได้ยาสีฟันค่ะ', W); assert.ok(datas(r).includes('add|neo-sci|1|1'));
  r = await type('มีเก็บปลายทางไหม', W); assert.match(r[0].text, /ยังไม่มีบริการเก็บเงินปลายทาง/); assert.ok(!r[0].text.includes('หน้าถัดไป'));
  r = await type('เป็นโรคไตกินได้ไหม', 'U' + '7'.repeat(31) + 'a'); assert.match(r[0].text, /ไม่ใช่ยา/); assert.ok(!datas(r).some((d) => /^(add|cat|see)/.test(d)), 'เรื่องสุขภาพไม่ชวนซื้อ');
  r = await type('กินยังไงคะ', W); assert.match(r[0].text, /^K5 แคปซูล รับประทานอย่างไร/);
  await act(['saveReplies', { rules: [{ k: 'ค่าส่ง, ปิดรอบ', a: 'รอบนี้ปิดวันศุกร์' }] }]); assert.equal((await type('ค่าส่งเท่าไหร่คะ', W))[0].text, 'รอบนี้ปิดวันศุกร์');
  await act(['saveReplies', { none: 'เดี๋ยวแอดมินมาตอบ', rules: [] }]); assert.equal((await type('ขอบคุณค่ะ', W)).length, 0); assert.equal((await type('โอเคค่ะ', W)).length, 0);
  await act(['saveProduct', 'wash-wax', { hidden: true }]); assert.match(text(await type('น้ำยาล้างรถมีไหม', W)), /เดี๋ยวแอดมินมาตอบ/);
});
test('เรื่องที่ร้านไม่ได้ให้ข้อมูล ระบบไม่ตอบเอง ส่งให้แอดมิน', async () => {
  const ask = (t, n) => type(t, 'U' + String(n).padStart(32, 'c')), list = ['K5-1 กินยังไง', 'กี่วันเห็นผล', 'K5-2 แก้เมาค้างไหม', 'K5-3 ช่วยเรื่องฮอร์โมนไหม', 'เจลล้างหน้าช่วยสิวไหม', 'ยาสระผมช่วยผมร่วงไหม', 'เป็นตัวแทนได้ไหม', 'ส่งกี่วันคะ'];
  for (const [n, t] of list.entries()) assert.match(text(await ask(t, n)), /^เดี๋ยวแอดมินมาตอบ/, t);
  const r = await ask('กิน K5 คู่กับยาเบาหวานได้ไหม', 50); assert.equal(r.length, 1); assert.match(r[0].text, /^สินค้าของร้านไม่ใช่ยา [^\n]+ไม่ควรหยุดยาเอง\nแอดมินจะตอบกลับในแชทนี้$/); assert.equal((await ask('ค่าส่งเท่าไร', 50)).length, 0, 'ส่งให้แอดมินแล้ว ระบบเงียบ');
});
test('ไม่มีคำตอบ ส่งต่อแอดมินครั้งเดียวแล้วเงียบ กดเลือกสินค้าแล้วกลับมาตอบ', async () => {
  const X = 'U' + '8'.repeat(32); let r = await type('ขอใบกำกับภาษีได้ไหมคะ', X); assert.match(text(r), /เดี๋ยวแอดมินมาตอบ[\s\S]*เลือกหมวดสินค้า/);
  assert.equal((await type('ค่าส่งเท่าไร', X)).length, 0); assert.equal((await type('มีคนอยู่ไหม', X)).length, 0);
  assert.match((await type('กินแล้วแน่นหน้าอก หายใจไม่ออก', X))[0].text, /1669/, 'อาการฉุกเฉินตอบเสมอ');
  await tap('home', X); assert.match((await type('ค่าส่งเท่าไร', X))[0].text, /50 บาท/); assert.match((await type('ขอเปลี่ยนที่อยู่จัดส่งค่ะ', X))[0].text, /เดี๋ยวแอดมิน/); assert.equal((await type('ค่าส่งเท่าไร', X)).length, 0);
});
test('ถามระหว่างสั่งซื้อ ตอบแล้วถามข้อเดิมต่อ ตอนรอโอนก็ไม่หลุด', async () => {
  const Y = 'U' + '9'.repeat(32); await tap('add|k5-2|20|1', Y); await tap('go', Y); let r = await type('ค่าส่งเท่าไรคะ', Y); assert.match(r[0].text, /50 บาท[\s\S]*\(1\/6\) ชื่อ/);
  await type('สมหญิง ใจดี', Y); r = await type('ส่งกี่วันคะ', Y); assert.match(r[0].text, /แอดมินจะตอบ[\s\S]*\(2\/6\) เบอร์/, 'ร้านยังไม่ได้ตั้งระยะเวลาจัดส่ง ระบบไม่เดาแทน'); await type('0899999999', Y); r = await type('99/1 หมู่ 5 ต.ในเมือง อ.เมือง จ.ขอนแก่น 40000', Y); const ok = datas(r).find((d) => d.startsWith('ok|')); assert.ok(ok);
  assert.match((await type('มีเก็บปลายทางไหม', Y))[0].text, /พร้อมเพย์/); await tap(ok, Y); r = await type('ค่าส่งเท่าไร', Y); assert.ok(r[0].text.includes('50 บาท') && datas(r).includes('owe'));
  r = await tap('track', Y); assert.match(r[0].altText, /ORD-\S+ รอชำระเงิน/); assert.match(all(r), /ยอดรวม 1,340 บาท/); assert.match((await photo(Y))[0].text, /ได้รับสลิปแล้ว/); assert.equal((await type('ส่งกี่วันคะ', Y)).length, 0, 'รอแอดมินตรวจสลิป ไม่ตอบแทรก');
  assert.match((await type('ของถึงไหนแล้ว', 'U' + 'a'.repeat(32)))[0].altText, /ยังไม่มีคำสั่งซื้อจากแชทนี้/);
});
test('คุยกับแอดมินแล้วบอทเงียบ กดเมนูแล้วกลับมา เฉพาะสมาชิกพาไปเว็บ', async () => {
  for (const [i, v] of ['ขอคุยกับแอดมินค่ะ', 'อยากติดต่อเจ้าหน้าที่ครับ', 'คุยกับแอดมินได้ไหมคะ', 'ขอแอดมินหน่อยค่ะ'].entries()) assert.match((await type(v, 'U' + String(i + 1).repeat(4) + 'e'.repeat(28)))[0].text, /แอดมินจะตอบกลับที่นี่/, v);
  assert.ok((await admin('lines')).lines.filter((t) => t.m.some((m) => /เจ้าหน้าที่ครับ/.test(m.t))).every((t) => t.wait === 1 && t.hold && t.face === ''), 'พิมพ์ขอแอดมินขึ้นรอตอบในหลังบ้าน และไม่รับรูปที่ไม่ได้อยู่กับ LINE');
  assert.match((await tap('talk'))[0].text, /แอดมินจะตอบกลับ/); assert.equal((await type('สนใจตัวแทน')).length, 0); assert.equal((await type('เมนู'))[1].type, 'flex');
  await act(['saveBrand', { membersOnly: true }]); await tap('add|chimi-ok|1|1'); assert.ok(all(await tap('go')).includes('เฉพาะสมาชิก')); await act(['saveBrand', { membersOnly: false }]);
  await act(['saveBrand', { pickup: { on: true, place: 'หน้าร้าน' }, pay: { bank: { on: true, bank: 'กสิกรไทย', no: '123-4-56789-0', name: 'ร้าน' } } }]); let r = await tap('go'); assert.ok(datas(r).includes('ful|pickup')); r = await type('1'); assert.ok(datas(r).includes('pay|bank'), all(r)); r = await tap('pay|bank'); r = await tap(datas(r).find((d) => d.startsWith('ok|'))); assert.ok(all(r).includes('123-4-56789-0') && !r.some((m) => m.type === 'image'));
  for (const bad of ['', 'ok', 'ok|ORD-200101-AAAA|1', 'add|x|y|1', 'add|k5-2|20|-1', 'add|k5-2|20|1e9', 'pv|ดาวอังคาร', 'sd|a|b|c', '__proto__', 'cat|constructor', 'edit|k5-2']) await tap(bad);
});
test('ดูตะกร้า: ว่างบอกว่ายังไม่มี เลือกแล้วเห็นรูป จำนวน และยอดรวม', async () => {
  const Z = 'U' + 'c'.repeat(32); let r = await tap('cart', Z); assert.match(all(r), /ยังไม่มีสินค้าในตะกร้า/); assert.equal(r[1].contents.type, 'carousel');
  await tap('add|k5-2|20|2', Z); await tap('add|wash-wax|1|1', Z); r = await tap('add|neo-sci|1|3', Z); r = await tap('cart', Z); const t = all(r); assert.match(t, /\/l\/p-k5-2-\w+\.jpg/); assert.match(t, /\/l\/p-neo-sci-\w+\.jpg/); assert.match(t, /เลือกไว้ 2 รายการ รวม 5 ชิ้น/); assert.match(t, /จำนวน 3/); assert.match(t, /3,227 บาท/);
  const logo = /\/l\/(b-\w+\.png)/.exec(t)[1], g = await api.line.fetch(new Request('http://shop.test/api/line?pic=' + logo)); assert.equal(g.headers.get('content-type'), 'image/png');
});
test('กล่องข้อความ: เห็นแชท LINE แอดมินตอบจากเว็บ ระบบเงียบจนปิดแชท', async () => {
  const D = 'U' + 'd'.repeat(32), mine = 'line-' + createHash('sha256').update(D).digest('hex').slice(0, 32), chat = async () => (await admin('lines')).lines.find((t) => t.k === mine), key = () => crypto.randomUUID();
  await type('ราคา K5-2 เท่าไหร่', D); let t = await chat(); assert.deepEqual([t.src, t.name, t.wait, t.hold, t.m.map((m) => m.w)], ['line', 'อุ๋ย ไลน์', 0, false, ['c', 'b']]); assert.equal(t.face, 'https://profile.line-scdn.net/0abc', 'มีรูปโปรไฟล์ในรายชื่อแชท'); assert.ok(!all(await admin('load')).includes(D), 'ไอดี LINE ของลูกค้าไม่ไปหน้าเว็บ');
  await tap('talk', D); await type('ขอใบกำกับภาษีค่ะ', D); t = await chat(); assert.deepEqual([t.wait, t.hold, t.m.at(-1).n], [1, true, 1], 'กดขอแอดมินแล้วพิมพ์ นับข้อความเดียว'); assert.match(t.m.at(-3).t, /^กด คุยกับแอดมิน/);
  sent.length = pushed.length = 0; let r = await admin('lineSay', { k: t.k, text: 'ได้ค่ะ ส่งชื่อบริษัทมาได้เลย', id: key() }); assert.deepEqual([r.free, r.t.wait, r.t.hold, r.t.m.at(-1).w], [true, 0, true, 's'], all(r)); assert.equal(sent[0].text, 'ได้ค่ะ ส่งชื่อบริษัทมาได้เลย'); assert.equal(pushed.length, 0, 'ตอบทันทีไม่นับโควตา');
  const id = key(); r = await admin('lineSay', { k: t.k, text: 'รออยู่นะคะ', id }); assert.equal(r.free, false); await admin('lineSay', { k: t.k, text: 'รออยู่นะคะ', id }); assert.deepEqual(pushed.map((p) => [p.to, p.messages[0].text, p.key]), [[D, 'รออยู่นะคะ', id]], 'กดซ้ำไม่ส่งซ้ำ');
  assert.equal((await type('ค่าส่งเท่าไร', D)).length, 0); assert.equal((await tap('cat|k5', D))[0].type, 'flex', 'ปุ่มยังใช้ได้'); assert.equal((await type('ค่าส่งเท่าไร', D)).length, 0, 'แอดมินรับแชทอยู่ ระบบไม่ตอบแทรก');
  r = await admin('lineFree', { k: t.k }); assert.deepEqual([r.t.wait, r.t.hold], [0, false]); assert.match((await type('ค่าส่งเท่าไร', D))[0].text, /50 บาท/);
  await admin('lineTake', { k: t.k }); assert.equal((await type('ค่าส่งเท่าไร', D)).length, 0); assert.equal((await chat()).wait, 1); assert.equal((await admin('lineDone', { k: t.k })).t.wait, 0);
  dead.add('r' + ev); pushFail = [429, '{"message":"You have reached your monthly limit."}']; assert.equal((await admin('lineSay', { k: t.k, text: 'x', id: key() })).error, 'line-quota'); pushFail = [500, '']; assert.equal((await admin('lineSay', { k: t.k, text: 'x', id: key() })).error, 'line-fail'); pushFail = null; assert.ok(!(await chat()).m.some((m) => m.t === 'x'));
  assert.deepEqual([(await admin('lineRest')).max, (await admin('lineRest')).used], [300, 12]);
  await photo(D); t = await chat(); assert.match((await admin('linePic', { k: t.k, id: t.m.at(-1).pic })).img, /^data:image\/webp/); assert.equal((await admin('linePic', { k: t.k, id: '99' })).status, 404);
  await hook([event({ type: 'message', message: { type: 'text', id: '555', text: 'K5-2 zzz' } }, D)]); await hook([event({ type: 'unsend', unsend: { messageId: '555' } }, D)]); assert.ok(!all(await chat()).includes('zzz')); await hook([event({ type: 'unfollow' }, D)]); assert.equal((await chat()).off, true);
  await hook([event({ type: 'message', message: { type: 'audio', id: '9' } }, D)]); assert.match((await chat()).m.at(-1).t, /ข้อความเสียง/);
  assert.equal((await admin('lineSay', { k: 'x', text: 'x', id: key() })).status, 400); await admin('lineRemove', { k: t.k }); assert.ok(!(await chat())); assert.equal((await admin('lineTake', { k: t.k })).error, 'gone');
  const was = jar; jar = ''; assert.equal((await admin('lines')).status, 401); assert.equal((await admin('lineSay', { k: t.k, text: 'x', id: key() })).status, 401); jar = was;
});
test('เลขแดง: ขึ้นเฉพาะข้อความที่ยังไม่มีใครตอบ ระบบตอบแล้วไม่ขึ้น', async () => {
  const chat = async (u) => (await admin('lines')).lines.find((t) => t.k === 'line-' + createHash('sha256').update(u).digest('hex').slice(0, 32)), wait = async (u) => (await chat(u)).wait, [A, B, C, D] = [0, 1, 2, 3].map((i) => 'U' + '5'.repeat(28) + 'abc' + i);
  await type('ค่าส่งเท่าไร', A); await tap('add|chimi-ok|1|1', A); assert.equal(await wait(A), 0, 'ระบบตอบแล้ว');
  await tap('talk', A); assert.equal(await wait(A), 1, 'ขอคุยกับแอดมิน'); await tap('home', A); assert.equal(await wait(A), 0, 'กลับไปใช้ระบบเอง');
  await type('ขอใบกำกับภาษีค่ะ', A); assert.equal(await wait(A), 1); await tap('home', A); await type('ค่าส่งเท่าไร', A); let t = await chat(A); assert.deepEqual([t.wait, t.hold, t.m.filter((m) => m.n).map((m) => m.t)], [1, false, ['ขอใบกำกับภาษีค่ะ']], 'คำถามที่ไม่มีใครตอบยังค้างอยู่'); await admin('lineDone', { k: t.k }); assert.equal(await wait(A), 0);
  await tap('go', A); let r = await type('ลูกค้า สลิป\n0812223333\n12/3 ซอยลาดพร้าว 10 แขวงจอมพล เขตจตุจักร กทม 10900', A); if (datas(r).includes('ful|ship')) r = await tap('ful|ship', A); if (datas(r).includes('pay|promptpay')) r = await tap('pay|promptpay', A); await tap(datas(r).find((d) => d.startsWith('ok|')), A); r = await photo(A); assert.match(text(r), /ได้รับสลิปแล้ว/); assert.equal(await wait(A), 0, 'สลิปที่ระบบรับแล้วไปขึ้นที่คำสั่งซื้อ');
  assert.equal((await type('ขอบคุณค่ะ', A)).length, 0); assert.equal(await wait(A), 0, 'รับคำไม่ต้องตอบ'); await type('ของส่งเมื่อไรคะ', A); assert.equal(await wait(A), 1, 'ระบบเงียบ ร้านต้องตอบ'); await admin('lineTake', { k: t.k }); await admin('lineDone', { k: t.k }); await type('ขอบคุณค่ะ', A); assert.equal(await wait(A), 1, 'คุยกับแอดมินอยู่ นับทุกข้อความ');
  await photo(B); assert.equal(await wait(B), 1, 'รูปที่ไม่ใช่สลิปของคำสั่งซื้อ');
  const key = (u) => 'eba-line-talk-1-' + createHash('sha256').update(u).digest('hex').slice(0, 32), at = new Date().toISOString(), put = async (u, wait, m) => { await type('ค่าส่งเท่าไร', u); await getCache().set(key(u), { ...(await getCache().get(key(u))), wait, m }, { ttl: 99 }); };
  await put(C, 1, [{ w: 'c', t: '', pic: '1', at }, { w: 'b', t: 'ได้รับสลิปแล้ว', at }]); assert.equal(await wait(C), 0, 'แชทเดิมที่นับสลิปไว้'); await put(D, 1, [{ w: 'c', t: 'เก่า', at, n: 1 }, { w: 's', t: 'ตอบ', at }, { w: 'c', t: 'ใหม่', at, n: 1 }]); assert.equal(await wait(D), 1); await put(D, 0, [{ w: 'c', t: 'เก่า', at, n: 1 }]); assert.equal(await wait(D), 0);
});
test('แชทเว็บ: คำถามที่ระบบตอบตรงเรื่องไม่ขึ้นเลข คุยกับร้านอยู่ขึ้นทุกข้อความ ลูกค้าเห็นคำตอบอัตโนมัติชุดเดียว', async () => {
  const key = 'j'.repeat(24), say = async (t) => (await api.chat.fetch(new Request('http://shop.test/api/chat', { method: 'POST', headers: { host: 'shop.test', origin: 'http://shop.test', 'content-type': 'application/json', 'x-real-ip': '10.9.0.1' }, body: JSON.stringify({ op: 'say', key, text: t }) }))).json(), web = async () => (await admin('load')).chat.find((t) => t.k === key);
  let r = await say('ค่าจัดส่งเท่าไร'), t = await web(); assert.deepEqual([t.wait || 0, t.m.map((m) => m.w)], [0, ['c', 'b']]); assert.match(t.m[1].t, /50 บาท/); assert.deepEqual(r.m.map((m) => [m.w, m.n]), [['c', undefined]]);
  await say('ขอใบกำกับภาษีได้ไหม'); t = await web(); assert.deepEqual([t.wait, t.m.filter((m) => m.n).length], [1, 1]); await say('ค่าจัดส่งเท่าไร'); assert.equal((await web()).wait, 1); await act(['chatReply', key, 'ได้ค่ะ', new Date().toISOString()]); t = await web(); assert.deepEqual([t.wait, t.m.some((m) => m.n)], [0, false]);
  await say('ค่าจัดส่งเท่าไร'); assert.equal((await web()).wait, 1, 'คุยกับร้านอยู่'); await act(['chatClose', key]); await say('ค่าจัดส่งเท่าไร'); t = await web(); assert.deepEqual([t.wait, t.done], [0, true], 'ปิดแล้วระบบตอบต่อ'); await say('เปิดกี่โมงคะ'); t = await web(); assert.deepEqual([t.wait, t.done], [1, undefined], 'ร้านยังไม่ได้ใส่เวลาเปิด');
});
test('แชทเว็บปิดได้ ลูกค้าทักใหม่เปิดเอง เลขเวอร์ชันของ LINE แยกจากของร้าน', async () => {
  const say = (t) => api.chat.fetch(new Request('http://shop.test/api/chat', { method: 'POST', headers: { host: 'shop.test', origin: 'http://shop.test', 'content-type': 'application/json' }, body: JSON.stringify({ op: 'say', key: 'k'.repeat(24), text: t }) })), web = async () => (await admin('load')).chat[0];
  await say('สวัสดี'); await act(['chatClose', 'k'.repeat(24)]); assert.deepEqual([(await web()).wait, (await web()).done], [0, true]); await say('ขอถามอีกข้อ'); assert.deepEqual([(await web()).wait, (await web()).done], [1, undefined]);
  for (const [u, tag] of [['/api/tick', 'tick'], ['/api/tick?line=1', 'line']]) assert.equal((await api.tick.fetch(new Request('http://shop.test' + u))).headers.get('vercel-cache-tag'), tag);
});
test('บัญชีที่เชื่อมไว้ก่อน ได้เมนูใหม่เองครั้งเดียว', async () => {
  const n = menus; await type('เมนู'); assert.equal(menus, n); const { keepBox } = await import('../server/line-api.js'); await db.update('line', ({ look, ...b }) => { keepBox(b); return b; });
  await type('เมนู'); await type('เมนู'); assert.equal(menus, n + 1); const b = await db.read('line'); assert.equal(b.menu, 'richmenu-' + menus); assert.ok(calls.includes('DELETE api.line.me/v2/bot/richmenu/richmenu-' + n));
});
test('รูปสินค้าและหมวดเปิดได้เป็น JPEG ชื่อแปลกเปิดไม่ได้', async () => {
  const urls = [...new Set([...all(await tap('home')).matchAll(/\/l\/([\w-]+\.jpg)/g), ...all(await tap('cat|care')).matchAll(/\/l\/([\w-]+\.jpg)/g)].map((m) => m[1]))]; assert.ok(urls.length >= 8);
  for (const u of urls) { const r = await api.line.fetch(new Request('http://shop.test/api/line?pic=' + u)); assert.equal(r.status, 200, u); const m = await sharp(Buffer.from(await r.arrayBuffer())).metadata(); assert.deepEqual([m.format, m.width, m.height], ['jpeg', 800, 600]); }
  for (const u of ['../line.json', 'p-k5-2-0000000000.jpg', 'q-' + 'A'.repeat(30) + '-' + '0'.repeat(24) + '.png']) assert.equal((await api.line.fetch(new Request('http://shop.test/api/line?pic=' + encodeURIComponent(u)))).status, 404);
});
test('อ่านที่อยู่ไทย', () => {
  for (const [t, w] of [['กทม.', 'กรุงเทพมหานคร'], ['โคราช', 'นครราชสีมา'], ['จ.ขอนแก่น', 'ขอนแก่น'], ['ภูเกต', 'ภูเก็ต']]) assert.equal(T.match('province', t, T.provinces()).hit, w);
  assert.equal(T.match('district', 'เมือง', T.districts('เชียงใหม่'), 'เชียงใหม่').hit, 'เมืองเชียงใหม่'); assert.equal(T.readAddress('99/1 หมู่ 5'), null); assert.equal(T.readAll('1 ถ.กลางเมือง ต.ในเมือง อ.เมือง ขอนแก่น 40000').detail, '1 ถ.กลางเมือง');
  for (const p of T.provinces()) for (const d of T.districts(p)) for (const s of T.subdistricts(p, d)) assert.match(T.zipOf(p, d, s), /^\d{5}$/);
});
test('ยกเลิกการเชื่อมแล้วไม่รับข้อความ', async () => { assert.equal((await admin('lineDrop')).on, false); assert.equal(await hook([event({ type: 'follow' })]), 403); });
