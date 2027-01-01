// ทดสอบเซิร์ฟเวอร์กับโฟลเดอร์ชั่วคราว: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'shop-')), token = randomBytes(24).toString('base64url'), PASS = randomBytes(9).toString('hex');
process.env.SHOP_DB = dir; process.env.SHOP_SETUP = join(dir, 'setup.json');
writeFileSync(process.env.SHOP_SETUP, JSON.stringify({ hash: createHash('sha256').update(token).digest('hex'), until: '2099-01-01' }));
const api = Object.fromEntries(await Promise.all(['published', 'order', 'track', 'admin', 'img', 'chat'].map(async (n) => [n, (await import(`../api/${n}.js`)).default])));
const { open, thai } = await import('../server/logic.js'), db = await import('../server/db.js');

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
  await act(['updateOrder', f.id, { status: 'shipped', track: 'TH1' }]); assert.equal((await call('track', { list: [{ id: f.id, phone: '0800000001' }] })).orders[0].track, 'TH1');
});
test('แก้สินค้าแล้วลูกค้าเห็น ไม่มีต้นทุนหรือจำนวนสต็อกในไฟล์ที่เปิดดูได้', async () => {
  const p = S.product('neo-sci'), vars = JSON.parse(JSON.stringify(p.variants)); vars[0].price = 777; vars[0].stock = 3;
  await act(['saveProduct', 'neo-sci', { variants: vars }], ['saveBrand', { name: 'ร้านทดสอบ' }]);
  const x = await pub(); assert.equal(x.PUBLISHED.products['neo-sci'].variants[0].price, 777); assert.equal(x.PUBLISHED.brand.name, 'ร้านทดสอบ'); assert.ok(!/cost|"stock"|askDone|auth|secret/.test(x.text)); assert.equal(x.ONLINE.down, undefined);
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
test('แก้พร้อมกันไม่มีอะไรหาย', async () => {
  await Promise.all([1, 2, 3, 4, 5, 6].map((i) => act(['saveProduct', 'zezade', { ['k' + i]: i }]))); const p = (await db.read('shop')).products.zezade; for (const i of [1, 2, 3, 4, 5, 6]) assert.equal(p['k' + i], i);
});
test('รหัสผ่าน: เปลี่ยน ออกทุกเครื่อง เดารัว ๆ ถูกหยุด และไม่เก็บรหัสตรง ๆ', async () => {
  const old = jar; assert.equal((await admin('password', { old: 'ผิดแน่นอน', password: PASS + 'x' })).status, 403); assert.equal((await admin('password', { old: PASS, password: PASS + 'x' })).status, 200); const now = jar; assert.notEqual(now, old); assert.equal((await admin('load')).status, 200);
  jar = old; assert.equal((await admin('load')).status, 401); jar = now; await admin('logoutAll'); assert.equal((await admin('load')).status, 200);
  let last; for (let i = 0; i < 10; i++) last = await call('admin', { op: 'login', password: 'เดา' + i }, { who: false, from: '10.9.9.9' }); assert.equal(last.status, 429);
  assert.equal((await call('admin', { op: 'login', password: PASS + 'x' }, { who: false })).status, 200); assert.ok(!JSON.stringify(await db.read('auth')).includes(PASS)); assert.ok(readdirSync(dir).includes('auth.json'));
});
