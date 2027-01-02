// ทดสอบเซิร์ฟเวอร์กับโฟลเดอร์ชั่วคราว: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'shop-')), token = randomBytes(24).toString('base64url'), PASS = randomBytes(9).toString('hex');
process.env.SHOP_DB = dir; process.env.SHOP_SETUP = join(dir, 'setup.json');
writeFileSync(process.env.SHOP_SETUP, JSON.stringify({ hash: createHash('sha256').update(token).digest('hex'), until: '2099-01-01' }));
const api = Object.fromEntries(await Promise.all(['published', 'order', 'track', 'admin', 'img', 'chat', 'member'].map(async (n) => [n, (await import(`../api/${n}.js`)).default])));
const { mini, slipPic } = await import('./slip-kit.js'), { open, thai } = await import('../server/logic.js'), db = await import('../server/db.js');

let jar = '', ip = 0;
async function call(name, body, { who = true, origin = 'http://shop.test', from } = {}) {
  const r = await api[name].fetch(new Request('http://shop.test/api/' + name, { method: 'POST', headers: { host: 'shop.test', origin, 'content-type': 'application/json', 'x-real-ip': from || '10.0.0.' + ++ip, ...(who && jar ? { cookie: jar } : {}) }, body: JSON.stringify(body) }));
  const c = r.headers.get('set-cookie'); if (c && who) jar = c.split(';')[0]; return { status: r.status, ...(await r.json()), cookie: c };
}
const pub = async () => { const t = await (await api.published.fetch()).text(), w = {}; new Function('window', t)(w); return { text: t, ...w }; };
const { S } = open(null);
const form = (over = {}) => {
  const items = over.items || [{ pid: 'neo-sci', vid: '1', qty: 2 }], q = S.quote(items, 'ship', 'ขอนแก่น');
  return { id: S.newId(new Date(thai().slice(0, 19))), items, total: q.total, customer: { name: 'ลูกค้าทดสอบ', phone: '0800000001' }, fulfil: 'ship', address: { detail: '1 ถนนทดสอบ', subdistrict: 'ในเมือง', district: 'เมืองขอนแก่น', province: 'ขอนแก่น', zip: '40000' }, pay: 'later', note: '', ...over };
};
const admin = (op, more) => call('admin', { op, ...more }), act = (...ops) => admin('do', { ops: ops.map(([fn, ...args]) => ({ fn, args })) });

