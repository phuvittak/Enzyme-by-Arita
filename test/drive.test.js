// เก็บสลิปและลงบัญชีใน Google Drive ทดสอบกับ Google จำลอง (test/google-kit.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'shop-')), token = randomBytes(24).toString('base64url'), PASS = randomBytes(9).toString('hex');
process.env.SHOP_DB = dir; process.env.SHOP_SETUP = join(dir, 'setup.json'); process.env.COSTS = '{"chimi-ok/1":[70,60,50]}';
writeFileSync(process.env.SHOP_SETUP, JSON.stringify({ hash: createHash('sha256').update(token).digest('hex'), until: '2099-01-01' }));
const api = Object.fromEntries(await Promise.all(['order', 'admin', 'slip'].map(async (n) => [n, (await import(`../api/${n}.js`)).default])));
const { slipPic } = await import('./slip-kit.js'), { fakeGoogle } = await import('./google-kit.js'), { open, thai } = await import('../server/logic.js'), { S } = open(null), g = fakeGoogle(); test.after(() => g.back());

let jar = '', ip = 0;
async function call(name, body, who = true) {
  const r = await api[name].fetch(new Request('https://shop.test/api/' + name, { method: 'POST', headers: { host: 'shop.test', origin: 'https://shop.test', 'content-type': 'application/json', 'x-real-ip': '10.0.0.' + ++ip, ...(who && jar ? { cookie: jar } : {}) }, body: JSON.stringify(body) }));
  const c = r.headers.get('set-cookie'); if (c && who) jar = c.split(';')[0]; return { status: r.status, ...(await r.json()) };
}
const admin = (op, more) => call('admin', { op, ...more }), act = (...ops) => admin('do', { ops: ops.map(([fn, ...args]) => ({ fn, args })) }), step = (id, status) => act(['updateOrder', id, { status }]);
async function order(name = 'ลูกค้าทดสอบ', slip = true) {
  const items = [{ pid: 'chimi-ok', vid: '1', qty: 2 }], f = { id: S.newId(new Date(thai().slice(0, 19))), items, total: S.quote(items, 'ship', 'ขอนแก่น').total, customer: { name, phone: '0800000001' }, fulfil: 'ship', address: { detail: '1 ถนนทดสอบ', subdistrict: 'ในเมือง', district: 'เมืองขอนแก่น', province: 'ขอนแก่น', zip: '40000' }, pay: 'promptpay', note: '' };
  const r = await call('order', f, false); assert.equal(r.status, 200, r.error); if (slip) { const s = await call('slip', { id: f.id, phone: f.customer.phone, img: await slipPic() }, false); assert.equal(s.status, 200, s.error); } return f;
}
const row = (id) => g.sheet('รายรับ').filter((r) => r && r[1] === id), one = (id) => { const l = row(id); assert.equal(l.length, 1, 'ต้องมีแถวเดียว'); return l[0]; }, uploads = () => g.log.filter(([, u]) => u.includes('/upload/')).length, save = (more) => admin('gdSave', { code: g.code, secret: g.secret, ...more }), err = async () => (await admin('load')).gd.err;
let first;

