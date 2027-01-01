// หน้าตาข้อความในแชท LINE: การ์ดหมวดและสินค้าที่เลื่อนซ้ายขวาได้ ตะกร้า ใบสรุป และหน้าโอนเงิน
// ข้อจำกัดของ LINE: การ์ดเลื่อนชุดละไม่เกิน 12 ใบ ปุ่มด่วนไม่เกิน 13 ปุ่ม ชื่อปุ่มไม่เกิน 20 ตัวอักษร ตอบครั้งละไม่เกิน 5 ข้อความ
import { catPic, productPic } from './line-pics.js';

export const baht = (n) => (Math.round(n * 100) / 100).toLocaleString('en-US');
const MUTED = '#4c5261', RULE = '#dcdad5', TINT = '#f5f4f1', WALL = { k5: '#decead', care: '#e1cac4', drink: '#cad1dd', home: '#c2d6cd' };
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

export const post = (label, data, say) => ({ type: 'postback', label: cut(label, 20), data, ...(say === '' ? {} : { displayText: cut(say || label, 300) }) });
const link = (label, uri) => ({ type: 'uri', label: cut(label, 20), uri });
export const quick = (...list) => ({ items: list.flat().filter(Boolean).slice(0, 13).map((action) => ({ type: 'action', action })) });
export const say = (text, quickReply) => ({ type: 'text', text: cut(text, 4900), ...(quickReply && quickReply.items.length ? { quickReply } : {}) });
const flex = (altText, contents, quickReply) => ({ type: 'flex', altText: cut(altText, 390), contents, ...(quickReply && quickReply.items.length ? { quickReply } : {}) });
const txt = (text, o = {}) => ({ type: 'text', text: String(text), wrap: true, color: MUTED, size: 'sm', ...o });
const box = (layout, contents, o = {}) => ({ type: 'box', layout, contents: contents.filter(Boolean), ...o });
const line = (margin = 'md') => ({ type: 'separator', color: RULE, margin });
const labelOf = (v) => [v.group, v.label].filter(Boolean).join(' ');
const full = (p, v) => `${p.name} ${labelOf(v)}`;

// x = { S, CATS, THEMES, base } ข้อมูลร้านชุดเดียวกับหน้าเว็บ
const inkOf = (x) => (x.THEMES[x.S.brand().theme] || x.THEMES.k5).ink;
const btn = (x, action, main) => box('vertical', [txt(action.label, { align: 'center', weight: 'bold', color: main ? '#ffffff' : inkOf(x), size: 'md' })], { backgroundColor: main ? inkOf(x) : TINT, cornerRadius: '8px', paddingAll: '12px', justifyContent: 'center', action });
const hero = (x, file, cat, name, action) => (file ? { type: 'image', url: `${x.base}/l/${file}`, size: 'full', aspectRatio: '4:3', aspectMode: 'cover', backgroundColor: WALL[cat] || TINT, action }
  : box('vertical', [txt(name, { align: 'center', weight: 'bold', size: 'lg', color: inkOf(x) })], { height: '195px', justifyContent: 'center', paddingAll: '20px', backgroundColor: WALL[cat] || TINT, action }));

const inCat = (x, id) => x.S.products().filter((p) => p.cat === id);
export const shownCats = (x) => x.CATS.filter((c) => inCat(x, c.id).length);

// ---------- หมวดและสินค้า ----------
export function cats(x, quickReply) {
  const list = shownCats(x).slice(0, 12);
  return flex('เลือกหมวดสินค้า: ' + list.map((c) => c.name).join(', '), { type: 'carousel', contents: list.map((c) => {
    const items = inCat(x, c.id), prices = items.map((p) => x.S.minPrice(p)).filter((n) => n != null), go = post('ดูสินค้าในหมวดนี้', 'cat|' + c.id, 'ดูหมวด ' + c.name);
    return { type: 'bubble', size: 'kilo', hero: hero(x, catPic(x.S, c.id), c.id, c.name, go),
      body: box('vertical', [txt(c.name, { weight: 'bold', size: 'lg', color: inkOf(x) }), txt(c.desc), txt(`สินค้า ${items.length} รายการ` + (prices.length ? ` เริ่มต้น ${baht(Math.min(...prices))} บาท` : ''), { size: 'xs', margin: 'md' })], { paddingAll: '16px', spacing: 'sm', action: go }),
      footer: box('vertical', [btn(x, go, true)], { paddingAll: '12px' }) };
  }) }, quickReply);
}

