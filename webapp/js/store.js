/* ข้อมูลของร้านทั้งหมดผ่านไฟล์นี้: สินค้า ตะกร้า คำสั่งซื้อ ตั้งค่า เซิร์ฟเวอร์ (server/logic.js) ใช้ไฟล์นี้ด้วย ราคาจึงคิดตรงกันเสมอ

   ลำดับข้อมูล (ตัวหลังทับตัวหน้า)
     1. data/products.js และ data/brand.js   ข้อมูลตั้งต้น
     2. data/published.js                    ค่าที่เจ้าของแก้ ลูกค้าทุกคนเห็น เว็บจริงได้ไฟล์นี้จากเซิร์ฟเวอร์
     3. ค่าที่กำลังแก้ในหลังบ้าน

   เว็บจริง (มี window.ONLINE): ข้อมูลร้านอยู่บนเซิร์ฟเวอร์ เข้าหลังบ้านแล้วโหลดมาไว้ใน shared ไม่เก็บลงเครื่อง
   เปิดจากไฟล์หรือหน้าตัวอย่าง: เก็บในเครื่องที่เปิด (localStorage) ใช้ชื่อกุญแจของร้านนี้เอง ไม่ปนกับร้านเดิม */
window.Store = (function () {
  'use strict';
  var NS = 'ezshop1.', mem = {}, persistent = true, ONLINE = window.ONLINE || null, shared = null;
  // ข้อมูลของร้าน ส่วนคีย์อื่น (ตะกร้า ที่อยู่ที่กรอกค้าง คำสั่งซื้อของลูกค้าเอง) เก็บในเครื่องของแต่ละคนเสมอ
  var OWN = { brand: 1, products: 1, costs: 1, orders: 1, asked: 1, askDone: 1, faq: 1, before: 1, dataVersion: 1, chat: 1, members: 1, book: 1, replies: 1, tiers: 1 };

  function get(key, fallback) {
    if (ONLINE && OWN[key]) return shared && shared[key] !== undefined ? shared[key] : fallback;
    if (key in mem) return mem[key];
    try { var raw = localStorage.getItem(NS + key); if (raw != null) return (mem[key] = JSON.parse(raw)); } catch (e) { persistent = false; }
    return fallback;
  }
  function set(key, value) {
    if (ONLINE && OWN[key]) { if (shared) shared[key] = value; return !!shared; }
    mem[key] = value;
    try { localStorage.setItem(NS + key, JSON.stringify(value)); return true; } catch (e) { persistent = false; return false; }
  }
  function drop(key) { if (ONLINE && OWN[key]) { if (shared) delete shared[key]; return; } delete mem[key]; try { localStorage.removeItem(NS + key); } catch (e) { persistent = false; } }
  // แท็บอื่นแก้ข้อมูล ให้อ่านใหม่
  window.addEventListener('storage', function (e) {
    if (!e.key || e.key.indexOf(NS) !== 0) return;
    delete mem[e.key.slice(NS.length)];
    window.dispatchEvent(new CustomEvent('store:remote'));
  });
  function copy(x) { return JSON.parse(JSON.stringify(x)); }
  function isObj(x) { return x && typeof x === 'object' && !Array.isArray(x); }
  function merge(base, over) {
    var out = copy(base);
    Object.keys(over || {}).forEach(function (k) { out[k] = isObj(out[k]) && isObj(over[k]) && k !== 'byProvince' ? merge(out[k], over[k]) : over[k]; });
    return out;
  }

  // ---------- แบรนด์และการตั้งค่า ----------
  var PUB = window.PUBLISHED || {}, LIVE = ONLINE ? { online: true, draft: false } : {};
  // เข้าหลังบ้านของเว็บจริง: ใช้ข้อมูลเต็มจากเซิร์ฟเวอร์แทนค่าที่เผยแพร่ / ลูกค้า: รับค่าที่เผยแพร่ชุดใหม่
  function enter(data) { PUB = {}; shared = copy(data); }
  function inside() { return !!shared; }
  function republish(p) { if (!shared) PUB = p || {}; }
  // รหัสหมวดก่อนวันที่ 30 ธ.ค. 2569 อาจติดมากับค่าที่แก้ในเครื่องหรือไฟล์เผยแพร่เดิม
  var OLD_CAT = { table: 'k5', bath: 'care', car: 'home' }, CATID = window.CATS.map(function (c) { return c.id; });
  function catOf(id) { return CATID.indexOf(id) > -1 ? id : OLD_CAT[id] || CATID[CATID.length - 1]; }
  function brand() { return merge(merge(merge(window.BRAND, PUB.brand || {}), get('brand', {})), LIVE); }
  function saveBrand(patch) { return set('brand', merge(get('brand', {}), patch)); }

  // ---------- สินค้า ----------
  function products(all) {
    var mine = get('products', {}), pub = PUB.products || {}, over = {};
    Object.keys(pub).concat(Object.keys(mine)).forEach(function (id) { over[id] = Object.assign({}, pub[id], mine[id]); });
    var list = window.PRODUCTS.map(function (p) { return Object.assign({}, p, over[p.id]); });
    Object.keys(over).forEach(function (id) { if (over[id].added) list.push(over[id]); });
    var ask = window.OWNER_ASK || {}; // สิ่งที่รอเจ้าของยืนยัน มาพร้อม owner-notes.js ลูกค้าไม่เห็น
    list.forEach(function (p) { p.cat = catOf(p.cat); if (ask[p.id]) p.ask = ask[p.id]; putCost(p); });
    return all ? list : list.filter(function (p) { return !p.hidden; });
  }
  // ต้นทุนเก็บแยกเป็น { 'รหัสสินค้า/รหัสแบบ': บาท } การใส่ต้นทุนจึงไม่ทับราคาในไฟล์สินค้า และไม่ติดไปกับไฟล์เผยแพร่
  // tiers คือราคาส่ง 3 ช่องจากตารางของร้านต้นทาง เซิร์ฟเวอร์ส่งให้เฉพาะหลังบ้าน (server/costs.js) ต้นทุนที่ร้านใส่เองมาก่อนเสมอ
  var STEPS = [{ from: 5, off: 5 }, { from: 20, off: 10 }, { from: 50, off: 15 }];
  function putCost(p) { p.variants = p.variants.map(function (v) { var n = costAt(p.id + '/' + v.id, 0); return n == null ? v : Object.assign({}, v, { cost: n }); }); }
  function costAt(k, step) { var n = get('costs', {})[k], t = get('tiers', {})[k]; return t && (n == null || n === t[0]) ? t[step] : n == null ? null : n; }
  function stepOf(qty) { return qty >= STEPS[2].from ? 2 : qty >= STEPS[1].from ? 1 : 0; }
  function hasTiers() { return Object.keys(get('tiers', {})).length > 0; }
  // ช่องที่ยังตรงกับตารางไม่ต้องเก็บเป็นต้นทุนที่ใส่เอง รอบสั่งซื้อจึงยังเลือกช่องตามจำนวนได้
  function ownCosts(patch) { var t = get('tiers', {}), o = {}; Object.keys(patch).forEach(function (k) { o[k] = t[k] && patch[k] === t[k][0] ? null : patch[k]; }); return o; }
  function saveCosts(patch) { var c = copy(get('costs', {})); Object.keys(patch).forEach(function (k) { if (patch[k] == null) delete c[k]; else c[k] = patch[k]; }); return set('costs', c); }
  // ทุกแบบของสินค้าที่แสดงอยู่ บรรทัดละแบบ แก้ตัวเลขท้ายบรรทัดหรือวางทับด้วยข้อความรูปแบบเดียวกันได้
  // costOf ใช้คิดต้นทุนให้ใหม่จากราคาขาย ไม่ส่งมาคือใช้ต้นทุนที่บันทึกไว้
  function costText(costOf) {
    return products().map(function (p) { return p.variants.map(function (v) { return [p.name, v.group, v.label, '[' + p.id + '/' + v.id + ']', costOf ? costOf(v) : v.cost].filter(function (x) { return x != null && x !== ''; }).join(' '); }).join('\n'); }).join('\n');
  }
  // บรรทัดที่มีรหัสแต่ไม่มีตัวเลขหมายถึงลบต้นทุน บรรทัดที่ไม่มีรหัสข้ามไป
  function readCosts(text) {
    var out = { costs: {}, known: 0, unknown: [] }, seen = {};
    text.split('\n').forEach(function (line) {
      var m = line.match(/\[([a-z0-9-]+)\/([a-z0-9-]+)\][^\d]*([\d,]*(?:\.\d+)?)/); if (!m) return;
      var k = m[1] + '/' + m[2], n = m[3].replace(/,/g, '');
      if (!variant(product(m[1]), m[2])) { if (!seen[k]) out.unknown.push(k); seen[k] = 1; return; }
      out.costs[k] = n === '' ? null : +n;
    });
    out.known = Object.keys(out.costs).filter(function (k) { return out.costs[k] != null; }).length;
    return out;
  }
  function product(id) { return products(true).find(function (p) { return p.id === id; }) || null; }
  function variant(p, vid) { return p && (p.variants.find(function (v) { return v.id === vid; }) || null); }
  function saveProduct(id, patch) { var o = copy(get('products', {})); o[id] = Object.assign(o[id] || {}, patch); return set('products', o); }
  function resetProduct(id) { var o = copy(get('products', {})); delete o[id]; return set('products', o); }
  function edited(id) { return !!get('products', {})[id]; }
  function priced(p) { return p.variants.filter(function (v) { return v.price != null; }); }
  function minPrice(p) { var a = priced(p).map(function (v) { return v.price; }); return a.length ? Math.min.apply(null, a) : null; }
  // สต็อก: ปิดไว้ (stock ใน data/brand.js) เพราะร้านสั่งของจากต้นทางตามที่ลูกค้าสั่ง จำนวนที่เคยใส่ไว้ยังเก็บอยู่แต่ไม่มีผล
  // เมื่อเปิด: เว้นว่าง = ยังไม่นับ ขายได้ตามปกติ
  function stockOf(v) { return !brand().stock || v.stock === '' || v.stock == null ? Infinity : Math.max(0, +v.stock); }
  function canBuy(p, v) { return !!v && v.price != null && stockOf(v) > 0; }

  // ---------- เปลี่ยนตารางราคาทั้งชุด ----------
  // ค่าที่แก้ในเครื่องมาก่อนค่าในไฟล์ หากไม่ล้าง ชื่อ ราคา หมวด และค่าจัดส่งชุดใหม่จะไม่ขึ้นในเครื่องที่เคยแก้
  // จึงย้ายค่าเดิมไปไว้ที่ before (หลังบ้านมีปุ่มนำกลับ) แล้วใช้ค่าจากไฟล์ ส่วนภาพ วิธีใช้ สต็อก สินค้าที่เพิ่มเอง และข้อมูลร้านยังอยู่
  var OLD_TAG = 'ผลิตภัณฑ์เสริมอาหารและของใช้ในบ้าน';
  function migrate() {
    var V = window.DATA_VERSION; if (!V || get('dataVersion') === V) return;
    var was = { products: get('products', {}), costs: get('costs', {}), brand: get('brand', {}) }, mine = copy(was.products), b = copy(was.brand), same = function (x, y) { return JSON.stringify(x) === JSON.stringify(y); };
    Object.keys(mine).forEach(function (id) {
      var o = mine[id], base = window.PRODUCTS.find(function (p) { return p.id === id; });
      if (o.added || !base) return;
      var left = {}; (o.variants || []).forEach(function (v) { if (v.stock != null && v.stock !== '') left[v.id] = v.stock; });
      ['name', 'type', 'cat', 'hidden', 'variants'].forEach(function (k) { delete o[k]; }); if (!('img' in o)) delete o.h;
      ['how', 'warn'].forEach(function (k) { if (same(o[k], base[k] || [])) delete o[k]; });
      if (base.variants.some(function (v) { return v.id in left; })) o.variants = base.variants.map(function (v) { return v.id in left ? Object.assign({}, v, { stock: left[v.id] }) : v; });
      if (!Object.keys(o).length) delete mine[id];
    });
    delete b.shipping; if (b.tagline === OLD_TAG) delete b.tagline; if (b.line === 'leonet_work') delete b.line;
    ['phone', 'line', 'tagline'].forEach(function (k) { if (b[k] === '') delete b[k]; });
    if (b.phone && b.phone.replace(/\D/g, '') === window.BRAND.phone.replace(/\D/g, '')) delete b.phone;
    if (Object.keys(was.costs).length || !same(was.products, mine) || was.brand.shipping) set('before', { at: new Date().toISOString(), products: was.products, costs: was.costs, brand: was.brand });
    if (!same(was.products, mine)) set('products', mine);
    if (!same(was.brand, b)) set('brand', b);
    if (Object.keys(was.costs).length) set('costs', {}); // ต้นทุนชุดเดิมคิดจากตารางเก่า
    set('dataVersion', V);
  }
  function undoMigrate() { var w = get('before'); if (!w) return; set('products', w.products); set('costs', w.costs); set('brand', w.brand); drop('before'); }
  function keepNew() { drop('before'); }
  migrate();

  // ---------- ตะกร้า ----------
  function cart() {
    return get('cart', []).map(function (l) { var p = product(l.pid), v = variant(p, l.vid); return { pid: l.pid, vid: l.vid, qty: l.qty, p: p, v: v }; })
      .filter(function (l) { return l.p && !l.p.hidden && l.v && l.v.price != null; });
  }
  function writeCart(lines) { set('cart', lines.map(function (l) { return { pid: l.pid, vid: l.vid, qty: l.qty }; })); window.dispatchEvent(new CustomEvent('cart')); }
  function setQty(pid, vid, qty) {
    var lines = cart(), hit = lines.find(function (l) { return l.pid === pid && l.vid === vid; }), v = variant(product(pid), vid);
    qty = Math.max(0, Math.min(Math.floor(+qty) || 0, 999, stockOf(v || {})));
    if (hit) hit.qty = qty; else if (qty) lines.push({ pid: pid, vid: vid, qty: qty });
    writeCart(lines.filter(function (l) { return l.qty > 0; }));
    return qty;
  }
  function addToCart(pid, vid, qty) {
    var hit = cart().find(function (l) { return l.pid === pid && l.vid === vid; }), had = hit ? hit.qty : 0;
    return setQty(pid, vid, had + (qty || 1)) - had;
  }
  function cartCount() { return cart().reduce(function (n, l) { return n + l.qty; }, 0); }
  function cartSum() { return cart().reduce(function (n, l) { return n + l.qty * l.v.price; }, 0); }

  // ค่าส่ง: คืน null เมื่อร้านต้องแจ้งเอง
  function shipFee(sum, province) {
    var s = brand().shipping;
    if (s.mode !== 'flat') return null;
    if (+s.freeOver > 0 && sum >= +s.freeOver) return 0;
    var by = s.byProvince || {};
    return province && by[province] != null ? +by[province] : s.fee == null || s.fee === '' ? null : +s.fee;
  }
  function payOptions() {
    var p = brand().pay, out = [];
    if (p.promptpay.on && window.MEQR.isValidId(p.promptpay.id)) out.push({ id: 'promptpay', label: 'พร้อมเพย์', note: 'สแกน QR และแนบสลิปในหน้าถัดไป' });
    if (p.bank.on && p.bank.no) out.push({ id: 'bank', label: 'โอนเข้าบัญชี', note: [p.bank.bank, p.bank.no, p.bank.name].filter(Boolean).join(' · ') });
    if (!out.length) out.push({ id: 'later', label: 'โอนเงิน', note: 'ร้านจะแจ้งเลขบัญชีหลังยืนยันยอด' });
    return out;
  }
  var PAY = { promptpay: 'พร้อมเพย์', bank: 'โอนเข้าบัญชี', cod: 'เก็บเงินปลายทาง', later: 'โอนเงิน (ร้านแจ้งเลขบัญชี)' };

  // ---------- คำสั่งซื้อ ----------
  var STATUS = [
    { id: 'new', label: 'รอร้านยืนยัน' }, { id: 'paid', label: 'ชำระเงินแล้ว' }, { id: 'packing', label: 'เตรียมจัดส่ง' },
    { id: 'shipped', label: 'จัดส่งแล้ว' }, { id: 'done', label: 'ส่งสำเร็จ' }, { id: 'cancel', label: 'ยกเลิก' }
  ];
  // โอนแล้วแนบสลิป แต่ร้านยังไม่ได้ตรวจเงินเข้า ยังเป็นสถานะ new อยู่
  function checking(o) { return o.status === 'new' && !!o.slip; }
  // hold = ยังไม่ได้โอน มีแต่ลูกค้าที่เห็น
  function orderLabel(o) { return o.hold && o.status === 'new' ? 'รอชำระเงิน' : checking(o) ? 'รอร้านตรวจเงินเข้า' : stepLabel(o, o.status); }
  function stepLabel(o, id) { return o.fulfil === 'pickup' && { packing: 'เตรียมสินค้า', done: 'รับสินค้าแล้ว' }[id] || statusLabel(id); }
  // ขั้นของคำสั่งซื้อ เดินหน้าหรือถอยได้ทีละขั้น รับที่ร้านไม่มีขั้นจัดส่ง เก็บเงินปลายทางไม่มีขั้นรับเงินก่อน
  function steps(o) { return ['new', 'paid', 'packing', 'shipped', 'done'].filter(function (s) { return !(s === 'shipped' && o.fulfil === 'pickup') && !(s === 'paid' && o.pay === 'cod'); }); }
  function nextOf(o) { var l = steps(o), i = l.indexOf(o.status); return i < 0 ? o.status === 'paid' ? 'packing' : o.status === 'shipped' ? 'done' : '' : l[i + 1] || ''; }
  function backOf(o) {
    if (o.status === 'cancel') { var was = (o.log || []).filter(function (x) { return x.s !== 'cancel'; }).pop(); return was ? was.s : 'new'; }
    var l = steps(o), i = l.indexOf(o.status); return i < 0 ? o.status === 'paid' ? 'new' : 'packing' : l[i - 1] || '';
  }
  function canStep(o, to) { return to === o.status || !!to && (to === nextOf(o) || to === backOf(o) || to === 'cancel'); }
  function statusLabel(id) { var s = STATUS.find(function (x) { return x.id === id; }); return s ? s.label : id; }
  function orders() { return get('orders', []); }
  function order(id) { return orders().find(function (o) { return o.id === id; }) || null; }
  function newId(d) {
    var A = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', s = '', r = new Uint8Array(4), n = function (x) { return ('0' + x).slice(-2); };
    crypto.getRandomValues(r); r.forEach(function (b) { s += A[b % A.length]; });
    return 'ORD-' + String(d.getFullYear()).slice(-2) + n(d.getMonth() + 1) + n(d.getDate()) + '-' + s;
  }
  function moveStock(o, dir) {
    if (o.sample) return; // คำสั่งซื้อตัวอย่างไม่กระทบสต็อกจริง
    o.items.forEach(function (it) {
      var p = product(it.pid), v = variant(p, it.vid);
      if (!v || stockOf(v) === Infinity) return;
      saveProduct(p.id, { variants: p.variants.map(function (x) { return x.id === v.id ? Object.assign({}, x, { stock: Math.max(0, +x.stock + dir * it.qty) }) : x; }) });
    });
  }
  function saveOrders(list) { var ok = set('orders', list); window.dispatchEvent(new CustomEvent('orders')); return ok; }
  // คิดราคาจากรายการ { pid, vid, qty } ทั้งหน้าร้านและเซิร์ฟเวอร์ รายการที่ซื้อไม่ได้แล้วอยู่ใน bad พร้อมจำนวนที่เหลือ
  function quote(list, fulfil, province) {
    var out = { items: [], bad: [] };
    list.forEach(function (l) {
      var p = product(l.pid), v = variant(p, l.vid), ok = p && !p.hidden && canBuy(p, v);
      if (ok && l.qty <= stockOf(v)) out.items.push(lineOf(p, v, l.qty)); else out.bad.push({ pid: l.pid, vid: l.vid, name: p ? p.name : '', left: ok ? stockOf(v) : 0 });
    });
    out.subtotal = out.items.reduce(function (n, i) { return n + i.qty * i.price; }, 0);
    out.ship = fulfil === 'pickup' ? 0 : shipFee(out.subtotal, province); out.total = out.subtotal + (out.ship || 0);
    return out;
  }
  function lineOf(p, v, qty) { return { pid: p.id, vid: v.id, name: p.name, label: [v.group, v.label].filter(Boolean).join(' '), qty: qty, price: v.price, cost: v.cost === '' || v.cost == null ? null : +v.cost }; }
  function makeOrder(f, q, id, now) { return { id: id, at: now.toISOString(), customer: f.customer, fulfil: f.fulfil, address: f.address || null, items: q.items, subtotal: q.subtotal, ship: q.ship, total: q.total, pay: f.pay, note: f.note || '', status: 'new', track: '', log: [{ s: 'new', at: now.toISOString() }] }; }
  // สั่งซื้อโดยไม่ผ่านเซิร์ฟเวอร์: ลูกค้าส่งข้อความสรุปให้ร้านเอง เว็บจริงใช้ทางนี้เมื่อระบบออนไลน์ใช้ไม่ได้
  function placeOrder(f) {
    var now = new Date(), o = makeOrder(f, quote(get('cart', []), f.fulfil, f.address && f.address.province), f.id || newId(now), now), ok;
    if (!f.id) while (seen(o.id)) o.id = newId(now);
    if (ONLINE) { o.byHand = true; ok = keepBought(o); }
    else { ok = saveOrders([o].concat(orders())); moveStock(o, -1); set('mine', [o.id].concat(get('mine', []))); }
    writeCart([]); return { order: o, saved: ok };
  }
  // คำสั่งซื้อที่ลูกค้าดูได้จากเครื่องนี้ เว็บจริงแยกจากคำสั่งซื้อทั้งร้านที่เห็นในหลังบ้าน
  function bought() { if (ONLINE) return get('bought', []); var mine = get('mine', []); return orders().filter(function (o) { return mine.indexOf(o.id) > -1; }); }
  function keepBought(o, stay) {
    var l = copy(get('bought', [])), i = l.findIndex(function (x) { return x.id === o.id; }), ok; if (stay && i > -1) l[i] = o; else l = [o].concat(l.filter(function (x) { return x.id !== o.id; }));
    ok = set('bought', l.slice(0, 60)); window.dispatchEvent(new CustomEvent('orders')); return ok;
  }
  function dropBought(ids) { set('bought', get('bought', []).filter(function (o) { return ids.indexOf(o.id) < 0; })); window.dispatchEvent(new CustomEvent('orders')); }
  function seen(id) { return ONLINE ? bought().find(function (o) { return o.id === id; }) || null : order(id); }
  // แก้คำสั่งซื้อหนึ่งรายการ คืนทิศที่ต้องปรับสต็อก: 1 คืนของ, -1 ตัดของ, 0 ไม่ต้องปรับ
  function patchOrder(o, patch) {
    var before = o.status; if (patch.status && !canStep(o, patch.status)) { patch = Object.assign({}, patch); delete patch.status; }
    Object.assign(o, patch);
    if (!patch.status || patch.status === before) return 0;
    o.log.push({ s: patch.status, at: new Date().toISOString() });
    return patch.status === 'cancel' ? 1 : before === 'cancel' ? -1 : 0;
  }
  function updateOrder(id, patch) {
    var list = copy(orders()), o = list.find(function (x) { return x.id === id; }); if (!o) return null;
    var dir = patchOrder(o, patch); if (dir) moveStock(o, dir);
    saveOrders(list); return o;
  }
  function removeOrders(ids) { saveOrders(orders().filter(function (o) { return ids.indexOf(o.id) < 0; })); }

  function addressText(a) {
    if (!a) return '';
    var bkk = a.province === 'กรุงเทพมหานคร';
    return [a.detail, a.subdistrict && (bkk ? 'แขวง' : 'ต.') + a.subdistrict, a.district && (bkk ? 'เขต' : 'อ.') + a.district, a.province && (bkk ? '' : 'จ.') + a.province, a.zip].filter(Boolean).join(' ');
  }

  // ---------- ข้อความสรุปคำสั่งซื้อ (ส่งทางแชท และอ่านกลับเข้าหลังบ้านได้) ----------
  function orderText(o) {
    var b = window.UI.baht;
    return ['คำสั่งซื้อ ' + o.id, 'วันที่ ' + window.UI.dateTime(o.at), '']
      .concat(o.items.map(function (i, n) { return (n + 1) + ') ' + i.name + ' ' + i.label + ' [' + i.pid + '/' + i.vid + '] x' + i.qty + ' = ' + b(i.qty * i.price); }))
      .concat(['', 'ค่าสินค้า ' + b(o.subtotal) + ' บาท',
        o.fulfil === 'pickup' ? 'รับสินค้าที่ร้าน' : 'ค่าจัดส่ง ' + (o.ship == null ? 'ร้านจะแจ้งอีกครั้ง' : b(o.ship) + ' บาท'),
        'ยอดรวม ' + b(o.total) + ' บาท' + (o.fulfil !== 'pickup' && o.ship == null ? ' (ยังไม่รวมค่าจัดส่ง)' : ''), '',
        'ชื่อ ' + o.customer.name, 'โทร ' + o.customer.phone],
        o.fulfil === 'pickup' ? [] : ['ที่อยู่จัดส่ง ' + addressText(o.address)],
        ['ชำระเงิน ' + (PAY[o.pay] || o.pay)], o.note ? ['หมายเหตุ ' + o.note.replace(/\s*\n\s*/g, ' ')] : []).join('\n');
  }
  // อ่านข้อความที่ลูกค้าส่งมา คิดราคาใหม่จากราคาในร้านเสมอ ไม่เชื่อราคาในข้อความ
  // หัวข้อที่คั่นด้วย | คือคำที่ใช้ตอนนี้กับคำเดิม ข้อความที่ลูกค้าส่งไว้ก่อนเปลี่ยนคำจึงยังนำเข้าได้
  function readOrderText(text) {
    var id = (text.match(/ORD-\d{6}-[2-9A-Z]{4}/) || [])[0], items = [], unknown = [], re = /\[([a-z0-9-]+)\/([a-z0-9-]+)\]\s*x\s*(\d{1,3})/g, m;
    while ((m = re.exec(text))) { var p = product(m[1]), v = variant(p, m[2]); if (v && v.price != null && +m[3] > 0) items.push(lineOf(p, v, +m[3])); else unknown.push(m[1] + '/' + m[2]); }
    var row = function (k) { var r = text.match(new RegExp('^\\s*(?:' + k + ')\\s+(.+)$', 'm')); return r ? r[1].trim() : ''; };
    if (!id || !items.length) return { error: 'ไม่พบเลขคำสั่งซื้อหรือรายการสินค้าในข้อความนี้ กรุณาวางข้อความสรุปทั้งข้อความ' };
    var addr = row('ที่อยู่จัดส่ง|ส่งที่'), a = addr.match(/^(.*?)\s*(?:ต\.|แขวง)(\S+)\s+(?:อ\.|เขต)(\S+)\s+(?:จ\.)?(\S+)\s+(\d{5})$/);
    var sum = items.reduce(function (n, i) { return n + i.qty * i.price; }, 0), pickup = /^(รับสินค้าที่ร้าน|รับเองที่ร้าน)/m.test(text), shipRow = row('ค่าจัดส่ง|ค่าส่ง').match(/^([\d,]+)/);
    var address = pickup ? null : a ? { detail: a[1], subdistrict: a[2], district: a[3], province: a[4], zip: a[5] } : { detail: addr };
    var ship = pickup ? 0 : shipFee(sum, address && address.province), said = row('ค่าสินค้า').replace(/[^\d]/g, ''), payRow = row('ชำระเงิน|จ่ายเงิน');
    if (ship == null && shipRow) ship = +shipRow[1].replace(/,/g, '');
    var pay = Object.keys(PAY).find(function (k) { return PAY[k] === payRow; }) || 'later', now = new Date().toISOString();
    return { order: { id: id, at: now, customer: { name: row('ชื่อ'), phone: row('โทร') }, fulfil: pickup ? 'pickup' : 'ship', address: address, items: items, subtotal: sum, ship: ship, total: sum + (ship || 0), pay: pay, note: row('หมายเหตุ'), status: 'new', track: '', imported: true, log: [{ s: 'new', at: now }] },
      unknown: unknown, diff: said && +said !== sum ? +said : null, exists: !!order(id) };
  }
  function importOrder(o) { if (order(o.id)) return; saveOrders([o].concat(orders())); moveStock(o, -1); }

  // ---------- คำถามที่ยังไม่มีคำตอบ ----------
  function logAsk(q) { var l = get('asked', []); if (l.some(function (x) { return x.q === q; })) return; set('asked', [{ q: q.slice(0, 200), at: new Date().toISOString() }].concat(l).slice(0, 60)); }
  function clearAsked() { set('asked', []); }
  function setAskDone(all) { return set('askDone', all); }

  // ---------- ข้อความจากลูกค้าในเว็บ (เว็บจริงเท่านั้น เก็บบนเซิร์ฟเวอร์ ดู api/chat.js) ----------
  // แต่ละบทสนทนา { k กุญแจ, name, phone, at, wait จำนวนข้อความที่ร้านยังไม่ได้ตอบ, done ปิดแล้ว, m: [{ w: 'c' ลูกค้า | 's' ร้าน | 'b' ระบบตอบ, t, at, n ยังไม่มีใครตอบ }] }
  // แชท LINE อยู่ในรายการเดียวกัน มี src: 'line', hold แอดมินคุยเอง (server/line-desk.js)
  function chats() { return get('chat', []); }
  function talk(k, f) { var l = copy(chats()), t = l.find(function (x) { return x.k === k; }); if (t) { f(t); set('chat', l.filter(function (x) { return !x.gone; }).sort(function (a, b) { return a.at < b.at ? 1 : -1; })); } }
  function told(t) { t.wait = 0; t.m.forEach(function (x) { delete x.n; }); }
  function chatReply(k, text, at) { talk(k, function (t) { told(t); t.m.push({ w: 's', t: text, at: at }); t.at = at; delete t.done; }); }
  function chatClose(k) { talk(k, function (t) { told(t); t.done = true; }); }
  function chatRemove(k) { talk(k, function (t) { t.gone = true; }); }

  // ---------- สมาชิก (หลังบ้านของเว็บจริง) ----------
  function members() { return get('members', []); }
  function memberPass() {}
  function memberRemove(id) { set('members', members().filter(function (m) { return m.id !== id; })); }

  // ---------- รอบสั่งของจากร้านต้นทาง บัญชี และร้านต้นทาง (หลังบ้าน) ----------
  // รวมจำนวนที่ลูกค้าสั่งหลายใบไปสั่งต้นทางทีเดียว คำสั่งซื้อหนึ่งใบอยู่ได้รอบเดียว รอบเก็บจำนวนและต้นทุนของวันที่สั่งไว้
  var ROUND = [{ id: 'ordered', label: 'สั่งต้นทางแล้ว' }, { id: 'arrived', label: 'ของมาถึงแล้ว' }, { id: 'done', label: 'ส่งลูกค้าครบแล้ว' }];
  function book() { return Object.assign({ rounds: [], ledger: [], sources: [] }, get('book', {})); }
  function str(x, n) { return String(x == null ? '' : x).slice(0, n); }
  function money(x) { return x === '' || x == null || !isFinite(+x) ? null : Math.max(0, Math.round(+x * 100) / 100); }
  function row(kind, r) { var b = copy(book()), i = b[kind].findIndex(function (x) { return x.id === r.id; }); if (i > -1) b[kind][i] = r; else b[kind].unshift(r); set('book', b); return r; }
  function unrow(kind, id) { var b = copy(book()); b[kind] = b[kind].filter(function (x) { return x.id !== id; }); set('book', b); }
  function saveRound(r) {
    var id = str(r.id, 20), ids = (r.orders || []).map(function (x) { return str(x, 20); }).slice(0, 700);
    if (!id || book().rounds.some(function (x) { return x.id !== id && x.orders.some(function (o) { return ids.indexOf(o) > -1; }); })) return null;
    return row('rounds', { id: id, at: str(r.at, 30), status: ROUND.some(function (s) { return s.id === r.status; }) ? r.status : 'ordered', source: str(r.source, 20), orders: ids, ship: money(r.ship), paid: money(r.paid), note: str(r.note, 500),
      items: (r.items || []).slice(0, 200).map(function (i) { return { pid: str(i.pid, 40), vid: str(i.vid, 40), name: str(i.name, 120), label: str(i.label, 80), qty: Math.max(0, Math.floor(+i.qty) || 0), cost: money(i.cost) }; }) });
  }
  function saveEntry(e) { if (!/^\d{4}-\d\d-\d\d$/.test(e.day) || !money(e.amount)) return null; return row('ledger', { id: str(e.id, 20), day: e.day, dir: e.dir === 'in' ? 'in' : 'out', cat: str(e.cat, 60), amount: money(e.amount), note: str(e.note, 200) }); }
  function saveSource(s) { return !str(s.name, 80).trim() ? null : row('sources', { id: str(s.id, 20), name: str(s.name, 80).trim(), contact: str(s.contact, 200), note: str(s.note, 300) }); }
  function roundCost(r) { if (r.paid != null) return r.paid; return r.items.every(function (i) { return i.cost != null; }) ? r.items.reduce(function (n, i) { return n + i.cost * i.qty; }, r.ship || 0) : null; }
  function uid() { var r = new Uint8Array(6), s = ''; crypto.getRandomValues(r); r.forEach(function (b) { s += ('0' + b.toString(16)).slice(-2); }); return s; }

  // ---------- คำตอบอัตโนมัติที่ร้านตั้งเอง ลูกค้าเห็นในแชทและหน้าคำถาม ----------
  function replies() { return Object.assign({ hi: '', none: '', rules: [] }, PUB.replies, get('replies', {})); }
  function saveReplies(r) { return set('replies', { hi: str(r.hi, 500), none: str(r.none, 500), rules: (r.rules || []).slice(0, 100).map(function (x) { return { k: str(x.k, 200).trim(), a: str(x.a, 1000).trim() }; }).filter(function (x) { return x.k && x.a; }) }); }

  // ---------- สำรองข้อมูล ----------
  var KEYS = ['brand', 'products', 'costs', 'orders', 'asked', 'askDone', 'faq', 'book', 'replies'];
  function exportAll() { var o = { app: 'ezshop', v: 1, at: new Date().toISOString(), data: get('dataVersion') }; KEYS.forEach(function (k) { var v = get(k); if (v !== undefined) o[k] = v; }); return JSON.stringify(o); }
  function importAll(text) {
    var o; try { o = JSON.parse(text); } catch (e) { return false; }
    if (!isObj(o) || o.app !== 'ezshop') return false;
    KEYS.forEach(function (k) { if (o[k] === undefined) return; if (Array.isArray(o[k]) !== (k === 'orders' || k === 'asked')) return; set(k, o[k]); });
    if (o.data !== window.DATA_VERSION) { drop('dataVersion'); migrate(); } // ข้อมูลสำรองจากก่อนเปลี่ยนตารางราคา
    return true;
  }
  // ค่าที่แก้แล้วในส่วนที่ลูกค้าเห็น ไม่มีต้นทุนและจำนวนสต็อก เพราะใครก็เปิดดูได้ (สินค้าหมดบอกแค่ว่าหมด)
  function published() {
    var out = { brand: merge(PUB.brand || {}, get('brand', {})), products: {} };
    products(true).forEach(function (p) {
      if (!edited(p.id) && !(PUB.products || {})[p.id]) return;
      var o = Object.assign({}, (PUB.products || {})[p.id], get('products', {})[p.id]);
      if (o.variants) o.variants = o.variants.map(function (v) { var c = Object.assign({}, v), left = stockOf(v); delete c.cost; delete c.stock; if (left === 0) c.stock = 0; return c; });
      out.products[p.id] = o;
    });
    var r = replies(); if (r.hi || r.none || r.rules.length) out.replies = r;
    return out;
  }
  function publishText() { return '/* ค่าที่เผยแพร่ให้ลูกค้าทุกคนเห็น ได้จากหลังบ้าน > ตั้งค่าร้าน > คัดลอกไฟล์เผยแพร่ */\nwindow.PUBLISHED = ' + JSON.stringify(published(), null, 1).replace(/</g, '\\u003c') + ';\n'; }
  function wipe(keys) { (keys || KEYS.concat(['cart', 'mine', 'draftOrder', 'before'])).forEach(drop); }

  // คำสั่งแก้จากหลังบ้านของเว็บจริง: ทำในหน้าให้เห็นผลทันที แล้วส่งคำสั่งเดียวกันไปทำบนเซิร์ฟเวอร์ (js/online.js)
  function owner(name, f) { return function () { var a = [].slice.call(arguments), r = f.apply(null, a); if (shared) window.Net.send(name, a); return r; }; }

  return {
    ROUND: ROUND, book: book, uid: uid, roundCost: roundCost, saveRound: owner('saveRound', saveRound), removeRound: owner('removeRound', function (id) { unrow('rounds', id); }), saveEntry: owner('saveEntry', saveEntry), removeEntry: owner('removeEntry', function (id) { unrow('ledger', id); }), saveSource: owner('saveSource', saveSource), removeSource: owner('removeSource', function (id) { unrow('sources', id); }),
    replies: replies, saveReplies: owner('saveReplies', saveReplies),
    members: members, memberPass: owner('memberPass', memberPass), memberRemove: owner('memberRemove', memberRemove),
    chats: chats, chatReply: owner('chatReply', chatReply), chatRemove: owner('chatRemove', chatRemove), chatClose: owner('chatClose', chatClose),
    enter: enter, inside: inside, clearCart: function () { writeCart([]); }, republish: republish, published: published, quote: quote, makeOrder: makeOrder, patchOrder: patchOrder, moveStock: moveStock, bought: bought, keepBought: keepBought, dropBought: dropBought, seen: seen,
    keepNew: owner('keepNew', keepNew), clearAsked: owner('clearAsked', clearAsked), setAskDone: owner('setAskDone', setAskDone),
    get: get, set: set, drop: drop, copy: copy, isPersistent: function () { return persistent; }, carry: function () { return copy(mem); }, adopt: function (m) { if (m.dataVersion !== window.DATA_VERSION) drop('dataVersion'); Object.keys(m).forEach(function (k) { set(k, m[k]); }); migrate(); },
    brand: brand, saveBrand: owner('saveBrand', saveBrand),
    products: products, product: product, variant: variant, saveProduct: owner('saveProduct', saveProduct), resetProduct: owner('resetProduct', resetProduct), saveCosts: owner('saveCosts', saveCosts), costText: costText, costAt: costAt, stepOf: stepOf, STEPS: STEPS, hasTiers: hasTiers, ownCosts: ownCosts, undoMigrate: owner('undoMigrate', undoMigrate), readCosts: readCosts, edited: edited, priced: priced, minPrice: minPrice, stockOf: stockOf, canBuy: canBuy,
    cart: cart, setQty: setQty, addToCart: addToCart, cartCount: cartCount, cartSum: cartSum, shipFee: shipFee, payOptions: payOptions, PAY: PAY,
    STATUS: STATUS, statusLabel: statusLabel, orderLabel: orderLabel, stepLabel: stepLabel, steps: steps, nextOf: nextOf, backOf: backOf, canStep: canStep, checking: checking, orders: orders, order: order, placeOrder: placeOrder, updateOrder: owner('updateOrder', updateOrder), removeOrders: owner('removeOrders', removeOrders), addressText: addressText, orderText: orderText, readOrderText: readOrderText, importOrder: owner('importOrder', importOrder), newId: newId, lineOf: lineOf, saveOrders: saveOrders,
    logAsk: logAsk, publishText: publishText, exportAll: exportAll, importAll: owner('importAll', importAll), wipe: wipe
  };
})();
