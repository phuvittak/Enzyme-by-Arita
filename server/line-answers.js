// ตอบคำถามทั่วไปในแชท LINE จากคำถาม-คำตอบชุดเดียวกับแชทหน้าเว็บ (webapp/js/answers.js) ไม่ใช้ AI
// ใน LINE มีแอดมินรออยู่แล้ว จึงตอบเฉพาะเรื่องที่ตรงชัดเจน เรื่องอื่นและเรื่องของคำสั่งซื้อรายคนส่งต่อให้แอดมิน
import * as C from './line-cards.js';

const POLITE = /(นะ|ครับผม|ครับ|คับ|ค่ะ|คะ|ค่า|จ้า|จ้ะ|จ๊ะ|หน่อย|ด้วย|[\s.!?~]|\p{Extended_Pictographic}|\u200d|\ufe0f)+$/u;
export const bare = (t) => t.replace(POLITE, '').trim();
// รับคำ ขอบคุณ หัวเราะ ไม่ต้องตอบ
export const nod = (t) => { const b = bare(t); return !b || /^(ขอบ(คุณ|ใจ|พระคุณ)(มาก)*( ?ๆ)?|โอเค|ok(ay)?|ได้(เลย)?|รับทราบ|ทราบแล้ว|เข้าใจแล้ว|อ๋อ|อืม?|เค|ใช่|thanks?|thank you|5{2,}|ดี(มาก)?)$/i.test(b); };
export const hello = (t) => /^((สวัสดี|หวัดดี|ฮัลโหล|hello|hi|ทัก)|(ขอ)?(ดู|รูป)+(สินค้า|ของ|รายการ)+|(ขอ)?(สอบถาม|ถาม)(ข้อมูล|สินค้า|รายละเอียด|เพิ่มเติม)*|สนใจ(สินค้า)?|สนใจ(สั่งซื้อ|ซื้อ)?(สินค้า|ของ)?|แอด(มิน)?)+$/i.test(bare(t).replace(/\s|ครับ|ค่ะ|คะ|คับ/g, '') || '-');

// อาการที่ต้องไปโรงพยาบาล ตอบทันทีทุกครั้ง แม้กำลังสั่งซื้อหรือรอแอดมิน
const URGENT = /เจ็บ(แน่น)?(หน้า)?อก|แน่นหน้าอก|หายใจ(ไม่ออก|ลำบาก|ไม่สะดวก|ไม่ทัน)|หน้ามืด|(หน้า|ปาก|ตา|คอ)บวม|ใจสั่น|ซึมลง|หมดสติ|เป็นลม|ช็อก(?!โก)|น้ำตาลตก/;
export const urgent = (x, t) => (URGENT.test(t) ? x.Answers.fill(x.Answers.item('symptom').a) : '');

// เรื่องของคำสั่งซื้อรายคนหรือปัญหาของสินค้าที่ได้รับ ต้องให้แอดมินดู
const ADMIN = /ยกเลิก|(เปลี่ยน|แก้).{0,6}(ที่อยู่|เบอร์|ชื่อ|ออเดอร์|ออร์เดอร์|คำสั่งซื้อ|รายการ|จำนวน)|(ส่ง|ได้|สั่ง)(ของ)?ผิด|ไม่ครบ|(ไม่|ไม่ได้)(ได้)?รับ(ของ|สินค้า|พัสดุ)|ไม่ได้ของ|(ของ|สินค้า|ขวด|กล่อง|ซอง|กระปุก).{0,6}(แตก|หาย|เสีย|ชำรุด|รั่ว|หมดอายุ)|(โอน|จ่าย|ชำระ).{0,10}(แล้ว|ไม่ได้|ผิด|ไม่ผ่าน|ไม่เข้า|เกิน|ขาด)|คืนเงิน|เคลม|ใบกำกับ|ใบเสร็จ|สั่ง(ซื้อ|ของ)?ไป|(สั่ง|ซื้อ)(ไป)?แล้ว|โทรกลับ/;
const BUY = /อยากได้|สั่ง|ซื้อ|เอา|รับ(?!ประกัน|ประทาน|รอง)|จอง|สนใจ|ต้องการ|ขอดู|^มี[^ ]{0,24}(ไหม|มั้ย|มั๊ย|หรือเปล่า|รึเปล่า)/;
// ถามทั้งประโยค ใช้แยกคำถามออกจากข้อมูลที่กรอก
export const ASKING = /[?？]|ไหม|มั้ย|มั๊ย|เท่าไ|กี่|ยังไง|อย่างไร|หรือเปล่า|รึเปล่า|หรือไม่/;