const COUNTS = [1, 2, 3, 5];
function card(x, p, v) {
  const buy = x.S.canBuy(p, v), left = x.S.stockOf(v), more = link('รายละเอียดสินค้า', `${x.base}/#p-${p.id}`), ink = inkOf(x);
  const key = (label, action, main) => box('vertical', [txt(label, { align: 'center', weight: 'bold', size: main ? 'md' : 'sm', color: main ? '#ffffff' : ink, wrap: false })], { flex: main ? 1 : 2, height: '42px', justifyContent: 'center', cornerRadius: '8px', backgroundColor: main ? ink : TINT, action });
  return { type: 'bubble', size: 'kilo', hero: hero(x, productPic(p), p.cat, p.name, more),
    body: box('vertical', [txt(p.name, { weight: 'bold', size: 'lg', color: ink }), p.type && txt(p.type, { size: 'xs' }), p.imgNote && txt(p.imgNote, { size: 'xxs' }), p.supplement && txt('ไม่มีผลในการป้องกัน หรือรักษาโรค', { size: 'xxs' }), txt('ดูรายละเอียด', { size: 'sm', color: ink, decoration: 'underline', margin: 'md', action: more })], { paddingAll: '16px', paddingBottom: '8px', spacing: 'sm' }),
    footer: box('vertical', [line('none'), box('horizontal', [txt(labelOf(v) || '1 ชิ้น', { size: 'md', color: ink, flex: 3, gravity: 'center' }), txt(v.price == null ? 'สอบถามราคา' : baht(v.price) + ' บาท', { size: 'lg', weight: 'bold', color: ink, align: 'end', flex: 3, gravity: 'center' })], { margin: 'md' }),
      ...(buy ? [txt('กดเลือกจำนวน', { size: 'xs' }), box('horizontal', [...COUNTS.filter((n) => n <= left).map((n) => key(String(n), post(`จำนวน ${n}`, `add|${p.id}|${v.id}|${n}`, `${full(p, v)} จำนวน ${n}`), true)), key('อื่น ๆ', { ...post('จำนวนอื่น', `ask|${p.id}|${v.id}`, `${full(p, v)} จำนวนอื่น`), inputOption: 'openKeyboard' })], { spacing: 'sm' })]
        : [btn(x, post(v.price == null ? 'สอบถามราคา' : 'สินค้าหมด สอบถามร้าน', 'talk', 'สอบถาม ' + full(p, v)))])], { paddingAll: '16px', paddingTop: '4px', spacing: 'sm' }) };
}
// สินค้าหนึ่งแบบต่อหนึ่งการ์ด เกิน 10 แบบแบ่งเป็นหลายชุด
export function items(x, list, name, quickReply) {
  const all = list.flatMap((p) => p.variants.map((v) => card(x, p, v))), sets = [];
  for (let i = 0; i < all.length && sets.length < 4; i += 10) sets.push(all.slice(i, i + 10)); // 12 ใบอาจเกิน 50 KB
  return sets.map((contents, i) => flex(`${name}: ` + list.map((p) => p.name).join(', '), { type: 'carousel', contents }, i === sets.length - 1 ? quickReply : null));
}
export const products = (x, cat, quickReply) => items(x, inCat(x, cat), (x.CATS.find((c) => c.id === cat) || {}).name || 'สินค้า', quickReply);