test('ก่อนตั้งรหัส หลังบ้านเปิดไม่ได้', async () => {
  const s = await admin('state'); assert.deepEqual([s.in, s.set], [false, false]);
  assert.equal((await admin('load')).status, 401); assert.equal((await act(['saveBrand', { name: 'x' }])).status, 401);
  assert.equal((await admin('login', { password: PASS })).status, 403);
  assert.equal((await admin('setup', { token: 'x'.repeat(32), password: PASS })).status, 403); assert.equal((await admin('setup', { token, password: 'short' })).status, 400);
});
test('ลิงก์ตั้งรหัสใช้ได้ครั้งเดียว', async () => {
  const r = await admin('setup', { token, password: PASS }); assert.equal(r.status, 200); assert.match(r.cookie, /HttpOnly; Secure; SameSite=Strict/);
  assert.equal((await admin('state', { token })).link, false); assert.equal((await call('admin', { op: 'setup', token, password: PASS }, { who: false })).status, 403);
  assert.equal((await admin('load')).status, 200);
});
test('คำขอจากเว็บอื่นไม่ผ่าน และคุกกี้ปลอมไม่ผ่าน', async () => {
  assert.equal((await call('admin', { op: 'load' }, { origin: 'http://evil.test' })).status, 403);
  const keep = jar; jar = jar.slice(0, -3) + 'AAA'; assert.equal((await admin('load')).status, 401); jar = keep;
});
test('สั่งซื้อ: เข้าหลังบ้าน ต้นทุนไม่หลุด กดซ้ำไม่ซ้อน ราคาไม่ตรงไม่รับ', async () => {
  assert.equal((await act(['saveCosts', { 'neo-sci/1': 123 }])).status, 200);
  const f = form(), r = await call('order', f, { who: false }); assert.equal(r.status, 200); assert.equal(r.order.total, f.total); assert.equal(r.order.ship, 50); assert.ok(!JSON.stringify(r).includes('cost'));
  assert.equal((await call('order', f, { who: false })).order.id, f.id);
  const l = await admin('load'), all = Object.values(l.orders).flat(); assert.equal(all.length, 1); assert.equal(all[0].items[0].cost, 123); assert.equal(all[0].customer.phone, '0800000001');
  assert.equal((await call('order', form({ total: 1 }))).status, 409); assert.equal((await call('order', form({ customer: { name: 'ก', phone: '1' } }))).status, 400); assert.equal((await call('order', form({ items: [{ pid: 'neo-sci', vid: '1', qty: -5 }] }))).status, 400);
  assert.equal((await call('order', { ...f, customer: { name: 'คนอื่น', phone: '0899999999' } })).status, 409); assert.equal((await call('order', form({ pay: 'promptpay' }))).status, 409); assert.equal((await call('order', { ...form(), web: 'bot' })).status, 400);
  assert.equal((await call('order', { ...form(), id: 'ORD-200101-AAAA' })).status, 400);
  const t = await call('track', { list: [{ id: f.id, phone: '080-000-0001' }] }, { who: false }); assert.equal(t.orders.length, 1); assert.ok(!JSON.stringify(t).includes('cost'));
  assert.equal((await call('track', { list: [{ id: f.id, phone: '0899999999' }] })).orders.length, 0);
  const move = async (status, x) => Object.values((await act(['updateOrder', f.id, { status, ...x }])).orders).flat().find((o) => o.id === f.id).status;
  assert.equal(await move('shipped'), 'new'); assert.equal(await move('done'), 'new'); assert.equal(await move('paid'), 'paid'); assert.equal(await move('shipped'), 'paid'); assert.equal(await move('packing'), 'packing'); assert.equal(await move('paid'), 'paid'); assert.equal(await move('packing'), 'packing');
  await act(['updateOrder', f.id, { status: 'shipped', track: 'TH1' }]); assert.equal((await call('track', { list: [{ id: f.id, phone: '0800000001' }] })).orders[0].track, 'TH1');
  assert.equal(await move('done'), 'done'); const log = (await admin('log')).log.filter((x) => x.k === 'order').map((x) => JSON.stringify(x)).join(); for (const w of ['เตรียมจัดส่ง', 'จัดส่งแล้ว', 'ส่งสำเร็จ', 'ย้อนสถานะคำสั่งซื้อ']) assert.ok(log.includes(w), w + log);
  // รู้แค่เบอร์: เห็นวันที่ สินค้า ยอด สถานะ แต่ไม่เห็นชื่อ ที่อยู่ เลขพัสดุ หรือเลขเต็ม
  const q = await call('track', { phone: '+66 80 000 0001' }, { who: false }), one = q.found.find((o) => o.at && o.total === f.total), raw = JSON.stringify(q); assert.ok(one); assert.equal(one.status, 'done'); assert.equal(one.id, f.id.slice(0, 11) + '••••');
  for (const no of [f.id, f.customer.name, f.address.detail, 'TH1', '0800000001', 'cost', 'log']) assert.ok(!raw.includes(no), no); assert.deepEqual(Object.keys(one).sort(), ['at', 'fulfil', 'hold', 'id', 'items', 'slip', 'status', 'total']);
  assert.deepEqual((await call('track', { phone: '0899999999' })).found, []); let s = 200; for (let i = 0; i < 20 && s === 200; i++) s = (await call('track', { phone: '0899999999' })).status; assert.equal(s, 429);
});
test('แก้สินค้าแล้วลูกค้าเห็น ไม่มีต้นทุนหรือจำนวนสต็อกในไฟล์ที่เปิดดูได้', async () => {
  const p = S.product('neo-sci'), vars = JSON.parse(JSON.stringify(p.variants)); vars[0].price = 777; vars[0].stock = 0;
  await act(['saveProduct', 'neo-sci', { variants: vars }]); assert.equal((await pub()).PUBLISHED.products['neo-sci'].variants[0].stock, undefined, 'ปิดการนับสต็อกแล้ว จำนวนเก่าต้องไม่ทำให้ขึ้นว่าหมด');
  await act(['saveBrand', { stock: true }]); vars[0].stock = 3;
  await act(['saveProduct', 'neo-sci', { variants: vars }], ['saveBrand', { name: 'ร้านทดสอบ' }]);
  const x = await pub(); assert.equal(x.PUBLISHED.products['neo-sci'].variants[0].price, 777); assert.equal(x.PUBLISHED.brand.name, 'ร้านทดสอบ'); assert.ok(!/cost|"stock":[1-9]|askDone|auth|secret/.test(x.text)); assert.equal(x.ONLINE.down, undefined);
});
test('ของชิ้นสุดท้าย: สั่งพร้อมกันห้าคน ได้เท่าที่มี ยกเลิกแล้วคืนสต็อก', async () => {
  const mk = () => form({ items: [{ pid: 'neo-sci', vid: '1', qty: 1 }], total: 777 + 50 }), fs = [1, 2, 3, 4, 5].map(mk), rs = await Promise.all(fs.map((f) => call('order', f, { who: false })));
  assert.deepEqual(rs.map((r) => r.status).sort(), [200, 200, 200, 409, 409]); assert.equal(rs.find((r) => r.status === 409).bad[0].left, 0);
  assert.equal((await pub()).PUBLISHED.products['neo-sci'].variants[0].stock, 0);
  const won = fs[rs.findIndex((r) => r.status === 200)].id; const r = await act(['updateOrder', won, { status: 'cancel' }]); assert.equal(r.shop.products['neo-sci'].variants[0].stock, 1);
  const again = await act(['updateOrder', won, { status: 'cancel' }]); assert.equal(again.shop, undefined);
  assert.equal(Object.values((await admin('load')).orders).flat().length, 4);
});
test('ภาพที่อัปโหลดเก็บแยก เปิดได้ และไฟล์แปลกไม่รับ', async () => {
  const img = 'data:image/png;base64,' + Buffer.from('89504e470d0a1a0a00', 'hex').toString('base64'), r = await act(['saveProduct', 'chimi-ok', { img }]), at = r.shop.products['chimi-ok'].img; assert.match(at, /^i\/[0-9a-f]{32}\.png$/);
  const g = await api.img.fetch(new Request('http://shop.test/api/img?name=' + at.slice(2))); assert.equal(g.status, 200); assert.equal(g.headers.get('content-type'), 'image/png');
  assert.equal((await api.img.fetch(new Request('http://shop.test/api/img?name=../auth.json'))).status, 404); assert.equal((await act(['saveProduct', 'chimi-ok', { img: 'data:image/svg+xml;base64,AAAA' }])).status, 400);
});
test('สำรองแล้วกู้คืน', async () => {
  const l = await admin('load'), list = Object.values(l.orders).flat(), o = { app: 'ezshop', v: 1, data: l.shop.dataVersion, ...l.shop, orders: list }; await act(['removeOrders', list.map((x) => x.id)], ['saveBrand', { name: 'เปลี่ยนชื่อ' }]);
  assert.equal(Object.values((await admin('load')).orders).flat().length, 0); const r = await act(['importAll', JSON.stringify(o)]); assert.equal(r.status, 200); assert.equal(r.shop.brand.name, 'ร้านทดสอบ'); assert.equal(r.shop.orders, undefined); assert.equal(Object.values((await admin('load')).orders).flat().length, list.length);
  assert.equal((await act(['importAll', 'ไม่ใช่'])).status, 400); assert.equal((await act(['wipe'])).status, 400);
});
test('ข้อความ: เข้าหลังบ้าน ร้านตอบแล้วลูกค้าเห็น คนอื่นอ่านไม่ได้', async () => {
  const key = randomBytes(24).toString('base64url'), other = randomBytes(24).toString('base64url'), say = (k, text, more) => call('chat', { op: 'say', key: k, text, ...more }, { who: false });
  assert.equal((await say('สั้น', 'x')).status, 400); assert.equal((await say(key, '  ')).status, 400);
  const rs = await Promise.all([say(key, 'มีของไหม', { name: 'เอ', phone: '0800000001' }), say(other, 'ค่าส่งเท่าไร')]); assert.deepEqual(rs.map((r) => r.status), [200, 200]);
  let l = (await admin('load')).chat; assert.equal(l.length, 2); const t = l.find((x) => x.k === key); assert.deepEqual([t.name, t.phone, t.wait, t.m[0].t], ['เอ', '0800000001', 1, 'มีของไหม']);
  const at = new Date().toISOString(), op = ['chatReply', key, 'มีค่ะ', at]; await act(op); const r = await act(op); assert.equal(r.chat[0].k, key); assert.equal(r.chat[0].wait, 0); assert.equal(r.chat[0].m.length, 2);
  assert.deepEqual((await call('chat', { op: 'get', key }, { who: false })).m.map((x) => x.w), ['c', 's']); assert.equal((await call('chat', { op: 'get', key: randomBytes(24).toString('base64url') }, { who: false })).m.length, 0);
  await act(['chatRemove', other]); l = (await admin('load')).chat; assert.equal(l.length, 1); assert.ok(!(await pub()).text.includes('มีค่ะ'));
});
test('สมาชิก: เข้าได้สามทาง ชื่อซ้ำไม่รับ เห็นเฉพาะคำสั่งซื้อของตัวเอง', async () => {
  const shop = jar; let me = ''; const mem = async (op, more = {}) => { jar = me; const r = await call('member', { op, ...more }); me = jar; jar = shop; return r; };
  const a = { first: 'สมใจ', last: 'ทดสอบ', phone: '+66 81-000-0002', user: 'สมใจ99', email: 'Somjai@Example.com', password: 'pw-' + PASS };
  for (const [k, v] of [['first', ''], ['last', ''], ['phone', '12'], ['user', '0810000009'], ['user', 'a@b'], ['email', 'x'], ['email', ''], ['user', ''], ['password', 'สั้น']]) assert.equal((await mem('register', { ...a, [k]: v })).status, 400, k);
  const r = await mem('register', a); assert.equal(r.status, 200); assert.equal(r.me.phone, '0810000002'); assert.match(r.cookie, /^em=.*HttpOnly; Secure; SameSite=Strict/);
  for (const [k, e] of [['phone', 'phone-used'], ['user', 'user-used'], ['email', 'email-used']]) { const r2 = await call('member', { op: 'register', first: 'ข', last: 'ค', phone: '0810000003', user: 'khor03', email: 'khor@example.com', password: a.password, [k]: a[k] }, { who: false }); assert.deepEqual([r2.status, r2.error], [409, e]); }
  for (const name of ['0810000002', '081-000-0002', 'somjai@example.com', 'สมใจ99']) assert.equal((await call('member', { op: 'login', name, password: a.password }, { who: false })).status, 200, name);
  assert.ok(!/Max-Age/.test((await call('member', { op: 'login', name: 'สมใจ99', password: a.password, keep: false }, { who: false })).cookie)); assert.match(r.cookie, /Max-Age/);
  assert.equal((await mem('login', { name: 'สมใจ99', password: 'ผิดแน่นอน' })).status, 403); assert.equal((await mem('login', { name: 'ไม่มีคนนี้', password: a.password })).status, 403);
  jar = me; const f = form({ items: [{ pid: 'chimi-ok', vid: S.product('chimi-ok').variants[0].id, qty: 1 }] }); const o = await call('order', f); jar = shop; assert.equal(o.status, 200); assert.equal(o.order.mb, true); assert.equal(o.order.m, undefined);
  const l = await mem('orders'); assert.deepEqual(l.orders.map((x) => x.id), [f.id]); assert.ok(!JSON.stringify(l).includes('cost'));
  let other = await call('member', { op: 'register', first: 'ก', last: 'ข', phone: '0800000001', user: 'u0800000001', email: '0800000001@example.com', password: a.password }, { who: false }); jar = other.cookie.split(';')[0]; assert.equal((await call('member', { op: 'orders' })).orders.length, 0); jar = me.slice(0, -3) + 'AAA'; assert.equal((await call('member', { op: 'me' })).status, 401); jar = shop;
  assert.equal((await mem('save', { ...a, phone: '0800000001' })).status, 409); assert.equal((await mem('save', { ...a, last: 'ใหม่' })).me.last, 'ใหม่'); assert.equal((await mem('address', { address: { detail: '9', zip: '40000' } })).me.addrs[0].detail, '9');
  const at = { name: 'ผู้รับ ทดสอบ', phone: '0810000077', detail: '5 หมู่ 1', subdistrict: 'ในเมือง', district: 'เมือง', province: 'ขอนแก่น', zip: '40000' };
  for (const k of ['detail', 'province', 'zip']) assert.equal((await mem('addr-put', { address: { ...at, [k]: '' } })).status, 400, k);
  let bk = (await mem('addr-put', { address: at })).me.addrs; assert.equal(bk.length, 2); assert.equal(bk[0].detail, '9'); assert.equal((await mem('address', { address: at })).me.addrs.length, 2, 'ที่อยู่เดิมไม่เพิ่มซ้ำ');
  bk = (await mem('addr-top', { id: bk[1].id })).me.addrs; assert.equal(bk[0].name, 'ผู้รับ ทดสอบ'); bk = (await mem('addr-put', { id: bk[0].id, address: { ...at, detail: '6 หมู่ 1' } })).me.addrs; assert.deepEqual([bk.length, bk[0].detail], [2, '6 หมู่ 1']);
  assert.equal((await mem('addr-put', { id: 'nope', address: at })).status, 404); for (let i = 0; i < 8; i++) assert.equal((await mem('addr-put', { address: { ...at, detail: 'ที่ ' + i } })).status, 200); assert.equal((await mem('addr-put', { address: { ...at, detail: 'เกิน' } })).error, 'address-full');
  const first = bk[0].id; bk = (await mem('addr-drop', { id: first })).me.addrs; assert.equal(bk.length, 9); assert.ok(!bk.some((x) => x.id === first));
  const old = me; assert.equal((await mem('password', { old: 'x', password: 'new-' + PASS })).status, 403); assert.equal((await mem('password', { old: a.password, password: 'new-' + PASS })).status, 200); assert.equal((await mem('me')).status, 200); jar = old; assert.equal((await call('member', { op: 'me' })).status, 401); jar = shop;
  const raw = JSON.stringify(await db.read('members')); assert.ok(!raw.includes(PASS)); const list = (await admin('load')).members; assert.equal(list.length, 2); assert.ok(!/pass|secret|hash/.test(JSON.stringify(list))); assert.ok(list.every((x) => x.key === true && x.google === false && x.gmail === ''));
  const id = list.find((x) => x.user === 'สมใจ99').id; assert.equal((await act(['memberPass', id, 'temp-1234'])).members.length, 2); assert.equal((await mem('me')).status, 401); assert.equal((await mem('login', { name: '0810000002', password: 'temp-1234' })).status, 200);
  assert.equal((await mem('remove')).status, 200); assert.equal((await mem('login', { name: '0810000002', password: 'temp-1234' })).status, 403);
  let last; for (let i = 0; i < 12; i++) last = await call('member', { op: 'login', name: '0800000001', password: 'เดา' + i }, { who: false }); assert.equal(last.status, 429);
});
test('Google: ใบปลอมไม่ผ่าน สมัครครั้งแรกถามเบอร์ เข้าซ้ำได้เลย และไม่ยึดบัญชีจากอีเมล', async () => {
  const CID = '123-abc.apps.googleusercontent.com', { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 }), evil = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey, real = globalThis.fetch;
  globalThis.fetch = async (u) => { assert.equal(String(u), 'https://www.googleapis.com/oauth2/v3/certs'); return new Response(JSON.stringify({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256' }] }), { headers: { 'cache-control': 'max-age=3600' } }); };
  const jwt = (over = {}, k = privateKey, head = { alg: 'RS256', kid: 'k1' }) => { const e = (x) => Buffer.from(JSON.stringify(x)).toString('base64url'), b = e(head) + '.' + e({ iss: 'https://accounts.google.com', aud: CID, sub: '777', email: 'g@example.com', email_verified: true, given_name: 'กู', family_name: 'เกิล', exp: Date.now() / 1000 + 600, ...over }); return b + '.' + sign('RSA-SHA256', Buffer.from(b), k).toString('base64url'); };
  const go = (credential, more) => call('member', { op: 'google', credential, ...more }, { who: false });
  assert.equal((await go(jwt())).status, 503); await act(['saveBrand', { google: CID }]); assert.ok((await pub()).text.includes(CID));
  for (const t of ['x', jwt({}, evil), jwt({ aud: 'other' }), jwt({ iss: 'evil' }), jwt({ exp: 1 }), jwt({}, privateKey, { alg: 'none', kid: 'k1' })]) assert.equal((await go(t)).status, 403);
  const n = await go(jwt()); assert.deepEqual([n.status, n.need.first, n.cookie], [200, 'กู', null]); assert.equal((await go(jwt(), { first: 'กู', last: 'เกิล', phone: '0800000001' })).error, 'phone-used');
  const m = await go(jwt(), { first: 'กู', last: 'เกิล', phone: '0810000077' }); assert.equal(m.me.email, 'g@example.com'); assert.equal(m.me.pass, false); assert.ok((await go(jwt())).cookie);
  assert.equal((await call('member', { op: 'login', name: 'g@example.com', password: '' }, { who: false })).status, 403);
  await call('member', { op: 'register', first: 'ง', last: 'จ', phone: '0810000078', user: 'own78', email: 'own@example.com', password: 'pw-' + PASS }, { who: false });
  assert.equal((await go(jwt({ sub: '888', email: 'own@example.com' }), { first: 'ง', last: 'จ', phone: '0810000079' })).error, 'email-used');
  const shop = jar; jar = (await call('member', { op: 'login', name: 'own@example.com', password: 'pw-' + PASS }, { who: false })).cookie.split(';')[0]; assert.equal((await call('member', { op: 'link', credential: jwt() })).status, 409); assert.equal((await call('member', { op: 'link', credential: jwt({ sub: '888', email: 'own@example.com' }) })).me.google, 'own@example.com'); jar = shop;
  assert.equal((await go(jwt({ sub: '888' }))).me.phone, '0810000078');
  // ทีมงานด้วย Gmail: เข้าได้เมื่อ Google ยืนยันอีเมลนั้นเท่านั้น
  const t = { name: 'เมย์', gmail: 'May.Staff@gmail.com', can: ['orders'] }, G = (e, over) => jwt({ sub: 's1', email: e, ...over });
  for (const [x, e] of [[{ gmail: 'may@example.com' }, 'gmail'], [{ gmail: '' }, 'user'], [{ can: [] }, 'can'], [{ user: 'may01' }, 'weak']]) assert.equal((await admin('staffSave', { ...t, ...x })).error, e);
  const st = (await admin('staffSave', t)).staff.find((x) => x.name === 'เมย์'); assert.deepEqual([st.gmail, st.user], ['may.staff@gmail.com', '']); assert.equal((await admin('staffSave', { ...t, name: 'อีกคน', gmail: 'maystaff@gmail.com' })).error, 'gmail-used');
  assert.ok((await go(G('may.staff@gmail.com', { email_verified: false }))).need); assert.ok((await go(G('other@gmail.com'))).need); assert.equal((await go(G('may.staff@gmail.com', {}), undefined)).office, true); assert.equal((await go(jwt({ sub: 's1', email: 'may.staff@gmail.com' }, evil))).status, 403);
  await call('member', { op: 'register', first: 'ป', last: 'ล', phone: '0810000080', user: 'fake80', email: 'may.staff@gmail.com', password: 'pw-' + PASS }, { who: false }); const fake = await call('member', { op: 'login', name: 'may.staff@gmail.com', password: 'pw-' + PASS }, { who: false }); assert.ok(fake.me && !fake.office && !/ez=/.test(fake.cookie));
  for (const p of ['', undefined, 'x']) assert.equal((await call('admin', { op: 'login', name: 'may.staff@gmail.com', password: p }, { who: false })).status, 403);
  const own = jar; jar = ''; await call('member', { op: 'google', credential: G('maystaff@gmail.com') }); let d = await admin('load'), mine = jar; assert.deepEqual([d.me.owner, d.me.can, d.me.name], [false, ['orders'], 'เมย์']); assert.equal((await admin('staff')).status, 403);
  jar = own; await admin('staffSave', { ...t, id: st.id, can: ['chat'] }); jar = mine; d = await admin('load'); assert.deepEqual(d.me.can, ['chat']);
  jar = own; await admin('staffSave', { ...t, id: st.id, gmail: 'new@gmail.com' }); jar = mine; assert.equal((await admin('load')).status, 401); jar = own; assert.ok((await go(G('may.staff@gmail.com'))).need);
  // มีบัญชีลูกค้าด้วย Google อยู่แล้ว เข้าได้ทั้งสองอย่าง และบัญชีลูกค้าไม่หายเมื่อเลิกเป็นทีมงาน
  await admin('staffSave', { ...t, id: st.id, gmail: 'both@gmail.com' }); await go(jwt({ sub: 's2', email: 'both@gmail.com' }), { first: 'ส', last: 'ง', phone: '0810000081' }); const both = await go(jwt({ sub: 's2', email: 'both@gmail.com' })); assert.ok(both.office && both.me.phone === '0810000081' && /ez=.*em=/.test(both.cookie));
  await admin('staffRemove', { id: st.id }); const after = await go(jwt({ sub: 's2', email: 'both@gmail.com' })); assert.ok(after.me && !after.office); globalThis.fetch = real;
});
test('ข้อความมีรูป: เก็บเป็นไฟล์ ไฟล์แปลกไม่รับ', async () => {
  const key = randomBytes(24).toString('base64url'), png = 'data:image/png;base64,' + Buffer.from('89504e470d0a1a0a01', 'hex').toString('base64'), r = await call('chat', { op: 'say', key, text: '', img: png }, { who: false });
  assert.equal(r.status, 200); assert.match(r.m[0].img, /^i\/[0-9a-f]{32}\.png$/); assert.equal((await call('chat', { op: 'say', key, text: 'x', img: 'data:text/html;base64,AAAA' }, { who: false })).status, 400);
});
test('แก้พร้อมกันไม่มีอะไรหาย', async () => {
  await Promise.all([1, 2, 3, 4, 5, 6].map((i) => act(['saveProduct', 'zezade', { ['k' + i]: i }]))); const p = (await db.read('shop')).products.zezade; for (const i of [1, 2, 3, 4, 5, 6]) assert.equal(p['k' + i], i);
});
test('คำนำหน้าและรูปโปรไฟล์: เก็บ เปลี่ยน ลบ รูปเก่าหายจริง วันละ 5 ครั้ง', async () => {
  const shop = jar, png = 'data:image/png;base64,' + Buffer.from('ภาพ').toString('base64'); let me = ''; const mem = async (op, more = {}) => { jar = me; const r = await call('member', { op, ...more }); me = jar; jar = shop; return r; };
  const has = async (p) => (await api.img.fetch(new Request('http://x/api/img?name=' + p.slice(2)))).status === 200;
  const r = await mem('register', { title: 'นางสาว', first: 'รูป', last: 'ทดสอบ', phone: '0810000577', user: 'photo77', email: 'photo77@example.com', password: 'pw-' + PASS }); assert.equal(r.me.title, 'นางสาว');
  assert.equal((await mem('photo', { img: 'data:image/svg+xml;base64,AAAA' })).status, 400);
  const a = (await mem('photo', { img: png })).me.photo, b = (await mem('photo', { img: png })).me.photo; assert.notEqual(a, b); assert.equal(await has(a), false); assert.equal(await has(b), true);
  const x = (await admin('load')).members.find((m) => m.phone === '0810000577'); assert.deepEqual([x.name, x.photo], ['นางสาวรูป ทดสอบ', b]);
  for (let i = 0; i < 3; i++) assert.equal((await mem('photo', { img: png })).status, 200); assert.equal((await mem('photo', { img: png })).status, 429);
  const c = (await mem('me')).me.photo; assert.equal((await mem('photo', { img: '' })).me.photo, ''); assert.equal(await has(c), false); assert.equal((await mem('remove')).status, 200);
});
const buy = (over) => form({ items: [{ pid: 'chimi-ok', vid: S.product('chimi-ok').variants[0].id, qty: 1 }], ...over });
test('ต้องเป็นสมาชิกก่อนสั่งซื้อ: เปิดปิดได้จากหลังบ้าน ที่อยู่ต้องมีเสมอ', async () => {
  const shop = jar; await act(['saveBrand', { membersOnly: true }]); assert.ok((await pub()).text.includes('membersOnly'));
  const no = await call('order', buy(), { who: false }); assert.deepEqual([no.status, no.error], [403, 'member']);
  jar = ''; await call('member', { op: 'register', title: 'นาย', first: 'ก', last: 'ข', phone: '0810000578', user: 'u0810000578', email: '0810000578@example.com', password: 'pw-' + PASS });
  assert.equal((await call('order', buy({ address: null }))).status, 400); assert.equal((await call('order', buy())).status, 200); jar = shop;
  await act(['saveBrand', { membersOnly: false }]); assert.equal((await call('order', buy(), { who: false })).status, 200); assert.equal((await call('order', buy({ address: null }), { who: false })).status, 400);
});
test('รอบสั่งซื้อและบัญชี: หนึ่งคำสั่งซื้ออยู่ได้รอบเดียว ยอดไม่หลุดไปหน้าร้าน', async () => {
  const o = (await call('order', buy(), { who: false })).order, round = (id) => ({ id, at: new Date().toISOString(), status: 'ordered', source: '', orders: [o.id], items: [{ pid: 'neo-sci', vid: '1', name: 'x', label: 'y', qty: 2, cost: 641973.5 }], ship: 30, paid: null, note: '' });
  assert.equal((await act(['saveRound', round('aaaaaaaaaaaa')])).book.rounds.length, 1); assert.equal((await act(['saveRound', round('bbbbbbbbbbbb')])).book.rounds.length, 1);
  const b = (await act(['saveEntry', { id: 'cccccccccccc', day: '2027-01-01', dir: 'out', cat: 'กล่อง', amount: 120, note: '' }], ['saveSource', { id: 'dddddddddddd', name: 'ต้นทางลับ', contact: '', note: '' }])).book; assert.equal(b.ledger[0].amount, 120); assert.equal(b.sources.length, 1);
  assert.ok(!/641973|ต้นทางลับ/.test((await pub()).text)); assert.equal((await act(['removeRound', 'aaaaaaaaaaaa'])).book.rounds.length, 0); assert.equal((await act(['saveRound', round('bbbbbbbbbbbb')])).book.rounds.length, 1);
});
test('ราคาส่งจากค่า COSTS: เห็นเฉพาะคนที่มีสิทธิ์ ไม่ถูกบันทึกและไม่ออกทางอื่น', async () => {
  const owner = jar, secret = /73190[123]|tiers/; process.env.COSTS = JSON.stringify({ 'chimi-ok/1': [731901, 731902, 731903], 'bad key': [1, 2, 3], 'k5-2/20': [1] });
  const l = await admin('load'); assert.deepEqual(l.shop.tiers, { 'chimi-ok/1': [731901, 731902, 731903] });
  const r = await act(['saveCosts', { 'k5-capsule/60': 5 }]); assert.deepEqual(r.shop.tiers, l.shop.tiers); assert.ok(!secret.test(JSON.stringify(await db.read('shop')))); await act(['saveCosts', { 'k5-capsule/60': null }]);
  const f = form({ items: [{ pid: 'chimi-ok', vid: '1', qty: 2 }] }), who = { who: false }; jar = '';
  for (const x of [await pub(), await call('order', f, who), await call('track', { list: [{ id: f.id, phone: '0800000001' }] }, who), await admin('load'), await admin('state')]) assert.ok(!secret.test(JSON.stringify(x)));
  jar = owner; const s = { name: 'ก้อย', user: 'koi01', password: 'st-' + PASS }; let id;
  for (const [can, see] of [[['products', 'orders', 'settings'], false], [['buy'], true]]) {
    jar = owner; id = (await admin('staffSave', { ...s, id, can })).staff.find((x) => x.user === 'koi01').id;
    jar = ''; assert.equal((await call('admin', { op: 'login', name: 'koi01', password: s.password })).status, 200); assert.equal(secret.test(JSON.stringify(await admin('load'))), see);
  }
  jar = owner; await admin('staffRemove', { id }); await act(['removeOrders', [f.id]]); delete process.env.COSTS;
});
test('ทีมงาน: เห็นและทำได้เท่าที่ให้สิทธิ์ ลบแล้วเข้าไม่ได้', async () => {
  const shop = jar, s = { name: 'แพร', user: 'Prae01', password: 'st-' + PASS, can: ['orders'] };
  for (const [k, v] of [['user', 'admin'], ['password', 'สั้น'], ['can', []], ['name', '']]) assert.equal((await admin('staffSave', { ...s, [k]: v })).status, 400, k);
  const l = (await admin('staffSave', s)).staff; assert.equal(l.length, 1); assert.ok(!/pass/.test(JSON.stringify(l))); assert.equal((await admin('staffSave', s)).status, 409);
  jar = ''; assert.equal((await call('admin', { op: 'login', name: 'prae01', password: PASS })).status, 403); assert.equal((await call('admin', { op: 'login', name: 'prae01', password: s.password })).status, 200);
  const d = await admin('load'); assert.deepEqual(d.me.can, ['orders']); assert.equal(d.me.owner, false); assert.ok(d.orders && !d.members && !d.chat && !d.book && !d.notes); assert.ok(!/"cost/.test(JSON.stringify(d)));
  for (const op of [['saveBrand', { name: 'x' }], ['removeOrders', ['x']], ['saveRound', {}], ['memberRemove', 'x'], ['importAll', '{}']]) { const r = await act(op); assert.deepEqual([r.status, r.error], [403, 'can'], op[0]); }
  for (const op of ['staff', 'staffSave', 'staffRemove', 'password', 'logoutAll']) assert.equal((await admin(op, { id: l[0].id })).status, 403, op);
  const mine = jar; jar = shop; await admin('staffSave', { ...s, id: l[0].id, password: undefined, can: ['buy'] }); jar = mine; assert.ok((await admin('load')).book); jar = shop;
  assert.equal((await admin('staffRemove', { id: l[0].id })).staff.length, 0); jar = mine; assert.equal((await admin('load')).status, 401); jar = shop;
});
test('ประวัติการทำงาน: เซิร์ฟเวอร์จดเอง เจ้าของเห็นคนเดียว ไม่มีรหัสผ่าน ไม่ออกหน้าร้าน', async () => {
  const shop = jar, pw = 'log-' + PASS, get = async () => { const k = jar; jar = shop; const r = await admin('log'); jar = k; return r.log; }, top = async (a) => (await get()).find((e) => e.a === a);
  const id = (await admin('staffSave', { name: 'ฟ้า', user: 'fah01', password: pw, can: ['orders', 'chat', 'products', 'customers', 'settings', 'buy'] })).staff.find((x) => x.user === 'fah01').id;
  const key = randomBytes(24).toString('base64url'); await call('chat', { op: 'say', key, name: 'คุณเอ', text: 'สวัสดี' }, { who: false }); const o = (await call('order', buy(), { who: false })).order;
  const m = await call('member', { op: 'register', first: 'ลบ', last: 'ทิ้ง', phone: '0810000931', user: 'del931', email: 'del931@example.com', password: pw }, { who: false });
  jar = ''; await call('admin', { op: 'login', name: 'fah01', password: pw }); const fah = jar, mid = (await admin('load')).members.find((x) => x.phone === '0810000931').id;
  await act(['updateOrder', o.id, { status: 'paid' }]); await act(['updateOrder', o.id, { status: 'paid' }]); await act(['chatReply', key, 'ได้ค่ะ']); await act(['saveProduct', 'zezade', { name: 'ชื่อใหม่' }]); await act(['saveBrand', { pay: { bank: { no: '999-1' } } }]); await act(['saveCosts', { 'k5-capsule/60': 731999 }]);
  const last = await act(['memberPass', mid, 'temp-' + PASS], ['memberRemove', mid], ['chatRemove', key]); assert.equal(last.status, 200);
  for (const x of [await admin('load'), last, await act(['saveBrand', { hours: '9-17' }])]) assert.ok(!/"log":\[\{"t"/.test(JSON.stringify(x))); assert.equal((await admin('log')).status, 403); assert.equal((await admin('load')).shop.log, undefined);
  const e = await top('ยืนยันว่าได้รับเงินแล้ว'); assert.deepEqual([e.by, e.n, e.o, e.c[0]], [id, 'ฟ้า', o.id + ' ลูกค้าทดสอบ', ['สถานะ', 'รอร้านยืนยัน', 'ชำระเงินแล้ว']]); let l = await get(); assert.equal(l.filter((x) => x.o === e.o).length, 1);
  assert.deepEqual((await top('ตอบลูกค้าในเว็บ')).c, [['ข้อความ', 'ได้ค่ะ']]); assert.equal((await top('แก้สินค้า')).c[0][2], 'ชื่อใหม่'); assert.equal((await top('ลบแชทในเว็บ')).x, 1); assert.equal((await top('ลบบัญชีลูกค้า')).o, 'ลบ ทิ้ง'); assert.equal((await top('แก้ต้นทุน')).c[0][2], '฿731,999');
  assert.ok(l.some((x) => x.a === 'แก้ตั้งค่าร้าน' && x.c.some((c) => c[0] === 'เลขบัญชี' && c[2] === '999-1'))); assert.ok(l.some((x) => x.a === 'เพิ่มทีมงาน' && x.by === 'own'));
  // ลูกค้าทักหรือสั่งเพิ่ม ประวัติไม่หาย
  const n = l.length; await call('chat', { op: 'say', key: randomBytes(24).toString('base64url'), text: 'x' }, { who: false }); await call('order', buy(), { who: false }); l = await get(); assert.equal(l.length, n);
  assert.ok(!JSON.stringify(l).includes(PASS)); for (const f of ['shop', 'auth', 'members']) assert.ok(!JSON.stringify((await db.read(f)).log || []).match(/"salt"|"hash"/));
  assert.ok(!/731999|731,999|ยืนยันว่าได้รับ|"log"/.test((await pub()).text)); assert.ok(!JSON.stringify(await call('track', { list: [{ id: o.id, phone: '0800000001' }] }, { who: false })).includes('ฟ้า'));
  jar = shop; await act(['removeOrders', [o.id]]); const d = await top('ลบคำสั่งซื้อ'); assert.deepEqual([d.by, d.x, d.c[0][1]], ['own', 1, 'ชำระเงินแล้ว']); await act(['saveCosts', { 'k5-capsule/60': null }], ['resetProduct', 'zezade']); await admin('staffRemove', { id }); assert.equal((await top('ลบทีมงาน')).o, 'ฟ้า'); assert.ok((await get()).some((x) => x.n === 'ฟ้า'));
  const { line } = await import('../server/log.js'); await line({ id: 'zz', name: 'พลอย' }, 'ตอบลูกค้าใน LINE', 'คุณบี', [['ข้อความ', 'ค่ะ']]); await line({ id: 'zz', name: 'พลอย' }, 'ลบแชท LINE จากหลังร้าน', 'คุณบี', [], 1); assert.deepEqual((await get()).filter((x) => x.by === 'zz').map((x) => x.c ? x.c[0][1] : x.x).sort(), [1, 'ค่ะ'].sort());
});
test('แดชบอร์ดเปิดปิดได้ทีละคน ปิดแล้วไม่ได้ตัวเลข เปิดอย่างเดียวไม่เห็นข้อมูลลูกค้า', async () => {
  const shop = jar, s = { name: 'นุ่น', user: 'noon01', password: 'st-' + PASS }; await call('order', buy(), { who: false }); let id;
  for (const [can, f] of [[['dash'], (t, d) => Object.values(d.orders).flat().length && /"total"/.test(t) && !/0800000001|ถนนทดสอบ/.test(t)], [['products'], (t, d) => !Object.values(d.orders).flat().length], [['orders'], (t, d) => !d.me.can.includes('dash')], [['dash', 'orders'], (t, d) => d.me.can.includes('dash') && /0800000001/.test(t)]]) {
    jar = shop; id = (await admin('staffSave', { ...s, id, can })).staff.find((x) => x.user === 'noon01').id; jar = ''; await call('admin', { op: 'login', name: 'noon01', password: s.password }); const d = await admin('load'); assert.ok(f(JSON.stringify(d), d), can.join());
  }
  jar = shop; await db.update('auth', (a) => { a.staff.forEach((x) => { delete x.d; if (x.id === id) x.can = ['orders']; }); return a; }); assert.deepEqual((await (await import('../server/auth.js')).account(true)).staff.find((x) => x.id === id).can, ['orders']); assert.deepEqual((await admin('staff')).staff.find((x) => x.id === id).can, ['dash', 'orders']); await admin('staffRemove', { id });
});
test('รหัสผ่าน: เปลี่ยน ออกทุกเครื่อง เดารัว ๆ ถูกหยุด และไม่เก็บรหัสตรง ๆ', async () => {
  const old = jar; assert.equal((await admin('password', { old: 'ผิดแน่นอน', password: PASS + 'x' })).status, 403); assert.equal((await admin('password', { old: PASS, password: PASS + 'x' })).status, 200); const now = jar; assert.notEqual(now, old); assert.equal((await admin('load')).status, 200);
  jar = old; assert.equal((await admin('load')).status, 401); jar = now; await admin('logoutAll'); assert.equal((await admin('load')).status, 200);
  let last; for (let i = 0; i < 10; i++) last = await call('admin', { op: 'login', password: 'เดา' + i }, { who: false, from: '10.9.9.9' }); assert.equal(last.status, 429);
  assert.equal((await call('admin', { op: 'login', password: PASS + 'x' }, { who: false })).status, 200); assert.ok(!JSON.stringify(await db.read('auth')).includes(PASS)); assert.ok(readdirSync(dir).includes('auth.json'));
});

test('ชื่อเจ้าของร้าน: เปลี่ยนได้ เข้าจากช่องลูกค้าได้ ลูกค้าและพนักงานใช้ซ้ำไม่ได้', async () => {
  const shop = jar, sign = (name, password) => call('member', { op: 'login', name, password }, { who: false, from: '9.9.9.9' }), reg = (user) => call('member', { op: 'register', first: 'ก', last: 'ข', phone: '0810000912', user, email: 'own912@example.com', password: 'pw-' + PASS }, { who: false, from: '9.9.9.8' });
  assert.equal((await call('admin', { op: 'rename', user: 'ใครก็ได้' }, { who: false })).status, 401);
  for (const [u, n] of [['ab', 400], ['12345', 400], ['a b c', 400]]) assert.equal((await admin('rename', { user: u })).status, n, u);
  const r = await admin('rename', { user: ' Arita-Shop ' }); assert.equal(r.user, 'arita-shop'); assert.equal((await admin('load')).me.user, 'arita-shop');
  assert.equal((await reg('Arita-shop')).error, 'user-used'); for (const u of ['เจ้าของร้าน', 'Admin']) assert.equal((await reg(u)).status, 409); assert.equal((await admin('staffSave', { name: 'ก', user: 'arita-shop', password: 'pw-' + PASS, can: ['chat'] })).error, 'user-used');
  const m = await reg('som912'); assert.equal(m.status, 200); assert.equal((await admin('rename', { user: 'som912' })).error, 'user-used'); jar = m.cookie.split(';')[0]; assert.equal((await call('member', { op: 'save', first: 'ก', last: 'ข', phone: '0810000912', user: 'arita-shop', email: 'own912@example.com' })).error, 'user-used'); jar = shop;
  const s = await admin('staffSave', { name: 'พี', user: 'pee912', password: 'staff-' + PASS, can: ['chat'] }); assert.ok(s.staff.some((x) => x.user === 'pee912')); assert.equal((await admin('rename', { user: 'pee912' })).error, 'user-used');
  const p = await sign('pee912', 'staff-' + PASS); assert.equal(p.office, true); assert.match(p.cookie, /^ez=/); assert.equal((await sign('pee912', 'wrongwrong')).status, 403); assert.equal((await sign('เจ้าของร้าน', PASS)).status, 403);
  let last; for (let i = 0; i < 9; i++) last = await sign('arita-shop', 'เดารหัส' + i); assert.equal(last.status, 429);
});

test('ลืมรหัสผ่าน: ส่งลิงก์ทางอีเมล ใช้ได้ครั้งเดียว ไม่บอกว่าใครเป็นสมาชิก', async () => {
  const { existsSync, readFileSync } = await import('node:fs'), box = join(dir, 'outbox'), sent = () => (existsSync(box) ? readFileSync(box, 'utf8').trim().split('\n').map((x) => JSON.parse(x)) : []);
  const m = (b) => call('member', b, { who: false }), P = 'first-' + PASS, N = 'again-' + PASS;
  assert.equal((await m({ op: 'register', title: 'นาย', first: 'ลืม', last: 'รหัส', phone: '0810000555', user: 'luem55', email: 'luem@example.com', password: P })).status, 200);
  assert.equal((await m({ op: 'canmail' })).on, false); assert.equal((await m({ op: 'forgot', name: 'luem55' })).error, 'mail-off');
  assert.equal((await call('admin', { op: 'mailSave', user: 'shop@example.com', password: 'abcd' }, { who: false })).status, 401);
  assert.equal((await admin('mailSave', { user: 'shop@example.com', password: 'short' })).error, 'mail-pass'); assert.equal((await admin('mailSave', { user: 'shop@example.com', password: 'xxxx xxxx xxxx xxxx' })).error, 'mail-auth'); assert.equal((await admin('mail')).user, '');
  const s = await admin('mailSave', { user: 'shop@example.com', password: 'abcd efgh ijkl mnop' }); assert.equal(s.user, 'shop@example.com'); assert.ok(!JSON.stringify([s, await admin('mail'), await admin('load')]).includes('abcdefgh')); assert.equal(sent().length, 1);
  assert.equal((await m({ op: 'canmail' })).on, true); const no = await m({ op: 'forgot', name: 'nobody@example.com' }), yes = await m({ op: 'forgot', name: '081-000-0555' }); assert.deepEqual([no.status, no.ok], [yes.status, yes.ok]); assert.equal(sent().length, 2);
  const mail = sent()[1]; assert.equal(mail.to, 'luem@example.com'); const t = /#reset-([\w.-]+)/.exec(mail.text)[1];
  assert.equal((await m({ op: 'reset', token: t.slice(0, -2) + 'AA', password: N })).error, 'reset-old'); assert.equal((await m({ op: 'reset', token: t, password: 'สั้น' })).error, 'weak');
  const old = t.split('.'); old[1] = String(+old[1] + 1); assert.equal((await m({ op: 'reset', token: old.join('.'), password: N })).error, 'reset-old');
  const r = await m({ op: 'reset', token: t, password: N }); assert.equal(r.status, 200); assert.match(r.cookie, /^em=/); assert.equal((await m({ op: 'reset', token: t, password: P })).error, 'reset-old');
  assert.equal((await m({ op: 'login', name: 'luem55', password: P })).status, 403); assert.equal((await m({ op: 'login', name: 'luem55', password: N })).status, 200);
  for (let i = 0; i < 4; i++) assert.equal((await m({ op: 'forgot', name: 'luem55' })).status, 200); assert.equal(sent().length, 4, 'บัญชีเดียวได้ไม่เกินสามฉบับต่อชั่วโมง');
});

test('สถานะออนไลน์: เห็นเฉพาะร้าน และไม่อ่านเขียนที่เก็บข้อมูล', async () => {
  const { statSync, readdirSync: ls } = await import('node:fs'), shot = () => ls(dir, { recursive: true }).map((f) => f + statSync(join(dir, f)).mtimeMs).join(), shop = jar;
  const m = await call('member', { op: 'register', title: 'นาย', first: 'ออน', last: 'ไลน์', phone: '0810000777', user: 'online77', email: 'on77@example.com', password: 'online-' + PASS }, { who: false }), ck = m.cookie.split(';')[0], id = /em=(\w{16})/.exec(ck)[1];
  const here = async (c) => { jar = c; const r = await call('member', { op: 'here' }); jar = shop; return r; };
  const was = shot(), a = await here(ck), b = await here(ck); assert.deepEqual([a.status, a.ok, a.was, b.was], [200, true, false, true]); assert.equal(shot(), was);
  assert.equal((await here('')).ok, false); assert.equal((await here(ck.slice(0, -3) + 'AAA')).ok, false);
  const r = await admin('online'); assert.equal(r.status, 200); assert.ok(r.now - r.on[id] < 5000); assert.deepEqual(Object.keys(r.on), [id]);
  jar = ck; assert.equal((await admin('online')).status, 401); jar = shop; assert.ok(!Number.isNaN(Date.parse((await admin('load')).members.find((x) => x.id === id).at)));
});

test('สลิปและอีเมลใหม่: ต้องรู้เบอร์ แนบได้ 3 ครั้ง ลบแล้วรูปหาย อีเมลเดิมอยู่จนกว่าจะยืนยัน', async () => {
  const { existsSync, readFileSync } = await import('node:fs'), { slip } = { slip: (await import('../api/slip.js')).default }; api.slip = slip;
  const img = await slipPic(), f = buy(), o = await call('order', f, { who: false }); assert.equal(o.status, 200, o.error);
  const put = (x = {}) => call('slip', { id: f.id, phone: f.customer.phone, img, ...x }, { who: false }), find = async () => Object.values((await admin('load')).orders).flat().find((x) => x.id === f.id), at = (n) => existsSync(join(dir, 'img', n.slice(2)));
  assert.equal((await put({ phone: '0899999999' })).status, 404); assert.equal((await put({ img: 'x' })).status, 400); const r = await put(); assert.equal(r.status, 200); assert.deepEqual([r.order.slip, r.order.status], [true, 'new']);
  const one = (await find()).slip; assert.ok(at(one)); assert.equal((await put()).status, 200); const two = (await find()).slip; assert.ok(!at(one) && at(two)); await put(); assert.equal((await put()).error, 'slip-many');
  const three = (await find()).slip; assert.equal((await act(['updateOrder', f.id, { status: 'paid' }])).status, 200); assert.equal((await put()).error, 'slip-closed'); const ask = () => call('track', { list: [{ id: f.id, phone: f.customer.phone }] }, { who: false }); assert.deepEqual((await ask()).gone, []); await act(['removeOrders', [f.id]]); assert.ok(!at(three)); assert.deepEqual((await ask()).gone, [f.id]);
  const shop = jar, m = await call('member', { op: 'register', title: 'นาย', first: 'เมล', last: 'ใหม่', phone: '0810000778', user: 'mail778', email: 'a778@example.com', password: 'mail-' + PASS }, { who: false }), ck = m.cookie.split(';')[0];
  const as = async (b) => { jar = ck; const x = await call('member', b); jar = shop; return x; }, last = () => /#mail-([\w.-]+)/.exec(JSON.parse(readFileSync(join(dir, 'outbox'), 'utf8').trim().split('\n').at(-1)).text)[1];
  assert.equal((await as({ op: 'save', title: 'นาย', first: 'เมล', last: 'ใหม่', phone: '0810000778', user: 'mail778', email: 'hack@example.com' })).me.email, 'a778@example.com');
  assert.equal((await as({ op: 'mail-send', email: 'on77@example.com' })).error, 'email-used'); assert.equal((await as({ op: 'mail-send', email: 'b778@example.com' })).status, 200); assert.equal((await as({ op: 'me' })).me.email, 'a778@example.com');
  const t = last(), use = (token) => call('member', { op: 'mail-use', token }, { who: false }); assert.equal((await use(t.slice(0, -2) + 'AA')).error, 'mail-old'); assert.equal((await use(t)).email, 'b778@example.com'); assert.equal((await use(t)).error, 'mail-old');
  assert.ok((await admin('online')).v > 0); assert.equal((await as({ op: 'password', old: 'mail-' + PASS, password: 'new-' + PASS })).status, 200); const row = (await admin('load')).members.find((x) => x.user === 'mail778'); assert.equal(row.email, 'b778@example.com'); assert.ok(Date.parse(row.pw)); assert.ok(!JSON.stringify(row).includes(PASS));
});

test('โอนก่อนคำสั่งซื้อจึงเข้าหลังร้าน: ร้านไม่เห็นจนกว่าจะแนบสลิป ลูกค้ากลับมาดูได้ เก็บเงินปลายทางไม่รับ', async () => {
  const pay = (await call('admin', { op: 'load' })).shop.brand?.pay; await act(['saveBrand', { pay: { promptpay: { on: true, id: '0812345678', name: 'ก' }, bank: { on: false, bank: '', no: '', name: '' }, cod: { on: true } } }]);
  const f = buy({ pay: 'promptpay' }), ids = async () => Object.values((await admin('load')).orders).flat().map((x) => x.id), r = await call('order', f, { who: false }); assert.deepEqual([r.status, r.order.hold], [200, true], r.error);
  assert.ok(!(await ids()).includes(f.id)); const t = await call('track', { list: [{ id: f.id, phone: f.customer.phone }] }, { who: false }); assert.equal(t.orders[0].hold, true); assert.equal((await call('order', buy({ pay: 'cod' }), { who: false })).status, 409);
  const month = Object.values((await act(['updateOrder', f.id, { track: 'x' }])).orders).flat(); assert.ok(!month.some((x) => x.hold));
  const s = await call('slip', { id: f.id, phone: f.customer.phone, img: await slipPic() }, { who: false }); assert.equal(s.status, 200, s.error); assert.ok(!s.order.hold); assert.ok((await ids()).includes(f.id));
  if (pay) await act(['saveBrand', { pay }]);
});
test('ตรวจสลิป: ต้องมี QR ของสลิป ไม่ซ้ำ โอนหลังเวลาที่จอง อ่านไม่ชัดรับไว้ให้ร้านดู และไม่มีใครติดค้าง', async () => {
  const put = async (f, img) => call('slip', { id: f.id, phone: f.customer.phone, img }, { who: false }), make = async () => { const f = buy({ pay: 'promptpay' }), r = await call('order', f, { who: false }); assert.equal(r.status, 200, r.error); return f; }, all = async () => Object.values((await admin('load')).orders).flat(), find = async (f) => (await all()).find((x) => x.id === f.id);
  const pay = (await admin('load')).shop.brand?.pay; await act(['saveBrand', { pay: { promptpay: { on: true, id: '0812345678', name: 'ก' } } }]); const a = await make(), b = await make(), { QR } = open(null), day = (n) => new Date(Date.now() - n * 864e5);
  assert.equal((await put(a, await slipPic({ qr: null }))).error, 'slip-noqr'); assert.equal((await put(a, await slipPic({ qr: QR.promptPayPayload('0812345678', a.total) }))).error, 'slip-noqr', 'QR รับเงินของร้านไม่ใช่สลิป'); assert.equal((await put(a, await slipPic({ qr: mini('004', 'ABC123').slice(0, -1) + 'Z' }))).error, 'slip-noqr');
  const old = await put(a, await slipPic({ at: day(1) })); assert.equal(old.error, 'slip-old'); assert.equal(old.slipAt.slice(0, 10), thai(day(1)).slice(0, 10)); assert.ok(old.orderAt); assert.equal((await put(a, await slipPic({ at: new Date(Date.now() - 3 * 60e3) }))).error, 'slip-old', 'วันเดียวกันแต่ก่อนเวลาที่จอง');
  assert.equal((await put(a, await slipPic({ at: null, qr: mini('014', thai(day(2)).slice(0, 10).replace(/-/g, '') + 'abcd1234') }))).error, 'slip-old', 'วันที่ในเลขอ้างอิง'); assert.ok(!(await find(a)), 'ใบที่ไม่ผ่านไม่ถูกเก็บ ร้านยังไม่เห็น');
  const qr = mini('004', 'REF' + PASS), ok = await put(a, await slipPic({ qr })); assert.equal(ok.status, 200, ok.error); const o = await find(a); assert.deepEqual([o.sc.bank, o.sc.flags, o.slipN, o.status], ['กสิกรไทย', [], 1, 'new']); assert.match(o.sc.seen, /T\d\d:\d\d$/); assert.ok(!/"sc"|qrSave|REF/.test(JSON.stringify(ok)));
  assert.equal((await put(b, await slipPic({ qr }))).error, 'slip-used'); assert.equal((await put(a, await slipPic({ qr }))).status, 200, 'ใบเดิมกับคำสั่งซื้อเดิมส่งซ้ำได้'); await act(['removeOrders', [a.id]]); assert.equal((await put(b, await slipPic({ qr }))).error, 'slip-used', 'ลบคำสั่งซื้อแล้วสลิปยังใช้ซ้ำไม่ได้');
  assert.equal((await put(b, await slipPic({ at: null }))).status, 200); assert.deepEqual((await find(b)).sc.flags, ['time']);
  const f = await make();
  const save = () => call('slip', { op: 'qr', id: f.id, phone: f.customer.phone }, { who: false }), t1 = await save(); assert.match(t1.at, /:\d\d\.\d+Z$/); assert.equal((await save()).at, t1.at, 'กดซ้ำเวลาไม่เลื่อน'); assert.equal((await call('slip', { op: 'qr', id: f.id, phone: '0899999999' }, { who: false })).status, 404);
  assert.ok(!(await find(f))); await act(['takeOrder', f.id]); assert.equal((await find(f)).qrSave, t1.at); if (pay) await act(['saveBrand', { pay }]);
});
test('บริการตรวจสลิป: กุญแจไม่หลุด ผ่านทุกข้อเป็นชำระแล้วทันที ผิดบัญชีหรือก่อนเวลาไม่รับ บริการล่มยังรับไว้ให้ร้านตรวจ', async () => {
  const KEY = 'test-' + randomBytes(12).toString('hex'), web = globalThis.fetch, asked = []; let reply = {}, mode = 'ok';
  globalThis.fetch = async (u, o) => { asked.push([String(u), o.headers.Authorization, o.body]); if (mode === 'down') throw new Error('net'); if (String(u).endsWith('/info')) return new Response(JSON.stringify(o.headers.Authorization === 'Bearer ' + KEY ? { success: true, data: { application: { quota: { remaining: 42 } } } } : { success: false, error: { code: 'INVALID_API_KEY' } }), { status: o.headers.Authorization === 'Bearer ' + KEY ? 200 : 401 }); return reply.code ? new Response(JSON.stringify({ success: false, error: { code: reply.code } }), { status: 404 }) : new Response(JSON.stringify({ success: true, data: reply }), { status: 200 }); };
  const say = (amount, over = {}) => ({ matchedAccount: null, rawSlip: { date: new Date(over.at || Date.now()).toISOString(), amount: { amount }, sender: { account: { name: { th: 'นาย ผู้โอน ท.' } } }, receiver: { account: { name: { th: 'ร้าน ก.' }, proxy: { type: 'MSISDN', account: over.to || 'xxx-xxx-5678' } } } } });
  try {
    const pay = (await admin('load')).shop.brand?.pay; await act(['saveBrand', { pay: { promptpay: { on: true, id: '0812345678', name: 'ก' }, bank: { on: false } } }]);
    assert.equal((await admin('slipKeySave', { key: 'wrong-key-wrong-key' })).error, 'slip-key'); assert.equal((await admin('slipKey')).on, false); const r = await admin('slipKeySave', { key: KEY }); assert.deepEqual([r.on, r.left], [true, 42], r.error); assert.ok(!JSON.stringify([r, await admin('slipKey'), await admin('load'), await admin('log')]).includes(KEY));
    const put = async (x, pic) => { const f = buy({ pay: 'promptpay' }); assert.equal((await call('order', f, { who: false })).status, 200); reply = typeof x === 'function' ? x(f) : x; return [f, await call('slip', { id: f.id, phone: f.customer.phone, img: pic || (await slipPic({ at: null })) }, { who: false })]; }, find = async (f) => Object.values((await admin('load')).orders).flat().find((x) => x.id === f.id);
    let [f, s] = await put((f) => say(f.total)); assert.deepEqual([s.status, s.order.status], [200, 'paid'], s.error); assert.equal((await find(f)).sc.svc.from, 'นาย ผู้โอน ท.'); assert.ok(!JSON.stringify(s).includes('ผู้โอน')); assert.ok((await admin('log')).log.some((e) => e.n === 'ระบบตรวจสลิป' && e.o.includes(f.id))); assert.deepEqual(Object.keys(JSON.parse(asked.at(-1)[2])).sort(), ['matchAccount', 'payload']);
    [f, s] = await put((f) => say(f.total - 1)); assert.deepEqual([s.status, s.order.status], [200, 'new']); assert.deepEqual((await find(f)).sc.flags, ['less']);
    [f, s] = await put((f) => say(f.total, { to: 'xxx-xxx-9999' })); assert.equal(s.error, 'slip-to'); [f, s] = await put((f) => say(f.total, { at: Date.now() - 2 * 60e3 })); assert.equal(s.error, 'slip-old'); [f, s] = await put({ code: 'SLIP_NOT_FOUND' }); assert.equal(s.error, 'slip-fake'); assert.ok(!(await find(f)));
    [f, s] = await put({ code: 'SLIP_PENDING' }); assert.equal(s.order.status, 'new'); assert.ok((await find(f)).sc.flags.includes('wait')); reply = say(f.total); const again = Object.values((await admin('slipAgain', { id: f.id })).orders).flat().find((x) => x.id === f.id); assert.deepEqual([again.status, again.sc.flags], ['paid', []]);
    mode = 'down'; [f, s] = await put({}); assert.deepEqual([s.status, s.order.status], [200, 'new']); assert.ok((await find(f)).sc.flags.includes('down')); mode = 'ok'; assert.equal((await admin('slipKeyDrop')).on, false); assert.equal(await db.read('slipkey'), null); if (pay) await act(['saveBrand', { pay }]);
  } finally { globalThis.fetch = web; }
});
test('ลูกค้าลบบัญชี: เคยซื้อเก็บชื่อและช่องทางติดต่อ ไม่เคยซื้อหรือยกเลิกหมดแล้วหายทั้งหมด', async () => {
  const shop = jar, people = async () => { const was = jar; jar = shop; const r = await admin('load'); jar = was; return r.members; }, asShop = async (...o) => { const was = jar; jar = shop; const r = await act(...o); jar = was; return r; };
  const P = 'gone-' + randomBytes(5).toString('hex'), me = (n) => ({ op: 'register', title: 'นาย', first: 'ลา' + n, last: 'แล้ว', phone: '081000550' + n, user: 'gone55' + n, email: `gone${n}@example.com`, password: P });
  const join = async (n) => { jar = ''; const r = await call('member', me(n)); assert.equal(r.status, 200, r.error); }, order = async (n) => { const f = buy({ customer: { name: 'ลา แล้ว', phone: '081000550' + n } }), r = await call('order', f); assert.equal(r.status, 200, r.error); return f.id; };
  await asShop(['saveBrand', { pay: { promptpay: { on: false }, bank: { on: false }, cod: { on: false } } }]);
  await join(1); const id = await order(1); assert.deepEqual(Object.keys(await call('member', { op: 'remove' })).sort(), ['cookie', 'ok', 'status']);
  const m = (await people()).find((x) => x.phone === '0810005501'); assert.ok(m.gone); assert.equal(m.email, 'gone1@example.com'); assert.deepEqual([m.user, m.pw, m.photo, m.google], ['', '', '', false]);
  const raw = (await db.read('members')).past.find((x) => x.id === m.id); assert.deepEqual(Object.keys(raw).sort(), ['at', 'email', 'first', 'gone', 'id', 'last', 'phone', 'title']);
  jar = ''; for (const name of ['0810005501', 'gone551', 'gone1@example.com']) assert.equal((await call('member', { op: 'login', name, password: P })).status, 403);
  await join(1); assert.equal((await call('member', { op: 'orders' })).orders.length, 0); assert.equal((await people()).filter((x) => x.phone === '0810005501').length, 2);
  await join(2); await call('member', { op: 'remove' }); assert.ok(!JSON.stringify(await db.read('members')).includes('0810005502'));
  await join(3); await asShop(['updateOrder', await order(3), { status: 'cancel' }]); await call('member', { op: 'remove' }); assert.ok(!JSON.stringify(await db.read('members')).includes('0810005503'));
  await asShop(['memberRemove', m.id], ['removeOrders', [id]]); assert.ok(!(await people()).some((x) => x.id === m.id)); jar = shop;
});
test('ตัวอ่านสลิปตรวจตัวเองได้', async () => { const f = (await import('../api/slip.js')).default.fetch, r = await (await f(new Request('http://shop.test/api/slip'))).json(); assert.deepEqual([r.qr, r.time], [true, true]); assert.equal((await f(new Request('http://shop.test/api/slip?x=1'))).status, 400); });
test('vercel.json: includeFiles ยาวเกิน 256 ตัวอักษรแล้ว Vercel ไม่รับทั้งเว็บ', async () => {
  const { existsSync, readFileSync } = await import('node:fs'), glob = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')).functions['api/*.js'].includeFiles; assert.ok(glob.length <= 256, String(glob.length));
  assert.ok(existsSync(new URL('../node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm', import.meta.url)));
});