const home = C.post('เลือกสินค้า', 'home');
// ข้อที่คำตอบบนเว็บพูดถึงหน้าเว็บ ใน LINE พูดถึงสิ่งที่ทำได้ในแชทนี้แทน
const HERE = {
  'how-order': () => ({ text: 'เลือกสินค้าและจำนวนในแชทนี้ แล้วกดสั่งซื้อ ระบบจะถามชื่อ เบอร์โทรศัพท์ และที่อยู่ทีละข้อ จากนั้นโอนเงินและส่งรูปสลิปกลับมาในแชท แอดมินจะตรวจยอดและตอบกลับ', cats: true }),
  prices: () => ({ text: 'ราคาอยู่ในการ์ดสินค้าทุกใบ เลือกหมวดด้านล่างได้เลย ราคายังไม่รวมค่าจัดส่ง', cats: true }),
  pay: (x, t) => ({ text: 'ขณะนี้รับชำระโดย ' + x.S.payOptions().map((o) => (o.id === 'promptpay' ? 'พร้อมเพย์ (ระบบส่ง QR ให้ในแชทนี้หลังยืนยันคำสั่งซื้อ)' : `${o.label} (${o.note})`)).join(' และ ') + (/ปลายทาง|cod/i.test(t) && !x.S.payOptions().some((o) => o.id === 'cod') ? '\nยังไม่มีบริการเก็บเงินปลายทาง' : '') }),
  // ร้านยังไม่ได้ใส่ที่อยู่หรือเวลาเปิด ให้แอดมินตอบ
  contact: (x, t) => { const b = x.S.brand(), l = x.Answers.contacts(b).filter((c) => c.name !== 'LINE').map((c) => `${c.name} ${c.text}`); return (/หน้าร้าน|สาขา|แผนที่|ที่อยู่|ไหน/.test(t) && !b.address) || (/โมง|เปิด|ปิด|เวลา/.test(t) && !b.hours) ? null : { text: 'คุยกับร้านได้ในแชทนี้เลย' + (l.length ? '\n' + l.join('\n') : '') }; },
  track: () => ({ track: true })
};
// ตอบแล้วลูกค้าต้องส่งรายละเอียดต่อ ให้แอดมินคุยเอง
const HAND = new Set(['wholesale', 'returns']);

// เรื่องของสินค้าบอกหัวข้อก่อน ลูกค้าจะได้รู้ว่าคำตอบหมายถึงสินค้าใด
const said = (x, f) => (f.g === 'order' ? '' : f.q + '\n\n') + x.Answers.fill(f.a);

const unpriced = (x, l) => l.some((p) => !x.S.priced(p).length);
const prices = (x, l) => l.map((p) => `${p.name}\n` + (x.S.priced(p).map((i) => `${[i.group, i.label].filter(Boolean).join(' ')} ${C.baht(i.price)} บาท`).join('\n') || 'ร้านอยู่ระหว่างกำหนดราคา แอดมินจะแจ้งในแชทนี้')).join('\n\n');

// คืน { text, list, cats, track, hand, care, quick, need } หรือ null เมื่อต้องให้แอดมินตอบ
// need = ตอบแล้วแต่แอดมินยังต้องตอบต่อ hand = ตอบจบแล้ว ข้อความถัดไปเป็นของแอดมิน
// mute = เรื่องที่รู้ว่าระบบไม่มีข้อมูล ให้แอดมินตอบ (รายการ TO_SHOP ใน webapp/data/faq.js)
export function look(x, t) {
  const A = x.Answers, r = A.find(t, { max: 1, sure: true }), f = r.faq && r.faq[0]; if (r.own) return { text: r.own };
  if (r.shop && r.shop.a) return { text: A.fill(r.shop.a) + '\nแอดมินจะตอบกลับในแชทนี้', care: true, hand: true, need: true };
  if (f && f.care) return { text: said(x, f), care: true }; if (ADMIN.test(t)) return null;
  if (r.prices) return { text: prices(x, r.prices), need: unpriced(x, r.prices), list: r.prices, price: true };
  const b = bare(t), named = BUY.test(t) ? A.named(t) : b.length > 2 || /^k5$/i.test(b) ? A.search(b) : [];
  if (named.length && !(ASKING.test(t) && !BUY.test(t))) return { text: 'กดเลือกจำนวนในการ์ดได้เลย', list: named.slice(0, 6) };
  if (r.shop) return { mute: true }; if (!f) return null; if (HERE[f.id] && !(f.id === 'how-order' && x.S.brand().membersOnly)) return HERE[f.id](x, t);
  const one = f.p && f.p.length === 1 && x.S.product(f.p[0]), cat = f.g !== 'order' && C.shownCats(x).some((c) => c.id === f.g);
  return { text: said(x, f), hand: HAND.has(f.id), quick: one && !one.hidden ? C.post('ดูสินค้านี้', 'see|' + one.id) : cat ? C.post('ดูสินค้าหมวดนี้', 'cat|' + f.g) : home };
}

// แชทในเว็บ: text คือคำตอบอัตโนมัติที่ลูกค้าเห็น (ชุดเดียวกับ askResult ใน webapp/js/shop.js)
// ok คือตอบตรงเรื่องชัดเจนแล้ว ถ้าเป็นเพียงคำตอบที่คล้าย หรือเป็นเรื่องของร้าน หลังบ้านยังขึ้นว่ารอตอบ
export function webReply(x, t) {
  const A = x.Answers, r = A.find(t, { max: 1 }), f = r.faq && r.faq[0], sure = f && A.find(t, { max: 1, sure: true }).faq;
  if (r.own) return { text: r.own, ok: true }; const mine = ADMIN.test(t);
  if (r.prices) return { text: prices(x, r.prices), ok: !mine && !unpriced(x, r.prices) };
  if (f) return { text: `${f.q}\n${A.fill(f.a)}`, ok: !mine && !!sure && sure[0].id === f.id && !(f.id === 'contact' && !HERE.contact(x, t)) };
  if (r.shop) return { text: r.shop.a ? A.fill(r.shop.a) + '\nร้านจะตอบกลับในแชทนี้' : '', ok: false };
  return r.products ? { text: 'สินค้าที่เกี่ยวข้อง\n' + r.products.map((p) => p.name).join('\n'), ok: !mine && !(ASKING.test(t) && !BUY.test(t)) } : { text: '', ok: false };
}