// ---------- ตะกร้าและใบสรุป ----------
const row = (a, b, o = {}) => box('horizontal', [txt(a, { flex: 5, ...o }), txt(b, { flex: 4, align: 'end', ...o })]);
const sums = (x, q, pickup) => [line(), row('ค่าสินค้า', baht(q.subtotal) + ' บาท'), row('ค่าจัดส่ง', pickup ? 'รับที่ร้าน' : q.ship == null ? 'ร้านแจ้งก่อนชำระเงิน' : q.ship ? baht(q.ship) + ' บาท' : 'จัดส่งฟรี'), row('ยอดรวม', baht(q.total) + ' บาท', { weight: 'bold', size: 'lg', color: inkOf(x) })];
const title = (x, t, sub) => box('vertical', [txt(t, { weight: 'bold', size: 'xl', color: inkOf(x) }), sub && txt(sub)], { spacing: 'xs' });
const item = (x, i, edit) => box('horizontal', [
  box('vertical', [txt(i.name, { weight: 'bold', size: 'md', color: inkOf(x) }), txt(`${i.label} จำนวน ${i.qty}`), edit && txt('แก้จำนวน', { color: inkOf(x), decoration: 'underline', action: { ...post('แก้จำนวน', `edit|${i.pid}|${i.vid}`, `แก้จำนวน ${i.name} ${i.label}`), inputOption: 'openKeyboard' } })], { flex: 5, spacing: 'xs' }),
  txt(baht(i.qty * i.price) + ' บาท', { flex: 3, align: 'end', weight: 'bold', color: inkOf(x) })], { margin: 'lg' });

export function cart(x, q, quickReply) {
  return flex(`ตะกร้าของคุณ ยอดรวม ${baht(q.total)} บาท`, { type: 'bubble', size: 'mega', body: box('vertical', [title(x, 'ตะกร้าของคุณ'), ...q.items.slice(0, 20).map((i) => item(x, i, true)), q.items.length > 20 && txt(`และอีก ${q.items.length - 20} รายการ`), ...sums(x, q)], { paddingAll: '18px', spacing: 'sm' }),
    footer: box('vertical', [btn(x, post('สั่งซื้อ', 'go', 'สั่งซื้อ'), true), btn(x, post('เลือกสินค้าเพิ่ม', 'home'))], { paddingAll: '14px', spacing: 'md' }) }, quickReply);
}
export function review(x, q, f, id, quickReply) {
  const pick = f.fulfil === 'pickup', part = (head, body, data) => [line('lg'), box('horizontal', [txt(head, { weight: 'bold', color: inkOf(x), flex: 4 }), txt('แก้ไข', { align: 'end', color: inkOf(x), decoration: 'underline', flex: 1, action: post('แก้ไข', data, 'แก้ไข' + head) })]), ...body.map((t) => txt(t))];
  const can = x.S.payOptions().some((p) => /^(promptpay|bank)$/.test(p.id)) && q.ship != null;
  return flex(`ตรวจคำสั่งซื้อก่อนยืนยัน ยอดรวม ${baht(q.total)} บาท`, { type: 'bubble', size: 'mega', body: box('vertical', [title(x, 'ตรวจคำสั่งซื้อ', 'ถูกต้องแล้วกดปุ่มด้านล่าง'),
    ...part('ผู้รับสินค้า', [f.name, 'โทร ' + f.phone], 'fix|who'), ...part(pick ? 'รับที่ร้าน' : 'ที่อยู่จัดส่ง', [pick ? x.S.brand().pickup.place || 'ร้านจะแจ้งสถานที่' : x.S.addressText(f)], 'fix|address'), ...(f.note ? part('ข้อความถึงร้าน', [f.note], 'fix|note') : []),
    ...part('รายการสินค้า', [], 'cart'), ...q.items.slice(0, 20).map((i) => item(x, i)), q.items.length > 20 && txt(`และอีก ${q.items.length - 20} รายการ`), ...sums(x, q, pick)], { paddingAll: '18px', spacing: 'sm' }),
    footer: box('vertical', [btn(x, post(can ? 'ยืนยัน ไปหน้าโอนเงิน' : 'ยืนยันการสั่งซื้อ', `ok|${id}|${q.total}`, 'ยืนยันการสั่งซื้อ'), true)], { paddingAll: '14px' }) }, quickReply);
}

