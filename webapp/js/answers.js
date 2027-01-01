/* หาคำตอบให้ลูกค้าจากคำถาม-คำตอบของร้าน (data/faq.js) ไม่ใช้ AI
   ใช้ชุดเดียวกันทั้งช่องถามและแชทหน้าเว็บ (js/shop.js) และแชท LINE (server/line-answers.js) ไฟล์นี้จึงห้ามแตะหน้าเว็บ */
window.Answers = (function () {
  'use strict';
  var S = window.Store, U = window.UI, baht = U.baht;

  // ค่าจัดส่งเป็นข้อความสั้น [หัวข้อ, รายละเอียด] ใช้ในหน้าแรก ตะกร้า และคำตอบ
  function shipWords() {
    var s = S.brand().shipping, fee = +s.fee, by = Object.keys(s.byProvince || {}).length, free = +s.freeOver ? 'สั่งซื้อครบ ' + baht(s.freeOver) + ' บาท จัดส่งฟรี' : '', note = String(s.note || '').trim(); // ข้อความเพิ่มเติมที่ร้านเขียนเองในหลังบ้าน
    if (S.shipFee(0) == null) return ['จัดส่งทั่วประเทศ', ['ร้านแจ้งค่าจัดส่งก่อนชำระเงิน', note].filter(Boolean).join(' ')];
    if (!fee) return ['จัดส่งฟรี', [by ? 'บางจังหวัดมีค่าจัดส่ง ระบบแสดงเมื่อกรอกที่อยู่' : 'ทุกคำสั่งซื้อ', note].filter(Boolean).join(' ')];
    return ['ค่าจัดส่ง ' + baht(fee) + ' บาท', [by ? 'บางจังหวัดมีอัตราต่างกัน ระบบแสดงเมื่อกรอกที่อยู่' : 'ต่อคำสั่งซื้อ', note, free].filter(Boolean).join(' ')];
  }
  // คำที่เติมค่าจริงของร้านในคำตอบ
  function fill(text) {
    var b = S.brand();
    return text.replace(/\{(\w+)(?::([\w-]+)(?:\/([\w-]+))?)?\}/g, function (all, k, arg, vid) {
      if (k === 'price') {
        var p = S.product(arg), v = S.variant(p, vid); if (!p) return '';
        return (!vid ? U.price(p) : v && v.price != null ? baht(v.price) + ' บาท' : U.ASK).replace(U.ASK, '(สอบถามราคากับร้าน)');
      }
      if (k === 'ship') return S.shipFee(0) == null ? 'ร้านจะแจ้งค่าจัดส่งก่อนชำระเงิน โดยคิดตามน้ำหนักและจังหวัดปลายทาง' : shipWords().join(' ');
      if (k === 'phone') return b.phone ? ' หรือโทร ' + b.phone : '';
      if (k === 'line') return b.line ? ' LINE' : 'แชท';
      if (k === 'pay') return 'ขณะนี้รับชำระโดย ' + S.payOptions().map(function (o) { return o.label + ' (' + o.note + ')'; }).join(' และ ');
      if (k === 'done') return (b.membersOnly ? 'ต้องเข้าสู่ระบบสมาชิกก่อนสั่งซื้อ ' : '') + (S.payOptions()[0].id === 'later' ? 'กดยืนยัน คำสั่งซื้อส่งถึงร้านทันที ร้านจะแจ้งเลขบัญชีหลังยืนยันยอด' : 'กดยืนยัน โอนเงินตามยอด แล้วแนบสลิปในหน้าถัดไป ร้านจะได้รับคำสั่งซื้อเมื่อแนบสลิปแล้ว');
      if (k === 'lead') return b.leadTime || '';
      if (k === 'returns') return b.returns || 'หากใช้แล้วไม่เป็นไปตามที่แจ้งไว้ สามารถคืนสินค้าได้ โดยสินค้าต้องยังใช้ไม่หมด';
      if (k === 'contact') { var c = contacts(b).map(function (x) { return x.name + ' ' + x.text; }); return c.length ? c.join(' · ') : 'ร้านอยู่ระหว่างเตรียมช่องทางติดต่อ'; }
      return all;
    });
  }

  // ไอดีบัญชีทางการ (ขึ้นต้นด้วย @) เปิดแชทพร้อมข้อความได้ ไอดีส่วนตัวหรือลิงก์เปิดได้แค่แชท ลูกค้าต้องวางข้อความเอง
  function lineFills(b) { return String(b.line || '').trim()[0] === '@'; }
  function lineUrl(b, text) {
    var id = String(b.line || '').trim(); if (!id) return '';
    if (/^https:\/\//.test(id)) return id;
    if (id[0] === '@') return text ? 'https://line.me/R/oaMessage/' + encodeURIComponent(id) + '/?' + encodeURIComponent(text) : 'https://line.me/R/ti/p/' + encodeURIComponent(id);
    return 'https://line.me/ti/p/~' + encodeURIComponent(id);
  }
  function contacts(b) {
    var o = [];
    if (b.line) o.push({ i: 'chat', name: 'LINE', text: b.line, href: lineUrl(b) });
    if (b.phone) o.push({ i: 'phone', name: 'โทรศัพท์', text: b.phone, href: 'tel:' + b.phone.replace(/[^\d+]/g, '') });
    if (b.facebook) o.push({ i: 'store', name: 'Facebook', text: b.facebook.replace(/^https?:\/\/(www\.)?/, ''), href: /^https:\/\//.test(b.facebook) ? b.facebook : 'https://www.facebook.com/' + encodeURIComponent(b.facebook) });
    if (b.tiktok) o.push({ i: 'store', name: 'TikTok', text: b.tiktok.replace(/^https?:\/\/(www\.)?/, ''), href: /^https:\/\//.test(b.tiktok) ? b.tiktok : 'https://www.tiktok.com/@' + encodeURIComponent(b.tiktok.replace(/^@/, '')) });
    if (b.email) o.push({ i: 'bill', name: 'อีเมล', text: b.email, href: 'mailto:' + b.email });
    if (b.address) o.push({ i: 'pin', name: 'ที่อยู่', text: b.address, href: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(b.address) });
    if (b.hours) o.push({ i: 'clock', name: 'เวลาทำการ', text: b.hours });
    return o;
  }

  // ---------- ค้นหา ----------
  // หน้าเว็บเขียนสุภาพ แต่ลูกค้าพิมพ์ภาษาพูด จึงแปลงคำที่ความหมายเดียวกันให้เป็นคำเดียวก่อนเทียบทุกครั้ง
  // ลูกหมาก ต้องแปลงก่อน เพราะมีคำว่า หมา ซ่อนอยู่
  var SAME = [[/ลูกหมาก/g, 'prostate'], [/รับประทาน|ทาน/g, 'กิน'], [/ได้หรือไม่|ได้หรือเปล่า|ได้มั้ย|ได้มั๊ย/g, 'ได้ไหม'], [/หรือไม่|หรือเปล่า|มั้ย|มั๊ย|รึเปล่า/g, 'ไหม'], [/อย่างไร|ยังงัย/g, 'ยังไง'],
    [/เท่าไหร่|เท่าใด/g, 'เท่าไร'], [/แพทย์/g, 'หมอ'], [/ศีรษะ/g, 'หัว'], [/ชำระเงิน/g, 'จ่ายเงิน'], [/ค่าจัดส่ง/g, 'ค่าส่ง'], [/คำสั่งซื้อ|ออร์เดอร์/g, 'ออเดอร์'], [/ขจัดกลิ่น|กำจัดกลิ่น/g, 'ดับกลิ่น'], [/คลอเรสเตอรอล|คอเลสเตอรัล|คลอเลสเตอรอล|คอเรสเตอรอล/g, 'คอเลสเตอรอล']];
  function norm(s) { s = String(s).toLowerCase().replace(/[\s.\-–·,/()"'?!]+/g, ''); SAME.forEach(function (x) { s = s.replace(x[0], x[1]); }); return s; }
  // ค้นหาสินค้าไม่สนตัวใหญ่ตัวเล็ก วรรณยุกต์ การันต์ และการสะกดที่มักพิมพ์ต่างกัน
  var SPELL = [[/เคไฟว?|เค5/g, 'k5'], [/เอ[นม]ไซ[มน]/g, 'เอนไซม'], [/ภ?พ?ั[สชทด]ร?นลิน/g, 'patnalin'], [/[ซเ]+[ซี]*ซาเ?ดี?/g, 'zezade'], [/เอสพี/g, 'sp'], [/แอนด|and|&/g, ''], [/แวก[ซส]|แว[กค]ซ?/g, 'แวก'], [/soap/g, 'สบู']];
  function easy(s) { s = norm(s).replace(/[็-๎]/g, ''); SPELL.forEach(function (x) { s = s.replace(x[0], x[1]); }); return s; }
  function hay(p) { return easy([p.name, p.type, p.kw, p.variants.map(function (v) { return v.label; }).join(' ')].join(' ')); }
  function search(q) { if (/arita|อ[าะ]?ริตา/i.test(q)) q = q.replace(/enzyme|เอ็?นไซ(ม์|น์)/gi, ''); var t = q.trim().replace(/(เค|k)\s+(?=\d)/gi, 'k').split(/\s+/).map(easy).filter(Boolean), rest = t.filter(function (x) { return !(x.length > 3 && /arita|อ[าะ]?ริตา/.test(x)) && !/^(by|บาย)$/.test(x); }); if (!rest.length) return S.products(); t = rest; return S.products().filter(function (p) { var h = hay(p); return t.every(function (x) { return h.indexOf(x) > -1; }); }); }
  function grams(s) { var o = {}; for (var i = 0; i < s.length - 1; i++) o[s.slice(i, i + 2)] = 1; return o; }
  // หาคำตอบจากคำที่พิมพ์: คำสำคัญที่ตรงได้คะแนนตามความยาว บวกความคล้ายกับตัวคำถาม
  // ตัดคำถามลอย ๆ เช่น ได้ไหม ยังไง ออกก่อน ไม่อย่างนั้นทุกข้อจะดูคล้ายกันหมด
  var LOOSE = /(ช่วยเรื่อง|ได้ไหม|ยังไง|ไหม|เท่าไร|อะไรบ้าง|อะไร|บ้าง|ครับ|คับ|ค่ะ|คะ|หน่อย|ใช้|ต้อง|ควรทำ|ทำ)/g;
  // คำย่อสองตัวอักษรอย่าง อย ซ่อนอยู่ในคำว่า หน่อย อยาก อยู่ จึงตัดคำพวกนี้ออกก่อนเทียบ
  var HIDES = /หน่อย|อยาก|อย่าง|อย่า|อยู่|บ่อย|น้อย|อร่อย|ปล่อย|เหนื่อย/g;
  function core(s) { var n = norm(s), c = n.replace(LOOSE, ''); return c.length > 1 ? c : n; }
  // sure = ใช้ใน LINE ซึ่งแอดมินรอตอบอยู่แล้ว: ต้องมีคำสำคัญตรงจริง ไม่ตอบจากความคล้ายอย่างเดียว
  function ask(q, sure) {
    var n = norm(q); if (n.length < 2) return [];
    var c = core(q), g = grams(c), gl = Object.keys(g).length || 1, short = n.replace(HIDES, '|');
    var all = window.FAQ.concat(window.TO_SHOP).map(function (f) {
      var s = 0, t = grams(core(f.q)), key; f.k.split(' ').forEach(function (w) { w = norm(w); if (w.length > 1 && (w.length > 2 ? n : short).indexOf(w) > -1) s += w.length; }); key = s;
      s += Object.keys(g).filter(function (x) { return t[x]; }).length / gl * 7;
      (f.p || []).forEach(function (id) { var p = S.product(id); if (p && n.indexOf(norm(p.name)) > -1) s += 5; });
      return { f: f, key: key, s: (sure && key < (c.length > 6 ? 3 : 2)) || (!key && toShop(f)) ? 0 : s + (f.care && s > 5 ? 2 : 0) };
    }).sort(function (a, b) { return b.s - a.s; }), scored = all.filter(function (x) { return x.s >= 4; });
    // เรื่องใน TO_SHOP มาก่อนคำตอบอื่นเสมอ แม้ถามปนกับวิธีใช้หรือชื่อสินค้า และเรื่องสุขภาพมาก่อนเรื่องอื่น
    var hand = all.filter(function (x) { return x.key >= 3 && window.TO_SHOP.indexOf(x.f) > -1 && !gone(x.f); }).sort(function (a, b) { return !!b.f.care - !!a.f.care || b.key - a.key; });
    if (hand.length) return [hand[0].f];
    if (!scored.length || gone(scored[0].f)) return [];
    var near = scored.filter(function (x) { return x.s >= scored[0].s * .6 && !gone(x.f); });
    return toShop(near[0].f) ? [near[0].f] : near.filter(function (x) { return !toShop(x.f); }).slice(0, 3).map(function (x) { return x.f; });
  }
  // เรื่องที่ร้านต้องตอบเอง: อยู่ในรายการ TO_SHOP หรือร้านยังไม่ได้ตั้งค่าที่คำตอบต้องใช้
  function toShop(f) { return window.TO_SHOP.indexOf(f) > -1 || !!f.need && !S.brand()[f.need]; }
  // ข้อที่แสดงให้ลูกค้าอ่านได้
  function list() { return window.FAQ.filter(function (f) { return !toShop(f) && !gone(f); }); }
  // ข้อของสินค้าที่ร้านซ่อนไว้ทั้งหมด ไม่ตอบ เพราะลูกค้าซื้อไม่ได้
  function gone(f) { return !!(f.p && f.p.length) && f.p.every(function (id) { var p = S.product(id); return !p || p.hidden; }); }
  // ถามราคาพร้อมชื่อสินค้า ให้ตอบราคาของสินค้านั้นโดยตรง หากเป็นคำกว้างที่ตรงเกิน 3 รายการ ให้หาจากคำถาม-คำตอบแทน
  function askedPrices(q) {
    var n = norm(q); if (!/ราคา|กี่บาท|ละเท่าไร/.test(n) || /ค่าส่ง|ราคาส่ง|ขายส่ง/.test(n)) return [];
    var found = named(q); return found.length > 3 ? [] : found;
  }
  // สินค้าที่ข้อความเอ่ยถึง เลือกที่ชื่อหรือคำค้นตรงยาวที่สุด
  function named(q) {
    var n = norm(q), best = 0, found = S.products().map(function (p) {
      var len = 0; (p.name + ' ' + (p.kw || '')).split(/\s+/).map(norm).forEach(function (w) { if (w.length > 2 && n.indexOf(w) > -1) len = Math.max(len, w.length); });
      best = Math.max(best, len); return { p: p, len: len };
    }).filter(function (x) { return x.len && x.len === best; });
    return found.map(function (x) { return x.p; });
  }
  // คำตอบที่ร้านตั้งเองในหลังบ้าน มาก่อนคำตอบที่เตรียมไว้
  function ownReply(q, rules) {
    var n = norm(q), hit = (rules || S.replies().rules).find(function (r) { return r.a.trim() && r.k.split(',').some(function (k) { k = norm(k); return k.length > 1 && n.indexOf(k) > -1; }); });
    return hit ? hit.a.trim() : '';
  }
  // คืนอย่างใดอย่างหนึ่ง: own ข้อความที่ร้านตั้งเอง, prices สินค้าที่ถามราคา, faq ข้อที่ตรง, shop เรื่องที่ให้ร้านตอบเอง (มี a เฉพาะเรื่องความปลอดภัย), products สินค้าที่ชื่อตรง หรือว่างเมื่อไม่พบ
  function find(q, o) {
    o = o || {}; var max = o.max || 3, mine = ownReply(q, o.rules), r = mine ? null : askedPrices(q); if (mine) return { own: mine };
    if (r.length) return { prices: r.slice(0, max) }; r = ask(q, o.sure); if (r.length) return toShop(r[0]) ? { shop: { id: r[0].id, a: r[0].need ? '' : r[0].a } } : { faq: r.slice(0, max) };
    r = search(q); return r.length ? { products: r.slice(0, 4) } : {};
  }
  function item(id) { return window.FAQ.concat(window.TO_SHOP).find(function (f) { return f.id === id; }); }
  return { find: find, item: item, list: list,  named: named, fill: fill, search: search, shipWords: shipWords, contacts: contacts, lineUrl: lineUrl, lineFills: lineFills };
})();