test('ยังไม่เชื่อม: กดเงินเข้าแล้วได้ตามปกติและไม่คุยกับ Google', async () => {
  await admin('setup', { token, password: PASS }); await act(['saveBrand', { google: '123-abc.apps.googleusercontent.com', pay: { promptpay: { on: true, id: '0812345678', name: 'ก' } } }]);
  first = await order(); await step(first.id, 'paid'); assert.equal(g.log.length, 0); assert.deepEqual([(await admin('gd')).on, (await admin('load')).gd.on], [false, false]); assert.equal((await admin('gdFill')).error, 'gd-off');
});
test('เชื่อม: รหัสผิดไม่รับ เชื่อมแล้วเก็บของเดิมให้ครบ กุญแจไม่หลุด', async () => {
  assert.equal((await save({ secret: 'GOCSPX-wrong-wrong-wrong' })).error, 'gd-secret'); assert.equal((await save({ secret: '' })).error, 'gd-secret'); assert.equal((await save({ code: '4/0old-code-old' })).error, 'gd-code');
  g.more = { scope: 'openid' }; assert.equal((await save()).error, 'gd-scope'); g.more = {}; g.origin = 'postmessage'; const r = await save(); assert.equal(r.status, 200, r.error); assert.deepEqual([r.on, r.email, r.until], [true, g.email, '']); g.origin = '';
  const f = await admin('gdFill'); assert.deepEqual([f.left, f.err], [0, null]); assert.match(f.sheet, /^https:\/\/docs\.google\.com\/spreadsheets\/d\/file\d+\/edit$/);
  const r1 = one(first.id), money = first.total - 50; assert.deepEqual(r1.slice(1, 12), [first.id, 'ลูกค้าทดสอบ', S.product('chimi-ok').name + ' ' + [S.product('chimi-ok').variants[0].group, S.product('chimi-ok').variants[0].label].filter(Boolean).join(' ') + ' × 2', 2, money, 50, first.total, 140, money - 140, 'ชำระเงินแล้ว', 'นับ']); assert.match(r1[12], /^=HYPERLINK\("https:\/\/drive\.google\.com\/file\/d\/file\d+\/view","เปิดสลิป"\)$/);
  const day = thai().slice(0, 10), [s] = g.named(new RegExp(first.id)); assert.equal(s.name, `${+day.slice(0, 4) + 543}${day.slice(4)} ${first.id} ${first.total.toLocaleString('en-US')} บาท.jpg`);
  const o = Object.values((await admin('load')).orders).flat().find((x) => x.id === first.id); assert.deepEqual(s.body, readFileSync(join(dir, 'img', o.slip.slice(2))), 'รูปต้องตรงทุกไบต์');
  const sum = g.sheet('สรุปรายเดือน'); assert.equal(sum[1][0], 'รวมทั้งหมด'); assert.ok(sum[2][0].endsWith(String(+day.slice(0, 4) + 543))); assert.match(sum[2][2], /^=SUMIFS\('รายรับ'!\$H:\$H/);
  const all = JSON.stringify([r, f, await admin('gd'), await admin('load'), await admin('log')]); for (const k of [g.secret, g.token, g.code, 'access_token']) assert.ok(!all.includes(k));
});
test('กดขั้นต่อไปรัว ๆ แถวเดิมเปลี่ยนตาม สลิปไม่ซ้ำ ยกเลิกแล้วไม่นับ', async () => {
  const f = await order('=IMPORTXML("http://evil.test","//a")'), n = uploads(); assert.equal(row(f.id).length, 0, 'ยังไม่กดเงินเข้าแล้ว ต้องยังไม่ลงบัญชี');
  await step(f.id, 'paid'); await Promise.all([step(f.id, 'packing'), act(['updateOrder', first.id, { status: 'packing' }])]); assert.equal(one(f.id)[10], 'เตรียมจัดส่ง'); assert.equal(one(first.id)[10], 'เตรียมจัดส่ง'); await step(f.id, 'shipped'); assert.equal(one(f.id)[10], 'จัดส่งแล้ว'); assert.equal(uploads(), n + 1);
  const sent = g.log.filter(([, u]) => u.endsWith(':batchUpdate')).map((x) => x[2]).join(''); assert.ok(sent.includes('"stringValue":"=IMPORTXML') && !sent.includes('"formulaValue":"=IMPORTXML'), 'ชื่อลูกค้าต้องไม่กลายเป็นสูตร');
  await step(f.id, 'cancel'); assert.deepEqual(one(f.id).slice(10, 12), ['ยกเลิก', 'ไม่นับ']); assert.match(one(f.id)[12], /^=HYPERLINK/);
  await act(['removeOrders', [f.id]]); assert.deepEqual(one(f.id).slice(10, 12), ['ลบจากระบบแล้ว', 'ไม่นับ']); const k = g.log.length; await act(['updateOrder', first.id, { track: 'TH1' }]); assert.equal(g.log.length, k, 'แก้แค่เลขพัสดุไม่ต้องคุยกับ Google');
});
test('Google ล่ม: คำสั่งซื้อเดินต่อ หลังบ้านเตือน กลับมาแล้วเก็บตกให้เอง', async () => {
  const a = await order(), b = await order(); g.off = 'net'; const r = await step(a.id, 'paid'); assert.equal(Object.values(r.orders).flat().find((o) => o.id === a.id).status, 'paid'); assert.equal((await err()).why, 'down');
  g.off = ''; await step(b.id, 'paid'); assert.equal(await err(), null); for (const x of [a, b]) assert.match(one(x.id)[12], /^=HYPERLINK/);
  const c = await order(); g.off = 'full'; await step(c.id, 'paid'); assert.equal((await err()).why, 'full'); assert.equal(one(c.id)[7], c.total, 'รูปเก็บไม่ได้แต่ตัวเลขต้องลงแล้ว'); assert.ok(!one(c.id)[12]); g.off = ''; assert.deepEqual([(await admin('gdFill')).err, await err()], [null, null]); assert.match(one(c.id)[12], /^=HYPERLINK/);
  g.off = 'sheets'; await step(c.id, 'packing'); const s = await admin('gd'); assert.deepEqual([s.err.why, s.err.api], ['api', 'sheets']); g.off = 'grant'; await step(c.id, 'shipped'); assert.equal((await err()).why, 'grant'); g.off = ''; await admin('gdFill'); assert.equal(one(c.id)[10], 'จัดส่งแล้ว');
});
test('รายจ่าย: รอบสั่งซื้อลงให้เอง แถวที่เจ้าของพิมพ์เองไม่หาย', async () => {
  const mine = [46000, 'ค่าส่งพัสดุ', 'พิมพ์เอง', 90], id = 'aaaaaaaaaaaa', round = { id, at: new Date().toISOString(), status: 'ordered', source: '', orders: [first.id], items: [{ pid: 'chimi-ok', vid: '1', name: 'ชิมิ', label: '', qty: 2, cost: 55 }], ship: 30, paid: null, note: '' };
  g.sheet('รายจ่าย')[1] = mine; await act(['saveRound', round]); const l = g.sheet('รายจ่าย'); assert.deepEqual(l[1], mine); assert.deepEqual([l[2][1], l[2][3], l[2][4]], ['จ่ายร้านต้นทาง', 140, 'รอบ-' + id]); assert.equal(one(first.id)[8], 110, 'ใช้ต้นทุนที่จ่ายจริงในรอบ');
  await act(['saveRound', { ...round, paid: 135 }]); assert.equal(g.sheet('รายจ่าย')[2][3], 135); await act(['removeRound', id]); assert.equal(g.sheet('รายจ่าย')[2][3], 0); assert.equal(g.sheet('รายจ่าย').length, 3); assert.deepEqual(g.sheet('รายจ่าย')[1], mine);
});
test('ไฟล์ถูกลบ สร้างใหม่ครบโดยไม่อัปโหลดสลิปซ้ำ หัวตารางถูกแก้ไม่เขียนทับ', async () => {
  const n = uploads(), old = (await admin('gd')).sheet, lines = g.sheet('รายรับ').filter((r) => r && String(r[1]).startsWith('ORD')).length; g.files.get(/d\/(\w+)/.exec(old)[1]).trashed = true; const f = await admin('gdFill'); assert.equal(f.err, null); assert.notEqual(f.sheet, old); assert.equal(uploads(), n); assert.equal(g.sheet('รายรับ').length, lines, 'หัวตารางและทุกใบที่ยังอยู่ในระบบ'); assert.match(one(first.id)[12], /^=HYPERLINK/);
  g.sheet('รายรับ')[0][2] = 'ชื่อ'; const was = JSON.stringify(g.sheet('รายรับ')); await step(first.id, 'shipped'); assert.equal((await err()).why, 'head'); assert.equal(JSON.stringify(g.sheet('รายรับ')), was); g.sheet('รายรับ')[0][2] = 'ลูกค้า'; await admin('gdFill'); assert.equal(one(first.id)[10], 'จัดส่งแล้ว');
});
test('ทีมงานไม่เห็น เปลี่ยน Gmail แล้วเริ่มชุดใหม่ เลิกเชื่อมแล้วกุญแจหาย', async () => {
  const shop = jar; assert.equal((await admin('staffSave', { name: 'ผู้ช่วย', user: 'helper', password: 'help-' + PASS, can: ['orders', 'dash', 'buy', 'settings'] })).status, 200); await call('admin', { op: 'login', name: 'helper', password: 'help-' + PASS }); assert.ok(!('gd' in (await admin('load')))); for (const op of ['gd', 'gdSave', 'gdFill', 'gdDrop']) assert.equal((await admin(op)).status, 403); jar = shop;
  const was = (await admin('gd')).sheet; await save({ secret: '' }); assert.equal((await admin('gd')).sheet, was, 'บัญชีเดิมใช้ไฟล์เดิม'); g.email = 'new@example.com'; g.more = { refresh_token_expires_in: 604799 }; const r = await save(); assert.equal(r.email, 'new@example.com'); assert.ok(r.until && !r.sheet); assert.notEqual((await admin('gdFill')).sheet, was);
  const d = await admin('gdDrop'); assert.deepEqual([d.on, d.secret], [false, false]); const k = g.log.length; await step(first.id, 'done'); assert.equal(g.log.length, k); assert.ok((await admin('log')).log.some((e) => e.a === 'เลิกเชื่อม Google Drive'));
});