// ---------- ตัวเลือกจังหวัด อำเภอ ตำบล ----------
export function picker(x, head, list, data) {
  const PER = 20, sets = []; for (let i = 0; i < list.length && sets.length < 12; i += PER) sets.push(list.slice(i, i + PER));
  const cell = (t) => box('vertical', [t ? txt(t, { align: 'center', size: 'sm', color: inkOf(x), adjustMode: 'shrink-to-fit', wrap: false }) : { type: 'filler' }], { flex: 1, height: '40px', justifyContent: 'center', cornerRadius: '8px', paddingStart: '4px', paddingEnd: '4px', ...(t ? { backgroundColor: TINT, action: post(t, data(t), t) } : {}) });
  const bubbles = sets.map((s, n) => ({ type: 'bubble', size: 'kilo', body: box('vertical', [txt(head + (sets.length > 1 ? ` (${n + 1}/${sets.length})` : ''), { weight: 'bold', color: inkOf(x) }), ...Array.from({ length: Math.ceil(s.length / 2) }, (_, i) => box('horizontal', [cell(s[i * 2]), cell(s[i * 2 + 1])], { spacing: 'sm' }))], { paddingAll: '12px', spacing: 'sm' }) }));
  return flex(head, bubbles.length > 1 ? { type: 'carousel', contents: bubbles } : bubbles[0]);
}

// ---------- โอนเงิน ----------
export function pay(x, o, ways, quickReply) {
  const p = x.S.brand().pay, step = (n, t) => box('horizontal', [txt(n + '.', { flex: 0, weight: 'bold', color: inkOf(x) }), txt(t)], { spacing: 'md' });
  const pp = ways.includes('promptpay'), bank = ways.includes('bank');
  return flex(`โอนเงิน ${baht(o.total)} บาท คำสั่งซื้อ ${o.id}`, { type: 'bubble', size: 'mega', body: box('vertical', [title(x, 'โอนเงิน', 'คำสั่งซื้อ ' + o.id), txt(baht(o.total) + ' บาท', { size: 'xxl', weight: 'bold', color: inkOf(x), margin: 'md' }),
    pp && txt('พร้อมเพย์ ' + (p.promptpay.name || p.promptpay.id)), bank && line(), bank && txt([p.bank.bank, p.bank.name].filter(Boolean).join(' · ')), bank && txt(p.bank.no, { size: 'lg', weight: 'bold', color: inkOf(x) }),
    line('lg'), ...(pp ? [step(1, 'กดค้างที่รูป QR ด้านล่าง แล้วบันทึกรูป'), step(2, 'เปิดแอปธนาคาร เลือกสแกนจากรูปภาพ ยอดเงินขึ้นให้เอง'), step(3, 'ส่งรูปสลิปกลับมาในแชทนี้')] : [step(1, 'โอนเงินตามยอดด้านบน'), step(2, 'ส่งรูปสลิปกลับมาในแชทนี้')])], { paddingAll: '18px', spacing: 'sm' }),
    ...(bank ? { footer: box('vertical', [btn(x, { type: 'clipboard', label: 'คัดลอกเลขบัญชี', clipboardText: String(p.bank.no) })], { paddingAll: '14px' }) } : {}) }, quickReply);
}
export const image = (url, quickReply) => ({ type: 'image', originalContentUrl: url, previewImageUrl: url, ...(quickReply ? { quickReply } : {}) });
export const visit = (text, label, uri) => ({ type: 'flex', altText: cut(text, 390), contents: { type: 'bubble', size: 'kilo', body: box('vertical', [txt(text, { size: 'md' })], { paddingAll: '16px' }), footer: box('vertical', [{ type: 'button', style: 'secondary', height: 'sm', action: link(label, uri) }], { paddingAll: '12px' }) } });
