/* หลังบ้าน: ภาพรวม คำสั่งซื้อ แชท LINE สินค้า วิเคราะห์ รายการรอข้อมูล ลูกค้า แบรนด์ ตั้งค่าร้าน
   ทุกหน้าคืน { title, html, after } เหมือนหน้าร้าน */
window.Admin = (function () {
  'use strict';
  var S = window.Store, U = window.UI, Shop = window.Shop, Net = window.Net, esc = U.esc, baht = U.baht, icon = U.icon;
  // ช่องสุดท้ายคือสิทธิ์ที่ต้องมี owner = เจ้าของเท่านั้น (ทีมงานตั้งสิทธิ์ในหน้าทีมงาน เซิร์ฟเวอร์ตรวจซ้ำทุกครั้ง)
  var MENU = [['', 'chart', 'แดชบอร์ด', 'dash'], ['products', 'box', 'คลัง / สต็อก', 'products'], ['orders', 'bill', 'คำสั่งซื้อ', 'orders'], ['buy', 'truck', 'รอบสั่งซื้อ', 'buy'], ['drive', 'list', 'บัญชีและสลิป', 'owner'], ['books', 'list', 'ระบบ ERP / บัญชี', 'buy'], ['shop', 'gear', 'ตั้งค่าเว็บไซต์', 'settings'], ['brand', 'paint', 'แบรนด์และโลโก้', 'settings'], ['chat', 'chat', 'กล่องข้อความออนไลน์', 'chat'], ['customers', 'users', 'สรุปลูกค้า', 'customers'], ['bot', 'ask', 'คำตอบอัตโนมัติ', 'chat'], ['line', 'chat', 'แชท LINE', 'settings'], ['analysis', 'eye', 'วิเคราะห์สินค้า', 'products'], ['missing', 'todo', 'รอข้อมูล', 'owner'], ['team', 'user', 'จัดการทีมงาน', 'owner'], ['log', 'list', 'ประวัติการทำงาน', 'owner']].filter(function (m) { return Net.on || !/^(chat|team|drive)$/.test(m[0]); });
  // ร้านไม่ได้เก็บของเอง จึงไม่แสดงหน้าบัญชี ERP และการนับสต็อก เปิดกลับได้ที่ stock ใน data/brand.js
  function counts() { return !!S.brand().stock; }
  function menu() { return MENU.filter(function (m) { return Net.can(m[3]) && (m[0] !== 'books' || counts()); }); }

  // ---------- โครงหลังบ้าน ----------
  function head() {
    var b = S.brand();
    var out = Net.on ? '<button type="button" data-leave>' + icon('back', 20) + 'ออกจากระบบ</button>' : '', who = Net.who();
    return '<div class="sidebar"><div class="sbh"><a class="logo" href="#admin">' + U.mark(b, 46) + '<span>' + esc(b.name) + '</span></a><button type="button" class="ib burger" data-burger aria-expanded="false" aria-controls="sb-nav" aria-label="เมนู"><i></i><i></i><i></i><b class="mnb" hidden></b></button></div><p class="sbt">ระบบหลังร้าน</p><div class="sbb" id="sb-nav"><nav aria-label="เมนูหลังบ้าน">' + menu().map(function (m) {
      return '<a href="#admin' + (m[0] ? '-' + m[0] : '') + '" data-menu="' + m[0] + '">' + icon(m[1], 20) + '<span>' + (m[0] === 'products' && !counts() ? 'สินค้า' : m[2]) + '</span><b class="cnt" data-badge="' + m[0] + '"></b></a>';
    }).join('') + '</nav><div class="sbf"><p>' + (who.owner ? 'แอดมิน' : 'พนักงาน') + '<b>' + esc(who.owner ? 'เจ้าของร้าน' : who.name) + '</b></p><a href="#home">' + icon('store', 20) + 'ดูหน้าร้าน</a>' + out + '</div></div></div>';
  }
  // จอเล็ก: เมนูซ่อนไว้หลังปุ่มสามขีด
  function burger(open) { var b = document.querySelector('[data-burger]'); if (!b) return; b.setAttribute('aria-expanded', open); b.closest('.sidebar').classList.toggle('open', open); }
  document.addEventListener('click', function (e) { var b = e.target.closest('[data-burger]'); if (b) burger(b.getAttribute('aria-expanded') !== 'true'); else if (!e.target.closest('.sbb')) burger(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') burger(false); });
  function marks(sub) {
    var on; document.querySelectorAll('[data-menu]').forEach(function (a) { if (a.dataset.menu === sub) { a.setAttribute('aria-current', 'page'); on = a; } else a.removeAttribute('aria-current'); });
    var n = S.orders().filter(function (o) { return o.status === 'new'; }).length, m = missing().filter(function (x) { return !x.done; }).length;
    var set = function (k, v) { var e = document.querySelector('[data-badge="' + k + '"]'); if (e) e.textContent = v || ''; }; set('orders', n); set('drive', Net.drive().err ? '!' : ''); set('buy', Net.can('buy') ? window.Office.waiting() : 0); set('missing', m); set('chat', S.chats().reduce(function (k, t) { return k + (t.wait ? 1 : 0); }, 0));
    // ปุ่มเมนูบนมือถือรวมคำสั่งซื้อใหม่กับแชทที่รอตอบ เฉพาะเมนูที่คนนี้เห็น
    var sum = ['orders', 'chat'].reduce(function (k, x) { var e = document.querySelector('[data-badge="' + x + '"]'); return k + (e ? +e.textContent || 0 : 0); }, 0), b = document.querySelector('.mnb');
    if (b) { b.hidden = !sum; b.textContent = sum > 99 ? '99+' : sum || ''; b.parentNode.setAttribute('aria-label', sum ? 'เมนู มีงานรออยู่ ' + sum + ' รายการ' : 'เมนู'); }
    burger(false);
  }
  function page(sub) {
    var mine = menu(), hit = MENU.find(function (m) { return m[0] === sub; }); if (hit && mine.indexOf(hit) < 0 && mine.length) { sub = mine[0][0]; history.replaceState(null, '', '#admin' + (sub ? '-' + sub : '')); }
    var f = { '': home, orders: orders, buy: window.Office.buy, books: window.Office.books, bot: window.Office.bot, team: Net.on ? window.Office.team : Shop.notFound, log: Net.on ? window.Office.log : Shop.notFound, drive: Net.on ? window.DriveBox.page : Shop.notFound, chat: Net.on ? chatPage : Shop.notFound, line: linePage, products: products, analysis: analysis, missing: missingPage, customers: customers, brand: brand, shop: settings };
    return Object.prototype.hasOwnProperty.call(f, sub) ? f[sub]() : Shop.notFound();
  }
  function headline(title, sub, tools) { return '<header class="ah"><div><h1 tabindex="-1">' + title + '</h1>' + (sub ? '<p class="muted">' + sub + '</p>' : '') + '</div>' + (tools ? '<div class="tl">' + tools + '</div>' : '') + '</header>'; }
  function btn(act, label, ic, cls) { return '<button type="button" class="btn sm ' + (cls || '') + '" data-act="' + act + '">' + (ic ? icon(ic, 20) : '') + label + '</button>'; }
  function wire(root, map) { root.addEventListener('click', function (e) { var b = e.target.closest('[data-act]'); if (b && map[b.dataset.act]) map[b.dataset.act](b, e); }); }
  // เว็บจริงแจ้งผลหลังเซิร์ฟเวอร์รับแล้ว (js/online.js)
  function saved(ok) { if (Net.on && ok !== false) return; U.toast(ok === false ? '<span>เก็บไม่ได้ พื้นที่ในเครื่องเต็มหรือเบราว์เซอร์ปิดการเก็บข้อมูล</span>' : icon('check') + '<span>บันทึกแล้ว</span>', ok === false ? 6000 : 1800); }
  function live(o) { return o.status !== 'cancel'; }
  function profitOf(o) { return o.items.reduce(function (n, i) { return i.cost == null ? n : n + (i.price - i.cost) * i.qty; }, 0); }
  function hasCost(o) { return o.items.every(function (i) { return i.cost != null; }); }
  // คำสั่งซื้อที่เข้ามาก่อนใส่ต้นทุน ให้คิดกำไรจากต้นทุนที่ใส่ไว้ตอนนี้
  function withCost(list) {
    var now = {}; S.products(true).forEach(function (p) { p.variants.forEach(function (v) { if (v.cost != null && v.cost !== '') now[p.id + '/' + v.id] = +v.cost; }); });
    return list.map(function (o) { return Object.assign({}, o, { items: o.items.map(function (i) { var c = now[i.pid + '/' + i.vid]; return i.cost != null || c == null ? i : Object.assign({}, i, { cost: c }); }) }); });
  }

  // ส่งเข้า Google ไม่ครบ เตือนเจ้าของในหน้าที่เปิดบ่อย กดไปดูสาเหตุและส่งใหม่ได้
  function driveNote() { var e = Net.drive().err; return e ? '<p class="note warn"><a href="#admin-drive">' + (e.n ? 'ยังมีสลิป ' + e.n + ' ใบที่ยังไม่ได้เก็บเข้า Google Drive' : 'สลิปหรือบัญชียังไม่เข้า Google') + ' กดเพื่อส่งใหม่</a></p>' : ''; }

  function inDrive() { return Net.drive().on ? ' ส่วนสลิปและแถวในไฟล์บัญชีที่เข้า Google แล้วยังอยู่ ถ้าจะลบต้องลบใน Google Drive เอง' : ''; }

  // ---------- ภาพรวม ----------
  function dayKey(d) { return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate(); }
  function week(list) {
    var out = []; for (var i = 6; i >= 0; i--) { var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i); out.push({ d: d, k: dayKey(d), sum: 0, p: 0, n: 0 }); }
    list.forEach(function (o) { var k = dayKey(new Date(o.at)), x = out.find(function (y) { return y.k === k; }); if (x) { x.sum += o.subtotal; x.n++; if (hasCost(o)) x.p += profitOf(o); } });
    return out;
  }
  function niceMax(m) { if (!m) return 100; var p = Math.pow(10, Math.floor(Math.log10(m))), s = [1, 2, 4, 5, 10].find(function (x) { return x * p >= m; }); return s * p; }
  var DAY = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
  // กราฟเส้นรายได้และกำไร แกนเดียวกัน จุดชี้ดูตัวเลขได้ และมีตารางประกอบ
  function chart(days) {
    var max = niceMax(Math.max.apply(null, days.map(function (d) { return Math.max(d.sum, d.p); }))), x = function (i) { return (i + .5) / 7 * 700; }, y = function (v) { return (100 - Math.max(0, v) / max * 100).toFixed(2); }, path = function (k) { return days.map(function (d, i) { return (i ? 'L' : 'M') + x(i) + ' ' + y(d[k]); }).join(''); };
    return '<figure class="rvc"><div class="plot"><div class="grid" aria-hidden="true">' + [max, max / 2, 0].map(function (v) { return '<span><i>' + baht(v) + '</i></span>'; }).join('') + '</div><svg viewBox="0 0 700 100" preserveAspectRatio="none" aria-hidden="true"><path class="ar" d="' + path('sum') + 'L' + x(6) + ' 100L' + x(0) + ' 100Z"/><path class="l1" d="' + path('sum') + '"/><path class="l2" d="' + path('p') + '"/></svg><div class="cols">' + days.map(function (d, i) {
      return '<button type="button" class="col" data-day="' + i + '" aria-label="' + d.d.getDate() + ' ' + U.MON[d.d.getMonth()] + ' รายได้ ' + baht(d.sum) + ' บาท กำไร ' + baht(d.p) + ' บาท ' + d.n + ' คำสั่งซื้อ"><i class="d1" style="top:' + y(d.sum) + '%"></i><i class="d2" style="top:' + y(d.p) + '%"></i></button>';
    }).join('') + '</div><div class="xs" aria-hidden="true">' + days.map(function (d) { return '<span>' + DAY[d.d.getDay()] + ' ' + d.d.getDate() + '</span>'; }).join('') + '</div><div class="tip" role="presentation" hidden><b></b><span></span></div></div><p class="lgd"><span><i class="k1"></i>รายได้</span><span><i class="k2"></i>กำไร</span></p>' +
      '<details class="tv"><summary>ดูเป็นตาราง</summary><table><thead><tr><th>วัน</th><th>คำสั่งซื้อ</th><th>รายได้</th><th>กำไร</th></tr></thead><tbody>' + days.map(function (d) { return '<tr><td>' + d.d.getDate() + ' ' + U.MON[d.d.getMonth()] + '</td><td>' + d.n + '</td><td>' + baht(d.sum) + '</td><td>' + baht(d.p) + '</td></tr>'; }).join('') + '</tbody></table></details></figure>';
  }
  function wireChart(root, days) {
    var tip = root.querySelector('.tip'); if (!tip) return;
    function show(e) {
      var c = e.target.closest('.col'); if (!c) return hide(); var d = days[+c.dataset.day], plot = root.querySelector('.plot').getBoundingClientRect(), r = c.getBoundingClientRect();
      tip.firstChild.textContent = 'รายได้ ' + baht(d.sum) + ' · กำไร ' + baht(d.p); tip.lastChild.textContent = d.d.getDate() + ' ' + U.MON[d.d.getMonth()] + ' · ' + d.n + ' คำสั่งซื้อ'; tip.hidden = false;
      tip.style.left = Math.max(60, Math.min(plot.width - 60, r.left - plot.left + r.width / 2)) + 'px';
    }
    function hide() { tip.hidden = true; }
    var cols = root.querySelector('.cols'); cols.addEventListener('pointermove', show); cols.addEventListener('focusin', show); cols.addEventListener('pointerleave', hide); cols.addEventListener('focusout', hide);
  }
  function money(list) {
    var t = { rev: 0, cost: 0, profit: 0, known: 0, n: list.length };
    list.forEach(function (o) { t.rev += o.subtotal; if (hasCost(o)) { t.known++; t.profit += profitOf(o); t.cost += o.subtotal - profitOf(o); } });
    return t;
  }
  // สต็อก: นับเฉพาะแบบที่ร้านใส่จำนวนไว้ ใกล้หมด = เหลือไม่เกิน 3
  function stock() {
    var t = { worth: 0, cost: 0, pieces: 0, kinds: 0, low: [] };
    S.products(true).forEach(function (p) { p.variants.forEach(function (v) { var n = S.stockOf(v); if (n === Infinity) return; t.kinds++; t.pieces += n; t.worth += n * (v.price || 0); if (v.cost != null && v.cost !== '') t.cost += n * v.cost; if (n <= 3 && !p.hidden) t.low.push({ p: p, v: v, n: n }); }); });
    t.low.sort(function (a, b) { return a.n - b.n; }); return t;
  }
  function label(v) { return [v.group, v.label].filter(Boolean).join(' '); }
  // ของที่ต้องสั่งจากร้านต้นทางในรอบถัดไป รวมจากคำสั่งซื้อที่รออยู่
  function needBox() {
    var l = Net.can('buy') ? window.Office.need() : [];
    return '<section class="pn"><div class="phd"><h2>ต้องสั่งต้นทาง</h2>' + (Net.can('buy') ? '<a class="btn sm ghost" href="#admin-buy">รอบสั่งซื้อ</a>' : '') + '</div>' + (l.length ? '<ul class="lows need1">' + l.map(function (i) { return '<li><span>' + esc(i.name) + '<small>' + esc(i.label) + '</small></span><b>' + i.qty + ' ชิ้น</b></li>'; }).join('') + '</ul>' : '<p class="muted">ยังไม่มีของที่ต้องสั่ง เมื่อลูกค้าชำระเงินแล้ว จำนวนรวมจะขึ้นที่นี่</p>') + '</section>';
  }
  function home() {
    var all = withCost(S.orders()), ok = all.filter(live), days = week(ok), t = money(ok), st = stock(), sample = all.some(function (o) { return o.sample; }), part = Net.on && !Net.all();
    var wait = all.filter(function (o) { return o.status === 'new'; }).length, buy = Net.can('buy') ? window.Office.waiting() : 0, talk = S.chats().filter(function (x) { return x.wait; }).length, sold = {}, pack = all.filter(function (o) { return o.status === 'paid' || o.status === 'packing'; }).length, seen = {}; ok.forEach(function (o) { seen[String(o.customer.phone).replace(/\D/g, '') || o.customer.name] = 1; }); var people = Object.keys(seen).length;
    ok.forEach(function (o) { o.items.forEach(function (i) { var x = sold[i.pid] || (sold[i.pid] = { i: i, q: 0, s: 0 }); x.q += i.qty; x.s += i.qty * i.price; }); });
    var best = Object.keys(sold).map(function (k) { return sold[k]; }).sort(function (x, y) { return y.s - x.s; }).slice(0, 8);
    var miss = t.n - t.known, lack = miss ? 'ยังไม่รวม ' + miss + ' คำสั่งซื้อที่ไม่มีต้นทุน' : '', alert = [wait && ['orders', 'คำสั่งซื้อใหม่ ' + wait + ' รายการ', 'orders'], talk && ['chat', 'ข้อความรอตอบ ' + talk + ' คน', 'chat'], buy && ['buy', 'รอสั่งต้นทาง ' + buy + ' คำสั่งซื้อ', 'buy']].filter(function (x) { return x && Net.can(x[2]); });
    var html = headline('แดชบอร์ด', 'ภาพรวมรายได้ ต้นทุน กำไร ' + (counts() ? 'และสต็อกสินค้า' : 'และของที่ต้องสั่งจากร้านต้นทาง'), Net.can('orders') ? '<a class="btn sm ghost" href="#admin-orders">ดูคำสั่งซื้อทั้งหมด ' + icon('next', 18) + '</a>' : '') + oldValues() + driveNote() +
      (alert.length ? '<p class="note warn">' + alert.map(function (x) { return '<a href="#admin-' + x[0] + '">' + x[1] + '</a>'; }).join('') + '</p>' : '') +
      (sample ? '<p class="note">ตัวเลขด้านล่างรวมคำสั่งซื้อตัวอย่างอยู่ <button type="button" class="link" data-act="unsample">ลบคำสั่งซื้อตัวอย่าง</button></p>' : '') +
      '<div class="tiles">' + tile('รายได้รวม', bt(t.rev), t.n + ' คำสั่งซื้อ' + (part ? ' เดือนนี้และเดือนก่อน' : ''), 'accent') + tile('ต้นทุนสินค้า', bt(t.cost), lack || 'ต้นทุนที่ขายออกไป') + tile('กำไรสุทธิ', bt(t.profit), lack || (t.rev ? 'อัตรากำไร ' + (t.profit / t.rev * 100).toFixed(0) + '%' : 'ยังไม่มีการขาย'), 'profit') + (counts() ? tile('มูลค่าสต็อก (ราคาขาย)', bt(st.worth), 'ต้นทุนสต็อก ' + bt(st.cost), 'dark') + tile('ชิ้นในสต็อก', baht(st.pieces), st.kinds ? st.kinds + ' แบบที่นับจำนวน' : 'ยังไม่ได้ใส่จำนวนสินค้า') + tile('รอสั่งต้นทาง', buy + ' ใบ', 'รวมสั่งในรอบถัดไป') + tile('สินค้าใกล้หมด', st.low.length + ' รายการ', 'เหลือ ≤ 3 ชิ้น', st.low.length ? 'accent' : '') + tile('กำไรเฉลี่ย/ออเดอร์', t.known ? bt(Math.round(t.profit / t.known)) : bt(0), 'ต่อคำสั่งซื้อ') :
      tile('รอสั่งต้นทาง', buy + ' ใบ', 'รวมสั่งในรอบถัดไป', 'dark') + tile('คำสั่งซื้อใหม่', wait + ' ใบ', 'รอร้านยืนยัน', wait ? 'accent' : '') + tile('รอจัดส่ง', pack + ' ใบ', 'ชำระแล้วและกำลังเตรียม') + tile('ลูกค้าที่สั่งซื้อ', people + ' คน', 'ไม่นับที่ยกเลิก') + tile('กำไรเฉลี่ย/ออเดอร์', t.known ? bt(Math.round(t.profit / t.known)) : bt(0), 'ต่อคำสั่งซื้อ')) + '</div>' +
      '<div class="g2"><section class="pn"><h2>รายได้ 7 วันล่าสุด</h2>' + chart(days) + '</section>' + (counts() ? '<section class="pn"><h2>สินค้าใกล้หมด</h2>' + (st.low.length ? '<label class="vh" for="lq">ค้นหาสินค้าใกล้หมด</label><input type="search" id="lq" placeholder="ค้นหาสินค้า" autocomplete="off"><ul class="lows">' + st.low.map(function (l) { return '<li><button type="button" data-act="fill" data-id="' + esc(l.p.id) + '"' + (Net.can('products') ? '' : ' disabled') + '><span>' + esc(l.p.name) + '<small>' + esc(label(l.v)) + '</small></span><b>' + (l.n ? 'เหลือ ' + l.n : 'หมด') + '</b></button></li>'; }).join('') + '</ul>' : '<p class="muted">' + (st.kinds ? 'สต็อกเพียงพอทุกรายการ' : 'ใส่จำนวนคงเหลือที่หน้าคลัง / สต็อก แล้วสินค้าที่ใกล้หมดจะขึ้นที่นี่') + '</p>') : needBox()) + '</section></div>' +
      '<section class="pn sp"><div class="phd"><h2>คำสั่งซื้อล่าสุด</h2><span>' + (all.length ? '' : Net.on ? '' : btn('sample', 'ดูด้วยคำสั่งซื้อตัวอย่าง', '', 'ghost')) + (Net.can('orders') ? '<a class="btn sm ghost" href="#admin-orders">ทั้งหมด</a>' : '') + '</span></div>' + grid(['คำสั่งซื้อ', 'ลูกค้า', 'การรับสินค้า', '>ยอด', '>กำไร', 'สถานะ'], all.slice(0, 6).map(function (o) { return '<tr><td><b class="oid">' + esc(o.id) + '</b><small class="mono">' + U.dateTime(o.at) + '</small></td><td>' + esc(o.customer.name) + '</td><td><span class="st new">' + (o.fulfil === 'pickup' ? 'รับที่ร้าน' : 'จัดส่ง') + '</span></td><td class="r mono">' + bt(o.total) + '</td><td class="r mono">' + (hasCost(o) ? bt(profitOf(o)) : '–') + '</td><td><span class="st ' + o.status + '">' + S.orderLabel(o) + '</span></td></tr>'; }), 'ยังไม่มีคำสั่งซื้อ') + '</section>' +
      '<section class="pn sp"><div class="phd"><h2>ขายดี</h2><span class="muted">เรียงตามยอดขาย</span></div>' + grid(['สินค้า', '>ขายไป', '>ยอดขาย'], best.map(function (x) { var p = S.product(x.i.pid); return '<tr><td><span class="pc">' + (p ? Shop.thumb(p) : '') + '<span><b>' + esc(x.i.name) + '</b><small>' + (p ? esc(Shop.CAT[p.cat].name) : '') + '</small></span></span></td><td class="r mono">' + x.q + ' ชิ้น</td><td class="r mono">' + bt(x.s) + '</td></tr>'; }), 'ยังไม่มีการขาย') + '</section>';
    return { title: 'แดชบอร์ด', html: html, after: function (root) {
      wireChart(root, days); var q = root.querySelector('#lq'); if (q) q.addEventListener('input', function () { var s = q.value.trim().toLowerCase(); root.querySelectorAll('.lows li').forEach(function (li) { li.hidden = s && li.textContent.toLowerCase().indexOf(s) < 0; }); });
      wire(root, { fill: function (b) { stockDialog(b.dataset.id); }, sample: function () { addSamples(); again(); }, unsample: function () { U.sure('ลบคำสั่งซื้อตัวอย่าง', 'คำสั่งซื้อที่ติดป้ายตัวอย่าง ' + S.orders().filter(function (o) { return o.sample; }).length + ' รายการจะถูกลบ คำสั่งซื้อจริงไม่ถูกลบ', 'ลบตัวอย่าง', dropSamples); }, costs: costDialog,
        keepnew: function () { U.sure('ลบค่าเดิมที่สำรองไว้', 'ชื่อ ราคา หมวด ต้นทุน และค่าจัดส่งชุดเก่าที่สำรองไว้จะถูกลบและนำกลับมาไม่ได้ ร้านใช้ชุดใหม่ต่อ', 'ลบค่าเดิม', function () { S.keepNew(); again(); U.toast(icon('check') + '<span>ใช้ชุดใหม่ต่อ และลบค่าสำรองแล้ว</span>'); }); },
        useold: function () { U.confirm({ title: 'นำค่าเดิมกลับมา', text: 'ชื่อ ราคา หมวด ต้นทุน และค่าจัดส่งที่เคยแก้ไว้จะกลับมาแทนชุดใหม่', yes: 'นำค่าเดิมกลับมา' }).then(function (y) { if (y) { S.undoMigrate(); window.App.brandChanged(); again(); U.toast(icon('check') + '<span>ใช้ค่าเดิมแล้ว</span>'); } }); } });
    } };
  }
  // เครื่องที่เคยแก้ราคาหรือใส่ต้นทุนไว้ก่อนเปลี่ยนตารางราคา ค่าเดิมยังเก็บสำรองอยู่ (ดู migrate ใน js/store.js)
  function oldValues() {
    var w = S.get('before'); if (!w) return ''; var n = Object.keys(w.products).length, c = Object.keys(w.costs).length;
    return '<section class="note old"><div><b>ตอนนี้ใช้ชื่อ ราคา หมวด และค่าจัดส่งชุดใหม่แล้ว</b><p>ค่าที่เคยแก้ไว้' + (n || c ? ' (' + [n ? 'สินค้า ' + n + ' รายการ' : '', c ? 'ต้นทุน ' + c + ' แบบ' : ''].filter(Boolean).join(' และ') + ')' : '') + ' ยังเก็บสำรองอยู่' + (c ? ' ต้นทุนต้องใส่ใหม่ตามราคาชุดใหม่' : '') + '</p></div><div class="chips">' + (c ? btn('costs', 'ใส่ต้นทุน', 'list') : '') + btn('keepnew', 'ใช้ชุดใหม่ต่อ', '', c ? 'ghost' : '') + btn('useold', 'นำค่าเดิมกลับมา', '', 'ghost') + '</div></section>';
  }
  function bt(n) { return '฿' + baht(n); }
  function grid(head, rows, none, cls) { var h = head.map(function (x) { return x.replace('>', ''); }); return '<div class="tw"><table class="dt ' + (cls || '') + '"><thead><tr>' + head.map(function (x) { return '<th' + (x[0] === '>' ? ' class="r"' : '') + '>' + x.replace('>', '') + '</th>'; }).join('') + '</tr></thead><tbody>' + (rows.length ? rows.join('') : '<tr><td class="none" colspan="' + h.length + '">' + (none || 'ยังไม่มีรายการ') + '</td></tr>') + '</tbody></table></div>'; }
  function tile(k, v, s, cls) { return '<div class="tile1 ' + (cls || '') + '"><span>' + k + '</span><b>' + v + '</b><small>' + s + '</small></div>'; }
  function again() { window.App.refresh(); marks((location.hash.slice(1) || '').slice(6)); }

  // คำสั่งซื้อตัวอย่างสำหรับลองระบบ ทุกใบติดป้าย "ตัวอย่าง" และลบได้ในปุ่มเดียว
  function addSamples() {
    var plan = [[6, [['neo-sci', '1', 2], ['chimi-ok', '1', 1]], 'done', ['เชียงใหม่', 'เมืองเชียงใหม่', 'สุเทพ', '50200']], [5, [['freshy-clean', '1', 3]], 'done', ['สมุทรปราการ', 'บางพลี', 'บางแก้ว', '10540']], [4, [['k5-capsule', '60', 1]], 'shipped', ['ขอนแก่น', 'เมืองขอนแก่น', 'ในเมือง', '40000']],
      [3, [['patnalin-bath', '1', 2], ['patnalin-face', '100', 1]], 'shipped', ['กรุงเทพมหานคร', 'บางนา', 'บางนาเหนือ', '10260']], [1, [['mrn-set', '1', 1], ['freshy-clean', '1', 1]], 'paid', ['ชลบุรี', 'ศรีราชา', 'ศรีราชา', '20110']], [1, [['wash-wax', '1', 2]], 'packing', ['นครราชสีมา', 'เมืองนครราชสีมา', 'ในเมือง', '30000']], [0, [['zezade', '1', 1], ['neo-sci', '1', 1]], 'new', ['ภูเก็ต', 'เมืองภูเก็ต', 'ตลาดใหญ่', '83000']]];
    var list = plan.map(function (x, n) {
      var d = new Date(); d.setDate(d.getDate() - x[0]); if (x[0]) d.setHours(10 + n, 12 + n * 5, 0, 0);
      var items = x[1].map(function (i) { var p = S.product(i[0]), v = S.variant(p, i[1]); return p && v && v.price != null ? S.lineOf(p, v, i[2]) : null; }).filter(Boolean), sum = items.reduce(function (a, i) { return a + i.qty * i.price; }, 0), a = x[3], at = d.toISOString(), fee = S.shipFee(sum, a[0]); if (fee == null && x[2] !== 'new') fee = 50;
      return { id: S.newId(d), at: at, sample: true, customer: { name: 'ลูกค้าตัวอย่าง ' + (n + 1), phone: '080000000' + (n + 1) }, fulfil: 'ship', address: { detail: (n + 1) + ' ถนนตัวอย่าง', province: a[0], district: a[1], subdistrict: a[2], zip: a[3] }, items: items, subtotal: sum, ship: fee, total: sum + (fee || 0), pay: 'later', note: '', status: x[2], track: '', log: [{ s: 'new', at: at }] };
    }).filter(function (o) { return o.items.length; });
    S.saveOrders(list.concat(S.orders()).sort(function (a, b) { return a.at < b.at ? 1 : -1; }));
  }
  function dropSamples() { S.removeOrders(S.orders().filter(function (o) { return o.sample; }).map(function (o) { return o.id; })); U.toast(icon('check') + '<span>ลบคำสั่งซื้อตัวอย่างแล้ว</span>'); again(); }

  // ---------- คำสั่งซื้อ ----------
  var of = { q: '', s: '' };
  function phoneText(p) { var d = String(p || '').replace(/\D/g, ''); return d.length === 10 ? d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6) : d.length === 9 ? d.slice(0, 2) + '-' + d.slice(2, 5) + '-' + d.slice(5) : String(p || ''); }
  function addressOf(o) { return o.fulfil === 'pickup' ? 'รับสินค้าที่ร้าน' : S.addressText(o.address); }
  function orders() {
    var all = S.orders();
    return { title: 'คำสั่งซื้อ', html: headline('คำสั่งซื้อ', '<span id="osum"></span>', btn('csv', 'ดาวน์โหลดคำสั่งซื้อ (Excel)', 'copy', 'ghost') + btn('import', 'นำเข้าจากแชท', 'copy', 'ghost') + (Net.can('dash') ? '<a class="btn sm ghost" href="#admin">← แดชบอร์ด</a>' : '')) + driveNote() +
      '<section class="pn"><div class="flt"><div><label class="vh" for="oq">ค้นหาคำสั่งซื้อ</label><input type="search" id="oq" placeholder="ค้นหาลูกค้า: ชื่อ เบอร์โทร หรือเลขคำสั่งซื้อ" value="' + esc(of.q) + '" autocomplete="off"></div><div><label class="vh" for="os">สถานะ</label><select id="os"><option value="">ทุกสถานะ</option><option value="slip"' + (of.s === 'slip' ? ' selected' : '') + '>รอร้านตรวจเงินเข้า (' + all.filter(S.checking).length + ')</option>' + S.STATUS.map(function (s) { return '<option value="' + s.id + '"' + (of.s === s.id ? ' selected' : '') + '>' + s.label + ' (' + all.filter(function (o) { return o.status === s.id; }).length + ')</option>'; }).join('') + '</select></div>' + (Net.can('settings') ? '<a class="btn sm ghost" href="#admin-shop">ตั้งค่าค่าจัดส่ง</a>' : '') + '</div><div id="ol"></div></section>',
      after: function (root) {
        var q = root.querySelector('#oq'), sel = root.querySelector('#os'), out = root.querySelector('#ol');
        function list() { var t = q.value.trim().toLowerCase(); of.q = q.value; of.s = sel.value; return S.orders().filter(function (o) { return (!of.s || (of.s === 'slip' ? S.checking(o) : o.status === of.s)) && (!t || [o.id, o.customer.name, o.customer.phone, phoneText(o.customer.phone), addressOf(o), o.track, o.items.map(function (i) { return i.name; }).join(' ')].join(' ').toLowerCase().indexOf(t) > -1); }); }
        function row(o) {
          var d = new Date(o.at), id = esc(o.id), n = o.items.reduce(function (a, i) { return a + i.qty; }, 0);
          return '<tr><td class="nw"><b>' + U.date(o.at) + '</b><small>' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) + ' น.</small><button type="button" class="oidb" data-act="open" data-id="' + id + '">' + id + '</button><span class="tags"><span class="st new">' + (o.fulfil === 'pickup' ? 'รับที่ร้าน' : 'จัดส่ง') + '</span>' + (o.line ? '<span class="st">LINE</span>' : '') + (o.sample ? '<span class="st">ตัวอย่าง</span>' : '') + '</span></td>' +
            '<td><b>' + esc(o.customer.name) + '</b><small class="mono">' + esc(phoneText(o.customer.phone)) + '</small><small class="adr">' + esc(addressOf(o)) + '</small></td>' +
            '<td>' + o.items.map(function (i) { return '<span class="itm">' + esc(i.name) + (i.label ? ' <small>' + esc(i.label) + '</small>' : '') + ' ×<b>' + i.qty + '</b></span>'; }).join('') + '<small class="pcs">' + n + ' ชิ้น' + (o.ship ? ' + ส่ง ' + bt(o.ship) : o.ship == null ? ' รอค่าจัดส่ง' : '') + '</small></td>' +
            '<td class="r nw"><b class="osum">' + bt(o.total) + '</b><small>' + (o.items.some(function (i) { return i.cost != null; }) ? 'กำไร ' + bt(profitOf(o)) : 'ยังไม่ใส่ต้นทุน') + '</small></td>' +
            '<td><span class="st ' + o.status + '">' + S.orderLabel(o) + '</span><small>' + esc(S.PAY[o.pay] || o.pay) + '</small>' + (o.sc && (o.sc.flags || []).length && S.checking(o) ? '<small class="fl">สลิปนี้ต้องดูเอง</small>' : '') + (o.slip ? '<button type="button" class="slt" data-act="open" data-id="' + id + '" aria-label="ดูสลิป ' + id + '"><img src="' + esc(o.slip) + '" alt="" loading="lazy">ดูสลิป</button>' : '') + (o.track ? '<small>พัสดุ ' + esc(o.track) + '</small>' : '') + '</td>' +
            '<td><div class="acts">' + (sends(o) ? '<form data-track="' + id + '"><input aria-label="เลขพัสดุ ' + id + '" placeholder="เลขพัสดุ" value="' + esc(o.track || '') + '" maxlength="40" autocomplete="off"><button class="btn sm ghost">บันทึก</button></form>' : '') + stepBtn(o) + act2('open', 'ย้อนขั้น / ยกเลิก', id, 'ghost') + act2('reply', 'ข้อความตอบลูกค้า', id) + act2('ship', 'ใบจัดส่ง', id) + act2('bill', 'ใบเสร็จ', id) + (Net.can('owner') ? act2('del', 'ลบ', id, 'danger') : '') + '</div></td></tr>';
        }
        function held() { var m = /^\s*(ORD-\d{6}-[2-9A-Z]{4})\s*$/i.exec(of.q); return m && Net.on && Net.can('orders') && !S.order(m[1].toUpperCase()) ? m[1].toUpperCase() : ''; }
        function draw() {
          var l = withCost(list()), t = money(l.filter(live)); root.querySelector('#osum').innerHTML = 'แสดง <b>' + l.length + '</b> คำสั่งซื้อ · รายได้รวม <b>' + bt(t.rev) + '</b> · กำไรรวม <b>' + bt(t.profit) + '</b>';
          out.innerHTML = grid(['วันที่ / เวลา', 'ลูกค้า', 'รายการสินค้า', '>ยอดเงิน', 'สถานะ', 'จัดการ'], l.slice(0, 150).map(row), all.length ? 'ไม่มีคำสั่งซื้อที่ตรงกับเงื่อนไข' : 'ยังไม่มีคำสั่งซื้อ เมื่อลูกค้าสั่ง รายการจะขึ้นที่นี่เอง', 'cards') + (l.length > 150 ? '<p class="hint">แสดง 150 รายการล่าสุด ใช้ช่องค้นหาเพื่อดูรายการเก่า</p>' : '') + (!l.length && held() ? '<p class="hint">ถ้าลูกค้าโอนแล้วแต่ระบบไม่รับสลิป คำสั่งซื้อจะยังไม่เข้าหลังร้าน ดูเงินเข้าในแอปธนาคารแล้วกดรับเข้าระบบได้</p>' + btn('take', 'รับ ' + held() + ' เข้าระบบ', 'check') : '') + (!all.length && !Net.on ? btn('sample', 'ดูด้วยคำสั่งซื้อตัวอย่าง') : ''); U.hold(out);
        }
        q.addEventListener('input', draw); sel.addEventListener('change', draw); draw();
        root.addEventListener('submit', function (e) { var id = e.target.dataset.track; if (!id) return; e.preventDefault(); S.updateOrder(id, { track: e.target.querySelector('input').value.trim() }); saved(); again(); });
        wire(root, { step: function (b) { var t = b.closest('.acts').querySelector('[data-track] input'); if (moveOn(b.dataset.id, b.dataset.to, t && b.dataset.to === 'shipped' ? { track: t.value.trim() } : {})) again(); }, take: function (b) { var id = held(); b.disabled = true; Net.pull({ op: 'do', ops: [{ fn: 'takeOrder', args: [id] }] }).then(function () { U.toast(S.order(id) ? icon('check') + '<span>รับ ' + id + ' เข้าระบบแล้ว</span>' : '<span>ไม่พบคำสั่งซื้อเลขนี้</span>', 4000); }, function () { b.disabled = false; U.toast('<span>ทำรายการไม่ได้ กรุณาลองอีกครั้ง</span>'); }); }, import: importDialog, open: function (b) { if (Date.now() - moved > 700) orderDialog(b.dataset.id); }, sample: function () { addSamples(); again(); }, csv: function () { csv('คำสั่งซื้อ', tsv(list())); },
          reply: function (b) { U.copyText(replyText(S.order(b.dataset.id)), 'คัดลอกแล้ว นำไปวางในแชทลูกค้าได้'); }, ship: function (b) { paper(shipPaper(S.order(b.dataset.id))); }, bill: function (b) { paper(billPaper(S.order(b.dataset.id))); }, del: function (b) { dropOrder(S.order(b.dataset.id), again); } });
      } };
  }
  // ปุ่มขั้นถัดไปของคำสั่งซื้อ ขึ้นทีละปุ่มเมื่อขั้นก่อนหน้าเสร็จแล้ว
  var GO = { paid: 'รับเงินแล้ว', packing: 'เตรียมจัดส่ง', shipped: 'จัดส่งแล้ว', done: 'ส่งสำเร็จ' }, GOIC = { paid: 'check', packing: 'box', shipped: 'truck', done: 'check' }, moved = 0;
  function sends(o) { return o.fulfil !== 'pickup' && (/^(packing|shipped)$/.test(o.status) || !!o.track); }
  function goLabel(o, to) { return o.fulfil === 'pickup' && to !== 'paid' ? S.stepLabel(o, to) : GO[to]; }
  function stepBtn(o) { var to = S.nextOf(o); return to ? '<button type="button" class="btn sm nx" data-act="step" data-id="' + esc(o.id) + '" data-to="' + to + '">' + icon(GOIC[to], 20) + goLabel(o, to) + '</button>' : ''; }
  // กดรัวสองครั้ง ปุ่มขั้นถัดไปจะมาอยู่ที่เดิมพอดี จึงเว้นจังหวะไว้
  function moveOn(id, to, more) {
    if (Date.now() - moved < 700) return false; moved = Date.now();
    var o = S.updateOrder(id, Object.assign({ status: to }, more)); if (!o) return false; U.toast(icon('check') + '<span>' + esc(id) + ' ' + esc(S.orderLabel(o)) + '</span>', 2200); return true;
  }
  function act2(act, text, id, cls) { return '<button type="button" class="btn sm ' + (cls || '') + '" data-act="' + act + '" data-id="' + id + '">' + text + '</button>'; }
  function dropOrder(o, done) { U.confirm({ title: 'ลบคำสั่งซื้อนี้', text: o.id + ' ของ ' + o.customer.name + ' จะถูกลบและกู้คืนไม่ได้ หากเพียงต้องการยกเลิก ให้เปลี่ยนสถานะเป็นยกเลิกแทน' + inDrive(), yes: 'ลบคำสั่งซื้อ', danger: true }).then(function (y) { if (y) { S.removeOrders([o.id]); done(); } }); }

  // ---------- พิมพ์ใบจัดส่งและใบเสร็จ ----------
  // วางเอกสารไว้ในหน้าเดิมแล้วสั่งพิมพ์ ส่วนอื่นของหน้าซ่อนด้วย @media print
  function paper(html) {
    var d = document.getElementById('paper'); if (!d) { d = document.createElement('div'); d.id = 'paper'; document.body.appendChild(d); }
    d.innerHTML = html; var im = d.querySelectorAll('img'); Promise.all([].map.call(im, function (i) { return i.decode().catch(function () {}); })).then(function () { window.print(); });
  }
  function sender() { var b = S.brand(); return '<p class="from"><b>ผู้ส่ง:</b> ' + esc([b.name, b.phone].filter(Boolean).join(' · ')) + (b.address ? '<br>' + esc(b.address) : '') + '</p>'; }
  function paperHead(o, t) { return '<header><div><h1>' + esc(S.brand().name) + '</h1><p>' + t + '</p></div><div><b>' + esc(o.id) + '</b><p>' + U.dateTime(o.at) + '</p></div></header>'; }
  function shipPaper(o) {
    return '<article>' + paperHead(o, 'ใบจัดส่งสินค้า') + '<h2>ผู้รับ / ส่งถึง</h2><p class="to">' + esc(o.customer.name) + '<br>โทร. ' + esc(phoneText(o.customer.phone)) + '</p><p class="ad">' + esc(addressOf(o)) + '</p><h2>รายการสินค้า</h2><ul>' + o.items.map(function (i) { return '<li>' + esc(i.name + ' ' + i.label) + ' × ' + i.qty + '</li>'; }).join('') + '</ul>' + (o.pay === 'cod' ? '<p class="to">เก็บเงินปลายทาง ' + baht(o.total) + ' บาท</p>' : '') + (o.note ? '<p>หมายเหตุ: ' + esc(o.note) + '</p>' : '') + sender() + '</article>';
  }
  function billPaper(o) {
    return '<article>' + paperHead(o, 'ใบเสร็จรับเงิน') + '<p>ลูกค้า: <b>' + esc(o.customer.name) + '</b> โทร. ' + esc(phoneText(o.customer.phone)) + '<br>' + esc(addressOf(o)) + '</p><table><thead><tr><th>รายการ</th><th>จำนวน</th><th>ราคา</th><th>รวม</th></tr></thead><tbody>' + o.items.map(function (i) { return '<tr><td>' + esc(i.name + ' ' + i.label) + '</td><td>' + i.qty + '</td><td>' + baht(i.price) + '</td><td>' + baht(i.price * i.qty) + '</td></tr>'; }).join('') + '</tbody><tfoot><tr><td colspan="3">ค่าจัดส่ง</td><td>' + (o.ship == null ? '–' : baht(o.ship)) + '</td></tr><tr class="g"><td colspan="3">ยอดรวม (บาท)</td><td>' + baht(o.total) + '</td></tr></tfoot></table><p>ชำระโดย ' + esc(S.PAY[o.pay] || o.pay) + ' · สถานะ ' + S.statusLabel(o.status) + '</p>' + sender() + '</article>';
  }
  // ไฟล์ตารางเปิดใน Excel ได้ทันที ขึ้นต้นด้วย BOM เพื่อให้ภาษาไทยอ่านออก
  function csv(name, text) {
    var body = '\ufeff' + text.split('\n').map(function (r) { return r.split('\t').map(function (c) { return /[",]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(','); }).join('\r\n'), d = new Date(), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([body], { type: 'text/csv;charset=utf-8' })); a.download = name + '-' + d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2) + '.csv'; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  }
  // ช่องที่ขึ้นต้นด้วย = + - @ ใส่ ' นำหน้า กันโปรแกรมตารางอ่านเป็นสูตร
  function cell(x) { x = String(x == null ? '' : x).replace(/[\t\r\n]+/g, ' '); return /^[=+\-@]/.test(x) ? "'" + x : x; }
  function tsv(list) {
    var rows = [['เลขคำสั่งซื้อ', 'วันที่', 'ชื่อ', 'เบอร์', 'ที่อยู่', 'รายการ', 'ค่าสินค้า', 'ค่าจัดส่ง', 'ยอดรวม', 'วิธีชำระเงิน', 'สถานะ', 'เลขพัสดุ', 'หมายเหตุ']];
    list.forEach(function (o) { rows.push([o.id, U.dateTime(o.at), o.customer.name, phoneText(o.customer.phone), addressOf(o), o.items.map(function (i) { return i.name + ' ' + i.label + ' x' + i.qty; }).join('; '), o.subtotal, o.ship == null ? '' : o.ship, o.total, S.PAY[o.pay] || o.pay, S.statusLabel(o.status), o.track, o.note]); });
    return rows.map(function (r) { return r.map(cell).join('\t'); }).join('\n');
  }
  // ข้อความตอบลูกค้าตามสถานะ
  function replyText(o) {
    var b = S.brand(), p = b.pay, t = ['ร้าน' + b.name.replace(/^ร้าน/, '') + ' คำสั่งซื้อ ' + o.id];
    if (o.status === 'new') {
      t.push('ค่าสินค้า ' + baht(o.subtotal) + ' บาท', o.fulfil === 'pickup' ? 'รับสินค้าที่ร้าน' : 'ค่าจัดส่ง ' + (o.ship == null ? '(ใส่ค่าจัดส่ง)' : baht(o.ship) + ' บาท'), 'ยอดรวม ' + baht(o.total) + ' บาท');
      if (o.pay === 'promptpay') t.push('พร้อมเพย์ ' + p.promptpay.id + (p.promptpay.name ? ' ' + p.promptpay.name : '')); else if (o.pay === 'bank') t.push('โอนเข้าบัญชี ' + [p.bank.bank, p.bank.no, p.bank.name].filter(Boolean).join(' ')); else if (o.pay === 'later') t.push('เลขบัญชี ' + (p.bank.no ? [p.bank.bank, p.bank.no, p.bank.name].filter(Boolean).join(' ') : '(ใส่เลขบัญชี)'));
      t.push(o.pay === 'cod' ? 'ชำระเงินปลายทาง กรุณาตอบยืนยัน แล้วร้านจะจัดส่งให้' : 'โอนแล้วกรุณาส่งหลักฐานการโอนในแชทนี้');
    } else if (o.status === 'shipped') t.push('จัดส่งแล้ว' + (o.track ? ' เลขพัสดุ ' + o.track : ''));
    else t.push('สถานะ ' + S.orderLabel(o));
    return t.join('\n');
  }
  // ผลตรวจสลิปของระบบ: เวลาโอนเทียบเวลาที่จองไว้ และเรื่องที่ร้านต้องดูเอง
  var FLAG = { noread: 'ระบบอ่านรูปสลิปใบนี้ไม่ได้', time: 'อ่านเวลาโอนจากรูปได้ไม่ชัด ดูเวลาในสลิปเองว่าอยู่หลังเวลาที่จองไว้', day: 'วันที่ในรูปไม่ตรงกับวันที่ในเลขอ้างอิงของสลิป รูปอาจถูกแก้', early: 'เวลาในรูปดูเหมือนก่อนเวลาที่จองไว้ แต่อ่านได้ไม่ชัด', ahead: 'เวลาในรูปเป็นเวลาที่ยังมาไม่ถึง', wait: 'ธนาคารยังไม่มีข้อมูลสลิปนี้ รอราว 5 นาทีแล้วกดตรวจอีกครั้ง', down: 'ถามบริการตรวจสลิปไม่ได้ในตอนนั้น', who: 'บริการยืนยันบัญชีผู้รับไม่ได้ เทียบชื่อผู้รับเอง', less: 'ยอดโอนน้อยกว่ายอดคำสั่งซื้อ', 'slip-old': 'โอนก่อนเวลาที่จองไว้', 'slip-fake': 'ธนาคารไม่พบรายการโอนของสลิปนี้', 'slip-to': 'โอนเข้าบัญชีอื่น ไม่ใช่บัญชีของร้าน' };
  function slipBox(o) {
    var c = o.sc || {}, v = c.svc && c.svc.at ? c.svc : null, t = v ? v.at : c.seen, f = c.flags || [], li = function (k, x) { return x ? '<div><dt>' + k + '</dt><dd>' + esc(x) + '</dd></div>' : ''; };
    return '<dl class="kv">' + li('จองเวลาไว้', U.stamp(o.at)) + li('ลูกค้าบันทึก QR', o.qrSave && U.stamp(o.qrSave)) + li(v ? 'เวลาโอน (ธนาคาร)' : 'เวลาโอน (อ่านจากรูป)', t ? U.stamp(t) : o.sc ? 'อ่านไม่ได้' : '') + li('แนบสลิปเมื่อ', o.slipAt && U.stamp(o.slipAt)) + li('ธนาคารผู้โอน', c.bank) + li('ยอดโอน', v && baht(v.amount) + ' บาท') + li('ผู้โอน', v && v.from) + li('ผู้รับ', v && v.to) + li('เลขอ้างอิง', c.ref) + '</dl>' +
      (f.length ? '<div class="note bad">' + f.map(function (k) { return '<p>' + (FLAG[k] || esc(k)) + '</p>'; }).join('') + '</div>' : v ? '<p class="note">ธนาคารยืนยันแล้ว ยอดครบ เข้าบัญชีร้าน และโอนหลังเวลาที่จองไว้</p>' : '') + (v && !f.length ? '' : '<p class="hint">' + (o.sc && !v ? 'ระบบตรวจได้ว่ามี QR ของสลิป ไม่ซ้ำกับใบอื่น และเวลาโอน แต่ยังไม่ได้ถามธนาคาร ' : '') + 'ดูยอดในแอปธนาคารก่อนทุกครั้ง รูปสลิปปลอมได้</p>');
  }
  function stepBox(o) {
    var l = S.steps(o), at = l.indexOf(o.status), back = S.backOf(o), off = o.status === 'cancel';
    return '<h3>สถานะ</h3>' + (off ? '<p><span class="st cancel">ยกเลิก</span></p>' : '<ol class="stp5">' + l.map(function (s, i) { return '<li class="' + (i <= at ? 'on' : '') + '"' + (i === at ? ' aria-current="step"' : '') + '>' + (i === at ? esc(S.orderLabel(o)) : s === 'new' ? 'สั่งซื้อแล้ว' : S.stepLabel(o, s)) + '</li>'; }).join('') + '</ol>') + (S.checking(o) ? '' : stepBtn(o)) +
      '<p class="undo">' + (back ? '<button type="button" class="link" data-act="step" data-to="' + back + '">' + (off ? 'นำกลับมาเป็น' : 'ย้อนกลับเป็น') + S.stepLabel(o, back) + '</button>' : '') + (off ? '' : '<button type="button" class="link dl" data-act="off">ยกเลิกคำสั่งซื้อ</button>') + '</p>';
  }
  function orderDialog(id) {
    var o = S.order(id); if (!o) return;
    var c = withCost([o])[0], profit = c.items.some(function (i) { return i.cost != null; }) ? '<div><dt>กำไร' + (hasCost(c) ? '' : ' (เฉพาะที่ทราบต้นทุน)') + '</dt><dd>' + baht(profitOf(c)) + ' บาท</dd></div>' : '';
    U.dialog({ key: 'order ' + id, title: o.id, cls: 'wide', body: '<div class="od"><section><h3>รายการ</h3><ul class="oi">' + o.items.map(function (i) { var p = S.product(i.pid); return '<li>' + (p ? Shop.thumb(p) : '<span></span>') + '<span><b>' + esc(i.name) + '</b><small>' + esc(i.label) + ' · ' + baht(i.price) + ' × ' + i.qty + '</small></span><span class="num">' + baht(i.price * i.qty) + '</span></li>'; }).join('') + '</ul>' +
      '<dl class="kv"><div><dt>ค่าสินค้า</dt><dd>' + baht(o.subtotal) + ' บาท</dd></div>' + profit + '<div><dt>วิธีชำระเงิน</dt><dd>' + esc(S.PAY[o.pay] || o.pay) + '</dd></div>' + (o.line ? '<div><dt>สั่งทาง LINE</dt><dd>' + esc(o.line.n || 'ไม่ทราบชื่อในแชท') + '</dd></div>' : '') + '</dl>' + (o.slip ? '<h3 style="margin-top:18px">สลิปการโอน</h3>' + slipBox(o) + '<a href="' + esc(o.slip) + '" target="_blank" rel="noopener"><img class="slimg" src="' + esc(o.slip) + '" alt="สลิปการโอนของ ' + esc(o.customer.name) + '"></a>' + (S.checking(o) ? '<p style="margin-top:12px">' + stepBtn(o) + (o.sc && o.sc.svc && o.sc.flags.length ? ' ' + btn('again', 'ตรวจกับธนาคารอีกครั้ง', '', 'ghost') : '') + '</p>' : '') : '') + '</section>' +
      '<section class="stack"><h3>ลูกค้า</h3><p><b>' + esc(o.customer.name) + '</b><br><a href="tel:' + esc(String(o.customer.phone).replace(/[^\d+]/g, '')) + '">' + esc(phoneText(o.customer.phone)) + '</a><br>' + esc(addressOf(o)) + (o.note ? '<br><span class="wait">' + esc(o.note) + '</span>' : '') + '</p>' + btn('addr', 'คัดลอกที่อยู่', 'copy', 'ghost') + stepBox(o) +
      '<div class="grid2">' + (o.fulfil === 'pickup' ? '' : '<div class="f"><label for="o-ship">ค่าจัดส่ง (บาท)</label><input type="number" id="o-ship" min="0" step="1" inputmode="numeric" value="' + (o.ship == null ? '' : o.ship) + '" placeholder="ยังไม่ได้แจ้ง"></div>') + '</div>' + (o.fulfil === 'pickup' ? '' : '<div class="f"><label for="o-tr">เลขพัสดุ</label><input type="text" id="o-tr" maxlength="60" value="' + esc(o.track) + '" autocomplete="off"></div>') + '<p class="tot2" id="o-tot"></p></section></div>',
      foot: (Net.can('owner') ? '<button type="button" class="link dl" data-act="del">ลบคำสั่งซื้อ</button>' : '') + btn('reply', 'คัดลอกข้อความตอบลูกค้า', 'copy'),
      init: function (d, close) {
        function tot() { var n = S.order(id); d.querySelector('#o-tot').textContent = 'รวม ' + baht(n.total) + ' บาท' + (n.ship == null ? ' ยังไม่รวมค่าจัดส่ง' : ''); } tot();
        d.addEventListener('change', function (e) {
          var v = e.target.value;
          if (e.target.id === 'o-ship') { var s = v === '' ? null : Math.max(0, +v || 0); S.updateOrder(id, { ship: s, total: o.subtotal + (s || 0) }); }
          if (e.target.id === 'o-tr') S.updateOrder(id, { track: v.trim() }); tot(); saved();
        });
        wire(d, { again: function (b) { b.disabled = true; Net.pull({ op: 'slipAgain', id: id }).then(function () { close(); orderDialog(id); }, function () { b.disabled = false; U.toast('<span>ถามธนาคารไม่ได้ในขณะนี้ กรุณาลองใหม่ภายหลัง</span>'); }); }, step: function (b) { var t = d.querySelector('#o-tr'); if (moveOn(id, b.dataset.to, t && b.dataset.to === 'shipped' ? { track: t.value.trim() } : {})) { close(); orderDialog(id); } }, off: function () { U.sure('ยกเลิกคำสั่งซื้อนี้', o.id + ' ของ ' + o.customer.name + ' ลูกค้าจะเห็นว่ายกเลิกแล้ว', 'ยกเลิกคำสั่งซื้อ', function () { if (moveOn(id, 'cancel')) { close(); orderDialog(id); } }); }, addr: function () { U.copyText(o.customer.name + '\n' + phoneText(o.customer.phone) + '\n' + addressOf(o), 'คัดลอกที่อยู่แล้ว'); }, reply: function () { U.copyText(replyText(S.order(id)), 'คัดลอกแล้ว นำไปวางในแชทลูกค้าได้'); },
          del: function () { dropOrder(o, close); } });
      }, onClose: again });
  }
  function importDialog() {
    U.dialog({ key: 'import', title: 'นำเข้าคำสั่งซื้อจากแชท', body: '<div class="f"><label for="im">วางข้อความสรุปที่ลูกค้าส่งมา</label><textarea id="im" rows="9" placeholder="คำสั่งซื้อ ORD-…"></textarea></div><div id="im-out" aria-live="polite"></div>', foot: '<button type="button" class="btn" data-act="go" disabled>เพิ่มคำสั่งซื้อ</button>',
      init: function (d, close) {
        var t = d.querySelector('#im'), out = d.querySelector('#im-out'), go = d.querySelector('[data-act=go]'), got = null; t.focus();
        t.addEventListener('input', function () {
          got = null; go.disabled = true; if (!t.value.trim()) { out.innerHTML = ''; return; }
          var r = S.readOrderText(t.value.slice(0, 20000)); if (r.error) { out.innerHTML = '<p class="note bad">' + r.error + '</p>'; return; }
          var o = r.order, w = [];
          if (r.exists) w.push('มีคำสั่งซื้อนี้ในเครื่องแล้ว'); if (r.unknown.length) w.push('ไม่พบสินค้า ' + r.unknown.join(', ')); if (r.diff != null) w.push('ยอดในข้อความคือ ' + baht(r.diff) + ' บาท แต่ราคาในร้านตอนนี้รวมได้ ' + baht(o.subtotal) + ' บาท ระบบใช้ราคาในร้าน');
          out.innerHTML = '<div class="hit"><h3>' + esc(o.id) + ' · ' + baht(o.total) + ' บาท' + (o.ship == null ? ' ยังไม่รวมค่าจัดส่ง' : '') + '</h3><p>' + esc(o.customer.name || 'ไม่พบชื่อ') + ' ' + esc(phoneText(o.customer.phone)) + '<br>' + esc(addressOf(o)) + '</p><p>' + o.items.map(function (i) { return esc(i.name + ' ' + i.label) + ' × ' + i.qty; }).join('<br>') + '</p></div>' + w.map(function (x) { return '<p class="note bad">' + esc(x) + '</p>'; }).join('');
          if (!r.exists) { got = o; go.disabled = false; }
        });
        wire(d, { go: function () { if (!got) return; S.importOrder(got); close(); U.toast(icon('check') + '<span>เพิ่ม ' + esc(got.id) + ' แล้ว</span>'); } });
      }, onClose: again });
  }

  // ---------- สินค้า ----------
  var pf = { q: '', c: '' };
  function stateOf(p) { return p.hidden ? ['ซ่อนอยู่', 'cancel'] : !S.priced(p).length ? ['รอราคา', 'new'] : !p.variants.some(function (v) { return S.canBuy(p, v); }) ? ['สินค้าหมด', 'shipped'] : ['จำหน่ายอยู่', 'done']; }
  // สินค้าที่ซ่อนไว้อยู่ท้ายรายการ
  function shownFirst() { var l = S.products(true); return l.filter(function (p) { return !p.hidden; }).concat(l.filter(function (p) { return p.hidden; })); }
  function products() {
    var all = S.products(true), st = stock(), low = {}; st.low.forEach(function (l) { low[l.p.id] = 1; }); low = Object.keys(low).length;
    var c0 = counts(), name = c0 ? 'คลัง / สต็อก' : 'สินค้า'; return { title: name, html: headline(name, c0 ? 'จำนวนคงเหลือ ต้นทุน และราคาของสินค้าทุกชิ้น' : 'ราคา ต้นทุน ภาพ และรายละเอียดของสินค้าทุกชิ้น') + '<div class="tl sp0">' + btn('csv', 'ดาวน์โหลดเป็น Excel', 'copy', 'ghost') + btn('costs', 'ใส่ต้นทุน', 'list', 'ghost') + btn('add', 'เพิ่มสินค้า', 'plus') + '</div>' + (low ? '<p class="note warn">มีสินค้าใกล้หมด <b>' + low + '</b> รายการ ควรเติมสต็อก</p>' : '') +
      '<section class="pn"><div class="flt"><div><label class="vh" for="pq">ค้นหาสินค้า</label><input type="search" id="pq" placeholder="ค้นหาสินค้า" value="' + esc(pf.q) + '" autocomplete="off"></div><div><label class="vh" for="pc">หมวด</label><select id="pc"><option value="">ทุกหมวด</option>' + window.CATS.map(function (c) { return '<option value="' + c.id + '"' + (pf.c === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></div></div>' + (S.hasTiers() ? '<p class="hint">ต้นทุนคือราคาส่งช่อง -5% ในตารางของร้านต้นทาง แก้เองได้ทุกแบบ และเห็นเฉพาะหลังบ้าน</p>' : '') + '<div id="pl"></div></section>',
      after: function (root) {
        var q = root.querySelector('#pq'), c = root.querySelector('#pc'), out = root.querySelector('#pl');
        function range(l) { var a = Math.min.apply(null, l), b = Math.max.apply(null, l); return l.length ? bt(a) + (b > a ? '–' + baht(b) : '') : '–'; }
        // สินค้าที่มีหลายแบบแสดงทีละบรรทัด ต้นทุนกับราคาขายจึงเทียบกันได้ตรงแบบ
        function lines(p, k) { var v = p.variants, has = v.filter(function (x) { return x[k] != null && x[k] !== ''; }); if (v.length < 2 || v.length > 6 || !has.length) return range(has.map(function (x) { return +x[k]; })); return v.map(function (x) { return '<span class="pvl"><small>' + esc(label(x)) + '</small> ' + (x[k] == null || x[k] === '' ? '–' : bt(+x[k])) + '</span>'; }).join(''); }
        function draw() {
          pf.q = q.value; pf.c = c.value; var t = q.value.trim().toLowerCase();
          var l = shownFirst().filter(function (p) { return (!c.value || p.cat === c.value) && (!t || (p.name + ' ' + (p.kw || '')).toLowerCase().indexOf(t) > -1); });
          out.innerHTML = grid(['#', 'สินค้า', 'หมวด'].concat(c0 ? '>คงเหลือ' : [], '>ต้นทุน', '>ราคาขาย', 'จัดการ'), l.map(function (p, i) {
            var x = stateOf(p), n = p.variants.reduce(function (a, v) { var s = S.stockOf(v); return s === Infinity ? a : (a || 0) + s; }, null), id = esc(p.id), few = p.variants.some(function (v) { return S.stockOf(v) <= 3; });
            return '<tr' + (p.hidden ? ' class="off"' : '') + '><td class="mono">' + (i + 1) + '</td><td><span class="pc">' + Shop.thumb(p) + '<span><button type="button" class="pname" data-act="edit" data-id="' + id + '">' + esc(p.name) + '</button><small>' + p.variants.length + ' แบบ' + (!p.img ? ' · รอภาพ' : '') + (x[1] !== 'done' ? ' · ' + x[0] : '') + '</small></span></span></td><td>' + esc(Shop.CAT[p.cat].name) + '</td>' + (c0 ? '<td class="r" data-l="คงเหลือ"><b class="stq' + (few ? ' few' : '') + '">' + (n == null ? '–' : n) + '</b>' + (n == null ? '<small>ยังไม่นับ</small>' : '') + '</td>' : '') + '<td class="r mono" data-l="ต้นทุน">' + lines(p, 'cost') + '</td><td class="r mono" data-l="ราคาขาย">' + lines(p, 'price') + '</td><td><div class="acts flow">' + act2('edit', 'แก้ไข', id, 'ghost') + act2('hide', p.hidden ? 'แสดง' : 'ซ่อน', id, 'ghost') + (c0 ? act2('fill', '+สต็อก', id) : '') + (p.added ? act2('del', 'ลบ', id, 'danger') : '') + '</div></td></tr>';
          }), 'ไม่พบสินค้านี้', 'cards'); U.hold(out);
        }
        q.addEventListener('input', draw); c.addEventListener('change', draw); draw();
        wire(root, { edit: function (b) { productDialog(b.dataset.id); }, add: function () { productDialog(null); }, costs: costDialog, fill: function (b) { stockDialog(b.dataset.id); },
          hide: function (b) { var p = S.product(b.dataset.id); saved(S.saveProduct(p.id, { hidden: !p.hidden })); again(); },
          del: function (b) { var p = S.product(b.dataset.id); U.confirm({ title: 'ลบสินค้านี้', text: p.name + ' จะหายจากร้าน', yes: 'ลบ', danger: true }).then(function (y) { if (y) { S.resetProduct(p.id); again(); } }); },
          csv: function () { csv('สินค้า', [['สินค้า', 'แบบ', 'หมวด'].concat(c0 ? 'คงเหลือ' : [], 'ต้นทุน', 'ราคาขาย', 'สถานะ')].concat([].concat.apply([], shownFirst().map(function (p) { return p.variants.map(function (v) { var n = S.stockOf(v); return [p.name, label(v), Shop.CAT[p.cat].name].concat(c0 ? (n === Infinity ? '' : n) : [], [v.cost, v.price, p.hidden ? 'ซ่อน' : 'ขายอยู่']); }); }))).map(function (r) { return r.map(cell).join('\t'); }).join('\n')); } });
      } };
  }
  // รับของเข้า: บวกจากจำนวนเดิม แบบที่ยังไม่นับเริ่มจาก 0
  function addStock(id, more) {
    var p = S.product(id); return S.saveProduct(id, { variants: p.variants.map(function (v) { var o = Object.assign({}, v), n = more[v.id]; delete o.cost; if (n) o.stock = Math.max(0, (v.stock == null || v.stock === '' ? 0 : +v.stock) + n); return o; }) });
  }
  function stockDialog(id) {
    var p = S.product(id); if (!p) return;
    U.dialog({ key: 'stock ' + id, title: 'เพิ่มสต็อก ' + p.name, cls: 'small', body: '<form class="stack" id="stf">' + p.variants.map(function (v, i) { var n = S.stockOf(v); return '<div class="f"><label for="sk' + i + '">' + esc(label(v) || 'จำนวน') + ' <small class="muted">' + (n === Infinity ? 'ยังไม่นับ' : 'เหลือ ' + n) + '</small></label><input type="number" id="sk' + i + '" data-v="' + esc(v.id) + '" min="0" step="1" inputmode="numeric" placeholder="จำนวนที่รับเข้า"></div>'; }).join('') + '<p class="hint">ต้องการลดหรือแก้จำนวน ให้กดแก้ไขสินค้า</p></form>', foot: btn('go', 'เพิ่มสต็อก', 'plus'),
      init: function (d, close) {
        function go() { var m = {}, any; d.querySelectorAll('[data-v]').forEach(function (i) { var n = Math.floor(+i.value); if (n > 0) { m[i.dataset.v] = n; any = 1; } }); if (!any) return d.querySelector('input').focus(); saved(addStock(id, m)); close(); }
        d.querySelector('form').addEventListener('submit', function (e) { e.preventDefault(); go(); }); wire(d, { go: go });
      }, onClose: again });
  }
  // ใส่ต้นทุนหลายแบบพร้อมกัน ข้อความในช่องแก้เองได้ หรือวางทับด้วยไฟล์ต้นทุนที่เตรียมไว้
  function costDialog() {
    U.dialog({ key: 'costs', title: 'ใส่ต้นทุน', cls: 'wide', body: '<p>' + (Net.on ? 'ต้นทุนเห็นเฉพาะหลังบ้าน ลูกค้าไม่เห็น' : 'ต้นทุนเก็บในเครื่องนี้เท่านั้น ลูกค้าไม่เห็น') + '</p><div class="pct"><label for="cst-p">ราคาที่ร้านสั่งซื้อ ต่ำกว่าราคาขาย</label><span class="unit"><input type="number" id="cst-p" min="0" max="99" step="any" inputmode="decimal"><i>%</i></span>' + btn('fill', 'คิดให้ทุกแบบ', '', 'ghost') + '</div><p class="hint">หรือแก้ตัวเลขท้ายบรรทัดเอง หรือวางข้อความจากไฟล์ต้นทุนแทนทั้งหมด' + (S.hasTiers() ? ' บรรทัดที่ลบตัวเลขออกจะกลับไปใช้ราคาส่งในตาราง' : '') + '</p><div class="f" style="margin-top:14px"><label for="cst">สินค้าและต้นทุน (บรรทัดละแบบ)</label><textarea id="cst" rows="14" spellcheck="false">' + esc(S.costText()) + '</textarea><p class="hint" id="cst-n" role="status"></p><p class="err" id="e-cst" role="alert"></p></div>',
      foot: '<button type="button" class="btn ghost" data-x>ยกเลิก</button><button type="button" class="btn" data-act="go">บันทึก</button>',
      init: function (d, close) {
        var t = d.querySelector('#cst'), got;
        function read() {
          got = S.readCosts(t.value); d.querySelector('#cst-n').textContent = 'อ่านต้นทุนได้ ' + got.known + ' แบบ';
          d.querySelector('#e-cst').textContent = got.unknown.length ? 'ไม่พบรหัสนี้ในร้าน จะข้ามไป: ' + got.unknown.join(', ') : '';
          d.querySelector('[data-act=go]').disabled = !Object.keys(got.costs).length;
        }
        read(); t.addEventListener('input', read); var pct = d.querySelector('#cst-p');
        function fill() { var n = parseFloat(pct.value); if (!(n >= 0 && n < 100)) { pct.focus(); return; } t.value = S.costText(function (v) { return v.price == null ? '' : Math.round(v.price * (100 - n) / 100); }); read(); }
        pct.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); fill(); } });
        wire(d, { fill: fill, go: function () { var ok = S.saveCosts(S.ownCosts(got.costs)); saved(ok); if (ok) close(); } });
      }, onClose: again });
  }
  function varRow(v, i) {
    var n = function (k) { return v[k] == null ? '' : esc(v[k]); };
    return '<div class="vr' + (counts() ? '' : ' v3') + '" data-v="' + esc(v.id || '') + '" data-g="' + esc(v.group || '') + '">' + [['label', (v.group ? esc(v.group) + ' ' : '') + 'แบบหรือขนาด', 'text'], ['price', 'ราคาขาย', 'number'], ['cost', 'ต้นทุน', 'number'], ['stock', 'จำนวนคงเหลือ', 'number']].slice(0, counts() ? 4 : 3).map(function (f) {
      return '<div class="f"><label for="v' + i + '-' + f[0] + '">' + f[1] + '</label><input type="' + f[2] + '" id="v' + i + '-' + f[0] + '" data-k="' + f[0] + '" value="' + n(f[0]) + '"' + (f[2] === 'number' ? ' min="0" step="any" inputmode="decimal"' + (f[0] === 'stock' ? ' placeholder="ไม่นับ"' : f[0] === 'price' ? ' placeholder="สอบถามราคา"' : '') : ' maxlength="60"') + '></div>';
    }).join('') + '<button type="button" class="ib" data-act="rmv" aria-label="ลบแบบนี้">' + icon('trash') + '</button><p class="hint gain" role="status"></p></div>';
  }
  function gainText(price, cost) { var g = price - cost; return (g < 0 ? 'ขาดทุน' : 'กำไร') + 'ต่อชิ้น ' + baht(Math.abs(g)) + ' บาท' + (price > 0 ? ' (' + (g / price * 100).toFixed(1) + '%)' : ''); }
  function productDialog(id) {
    var isNew = !id, p = isNew ? { id: '', cat: 'home', name: '', type: '', img: '', h: 72, variants: [{ id: '1', label: '', price: null }], how: [], warn: [], kw: '', added: true } : S.product(id), n = 100;
    var pic = { src: p.img, im: null, level: 0, touched: false, wide: !!p.wide }, notes = (window.OWNER_NOTES || {})[id] || [];
    U.dialog({ key: 'product ' + (id || ''), title: isNew ? 'เพิ่มสินค้า' : p.name, cls: 'wide', body: '<div class="pe"><section><div class="show ' + p.cat + '" id="e-show"><div class="stage" id="e-stage"></div><div class="board"></div></div><div class="stack" style="margin-top:14px"><label class="btn ghost sm up">' + icon('camera', 20) + 'เลือกภาพ<input type="file" id="e-file" accept="image/png,image/jpeg,image/webp" class="vh"></label><p class="err" id="e-perr" role="alert"></p><div class="f" id="e-cutw" hidden><label for="e-cut">ลบพื้นหลังสีเรียบ</label><input type="range" id="e-cut" min="0" max="60" step="4" value="0"><span class="hint">เลื่อนจนพื้นหลังหายไป โดยขวดยังครบ</span></div><div class="f"><label for="e-h">ความสูงบนชั้น</label><input type="range" id="e-h" min="30" max="96" step="2" value="' + (+p.h || 70) + '"></div></div></section><section class="stack">' +
      Shop.field('e-name', 'ชื่อสินค้า', '<input type="text" id="e-name" maxlength="80" value="' + esc(p.name) + '">') + Shop.field('e-type', 'ประเภทสินค้า', '<input type="text" id="e-type" maxlength="120" value="' + esc(p.type) + '" placeholder="เช่น น้ำยาซักผ้า">') +
      '<div class="f"><label for="e-cat">หมวด</label><select id="e-cat">' + window.CATS.map(function (c) { return '<option value="' + c.id + '"' + (c.id === p.cat ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></div><div><h3>แบบที่จำหน่าย</h3><div id="e-vars">' + p.variants.map(function (v) { return varRow(v, n++); }).join('') + '</div><button type="button" class="link" data-act="addv">' + icon('plus', 18) + 'เพิ่มแบบ</button><p class="err" id="e-verr" role="alert"></p></div>' +
      '<div class="f"><label for="e-how">วิธีใช้ (บรรทัดละข้อ)</label><textarea id="e-how" rows="3">' + esc((p.how || []).join('\n')) + '</textarea></div><div class="f"><label for="e-warn">คำเตือน (บรรทัดละข้อ)</label><textarea id="e-warn" rows="2">' + esc((p.warn || []).join('\n')) + '</textarea>' + (p.supplement ? '<span class="hint">คำเตือนตามฉลากอาหารเสริมแสดงให้อัตโนมัติแล้ว</span>' : '') + '</div><label class="sw"><input type="checkbox" id="e-hide"' + (p.hidden ? ' checked' : '') + '><span>ซ่อนจากหน้าร้าน</span></label>' + (notes.length ? '<div class="need" style="margin:0"><b>จุดที่ควรรู้</b><ul class="dots">' + notes.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' : '') + '</section></div>',
      foot: (!isNew && S.edited(id) ? '<button type="button" class="link dl" data-act="undo">' + (p.added ? 'ลบสินค้านี้' : 'คืนค่าเดิม') + '</button>' : '') + '<button type="button" class="btn ghost" data-x>ยกเลิก</button><button type="button" class="btn" data-act="save">บันทึก</button>',
      init: function (d, close) {
        var $ = function (s) { return d.querySelector(s); };
        function draw() { $('#e-stage').innerHTML = Shop.pic({ name: $('#e-name').value || 'สินค้าใหม่', img: pic.src, h: +$('#e-h').value }); $('#e-show').className = 'show ' + $('#e-cat').value; }
        function cut() { pic.src = U.photo(pic.im, 760, pic.level); pic.touched = true; var s = new Image(); s.onload = function () { pic.wide = s.width > s.height * 1.15; }; s.src = pic.src; draw(); }
        function gains() { d.querySelectorAll('.vr').forEach(function (r) { var n = function (k) { return r.querySelector('[data-k=' + k + ']').value; }; r.querySelector('.gain').textContent = n('price') !== '' && n('cost') !== '' ? gainText(+n('price'), +n('cost')) : ''; }); }
        draw(); gains(); $('#e-vars').addEventListener('input', gains); if (isNew) $('#e-name').focus();
        $('#e-h').addEventListener('input', draw); $('#e-name').addEventListener('input', function () { $('#e-e-name').textContent = ''; }); $('#e-cat').addEventListener('change', draw); $('#e-cut').addEventListener('input', function (e) { pic.level = +e.target.value; cut(); });
        $('#e-file').addEventListener('change', function (e) { U.openImage(e.target.files[0], function (im, err) { $('#e-perr').textContent = err || ''; if (!im) return; pic.im = im; pic.level = 0; $('#e-cut').value = 0; $('#e-cutw').hidden = false; cut(); }); });
        wire(d, {
          addv: function () { $('#e-vars').insertAdjacentHTML('beforeend', varRow({ id: '', label: '', price: null }, n++)); $('#e-vars').lastElementChild.querySelector('input').focus(); },
          rmv: function (b) { if (d.querySelectorAll('.vr').length < 2) { $('#e-verr').textContent = 'ต้องมีอย่างน้อย 1 แบบ'; return; } var row = b.closest('.vr'), n = (row.querySelector('input') || {}).value; U.sure('ลบแบบสินค้านี้', 'แบบ “' + (n || 'ยังไม่ได้ตั้งชื่อ') + '” พร้อมราคาจะถูกเอาออก กดบันทึกสินค้าอีกครั้งจึงมีผลกับเว็บ', 'ลบแบบนี้', function () { row.remove(); }); },
          undo: function () { U.confirm({ title: p.added ? 'ลบสินค้านี้' : 'คืนค่าเดิม', text: p.added ? p.name + ' จะหายจากร้าน' : 'ราคา ภาพ และข้อความที่แก้ใน ' + p.name + ' จะกลับเป็นค่าตั้งต้น', yes: p.added ? 'ลบ' : 'คืนค่าเดิม', danger: true }).then(function (y) { if (y) { S.resetProduct(id); close(); } }); },
          save: function () {
            var name = $('#e-name').value.trim(), used = {}, bad = '', num = function (x) { return x === '' ? null : Math.max(0, +x || 0); };
            $('#e-e-name').textContent = name ? '' : 'ใส่ชื่อสินค้า'; if (!name) { $('#e-name').focus(); return; }
            var old = {}; p.variants.forEach(function (v) { old[v.id] = v; });
            var costs = [], vars = [].map.call(d.querySelectorAll('.vr'), function (r) {
              var g = function (k) { return r.querySelector('[data-k=' + k + ']').value.trim(); }, o = Object.assign({}, old[r.dataset.v]), k = 1; o.id = r.dataset.v; while (!o.id || used[o.id]) o.id = String(k++) + (old[k - 1] && !r.dataset.v ? 'n' : ''); used[o.id] = 1;
              o.label = g('label'); o.price = num(g('price')); costs.push(num(g('cost'))); delete o.cost; if (counts()) { o.stock = g('stock') === '' ? null : Math.floor(num(g('stock'))); if (o.stock == null) delete o.stock; } if (!o.label) bad = 'ใส่ชื่อแบบหรือขนาดให้ครบ'; return o;
            });
            $('#e-verr').textContent = bad; if (bad) return;
            var lines = function (s) { return $(s).value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean); };
            var patch = { name: name, type: $('#e-type').value.trim(), cat: $('#e-cat').value, h: +$('#e-h').value, variants: vars, how: lines('#e-how'), warn: lines('#e-warn'), hidden: $('#e-hide').checked };
            if (pic.touched) { patch.img = pic.src; patch.more = []; patch.imgNote = ''; patch.wide = pic.wide; }
            if (isNew) { id = 'x-' + Date.now().toString(36); Object.assign(patch, { id: id, added: true, kw: '', facts: [], ask: [] }); }
            var each = {}; p.variants.forEach(function (v) { each[id + '/' + v.id] = null; }); vars.forEach(function (o, i) { each[id + '/' + o.id] = costs[i]; });
            // แก้เฉพาะต้นทุนไม่ต้องบันทึกสินค้า ไม่อย่างนั้นราคาใหม่ในไฟล์สินค้าจะไม่ขึ้นในเครื่องนี้
            var was = { name: p.name, type: p.type, cat: p.cat, h: +p.h || 70, variants: p.variants.map(function (v) { var o = Object.assign({}, v); delete o.cost; return o; }), how: p.how || [], warn: p.warn || [], hidden: !!p.hidden };
            var ok = (JSON.stringify(was) === JSON.stringify(patch) || S.saveProduct(id, patch)) && S.saveCosts(S.ownCosts(each)); saved(ok); if (ok) close();
          }
        });
      }, onClose: again });
  }

  // ---------- วิเคราะห์สินค้า ----------
  // คำนวณสดจากสินค้าในร้าน
  function analysis() {
    var all = S.products();
    var bands = [[0, 200, 'ไม่เกิน 200'], [200, 400, '201–400'], [400, 1500, '401–1,500'], [1500, 1e9, 'เกิน 1,500']], sell = all.filter(function (p) { return S.minPrice(p) != null; }), cheap = sell.filter(function (p) { return S.minPrice(p) <= 400; });
    var groups = bands.map(function (b) { return sell.filter(function (p) { var m = S.minPrice(p); return m > b[0] && m <= b[1]; }); }), most = Math.max.apply(null, groups.map(function (g) { return g.length; }).concat(1));
    var two = '<section class="pn"><h2>' + cheap.length + ' จาก ' + sell.length + ' รายการเริ่มที่ไม่เกิน 400 บาท</h2><p class="lead2">กลุ่มนี้เหมาะเป็นชิ้นแรกที่ลูกค้าลอง</p><ul class="bandl">' + groups.map(function (g, i) { return '<li><b>' + bands[i][2] + ' บาท</b><span class="hb"><i class="b" style="width:' + (g.length / most * 82).toFixed(1) + '%"></i><em>' + g.length + '</em></span><small>' + (g.map(function (p) { return esc(p.name); }).join(', ') || 'ไม่มี') + '</small></li>'; }).join('') + '</ul></section>';

    var rows = [], flat = []; all.forEach(function (p) { var by = {}; S.priced(p).forEach(function (v) { if (v.count) (by[v.group || ''] = by[v.group || ''] || []).push(v); });
      Object.keys(by).forEach(function (g) { var l = by[g].sort(function (a, b) { return a.count - b.count; }); if (l.length < 2) return; rows.push('<tbody><tr class="gh"><th colspan="4" scope="rowgroup">' + esc(p.name + (g ? ' ' + g : '')) + '</th></tr>'); l.forEach(function (v, i) { var u = v.price / v.count, off = 1 - u / (l[0].price / l[0].count), prev = i ? l[i - 1].price / l[i - 1].count : 0; if (i && prev - u < .005) flat.push(p.name + ' ' + (g ? g + ' ' : '') + v.label); rows.push('<tr><td>' + esc(v.label) + '</td><td>' + baht(v.price) + '</td><td>' + u.toFixed(2) + '</td><td>' + (i ? (off > .0005 ? (off * 100).toFixed(1) + '%' : 'เท่าเดิม') : '') + '</td></tr>'); }); rows.push('</tbody>'); }); });
    var three = rows.length ? '<section class="pn wide"><h2>ราคาต่อหน่วยของชุดใหญ่</h2><p class="lead2">' + (flat.length ? esc(flat.join(' และ ')) + ' มีราคาต่อหน่วยเท่ากับชุดก่อนหน้า หากต้องการให้ลูกค้าเลือกชุดใหญ่ ควรมีส่วนลดหรือของแถม' : 'ทุกชุดใหญ่มีราคาต่อหน่วยถูกลง') + ' ช่องถูกลงเทียบราคาต่อหน่วยกับชุดเล็กสุด</p><div class="tv tw packs"><table><thead><tr><th>ชุด</th><th>ราคา</th><th>ต่อหน่วย</th><th>ถูกลง</th></tr></thead>' + rows.join('') + '</table></div></section>' : '';

    var made = []; all.forEach(function (p) { S.priced(p).forEach(function (v) { if (v.cost != null && v.cost !== '' && v.price > 0) made.push({ n: p.name, l: [v.group, v.label].filter(Boolean).join(' '), p: v.price, c: +v.cost, r: (v.price - v.cost) / v.price }); }); });
    made.sort(function (x, y) { return x.r - y.r; }); var pct = function (r) { return (r * 100).toFixed(1) + '%'; }, low = made[0], high = made[made.length - 1];
    var zero = '<section class="pn wide"><h2>กำไรต่อชิ้น</h2>' + (made.length ? '<p class="lead2">' + (made.length > 1 ? 'ต่ำสุดคือ ' + esc(low.n + ' ' + low.l) + ' ' + pct(low.r) + ' สูงสุดคือ ' + esc(high.n + ' ' + high.l) + ' ' + pct(high.r) : 'คิดจากต้นทุนที่ใส่ไว้ 1 แบบ') + ' เรียงจากกำไรน้อยไปมาก ยังไม่หักค่าจัดส่งและค่าใช้จ่ายอื่น</p><div class="tv tw gains"><table><thead><tr><th>สินค้า</th><th>ราคาขาย</th><th>ต้นทุน</th><th>กำไร</th><th>อัตรากำไร</th></tr></thead><tbody>' + made.map(function (m) { return '<tr><td>' + esc(m.n) + ' <small class="muted">' + esc(m.l) + '</small></td><td>' + baht(m.p) + '</td><td>' + baht(m.c) + '</td><td>' + baht(m.p - m.c) + '</td><td>' + pct(m.r) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="lead2">ยังไม่มีต้นทุนในเครื่องนี้ เมื่อใส่ต้นทุนแล้วจะเห็นกำไรของทุกแบบที่นี่</p>') + '<p style="margin-top:12px">' + btn('costs', made.length ? 'แก้ต้นทุน' : 'ใส่ต้นทุน', 'list', 'ghost') + '</p></section>';

    return { title: 'วิเคราะห์', html: headline('วิเคราะห์สินค้า', 'กำไรและราคาของสินค้าในร้าน') + '<div class="ag">' + zero + three + two + '</div>', after: function (root) { wire(root, { costs: costDialog }); } };
  }

  // ---------- รอข้อมูล ----------
  function missing() {
    var b = S.brand(), done = S.get('askDone', {}), out = [], add = function (q, ok, href) { out.push({ g: 'shop', q: q, done: !!ok, href: href }); };
    add('ชื่อร้าน', b.named || b.name !== window.BRAND.name, '#admin-brand'); add('โลโก้', b.logo, '#admin-brand'); add('เบอร์โทรศัพท์ของร้าน', b.phone, '#admin-brand'); add('LINE ของร้าน', b.line, '#admin-line');
    add('ค่าจัดส่ง', S.shipFee(0) != null, '#admin-shop'); add('พร้อมเพย์หรือเลขบัญชี', b.pay.promptpay.on || b.pay.bank.on, '#admin-shop'); add('เงื่อนไขการคืนสินค้า', b.returns, '#admin-shop'); add('ระยะเวลาจัดส่ง', b.leadTime, '#admin-shop');
    S.products().forEach(function (p) { (p.ask || []).forEach(function (a) { out.push({ g: p.id, q: a, done: (done[p.id] || []).indexOf(a) > -1 || (a === 'ราคา' && S.priced(p).length > 0) || (/^ภาพ/.test(a) && /^(data:|i\/)/.test(p.img || '')) }); }); });
    return out;
  }
  function askList() {
    var m = missing().filter(function (x) { return !x.done; }), b = m.filter(function (x) { return x.g === 'shop'; }), t = ['ข้อมูลที่ขอเพิ่มเพื่อเปิดร้าน', ''];
    if (b.length) t.push('เรื่องร้าน', b.map(function (x) { return '- ' + x.q; }).join('\n'), '');
    S.products().forEach(function (p) { var q = m.filter(function (x) { return x.g === p.id; }); if (q.length) t.push(p.name, q.map(function (x) { return '- ' + x.q; }).join('\n'), ''); });
    return t.join('\n').trim();
  }
  function missingPage() {
    var m = missing(), left = m.filter(function (x) { return !x.done; }).length, notes = window.OWNER_NOTES || {}, asked = S.get('asked', []);
    var row = function (x, i) {
      if (x.g === 'shop') return '<li' + (x.done ? ' class="ok"' : '') + '><span>' + icon(x.done ? 'okay' : 'todo', 24) + '<span>' + esc(x.q) + '</span><span class="vh">' + (x.done ? 'ได้แล้ว' : 'ยังไม่มี') + '</span></span><a class="link" href="' + x.href + '">' + (x.done ? 'แก้' : 'ใส่ข้อมูล') + '<span class="vh"> ' + esc(x.q) + '</span></a></li>';
      return '<li><label class="ck"><input type="checkbox" id="m-' + i + '" data-g="' + esc(x.g) + '" data-q="' + esc(x.q) + '"' + (x.done ? ' checked' : '') + '><span>' + esc(x.q) + '</span></label></li>';
    };
    var idx = 0, blocks = S.products().map(function (p) { var q = m.filter(function (x) { return x.g === p.id; }), nt = notes[p.id] || []; return q.length || nt.length ? '<section class="pn ms">' + Shop.thumb(p) + '<div><h3>' + esc(p.name) + '</h3><ul class="cks">' + q.map(function (x) { return row(x, 'p' + idx++); }).join('') + '</ul>' + (nt.length ? '<details class="tv"><summary>จุดที่ควรรู้ ' + nt.length + ' ข้อ</summary><ul class="dots">' + nt.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></details>' : '') + '</div></section>' : ''; }).join('');
    return { title: 'รอข้อมูล', html: headline('รอข้อมูล', 'เหลือ ' + left + ' จาก ' + m.length + ' ข้อ', btn('copy', 'คัดลอกรายการไปถามเจ้าของ', 'copy')) + '<div class="meter" role="img" aria-label="ได้ข้อมูลแล้ว ' + (m.length - left) + ' จาก ' + m.length + ' ข้อ"><i style="width:' + ((m.length - left) / m.length * 100).toFixed(1) + '%"></i></div>' +
      '<div class="ag"><section class="pn"><h2>เรื่องร้าน</h2><ul class="cks">' + m.filter(function (x) { return x.g === 'shop'; }).map(row).join('') + '</ul></section><section class="pn"><h2>ถ่ายภาพสินค้าให้เข้ากับเว็บ</h2><ul class="dots"><li>แนวตั้ง 4:5 อย่างน้อย 1200 × 1500 พิกเซล</li><li>พื้นหลังเรียบสีเดียว และต่างจากสีขวด</li><li>ตั้งกล้องระดับกลางขวด ฉลากหันตรง อ่านออก</li><li>ขวดสูงราว 80% ของภาพ เว้นขอบทุกด้าน</li><li>แสงนุ่มจากหน้าต่าง ไม่เปิดแฟลช</li></ul></section>' +
      (asked.length ? '<section class="pn"><h2>คำถามที่ลูกค้าพิมพ์แล้วยังไม่มีคำตอบ</h2><ul class="dots">' + asked.slice(0, 20).map(function (x) { return '<li>' + esc(x.q) + ' <small class="muted">' + U.date(x.at) + '</small></li>'; }).join('') + '</ul>' + btn('clr', 'ล้างรายการนี้', '', 'ghost') + '</section>' : '') + '</div><h2 class="sec">รายสินค้า</h2><div class="msw">' + blocks + '</div>',
      after: function (root) {
        root.addEventListener('change', function (e) { var g = e.target.dataset.g, q = e.target.dataset.q; if (!g || g === 'shop') return; var a = S.copy(S.get('askDone', {})), l = (a[g] || []).filter(function (x) { return x !== q; }); if (e.target.checked) l.push(q); a[g] = l; S.setAskDone(a); again(); });
        wire(root, { copy: function () { U.copyText(askList(), 'คัดลอกแล้ว นำไปส่งให้เจ้าของทางแชทได้'); }, clr: function () { U.sure('ล้างรายการคำถามนี้', 'คำถามของลูกค้าที่บันทึกไว้ทั้งหมดในรายการนี้จะถูกลบและกู้คืนไม่ได้', 'ล้างรายการ', function () { S.clearAsked(); again(); }); } });
      } };
  }

  // ---------- กล่องข้อความ ----------
  // หน้าตาแบบแอป LINE (Aunk ขอ 2 ม.ค. 2570): หน้าแรกเป็นรายชื่อ แยกทั้งหมด LINE เว็บ กดแล้วเปิดแชท มือถือเปิดเต็มจอ คอมพิวเตอร์อยู่ข้างกัน
  // แชท LINE ส่งผ่าน server/line-desk.js ส่งสำเร็จแล้วจึงขึ้นในบทสนทนา แชทเว็บบันทึกแบบเดียวกับข้อมูลร้านอื่น ข้อความที่พิมพ์ค้างไว้เก็บแยกตามลูกค้า
  var cb = { k: '', src: '', q: '', d: {}, id: {}, pic: {}, bad: {}, rest: null, err: '' }, LINEAPP = 'https://chat.line.biz/', SMALL = window.matchMedia('(max-width: 960px)');
  var NOSEND = { 'line-quota': 'ส่งไม่ได้ ข้อความฟรีของ LINE เดือนนี้หมดแล้ว กรุณาตอบในแอป LINE Official Account', 'line-off': 'ยังไม่ได้เชื่อม LINE กับเว็บ', 'line-auth': 'LINE ไม่รับรหัสที่บันทึกไว้ เชื่อมต่อใหม่ได้ที่เมนูแชท LINE', gone: 'แชทนี้ไม่อยู่ในเว็บแล้ว กรุณาตอบในแอป LINE Official Account', slow: 'ส่งหลายข้อความเกินไป กรุณารอสักครู่' };
  function isLine(t) { return t.src === 'line'; }
  function whoIs(t) { return t.name || (isLine(t) ? 'ลูกค้า LINE' : 'ลูกค้าในเว็บ'); }
  // รูปลูกค้า: LINE ใช้รูปโปรไฟล์จาก LINE, เว็บใช้รูปของสมาชิกที่เข้าสู่ระบบอยู่ตอนทัก ไม่มีรูปใช้อักษรแรกของชื่อ
  function faceOf(t) {
    var u = isLine(t) ? t.face : ((t.mid && S.members().find(function (m) { return m.id === t.mid; })) || {}).photo, m = /[A-Za-z0-9\u0E01-\u0E2E]/.exec(t.name || ''), n = 0; if (u && !cb.bad[u]) return '<span class="cav"><img src="' + esc(u) + '" alt="" loading="lazy" referrerpolicy="no-referrer"></span>';
    for (var i = 0; i < t.k.length; i++) n = (n * 31 + t.k.charCodeAt(i)) % 997; return '<span class="cav n' + n % 5 + '" aria-hidden="true">' + (m ? esc(m[0].toUpperCase()) : icon('user', 26)) + '</span>';
  }
  var WDAY = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
  function two(n) { return ('0' + n).slice(-2); }
  function clock(iso) { var d = new Date(iso); return two(d.getHours()) + ':' + two(d.getMinutes()); }
  function daysAgo(iso) { var a = new Date(), b = new Date(iso); a.setHours(0, 0, 0, 0); b.setHours(0, 0, 0, 0); return Math.round((a - b) / 864e5); }
  // เวลาในรายชื่อแบบ LINE: วันนี้เป็นเวลา เมื่อวาน ชื่อวัน แล้วจึงเป็นวันที่
  function ago(iso) { var n = daysAgo(iso), d = new Date(iso); return n < 1 ? clock(iso) : n === 1 ? 'เมื่อวาน' : n < 7 ? 'วัน' + WDAY[d.getDay()] : d.getDate() + '/' + (d.getMonth() + 1) + '/' + two((d.getFullYear() + 543) % 100); }
  function dayLine(iso) { var n = daysAgo(iso); return n < 1 ? 'วันนี้' : n === 1 ? 'เมื่อวาน' : 'วัน' + WDAY[new Date(iso).getDay()] + 'ที่ ' + U.date(iso); }
  function brief(x) { return (x.w === 's' ? 'ร้าน: ' : x.w === 'b' ? 'ระบบ: ' : '') + (x.t || 'ส่งรูป').replace(/\[การ์ด\] /g, '').replace(/\s+/g, ' '); }
  // ข้อความล่าสุดที่ยังไม่มีใครตอบ รายชื่อแสดงข้อความนี้แทนคำตอบของระบบที่ตามมาทีหลัง
  function pend(t) { return t.m.filter(function (x) { return x.n; }).pop() || t.m.filter(function (x) { return x.w === 'c'; }).pop(); }
  // อ่านถึงไหนแล้วจำแยกในแต่ละเครื่อง เปิดหน้านี้ครั้งแรกถือว่าอ่านข้อความเก่าแล้ว ส่วนข้อความที่ยังไม่ได้ตอบขึ้นตัวเลขแดงเสมอ
  function seenAt() { var s = S.get('inboxSeen'); if (!s) S.set('inboxSeen', s = { '*': new Date().toISOString() }); return s; }
  function unread(t) { var s = seenAt(), a = s[t.k] > s['*'] ? s[t.k] : s['*']; return t.m.some(function (x) { return x.w === 'c' && x.at > a; }); }
  function readIt(t) { var s = seenAt(), x = t.m[t.m.length - 1]; if (!x || document.hidden || s[t.k] >= x.at) return; var o = { '*': s['*'] }, c = {}; S.chats().forEach(function (y) { c[y.k] = 1; }); Object.keys(s).forEach(function (k) { if (c[k]) o[k] = s[k]; }); o[t.k] = x.at; S.set('inboxSeen', o); }
  // ข้อความในแชท: ลูกค้าซ้าย ร้านและระบบขวา เวลาอยู่ข้างข้อความ ข้อความติดกันในนาทีเดียวกันแสดงเวลาครั้งเดียว
  function talkHtml(t) {
    var day = '', side = '', face = faceOf(t);
    return t.m.map(function (x, i) {
      var nx = t.m[i + 1], d = dayLine(x.at), h = d !== day ? '<li class="day"><span>' + d + '</span></li>' : '', first = h || side !== x.w, last = !nx || x.n || nx.n || nx.w !== x.w || clock(nx.at) !== clock(x.at) || daysAgo(nx.at) !== daysAgo(x.at); day = d; side = x.w;
      var say = function (s, c) { return '<p' + (c ? ' class="' + c + '"' : '') + '>' + esc(s).replace(/\n/g, '<br>') + '</p>'; }, parts = [], buf = [], flush = function () { if (buf.length) parts.push(say(buf.join('\n').trim())); buf = []; };
      if (x.img) parts.push('<button type="button" class="pic" data-act="zoom" aria-label="ดูรูปขนาดใหญ่"><img src="' + esc(x.img) + '" alt="รูปที่ส่ง"></button>');
      if (x.w === 'b') { (x.t || '').split('\n').forEach(function (s) { var c = /^\[การ์ด\] (.*)$/.exec(s), q = /^\[รูป (.*)\]$/.exec(s); if (!c && !q) return buf.push(s); flush(); parts.push('<p class="card">' + icon(q ? 'grid' : 'list', 20) + '<span>' + esc((c || q)[1]) + '</span></p>'); }); flush(); } else if (x.t) parts.push(say(x.t, x.tap ? 'tap' : ''));
      return h + '<li class="' + ({ c: 'c', s: 's', b: 's b' }[x.w] || 'c') + (first ? ' f' : '') + '">' + (x.w === 'c' && first ? face : '') + '<div>' + parts.join('') + '</div>' + (last ? '<small>' + (x.w === 'b' ? 'ระบบ<br>' : x.n ? '<b class="noan">ยังไม่ได้ตอบ</b><br>' : '') + '<time datetime="' + esc(x.at) + '">' + clock(x.at) + '</time></small>' : '') + '</li>';
    }).join('');
  }
  function chatPage() {
    var l = S.chats(), now = new Date(); now.setHours(0, 0, 0, 0); var w7 = new Date(now - 6 * 864e5), today = 0, who = 0, seven = 0, words = {};
    var TALK = ['ราคา', 'ค่าส่ง', 'จัดส่ง', 'พัสดุ', 'โอน', 'ปลายทาง', 'วิธีใช้', 'อย.', 'ของแถม', 'สั่งซื้อ', 'สมัคร'].concat(S.products().map(function (p) { return p.name; }));
    l.forEach(function (t) { var hit; t.m.forEach(function (x) { if (x.w !== 'c' || x.tap) return; var d = new Date(x.at); if (d >= now) { today++; hit = 1; } if (d >= w7) seven++; TALK.forEach(function (k) { if ((x.t || '').toLowerCase().indexOf(k.toLowerCase()) > -1) words[k] = (words[k] || 0) + 1; }); }); if (hit) who++; });
    var top = Object.keys(words).sort(function (a, b) { return words[b] - words[a]; }).slice(0, 12);
    return { title: 'กล่องข้อความออนไลน์', html: '<div class="cpg">' + headline('กล่องข้อความออนไลน์', Net.lineOn() ? 'แชทจากเว็บและจาก LINE อยู่หน้านี้ ตอบได้ทั้งสองทาง' : 'ลูกค้าทักจากปุ่มแชทในเว็บ คำตอบของร้านขึ้นในกล่องเดิมของลูกค้า') +
      '<div class="inbox"><div class="ccl"><div class="ctabs" role="group" aria-label="ช่องทาง"></div><div class="csr">' + icon('search', 20) + '<label class="vh" for="iq">ค้นหา</label><input type="search" id="iq" placeholder="ค้นหาชื่อ เบอร์ หรือข้อความ" value="' + esc(cb.q) + '" autocomplete="off"></div><div id="cvl"></div></div><section class="thr" id="thr" aria-label="บทสนทนา" tabindex="-1"></section></div>' +
      '<div class="cst"><div class="tiles soft">' + tile('ข้อความวันนี้', baht(today), 'จากลูกค้า') + tile('ลูกค้าวันนี้', baht(who), 'คนที่ทักมา') + tile('7 วันล่าสุด', baht(seven), 'ข้อความ') + tile('ลูกค้าทั้งหมด', baht(l.length), 'บทสนทนา') + '</div>' +
      (top.length ? '<section class="pn soft spb"><h2>คำที่ถามบ่อย</h2><p class="kws">' + top.map(function (k) { return '<span><b>' + esc(k) + '</b> ' + words[k] + '</span>'; }).join('') + '</p></section>' : '') + '</div></div>',
      after: function (root) {
        var ul = root.querySelector('#cvl'), tabs = root.querySelector('.ctabs'), box = root.querySelector('#thr'), q = root.querySelector('#iq'), vv = window.visualViewport, page = document.documentElement;
        function find() { return S.chats().find(function (x) { return x.k === cb.k; }); }
        function put(e, h) { if (e.dataset.h !== h) { e.innerHTML = h; e.dataset.h = h; } }
        function row(t) {
          var x = (t.wait && pend(t)) || t.m[t.m.length - 1] || { t: '', w: 'c' }, nu = !t.wait && t.k !== cb.k && unread(t), tag = isLine(t) ? (t.hold ? 'แอดมินคุยอยู่' : '') : t.done ? 'ปิดแล้ว' : '';
          return '<li><button type="button" data-act="talk" data-talk="' + esc(t.k) + '"' + (t.k === cb.k ? ' aria-current="true"' : '') + (t.wait || nu ? ' class="new"' : '') + '><span class="cvf">' + faceOf(t) + '<i class="' + (isLine(t) ? 'inb-l' : 'inb-w') + '">' + (isLine(t) ? 'LINE' : 'เว็บ') + '</i></span><span class="cvn"><b>' + esc(whoIs(t)) + '</b><span>' + esc(brief(x)) + '</span></span><span class="cvt"><time>' + ago(t.at) + '</time>' +
            (t.wait ? '<em aria-label="ยังไม่ได้ตอบ ' + t.wait + ' ข้อความ">' + (t.wait > 99 ? '99+' : t.wait) + '</em>' : nu ? '<u><span class="vh">ยังไม่ได้อ่าน</span></u>' : tag ? '<small>' + tag + '</small>' : '') + '</span></button></li>';
        }
        // ลูกค้าที่รอแอดมินตอบอยู่บนสุด ที่เหลือเรียงตามเวลาล่าสุด
        function names() {
          cb.q = q.value; var all = S.chats(), s = cb.q.trim().toLowerCase(), r = all.filter(function (t) { return (!cb.src || (cb.src === 'line') === isLine(t)) && (!s || [whoIs(t), t.phone].concat(t.m.map(function (x) { return x.t; })).join(' ').toLowerCase().indexOf(s) > -1); });
          put(tabs, [['', 'ทั้งหมด'], ['line', 'LINE'], ['web', 'เว็บ']].map(function (x) { var w = all.filter(function (t) { return t.wait && (!x[0] || (x[0] === 'line') === isLine(t)); }).length; return '<button type="button" data-act="src" data-t="' + x[0] + '" aria-pressed="' + (cb.src === x[0]) + '">' + x[1] + (w ? '<em aria-label="รอตอบ ' + w + ' คน">' + w + '</em>' : '') + '</button>'; }).join(''));
          r = r.filter(function (t) { return t.wait; }).concat(r.filter(function (t) { return !t.wait; }));
          put(ul, r.length ? '<ul>' + r.map(row).join('') + '</ul>' : '<p class="emp">' + (s ? 'ไม่พบแชทที่ค้นหา' : cb.src === 'line' && !Net.lineOn() ? 'ยังไม่ได้เชื่อม LINE กับเว็บ' + (Net.can('owner') ? '<br><a href="#admin-line">ไปเชื่อม LINE</a>' : '') : 'ยังไม่มีข้อความ') + '</p>');
        }
        function state(t) {
          var ln = isLine(t), b = function (act, text) { return '<button type="button" data-act="' + act + '">' + text + '</button>'; };
          return ln ? (t.off ? '<span>ลูกค้าบล็อก LINE ของร้านแล้ว ข้อความจะส่งไม่ถึง</span>' : t.hold ? '<span>' + (t.wait ? 'ลูกค้ารอแอดมินตอบ' : 'แอดมินคุยเอง ระบบหยุดตอบ') + '</span>' + b('free', 'ปิดแชท') : '<span>' + (t.wait ? 'มีข้อความที่ยังไม่ได้ตอบ' : 'ระบบตอบอยู่ พิมพ์ตอบแล้วระบบจะหยุด') + '</span>' + b('take', 'แอดมินคุยเอง')) : '<span>' + (t.wait ? 'ลูกค้ารอคำตอบจากร้าน' : t.done ? 'ปิดแชทแล้ว' : (t.m[t.m.length - 1] || {}).w === 'b' ? 'ระบบตอบแล้ว' : 'ตอบแล้ว') + '</span>' + (t.done && !t.wait ? '' : b('close', 'ปิดแชท'));
        }
        function quota() { var r = cb.rest, n = r && r.max != null ? Math.max(0, r.max - r.used) : null; return n == null ? null : n; }
        function more(t) {
          var ln = isLine(t), n = quota(), b = function (act, text, c) { return '<button type="button" data-act="' + act + '"' + (c ? ' class="' + c + '"' : '') + '>' + text + '</button>'; };
          return (t.phone ? '<a href="tel:' + esc(t.phone.replace(/[^\d+]/g, '')) + '">โทร ' + esc(phoneText(t.phone)) + '</a>' : ln ? '' : '<p>ลูกค้าไม่ได้ฝากเบอร์</p>') + (ln && t.wait ? b('done', 'ตอบในแอป LINE แล้ว') : '') + (ln && (t.hold || t.wait) ? b('free', 'ปิดแชท ให้ระบบตอบต่อ') : '') + (ln ? '<a href="' + LINEAPP + '" target="_blank" rel="noopener">เปิดแอป LINE Official Account</a>' : '') + b('drop', 'ลบบทสนทนานี้', 'dl') +
            (ln ? '<p>' + (n == null ? 'คำตอบส่งเข้า LINE ของลูกค้า' : 'ส่งจากหน้านี้ได้อีก ' + baht(n) + ' จาก ' + baht(cb.rest.max) + ' ข้อความในเดือนนี้ ตอบในแอป LINE ไม่จำกัดจำนวน') + '</p>' : '');
        }
        function thread() {
          var t = find(); cb.err = ''; box.classList.toggle('on', !!t); page.classList.toggle('cv', !!t); if (!t) { box.innerHTML = '<p class="emp">เลือกลูกค้าทางซ้ายเพื่ออ่านและตอบข้อความ</p>'; return; }
          box.innerHTML = '<header><button type="button" class="ch" data-act="back" aria-label="กลับไปหน้ารายชื่อ">' + icon('prev', 28) + '<b class="cn"></b></button><span class="cf"></span><b class="cw"></b><a class="ch tel" aria-label="โทรหาลูกค้า" hidden>' + icon('phone', 24) + '</a><button type="button" class="ch" data-act="more" aria-expanded="false" aria-controls="cmn" aria-label="ตัวเลือกเพิ่มเติม">' + icon('more', 26) + '</button></header><div class="cmn" id="cmn" hidden></div><div class="cs"></div>' +
            '<ul class="clg" id="tk-log"></ul><p class="err" id="tk-er" role="alert"></p><form class="rb"><label class="vh" for="tk-r">ตอบลูกค้า</label><textarea id="tk-r" rows="1" maxlength="1000" placeholder="พิมพ์ข้อความ">' + esc(cb.d[t.k] || '') + '</textarea><button class="go" aria-label="ส่ง">' + icon('send', 24) + '</button></form>'; log(); grow(); if (isLine(t)) left();
        }
        function left() { if (cb.rest && Date.now() - cb.rest.at < 3e5) return; Net.line('Rest').then(function (r) { cb.rest = { max: r.max, used: r.used, at: Date.now() }; log(); }, function () {}); }
        // รูปของลูกค้า LINE ขอจาก LINE ทีละรูปเมื่อเปิดแชท
        function pics(t) { var x = t.m.slice(-30).reverse().find(function (x) { return x.pic && !(x.pic in cb.pic); }); if (!x) return; cb.pic[x.pic] = ''; Net.line('Pic', { k: t.k, id: x.pic }).then(function (r) { cb.pic[x.pic] = r.img; }, function () { cb.pic[x.pic] = 0; }).then(function () { if (box.isConnected) log(); }); }
        function low(g) { return g.scrollHeight - g.scrollTop - g.clientHeight < 120; }
        function log() {
          var t = find(), g = box.querySelector('#tk-log'); if (!t || !g) return; var n = S.chats().filter(function (x) { return x.wait && x.k !== t.k; }).length, tel = box.querySelector('.tel');
          put(box.querySelector('.cn'), n ? '<span class="vh">รอตอบอีก </span>' + n : ''); put(box.querySelector('.cf'), faceOf(t)); put(box.querySelector('.cw'), esc(whoIs(t))); put(box.querySelector('.cs'), state(t)); put(box.querySelector('.cmn'), more(t)); box.querySelector('#tk-er').textContent = cb.err;
          tel.hidden = !t.phone; if (t.phone) tel.href = 'tel:' + t.phone.replace(/[^\d+]/g, '');
          var m = t.m.map(function (x) { return !x.pic ? x : cb.pic[x.pic] ? Object.assign({}, x, { img: cb.pic[x.pic] }) : Object.assign({}, x, { t: cb.pic[x.pic] === 0 ? 'ส่งรูป เปิดดูได้ในแอป LINE' : 'กำลังโหลดรูป' }); }), fresh = !g.dataset.h, mine = m.length && m[m.length - 1].w === 's' && g.dataset.at !== t.at, end = fresh || mine || low(g);
          put(g, talkHtml(Object.assign({}, t, { m: m }))); g.dataset.at = t.at; if (end) g.scrollTop = g.scrollHeight;
          // เปิดแชทที่มีข้อความค้าง เลื่อนไปที่ข้อความนั้นก่อน เพราะระบบอาจตอบเรื่องอื่นต่อท้ายไปแล้ว
          var gap = fresh && t.wait && g.querySelector('.noan'), up = gap ? gap.closest('li').getBoundingClientRect().top - g.getBoundingClientRect().top : 0; if (up < 0) g.scrollTop += up - 50; readIt(t); if (isLine(t)) pics(t);
        }
        // ช่องพิมพ์สูงตามข้อความ และแชทเต็มจอหดตามแป้นพิมพ์ของมือถือ
        function grow() { var r = box.querySelector('#tk-r'); if (!r) return; r.style.height = 'auto'; r.style.height = Math.min(140, r.scrollHeight + 2) + 'px'; box.querySelector('.go').classList.toggle('off', !r.value.trim()); }
        function fit() { if (!vv) return; var g = box.querySelector('#tk-log'), end = g && low(g); box.style.setProperty('--vh', vv.height + 'px'); box.style.setProperty('--vt', vv.offsetTop + 'px'); if (end) g.scrollTop = g.scrollHeight; }
        function menuOff() { var m = box.querySelector('.cmn'); if (m && !m.hidden) { m.hidden = true; box.querySelector('[data-act=more]').setAttribute('aria-expanded', 'false'); } }
        function fresh() { names(); if (find()) log(); else if (cb.k) shut(); }
        function after() { names(); log(); marks('chat'); }
        function show(k) { cb.k = k; thread(); names(); }
        // มือถือ: เปิดแชทเป็นอีกหน้าหนึ่ง ปุ่มย้อนกลับของเครื่องจึงพากลับมาที่รายชื่อ
        function open(k) { if (SMALL.matches && (history.state || {}).talk !== k) history.pushState({ talk: k }, '', location.href); show(k); if (SMALL.matches) box.focus({ preventScroll: true }); else box.querySelector('#tk-r').focus(); }
        function shut() { if ((history.state || {}).talk) history.back(); else show(''); }
        function moved() { if (!ul.isConnected || location.hash !== '#admin-chat') return; var was = cb.k, k = (history.state || {}).talk || ''; if (k === was) return; show(S.chats().some(function (t) { return t.k === k; }) ? k : ''); if (!cb.k) { var b = ul.querySelector('[data-talk="' + CSS.escape(was) + '"]'); if (b) b.focus({ preventScroll: true }); } }
        function outside(e) { if (!e.target.closest('.cmn, [data-act=more]')) menuOff(); }
        function esc1(e) { if (e.key === 'Escape') menuOff(); }
        function back1() { if (!document.hidden && find()) after(); }
        function ask(op) { var k = cb.k; Net.line(op, { k: k }).then(function () { if (cb.k === k) cb.err = ''; if (find()) after(); else if (cb.k === k) { names(); marks('chat'); shut(); } }, function (e) { cb.err = NOSEND[e.message] || 'ทำรายการไม่สำเร็จ กรุณาลองอีกครั้ง'; log(); }); }
        if (SMALL.matches) cb.k = (history.state || {}).talk || ''; if (!l.some(function (t) { return t.k === cb.k; })) { cb.k = ''; if ((history.state || {}).talk) history.replaceState(null, '', location.href); }
        names(); thread(); fit(); q.addEventListener('input', names);
        // รูปที่โหลดไม่ได้เปลี่ยนเป็นอักษรแรกของชื่อ รูปในแชทโหลดเสร็จแล้วเลื่อนลงล่างสุดตามเดิม
        root.addEventListener('error', function (e) { var i = e.target; if (i.tagName === 'IMG' && i.closest('.cav')) { cb.bad[i.getAttribute('src')] = 1; names(); log(); } }, true);
        root.addEventListener('load', function (e) { var g = e.target.closest && e.target.closest('#tk-log'); if (g && g.scrollHeight - g.scrollTop - g.clientHeight < 120 + e.target.clientHeight) g.scrollTop = g.scrollHeight; }, true);
        box.addEventListener('input', function (e) { if (e.target.id === 'tk-r') { cb.d[cb.k] = e.target.value; grow(); } });
        box.addEventListener('submit', function (e) {
          e.preventDefault(); var r = box.querySelector('#tk-r'), b = box.querySelector('.go'), v = r.value.trim(), k = cb.k, t = find(); if (!v) return r.focus(); if (!t || b.disabled) return;
          if (!isLine(t)) { S.chatReply(k, v, new Date().toISOString()); r.value = ''; delete cb.d[k]; after(); grow(); r.focus(); return; }
          // กดส่งซ้ำข้อความเดิมใช้เลขเดิม LINE จะไม่ส่งสองครั้ง
          if (!cb.id[k] || cb.id[k].v !== v) cb.id[k] = { v: v, id: crypto.randomUUID() }; b.disabled = true; b.setAttribute('aria-label', 'กำลังส่ง');
          Net.line('Say', { k: k, text: v, id: cb.id[k].id }).then(function (x) { delete cb.id[k]; if ((cb.d[k] || '').trim() === v) delete cb.d[k]; if (!x.free && cb.rest) cb.rest.used++; if (cb.k === k) { cb.err = ''; if (r.value.trim() === v) r.value = ''; } }, function (x) { if (cb.k === k) cb.err = NOSEND[x.message] || 'ส่งไม่สำเร็จ ข้อความยังอยู่ในช่อง กรุณากดส่งอีกครั้ง'; }).then(function () { b.disabled = false; b.setAttribute('aria-label', 'ส่ง'); after(); if (b.isConnected) { grow(); r.focus(); } });
        });
        wire(root, { talk: function (b) { open(b.dataset.talk); }, back: shut, src: function (b) { cb.src = b.dataset.t; names(); tabs.querySelector('[aria-pressed=true]').focus(); },
          more: function (b) { var m = box.querySelector('.cmn'); m.hidden = !m.hidden; b.setAttribute('aria-expanded', String(!m.hidden)); }, zoom: function (b) { U.dialog({ title: 'รูปในแชท', cls: 'zoom', body: '<img src="' + esc(b.firstChild.getAttribute('src')) + '" alt="รูปที่ส่ง">' }); },
          take: function () { ask('Take'); }, free: function () { menuOff(); ask('Free'); }, done: function () { menuOff(); ask('Done'); }, close: function () { S.chatClose(cb.k); after(); },
          drop: function () { menuOff(); var t = find(); if (t) U.confirm({ title: 'ลบบทสนทนานี้', text: isLine(t) ? 'ข้อความของ ' + whoIs(t) + ' จะหายจากหน้านี้และกู้คืนไม่ได้ แชทในแอป LINE ยังอยู่ครบ' : 'ข้อความทั้งหมดของ ' + (t.name || 'ลูกค้ารายนี้') + ' จะถูกลบและกู้คืนไม่ได้', yes: 'ลบ', danger: true }).then(function (y) { if (!y) return; if (isLine(t)) return ask('Remove'); S.chatRemove(t.k); names(); marks('chat'); shut(); }); } });
        window.addEventListener('talk', fresh); window.addEventListener('popstate', moved); document.addEventListener('click', outside); document.addEventListener('keydown', esc1); document.addEventListener('visibilitychange', back1); if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); }
        return function () { page.classList.remove('cv'); window.removeEventListener('talk', fresh); window.removeEventListener('popstate', moved); document.removeEventListener('click', outside); document.removeEventListener('keydown', esc1); document.removeEventListener('visibilitychange', back1); if (vv) { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); } };
      } };
  }

  // ---------- แชท LINE ----------
  // ลูกค้าทักในเว็บหรือใน LINE ข้อความไปรวมที่บัญชี LINE Official Account ของร้านที่เดียว (กล่องแชทฝั่งลูกค้าอยู่ใน js/shop.js)
  // ชื่อเมนูและขั้นตอนตรวจกับศูนย์ช่วยเหลือของ LINE เมื่อ 30 ธ.ค. 2569
  var OA = { ios: 'https://apps.apple.com/app/line/id1450599059', android: 'https://play.google.com/store/apps/details?id=com.linecorp.lineoa', web: 'https://lineforbusiness.com/th/service/line-oa-features' };
  var TRY = 'ทดสอบข้อความจากเว็บ';
  // ไอดีที่ LINE ออกให้เป็นเลข 3 ตัวกับอักษร 5 ตัว ลืม @ ก็เติมให้ วางเป็นลิงก์มาก็ดึงไอดีออกมา
  function lineId(x) {
    x = x.trim().replace(/\s+/g, ''); var m = x.match(/line\.me\/(?:R\/)?(?:ti\/p|oaMessage)\/(?:@|%40)([\w.-]+)/i);
    return m ? '@' + m[1] : /^\d{3}[a-z]{5}$/i.test(x) ? '@' + x.toLowerCase() : x;
  }
  function lineState(id) {
    if (!id) return ['wait2', 'ยังไม่ได้ใส่ไอดี ตอนนี้ลูกค้าเห็นปุ่มโทรและปุ่มคัดลอกข้อความ'];
    if (/^@[\w.-]{3,}$/.test(id)) return ['ok2', 'ใช้ได้ ข้อความจากเว็บจะเปิดใน LINE พร้อมส่ง'];
    if (id[0] === '@' || /^http:/.test(id)) return ['bad2', 'ไอดีนี้ไม่ครบ กรุณาตรวจอีกครั้ง'];
    return ['wait2', 'เปิดแชทได้ แต่ลูกค้าต้องวางข้อความเอง ควรใช้ไอดีของ LINE Official Account ที่ขึ้นต้นด้วย @'];
  }
  function greeting(b) {
    return ['ยินดีต้อนรับสู่' + (/^ร้าน/.test(b.name) ? '' : 'ร้าน ') + b.name, 'พิมพ์คำถามหรือชื่อสินค้าที่สนใจในแชทนี้ได้เลย ร้านจะตอบกลับที่นี่', Shop.shipWords().join(' '), b.phone ? 'โทร ' + b.phone : ''].filter(Boolean).join('\n');
  }
  function linePage() {
    var b = S.brand(), out = function (href, text) { return '<a href="' + href + '" target="_blank" rel="noopener">' + text + '</a>'; };
    return { title: 'แชท LINE', html: headline('แชท LINE', Net.on ? 'ใส่ไอดีแล้วลูกค้าเลือกทักร้านทาง LINE ได้ ส่วนข้อความที่ส่งในเว็บอยู่ที่เมนูข้อความ' : 'ลูกค้าทักในเว็บหรือทักใน LINE ข้อความเข้า LINE ของร้านที่เดียว') + '<div class="ag two1"><div>' + window.LineBot.html() +
      '<section class="pn stack"><h2>ไอดี LINE ของร้าน</h2><div class="f"><label for="l-id">ไอดี LINE Official Account</label><input type="text" id="l-id" value="' + esc(b.line) + '" maxlength="160" placeholder="เช่น @123abcde" autocomplete="off" autocapitalize="none" spellcheck="false"><p class="lst" id="l-st" role="status"></p></div><div id="l-try"></div><div><button type="button" class="btn ghost sm" data-chat="">' + icon('eye', 20) + 'ดูกล่องแชทที่ลูกค้าเห็น</button></div></section>' +
      '<section class="pn"><h2>เปิดบัญชี LINE ของร้าน</h2><p class="lead2">สมัครฟรี ใช้บัญชี LINE ส่วนตัวที่มีอยู่เข้าสู่ระบบได้</p><ol class="nums">' + [
        'ติดตั้งแอป LINE Official Account ' + out(OA.ios, 'iPhone') + ' หรือ ' + out(OA.android, 'Android') + ' หรือ' + out(OA.web, 'สมัครบนเว็บ'),
        'เปิดแอป เลือก <b>ลงทะเบียน &amp; เข้าสู่ระบบด้วย LINE</b> แล้วเลือก <b>สร้างบัญชี</b> ใส่ชื่อร้านและประเภทธุรกิจ',
        'ไปที่ <b>ตั้งค่า</b> แล้ว <b>ตั้งค่าการตอบกลับ</b> เปิด <b>แชท</b>',
        'กด <b>≡</b> ไปที่ <b>ตั้งค่าผู้ใช้</b> แล้ว <b>การแจ้งเตือน</b> เปิดแจ้งเตือนข้อความใหม่',
        'คัดลอกไอดีที่ขึ้นต้นด้วย @ จากแอป มาใส่ในช่องด้านบน แล้วกดทดสอบ',
        Net.on ? '' : 'ให้ลูกค้าทุกคนใช้ได้ ไปที่ <a href="#admin-shop">ตั้งค่าเว็บไซต์</a> แล้วคัดลอกไฟล์เผยแพร่'
      ].filter(Boolean).map(function (x) { return '<li><span>' + x + '</span></li>'; }).join('') + '</ol></section></div><div>' +
      '<section class="pn"><h2>ข้อความเข้าร้านอย่างไร</h2><ul class="flow">' + [
        Net.on ? ['ลูกค้าพิมพ์ในเว็บแล้วกดส่งถึงร้าน', 'ข้อความเข้าเมนูข้อความในหลังบ้าน ตอบกลับได้จากที่นั่น'] : null,
        Net.on ? ['ลูกค้ากดทักทาง LINE ในเว็บ', 'LINE เปิดแชทของร้านพร้อมข้อความที่พิมพ์ไว้ ลูกค้ากดส่งอีกครั้ง'] : ['ลูกค้าทักในเว็บจากโทรศัพท์', 'LINE เปิดแชทของร้านพร้อมข้อความที่พิมพ์ไว้ ลูกค้ากดส่งอีกครั้ง'],
        Net.on ? null : ['ลูกค้าทักในเว็บจากคอมพิวเตอร์', 'เว็บแสดง QR พร้อมข้อความ ลูกค้าสแกนด้วยโทรศัพท์แล้วกดส่ง'],
        ['ลูกค้าทักใน LINE', Net.on ? 'เชื่อม LINE กับเว็บแล้ว แชทขึ้นในเมนูกล่องข้อความออนไลน์ด้วย ตอบจากที่นั่นหรือในแอป LINE ก็ได้' : 'พิมพ์ในแชทของร้านได้ตามปกติ'],
        Net.on ? ['ลูกค้าสั่งซื้อใน LINE', 'เลือกสินค้า กรอกที่อยู่ โอนเงิน และส่งสลิปในแชท เมื่อส่งสลิปแล้วคำสั่งซื้อจึงเข้าหน้าคำสั่งซื้อ'] : null
      ].filter(Boolean).map(function (x) { return '<li><b>' + U.th(x[0]) + '</b><span>' + U.th(x[1]) + '</span></li>'; }).join('') + '</ul><p class="to">' + icon('chat', 28) + '<span><b>' + (Net.on ? 'ข้อความทาง LINE ขึ้นในแอป' : 'ทุกข้อความขึ้นในแอป') + ' LINE Official Account ของร้าน</b> ' + U.th('เห็นชื่อลูกค้า และตอบกลับในแชทนั้นได้เลย') + '</span></p><p class="hint">' + U.th('LINE ไม่ให้เว็บส่งข้อความแทนลูกค้า ลูกค้าจึงต้องกดส่งเองหนึ่งครั้ง') + '</p></section>' +
      '<section class="pn stack"><h2>ตั้งค่าเพิ่มใน LINE</h2><div class="f"><label for="l-hi">ข้อความทักทาย เมื่อลูกค้าเพิ่มเพื่อน</label><textarea id="l-hi" rows="7" readonly>' + esc(greeting(b)) + '</textarea><span class="hint">วางในเมนูข้อความทักทายของ LINE Official Account</span></div><div>' + btn('hi', 'คัดลอกข้อความทักทาย', 'copy', 'ghost') + '</div><div><h3>คำตอบอัตโนมัติ</h3><p>ใส่คำค้นและคำตอบจากไฟล์ <span class="nb">คำถาม-คำตอบ_สำหรับLINEและเว็บ.csv</span> ' + U.th('ในเมนูข้อความตอบกลับอัตโนมัติ LINE ตอบให้เมื่อลูกค้าพิมพ์ตรงกับคำค้นทั้งข้อความ ข้อความอื่นร้านตอบเองในแชท') + '</p></div><p class="hint">การตอบแชท ข้อความทักทาย และคำตอบอัตโนมัติไม่นับโควตา ส่วนการส่งหาเพื่อนทุกคนพร้อมกัน แพ็กเกจฟรีส่งได้เดือนละ 300 ข้อความ (ข้อมูล ธ.ค. 2569)</p></section></div></div>',
      after: function (root) {
        var i = root.querySelector('#l-id'), st = root.querySelector('#l-st'), box = root.querySelector('#l-try');
        function draw() {
          var id = lineId(i.value), s = lineState(id), url = s[0] === 'bad2' ? '' : Shop.lineUrl({ line: id }, TRY); st.className = 'lst ' + s[0]; st.innerHTML = (s[0] === 'ok2' ? icon('okay', 22) : '') + '<span>' + U.th(s[1]) + '</span>';
          var must = 'LINE ต้องเปิดแชทของร้าน' + (id[0] === '@' ? 'พร้อมข้อความ “' + TRY + '”' : '');
          box.innerHTML = !url ? '' : '<div class="on-pc"><div class="tryqr"><div class="lineqr">' + window.MEQR.svg(url, { fit: 190, border: 1, label: 'QR ทดสอบแชท LINE' }) + '</div><div><b>ทดสอบก่อนใช้จริง</b><p>' + U.th('สแกนด้วยโทรศัพท์ ' + must) + '</p></div></div></div><div class="on-phone"><a class="btn chat sm" href="' + esc(url) + '" target="_blank" rel="noopener">ทดสอบส่งข้อความ</a><p class="hint" style="margin-top:8px">' + U.th(must) + '</p></div>';
        }
        window.LineBot.wire(root);
        draw(); i.addEventListener('input', draw);
        i.addEventListener('change', function () { i.value = lineId(i.value); saved(S.saveBrand({ line: i.value })); window.App.brandChanged(); });
        wire(root, { hi: function () { U.copyText(root.querySelector('#l-hi').value, 'คัดลอกแล้ว นำไปวางใน LINE Official Account ได้'); } });
      } };
  }

  // ---------- ลูกค้า ----------
  var cf = '';
  function customers() {
    var by = {}, cats = {}; S.orders().forEach(function (o) { var k = String(o.customer.phone).replace(/\D/g, '') || o.customer.name, c = by[k] || (by[k] = { k: k, all: [], name: o.customer.name, phone: o.customer.phone, n: 0, sum: 0, at: o.at, where: o.address && o.address.province, got: {} }); c.all.push(o); if (live(o)) { c.n++; c.sum += o.subtotal; o.items.forEach(function (i) { var p = S.product(i.pid), g = p ? Shop.CAT[p.cat].name : 'อื่น ๆ'; c.got[i.name] = (c.got[i.name] || 0) + i.qty; cats[g] = (cats[g] || 0) + i.qty; }); } if (o.at > c.at) c.at = o.at; });
    var list = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.sum - a.sum; }), buyers = list.filter(function (c) { return c.n; }), sum = buyers.reduce(function (n, c) { return n + c.sum; }, 0), n = buyers.reduce(function (a, c) { return a + c.n; }, 0), names = Object.keys(cats).sort(function (a, b) { return cats[b] - cats[a]; });
    // ลบได้จากตารางนี้เฉพาะคนที่สั่งโดยไม่ได้เป็นสมาชิก สมาชิกมีปุ่มลบในตารางสมาชิกด้านล่าง
    var mine = {}, left = {}; S.members().forEach(function (m) { (m.gone ? left : mine)[String(m.phone).replace(/\D/g, '')] = m; });
    function gone(c) { return !mine[c.k] && left[c.k]; } // ลูกค้าลบบัญชีเองแล้ว แต่เคยซื้อ
    function kill(c, cls) { return Net.can('owner') && !mine[c.k] ? '<button type="button" class="btn sm danger ' + cls + '" data-act="gdel" data-k="' + esc(c.k) + '" aria-label="ลบ ' + esc(c.name) + '">ลบ</button>' : ''; }
    function dropGuest(c) {
      var l = c.all.slice(0, 8).map(function (o) { return o.id + ' วันที่ ' + U.date(o.at) + ' ' + bt(o.total) + ' (' + S.orderLabel(o) + ')'; }).join(', ') + (c.all.length > 8 ? ' และอีก ' + (c.all.length - 8) + ' รายการ' : '');
      U.confirm({ title: 'ลบลูกค้า ' + c.name, text: 'เบอร์ ' + phoneText(c.phone) + ' จะถูกลบพร้อมคำสั่งซื้อ ' + c.all.length + ' รายการ: ' + l + ' ลบแล้วกู้คืนไม่ได้' + inDrive(), yes: 'ลบลูกค้าและคำสั่งซื้อ', danger: true }).then(function (y) { if (y) { S.removeOrders(c.all.map(function (o) { return o.id; })); if (gone(c)) S.memberRemove(gone(c).id); again(); } });
    }
    function has(c) { return Object.keys(c.got).map(function (k) { return k + ' ×' + c.got[k]; }).join(', '); }
    return { title: 'สรุปลูกค้า', html: headline('สรุปลูกค้า', 'ใครซื้ออะไรบ้าง และยอดซื้อต่อคน ไม่นับคำสั่งซื้อที่ยกเลิก', list.length ? btn('csv', 'ดาวน์โหลดเป็น Excel', 'copy', 'ghost') : '') +
      '<div class="tiles soft">' + tile('ลูกค้าทั้งหมด', baht(buyers.length), 'มีคำสั่งซื้ออย่างน้อย 1') + tile('รายได้รวม', bt(sum), 'ไม่รวมค่าจัดส่ง') + tile('ออเดอร์ทั้งหมด', baht(n), 'ไม่นับที่ยกเลิก') + tile('เฉลี่ยต่อลูกค้า', bt(buyers.length ? Math.round(sum / buyers.length) : 0), 'บาท/คน') + '</div>' +
      '<section class="pn soft"><h2>ขายดีตามหมวด</h2><p class="hint">จำนวนชิ้นที่ลูกค้าซื้อในแต่ละหมวด</p>' + (names.length ? '<ul class="hbars">' + names.map(function (k) { return '<li><span>' + esc(k) + '</span><i><b style="width:' + (cats[k] / cats[names[0]] * 100).toFixed(1) + '%"></b></i><em>' + cats[k] + ' ชิ้น</em></li>'; }).join('') + '</ul>' : '<p class="muted">ยังไม่มีการขาย</p>') + '</section>' +
      '<section class="pn soft sp"><h2>ลูกค้า (จัดอันดับตามยอดซื้อ)</h2><label class="vh" for="cq">ค้นหาลูกค้า</label><input type="search" id="cq" placeholder="ค้นหาชื่อ เบอร์ หรือใครซื้อสินค้าอะไร" value="' + esc(cf) + '" autocomplete="off"><div id="cl"></div></section>' + members(),
      after: function (root) {
        var q = root.querySelector('#cq'), out = root.querySelector('#cl');
        function draw() { cf = q.value; var t = cf.trim().toLowerCase(); out.innerHTML = grid(['อันดับ', 'ชื่อ', 'โทร', 'จังหวัด', 'ซื้ออะไร', '>คำสั่งซื้อ', '>ยอดรวม', 'ล่าสุด', ''], list.map(function (c, i) { return !t || [c.name, c.phone, phoneText(c.phone), has(c)].join(' ').toLowerCase().indexOf(t) > -1 ? '<tr><td class="mono" data-l="อันดับ">' + (i + 1) + '</td><td><b>' + esc(c.name) + '</b>' + (gone(c) ? '<small class="onl">ลูกค้าลบบัญชีแล้ว</small>' : '') + '</td><td class="nw" data-l="โทร"><a href="tel:' + esc(String(c.phone).replace(/[^\d+]/g, '')) + '">' + esc(phoneText(c.phone)) + '</a></td><td data-l="จังหวัด">' + esc(c.where || '–') + '</td><td class="gt" data-l="ซื้ออะไร"><span>' + esc(has(c) || (c.n ? '–' : '')) + (c.all.length > c.n ? '<span class="st cancel">ยกเลิก ' + (c.all.length - c.n) + ' รายการ</span>' : '') + '</span></td><td class="r mono" data-l="คำสั่งซื้อ">' + c.n + '</td><td class="r mono" data-l="ยอดรวม"><b>' + bt(c.sum) + '</b></td><td class="nw" data-l="ล่าสุด">' + U.date(c.at) + '</td><td>' + kill(c, '') + '</td></tr>' : ''; }).filter(Boolean), list.length ? 'ไม่พบลูกค้าที่ค้นหา' : 'ยังไม่มีลูกค้า รายชื่อจะขึ้นเองจากคำสั่งซื้อ', 'cards'); U.hold(out); }
        q.addEventListener('input', draw); draw(); wire(root, memberActs()); wire(root, { gdel: function (b) { var c = by[b.dataset.k]; if (c) dropGuest(c); } }); watchOnline(root);
        wire(root, { csv: function () { csv('ลูกค้า', [['ชื่อ', 'เบอร์', 'จังหวัด', 'ซื้ออะไร', 'คำสั่งซื้อ', 'ยอดซื้อ', 'ล่าสุด']].concat(list.map(function (c) { return [c.name, phoneText(c.phone), c.where, has(c), c.n, c.sum, U.date(c.at)]; })).map(function (r) { return r.map(cell).join('\t'); }).join('\n')); } });
      } };
  }
  // ---------- สมาชิก ----------
  // เวลาไทยเสมอ แม้เปิดจากเครื่องที่ตั้งเวลาประเทศอื่น
  function thaiTime(iso) { var d = new Date(iso); return U.dateTime(new Date(+d + (420 + d.getTimezoneOffset()) * 6e4)) + ' น.'; }
  // เขียว = ส่งสัญญาณภายใน 2 นาที เหลือง = ออกไปไม่เกิน 1 ชั่วโมง นอกนั้นไม่มีสี
  var seen = { on: {}, at: 0, asked: 0 };
  function state(id) {
    if (!seen.at) return ['', 'กำลังดูสถานะ']; var t = seen.on[id], m = t ? (Date.now() - seen.at + seen.now - t) / 6e4 : 99;
    return m < 2 ? ['on', 'ออนไลน์อยู่'] : m < 60 ? ['was', 'ออนไลน์เมื่อ ' + Math.floor(m) + ' นาทีที่แล้ว'] : ['', 'ออฟไลน์'];
  }
  function stateHtml(id) { var s = state(id); return '<i class="' + s[0] + '"></i>' + s[1]; }
  function watchOnline(root) {
    var box = root.querySelector('#mbs'); if (!box) return;
    function draw() { box.querySelectorAll('[data-on]').forEach(function (e) { var h = stateHtml(e.dataset.on); if (e.innerHTML !== h) e.innerHTML = h; }); }
    function ask() {
      if (!box.isConnected) { clearInterval(t); document.removeEventListener('visibilitychange', ask); return; }
      if (document.hidden) return; if (Date.now() - seen.asked < 25000) return draw(); seen.asked = Date.now();
      Net.staff({ op: 'online' }).then(function (r) { seen.on = r.on; seen.now = r.now; seen.at = Date.now(); draw(); Net.latest(r.v, r.now); }, function () { if (!seen.at) { seen.now = seen.at = Date.now(); } draw(); });
    }
    var t = setInterval(ask, 30000); document.addEventListener('visibilitychange', ask); ask();
  }
  // วิธีเข้าสู่ระบบของสมาชิก มีได้ทั้งสองอย่าง
  function signIn(m) {
    if (m.gone) return '<span>เข้าไม่ได้แล้ว</span>' + (m.email ? '<small>อีเมล ' + esc(m.email) + '</small>' : '');
    return (m.google ? '<span class="st gg1">เชื่อม Google แล้ว</span>' + (m.gmail ? '<small>' + esc(m.gmail) + '</small>' : '') : '') +
      (m.key ? '<span class="st">มีรหัสผ่าน</span><small>' + (m.pw ? 'เปลี่ยนล่าสุด ' + thaiTime(m.pw) : 'ใช้รหัสที่ตั้งตอนสมัคร') + '</small><small>' + esc(['เบอร์', m.user && 'ชื่อผู้ใช้ ' + m.user, m.email && m.email !== m.gmail && m.email].filter(Boolean).join(' หรือ ')) + '</small>' : '');
  }
  function members() {
    var l = S.members(); if (!Net.on || !l.length) return ''; var on = l.filter(function (m) { return !m.gone; }).length;
    return '<section class="pn soft sp" id="mbs"><h2>สมาชิก ' + on + ' คน' + (l.length > on ? ' <small>และลูกค้าที่ลบบัญชีแล้ว ' + (l.length - on) + ' คน</small>' : '') + '</h2>' + grid(['ชื่อ', 'เบอร์', 'เข้าสู่ระบบด้วย', 'สมัครเมื่อ', ''], l.map(function (m) { return '<tr><td><span class="who">' + (m.photo ? '<img src="' + esc(m.photo) + '" alt="" width="40" height="40" loading="lazy">' : '') + '<span><b>' + esc(m.name) + '</b>' + (m.gone ? '<small class="onl gone">ลูกค้าลบบัญชีแล้ว ' + thaiTime(m.gone) + '</small>' : '<small class="onl" data-on="' + esc(m.id) + '">' + stateHtml(m.id) + '</small>') + '</span></span></td><td class="nw" data-l="เบอร์"><a href="tel:' + esc(String(m.phone).replace(/[^\d+]/g, '')) + '">' + esc(phoneText(m.phone)) + '</a></td><td data-l="เข้าด้วย"><div class="how">' + signIn(m) + '</div></td><td class="nw" data-l="สมัครเมื่อ"><span>' + thaiTime(m.at) + '</span></td><td><div class="mact">' + (m.key && !m.gone ? '<button type="button" class="link" data-act="mpass" data-m="' + m.id + '">ลูกค้าลืมรหัส</button>' : '') + '<button type="button" class="link dl" data-act="mdel" data-m="' + m.id + '" aria-label="ลบ ' + esc(m.name) + '">ลบ</button></div></td></tr>'; }), '', 'cards mbt') + '<p class="hint onl"><span><i class="on"></i>กำลังเปิดเว็บอยู่</span> <span><i class="was"></i>ออกไปไม่เกิน 1 ชั่วโมง</span> <span><i></i>ออฟไลน์</span></p><p class="hint">รหัสผ่านถูกเก็บแบบอ่านกลับไม่ได้ ร้านจึงดูไม่ได้ ถ้าลูกค้าลืม กดลูกค้าลืมรหัสเพื่อออกรหัสชั่วคราวให้</p></section>';
  }
  function memberActs() {
    function find(b) { return S.members().find(function (m) { return m.id === b.dataset.m; }); }
    return {
      mpass: function (b) { var m = find(b); if (!m) return; U.confirm({ title: 'ตั้งรหัสชั่วคราวให้ ' + m.name, text: 'รหัสเดิมจะใช้ไม่ได้ และทุกเครื่องของลูกค้าจะออกจากระบบ ยืนยันตัวลูกค้าด้วยการโทรกลับเบอร์ ' + phoneText(m.phone) + ' ก่อน', yes: 'ตั้งรหัส' }).then(function (y) {
        if (!y) return; var r = new Uint8Array(10), c = ''; crypto.getRandomValues(r); r.forEach(function (n) { c += 'abcdefghjkmnpqrstuvwxyz23456789'[n % 31]; }); S.memberPass(m.id, c);
        U.dialog({ key: 'mpass', title: 'รหัสชั่วคราว', cls: 'small', body: '<p>บอกรหัสนี้กับ ' + esc(m.name) + ' แล้วให้ลูกค้าเปลี่ยนเองที่หน้าบัญชีของฉัน ปิดหน้านี้แล้วจะดูรหัสอีกไม่ได้</p><p class="code" style="font-size:26px;font-weight:600;margin:12px 0">' + c + '</p><button type="button" class="btn" data-copy="' + c + '">คัดลอกรหัส</button>' });
      }); },
      mdel: function (b) { var m = find(b); if (m) U.confirm({ title: (m.gone ? 'ลบข้อมูลของ ' : 'ลบสมาชิก ') + m.name, text: (m.gone ? 'ชื่อและช่องทางติดต่อที่เก็บไว้' : 'บัญชี') + 'จะถูกลบและกู้คืนไม่ได้ คำสั่งซื้อเดิมยังอยู่', yes: m.gone ? 'ลบข้อมูล' : 'ลบสมาชิก', danger: true }).then(function (y) { if (y) { S.memberRemove(m.id); again(); } }); }
    };
  }

  // ---------- แบรนด์ ----------
  function input(id, label, val, type, hint, ph) { return '<div class="f"><label for="' + id + '">' + label + '</label><input type="' + (type || 'text') + '" id="' + id + '" value="' + esc(val) + '" maxlength="160"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + ' autocomplete="off">' + (hint ? '<span class="hint">' + hint + '</span>' : '') + '</div>'; }
  function preview(b) {
    var t = window.THEMES[b.theme] || window.THEMES.k5;
    return '<div class="mini" inert style="--ink:' + t.ink + ';--ink2:' + t.ink2 + ';--deep:' + t.deep + '"><div class="mh"><span class="logo">' + U.mark(b, 34) + '<span>' + esc(b.name) + '</span></span>' + icon('cart', 22) + '</div><div class="mw">' + Shop.headline(b) + '</div><div class="m2">' + window.CATS.slice(0, 2).map(function (c) { return Shop.catTile(c); }).join('') + '</div><p class="mt">' + esc([b.name, b.phone].filter(Boolean).join(' · ')) + '</p></div>';
  }
  function brand() {
    var b = S.brand();
    return { title: 'แบรนด์', html: headline('แบรนด์', 'แก้ไขที่นี่ที่เดียว หัวเว็บ ท้ายเว็บ และข้อความในร้านจะเปลี่ยนตาม') + '<div class="bg"><div class="stack"><section class="pn stack"><h2>ชื่อและโลโก้</h2>' + input('b-name', 'ชื่อร้าน', b.name) + input('b-th', 'ชื่อร้านแบบอ่านภาษาไทย', b.th || '', 'text', 'ให้คนที่ค้นหาด้วยภาษาไทยเจอร้าน') + input('b-tagline', 'หัวข้อใหญ่หน้าแรก', b.tagline, 'text', 'แสดงบนสุดของหน้าแรก และใต้ชื่อร้านท้ายเว็บ') +
      '<div class="lg2">' + U.mark(b, 64) + '<div><label class="btn ghost sm up">' + icon('camera', 20) + 'เลือกไฟล์โลโก้<input type="file" id="b-logo" accept="image/png,image/jpeg,image/webp" class="vh"></label>' + (b.logo ? ' <button type="button" class="link" data-act="nologo">ใช้ตัวอักษรแทน</button>' : '') + '<p class="hint">PNG พื้นใส สี่เหลี่ยมจัตุรัส 512 × 512</p><p class="err" id="b-lerr" role="alert"></p></div></div></section>' +
      '<section class="pn stack"><h2>ช่องทางติดต่อ</h2>' + '<p class="tolink"><span>LINE' + (b.line ? ' <b>' + esc(b.line) + '</b>' : ' ยังไม่ได้ใส่ไอดี') + '</span><a class="link" href="#admin-line">' + (b.line ? 'แก้' : 'ใส่') + 'ที่หน้าแชท LINE ' + icon('next', 18) + '</a></p>' + input('b-phone', 'เบอร์โทรศัพท์', b.phone, 'tel') + input('b-facebook', 'Facebook', b.facebook, 'text', '', 'ชื่อเพจหรือลิงก์') + input('b-tiktok', 'TikTok', b.tiktok, 'text', '', '@ชื่อบัญชี') + input('b-email', 'อีเมล', b.email, 'email') + '<div class="f"><label for="b-address">ที่อยู่ร้าน</label><textarea id="b-address" rows="2" maxlength="240">' + esc(b.address) + '</textarea></div>' + input('b-hours', 'เวลาทำการ', b.hours, 'text', '', 'เช่น จันทร์-เสาร์ 9:00-18:00') + '</section></div><aside class="pv"><h2>ตัวอย่างหน้าร้าน</h2><div id="pv">' + preview(b) + '</div><a class="link" href="#home">เปิดหน้าร้านจริง ' + icon('next', 18) + '</a></aside></div>',
      after: function (root) {
        var KEYS = ['name', 'th', 'tagline', 'phone', 'facebook', 'tiktok', 'email', 'address', 'hours'];
        function show() { var d = draft(); root.querySelector('#pv').innerHTML = preview(d); root.querySelector('.lg2 .mark').outerHTML = U.mark(d, 64); }
        function draft() { var d = S.brand(); KEYS.forEach(function (k) { d[k] = root.querySelector('#b-' + k).value.trim(); }); d.name = d.name || window.BRAND.name; return d; }
        function keep() { var d = draft(), o = {}; KEYS.forEach(function (k) { o[k] = d[k]; }); saved(S.saveBrand(o)); window.App.brandChanged(); show(); }
        root.addEventListener('input', show); root.addEventListener('change', function (e) {
          if (e.target.id !== 'b-logo') return keep();
          U.openImage(e.target.files[0], function (im, err) { root.querySelector('#b-lerr').textContent = err || ''; if (!im) return; var ok = S.saveBrand({ logo: U.photo(im, 320, 0) }); saved(ok); window.App.brandChanged(); again(); });
        });
        wire(root, { nologo: function () { U.sure('เลิกใช้โลโก้นี้', 'โลโก้ที่ใช้อยู่จะหายจากทั้งเว็บ ถ้าจะใช้อีกต้องใส่รูปใหม่', 'เอาโลโก้ออก', function () { S.saveBrand({ logo: '' }); window.App.brandChanged(); again(); }); } });
      } };
  }

  // ---------- ตั้งค่าร้าน ----------
  function sw(id, label, on) { return '<label class="sw"><input type="checkbox" id="' + id + '"' + (on ? ' checked' : '') + '><span>' + label + '</span></label>'; }
  function settings() {
    var b = S.brand(), s = b.shipping, p = b.pay, prov = Object.keys(s.byProvince || {});
    return { title: 'ตั้งค่าเว็บไซต์', html: headline('ตั้งค่าเว็บไซต์', 'ระบบบันทึกให้ทันทีเมื่อแก้ไข') + '<div class="ag two1"><div><section class="pn stack"><h2>ค่าจัดส่ง</h2><div class="opt"><label><input type="radio" name="smode" id="s-tell" value="tell"' + (s.mode !== 'flat' ? ' checked' : '') + '><span>ร้านแจ้งภายหลัง<small>ลูกค้าจะเห็นข้อความ ร้านแจ้งก่อนชำระเงิน</small></span></label><label><input type="radio" name="smode" id="s-flat" value="flat"' + (s.mode === 'flat' ? ' checked' : '') + '><span>คิดอัตราเดียว<small>ระบบคำนวณให้เมื่อสั่งซื้อ</small></span></label></div><div id="s-more" class="stack"' + (s.mode === 'flat' ? '' : ' hidden') + '><div class="grid2">' + input('s-fee', 'ค่าจัดส่งต่อคำสั่งซื้อ (บาท)', s.fee == null ? '' : s.fee, 'number', 'ใส่ 0 หากจัดส่งฟรีทุกพื้นที่') + input('s-free', 'ยอดสั่งซื้อขั้นต่ำสำหรับจัดส่งฟรี', +s.freeOver || '', 'number', 'เว้นว่างได้หากไม่มี') + '</div><details class="tv"' + (prov.length ? ' open' : '') + '><summary>กำหนดอัตราต่างกันบางจังหวัด' + (prov.length ? ' ' + prov.length + ' จังหวัด' : ' (ไม่บังคับ)') + '</summary><ul class="pvl">' + (prov.length ? prov.map(function (x) { return '<li><span>' + esc(x) + '</span><span class="num">' + baht(s.byProvince[x]) + ' บาท</span><button type="button" class="ib" data-act="rmp" data-p="' + esc(x) + '" aria-label="ลบ ' + esc(x) + '">' + icon('trash') + '</button></li>'; }).join('') : '<li class="muted">ทุกจังหวัดใช้อัตราเดียวกัน</li>') + '</ul><div class="addp"><div class="f"><label for="s-prov">จังหวัด</label><select id="s-prov"><option value="">กำลังโหลด</option></select></div><div class="f"><label for="s-pf">ค่าจัดส่ง</label><input type="number" id="s-pf" min="0" inputmode="numeric"></div>' + btn('addp', 'เพิ่ม', 'plus', 'ghost') + '</div></details></div>' + input('s-note', 'ข้อความเพิ่มเติมเรื่องค่าจัดส่ง', s.note || '', 'text', 'ขึ้นต่อท้ายค่าจัดส่งในหน้าร้าน และในคำตอบอัตโนมัติ เว้นว่างไว้ ลูกค้าจะเห็นแค่ค่าจัดส่ง') + sw('s-pick', 'รับสินค้าที่ร้านได้', b.pickup.on) + '<div id="s-pickw"' + (b.pickup.on ? '' : ' hidden') + '><p class="hint">ลูกค้าที่เลือกรับที่ร้านไม่ต้องใส่ที่อยู่จัดส่ง</p>' + input('s-place', 'จุดรับสินค้า', b.pickup.place) + '</div></section>' +
      (Net.on ? '<section class="pn stack"><h2>การสั่งซื้อ</h2>' + sw('s-mem', 'ต้องเป็นสมาชิกก่อนสั่งซื้อ', b.membersOnly) + '<p class="hint">ปิดไว้ ใครก็สั่งซื้อได้ ไม่ว่าเปิดหรือปิด ลูกค้าต้องใส่ที่อยู่จัดส่งก่อนสั่งซื้อเสมอ</p></section>' : '') +
      '<section class="pn stack"><h2>ข้อความในร้าน</h2><div class="f"><label for="s-ret">เงื่อนไขการคืนสินค้า</label><textarea id="s-ret" rows="3" maxlength="600">' + esc(b.returns) + '</textarea></div>' + input('s-lead', 'ระยะเวลาจัดส่ง', b.leadTime, 'text', '', 'เช่น จัดส่งภายใน 1-2 วันทำการ') + (Net.on ? '' : sw('s-draft', 'โหมดร่าง แสดงป้ายรอข้อมูลในหน้าร้าน', b.draft)) + '</section></div><div>' +
      '<section class="pn stack"><h2>วิธีรับชำระเงิน</h2>' + sw('p-pp', 'พร้อมเพย์', p.promptpay.on) + '<div class="stack in2" id="w-pp"' + (p.promptpay.on ? '' : ' hidden') + '>' + input('p-ppid', 'เบอร์โทรศัพท์หรือเลขบัตรประชาชนที่ผูกไว้', p.promptpay.id, 'text') + '<p class="err" id="e-ppid" role="alert"></p>' + input('p-ppname', 'ชื่อบัญชี', p.promptpay.name) + '<div id="ppqr"></div></div>' + sw('p-bk', 'โอนเข้าบัญชีธนาคาร', p.bank.on) + '<div class="stack in2" id="w-bk"' + (p.bank.on ? '' : ' hidden') + '>' + input('p-bkb', 'ธนาคาร', p.bank.bank) + input('p-bkn', 'เลขบัญชี', p.bank.no) + input('p-bka', 'ชื่อบัญชี', p.bank.name) + '</div>' + '<p class="hint">ลูกค้าต้องโอนเงินและแนบสลิปก่อน คำสั่งซื้อจึงเข้าหลังร้าน จึงไม่มีเก็บเงินปลายทาง ถ้าปิดทั้งสองช่องทาง ลูกค้าจะสั่งซื้อเข้ามาได้โดยร้านต้องแจ้งเลขบัญชีเอง</p>' + '</section>' +
      (Net.on && Net.can('owner') && window.BRAND.slipBank ? '<section class="pn stack" id="kset"><h2>ตรวจสลิปกับธนาคารอัตโนมัติ</h2><p class="hint" id="k-st">กำลังโหลด</p><form class="stack" novalidate><div class="f"><label for="k-key">API key ของ EasySlip</label><input type="password" id="k-key" autocomplete="off" maxlength="200"></div><p class="err" id="k-er" role="alert"></p><div class="chips"><button class="btn">ตรวจและบันทึก</button><button type="button" class="btn ghost" id="k-off" hidden>เลิกใช้</button></div></form><ol class="hint mst"><li>สมัครและเลือกแพ็กเกจที่ <a href="https://developer.easyslip.com" target="_blank" rel="noopener">EasySlip</a> มีค่าบริการตามจำนวนครั้งที่ตรวจ</li><li>เพิ่มบัญชีที่ร้านใช้รับเงินไว้ใน EasySlip ให้ระบบเทียบผู้รับได้แม่น</li><li>คัดลอก API key มาวางที่นี่</li></ol><p class="hint">สลิปที่ผ่านทุกข้อ คำสั่งซื้อเปลี่ยนเป็นชำระเงินแล้วทันที ข้อไหนไม่แน่ใจจะรอร้านตรวจเหมือนเดิม</p></section>' : '') +
      (Net.on ? '<section class="pn stack" id="gset"><h2>เข้าสู่ระบบด้วย Google</h2>' + input('s-goog', 'Client ID', b.google || '', 'text', 'ลงท้ายด้วย .apps.googleusercontent.com', '') + '<p class="err" id="e-goog" role="alert"></p><p class="hint">' + (b.google ? 'เปิดใช้แล้ว ปุ่ม Google ขึ้นในหน้าเข้าสู่ระบบ' : 'ใส่แล้วปุ่ม Google จะขึ้นในหน้าเข้าสู่ระบบ') + ' สร้างได้ที่ <a href="https://console.cloud.google.com/auth/clients" target="_blank" rel="noopener">Google Cloud</a> เลือกชนิด Web application และใส่ที่อยู่เว็บ ' + esc(location.origin) + ' ในช่อง Authorized JavaScript origins</p></section>' : '') + (Net.on && Net.can('owner') ? '<section class="pn stack" id="mset"><h2>อีเมลของร้าน</h2><p class="hint" id="m-st">กำลังโหลด</p><form class="stack" novalidate>' + input('m-user', 'Gmail ที่ใช้ส่ง', '', 'email') + '<div class="f"><label for="m-pass">รหัสผ่านสำหรับแอป</label><input type="password" id="m-pass" autocomplete="off" maxlength="40"><span class="hint">ตัวอักษร 16 ตัวที่ Google สร้างให้ ไม่ใช่รหัสผ่าน Gmail ปกติ</span></div><p class="err" id="m-er" role="alert"></p><div class="chips"><button class="btn">บันทึกและส่งทดสอบ</button><button type="button" class="btn ghost" id="m-off" hidden>เลิกใช้</button></div></form><ol class="hint mst"><li>เปิด <a href="https://myaccount.google.com/signinoptions/twosv" target="_blank" rel="noopener">การยืนยันแบบ 2 ขั้นตอน</a> ของ Gmail นั้นก่อน</li><li>สร้างรหัสที่ <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener">รหัสผ่านสำหรับแอป</a> ตั้งชื่อว่าอะไรก็ได้</li><li>คัดลอก 16 ตัวมาวางที่นี่ แล้วกดบันทึก</li></ol></section>' : '') +
      '<section class="pn stack">' + (Net.on ? '<h2>บัญชีหลังบ้าน</h2><p>ทุกอย่างที่แก้ในหลังบ้านขึ้นเว็บทันที ลูกค้าเห็นเมื่อเปิดหรือโหลดหน้าใหม่</p><div class="chips">' + (Net.can('owner') ? btn('pass', 'เปลี่ยนรหัสผ่าน', '', 'ghost') : '') + btn('out', 'ออกจากระบบ', '', 'ghost') + (Net.can('owner') ? btn('outall', 'ให้เครื่องอื่นออกทั้งหมด', '', 'ghost') : '') + '</div>' : '<h2>ให้ลูกค้าทุกคนเห็น</h2><p>สิ่งที่แก้ไขในหลังบ้านจะเห็นเฉพาะเครื่องนี้ กดคัดลอกแล้วนำไปวางแทนไฟล์ data/published.js ของเว็บ ต้นทุนและสต็อกจะไม่รวมไปด้วย</p>' + btn('pub', 'คัดลอกไฟล์เผยแพร่', 'copy')) + '<h3>สำรองข้อมูล</h3><p>รวมคำสั่งซื้อ ลูกค้า สินค้า และการตั้งค่า เก็บข้อความไว้ในที่ปลอดภัย เพราะมีชื่อและที่อยู่ลูกค้า</p><div class="chips">' + btn('bak', 'คัดลอกข้อมูลสำรอง', 'copy', 'ghost') + btn('res', 'กู้คืนจากข้อมูลสำรอง', '', 'ghost') + '</div>' + (Net.on ? '' : '<button type="button" class="link dl" data-act="wipe">ล้างข้อมูลในเครื่องนี้</button>') + '</section></div></div>',
      after: function (root) {
        var $ = function (q) { return root.querySelector(q); }, v = function (q) { return $(q).value.trim(); };
        function qr() { var id = v('#p-ppid'), ok = window.MEQR.isValidId(id); $('#e-ppid').textContent = $('#p-pp').checked && id && !ok ? 'กรุณากรอกเบอร์โทรศัพท์ 10 หลัก หรือเลขบัตรประชาชน 13 หลัก' : ''; $('#ppqr').innerHTML = ok ? '<div class="qr sm">' + window.MEQR.promptPaySvg(id, 1) + '<p>ลองสแกน ต้องขึ้นชื่อบัญชีคุณ ยอด 1 บาท</p></div>' : ''; }
        qr(); $('#p-ppid').addEventListener('input', qr);
        Shop.loadAddress().then(function (A) { var e = $('#s-prov'); if (e) e.innerHTML = '<option value="">เลือกจังหวัด</option>' + Object.keys(A).map(function (x) { return '<option>' + esc(x) + '</option>'; }).join(''); }, function () { var e = $('#s-prov'); if (e) e.innerHTML = '<option value="">โหลดรายชื่อไม่ได้</option>'; });
        root.addEventListener('change', function (e) {
          if (/^(s-prov|s-pf)$/.test(e.target.id)) return;
          if (e.target.id === 's-goog') { var gid = v('#s-goog'), good = !gid || /^\d+-[\w-]+\.apps\.googleusercontent\.com$/.test(gid); $('#e-goog').textContent = good ? '' : 'Client ID ไม่ถูกต้อง'; if (good) saved(S.saveBrand({ google: gid })); return; }
          var flat = $('#s-flat').checked; $('#s-more').hidden = !flat; $('#s-pickw').hidden = !$('#s-pick').checked; $('#w-pp').hidden = !$('#p-pp').checked; $('#w-bk').hidden = !$('#p-bk').checked; qr();
          saved(S.saveBrand({ shipping: { mode: flat ? 'flat' : 'tell', fee: v('#s-fee') === '' ? null : Math.max(0, +v('#s-fee') || 0), freeOver: Math.max(0, +v('#s-free') || 0), note: v('#s-note') }, membersOnly: $('#s-mem') ? $('#s-mem').checked : undefined, pickup: { on: $('#s-pick').checked, place: v('#s-place') }, pay: { promptpay: { on: $('#p-pp').checked, id: v('#p-ppid'), name: v('#p-ppname') }, bank: { on: $('#p-bk').checked, bank: v('#p-bkb'), no: v('#p-bkn'), name: v('#p-bka') }, cod: { on: false } }, returns: v('#s-ret'), leadTime: v('#s-lead'), draft: $('#s-draft') ? $('#s-draft').checked : undefined })); marks('shop');
        });
        mailBox($('#mset')); keyBox($('#kset'));
        function setProv(f) { var m = S.copy(S.brand().shipping.byProvince || {}); f(m); S.saveBrand({ shipping: { byProvince: m } }); saved(); again(); }
        wire(root, {
          addp: function () { var x = $('#s-prov').value, f = $('#s-pf').value; if (!x || f === '') { U.toast('<span>กรุณาเลือกจังหวัดและใส่ค่าจัดส่ง</span>'); return; } setProv(function (m) { m[x] = Math.max(0, +f || 0); }); }, rmp: function (b1) { var pv = b1.dataset.p; U.sure('ลบค่าจัดส่งของ' + pv, pv + 'จะกลับไปใช้ค่าจัดส่งปกติของร้าน', 'ลบ', function () { setProv(function (m) { delete m[pv]; }); }); },
          pub: function () { U.copyText(S.publishText(), 'คัดลอกแล้ว วางแทนไฟล์ data/published.js'); }, bak: function () { U.copyText(S.exportAll(), 'คัดลอกข้อมูลสำรองแล้ว'); }, res: restore,
          pass: Net.changePass, out: function () { if (Net.pending()) U.toast('<span>กำลังบันทึกอยู่ กรุณารอสักครู่</span>'); else Net.leave(); },
          outall: function () { U.confirm({ title: 'ให้เครื่องอื่นออกจากระบบ', text: 'ทุกเครื่องที่เคยเข้าหลังบ้าน ยกเว้นเครื่องนี้ จะต้องใส่รหัสผ่านใหม่', yes: 'ให้ออกทั้งหมด' }).then(function (y) { if (y) Net.leave(true).then(function () { U.toast(icon('check') + '<span>เครื่องอื่นจะออกภายใน 1 นาที</span>', 4000); }, function () { U.toast('<span>ทำรายการไม่ได้ กรุณาลองอีกครั้ง</span>'); }); }); },
          wipe: function () { U.confirm({ title: 'ล้างข้อมูลในเครื่องนี้', text: 'คำสั่งซื้อ ' + S.orders().length + ' รายการ การแก้สินค้า และการตั้งค่าทั้งหมดในเครื่องนี้จะถูกลบและกู้คืนไม่ได้ หากยังไม่ได้สำรอง ให้กดยกเลิกแล้วคัดลอกข้อมูลสำรองก่อน', yes: 'ล้างทั้งหมด', danger: true }).then(function (y) { if (y) { S.wipe(); window.App.brandChanged(); again(); U.toast('<span>ล้างข้อมูลแล้ว</span>'); } }); }
        });
      } };
  }
  // กุญแจบริการตรวจสลิป ไม่เคยถูกส่งกลับมาที่หน้านี้
  function keyBox(box) {
    if (!box) return; var $ = function (q) { return box.querySelector(q); }, err = $('#k-er'), go = $('form .btn'), WHY = { 'slip-key': 'EasySlip ไม่รับกุญแจนี้ คัดลอกมาใหม่ให้ครบทุกตัว', 'slip-net': 'ติดต่อ EasySlip ไม่ได้ หรือบัญชียังไม่พร้อมใช้ ตรวจแพ็กเกจแล้วลองอีกครั้ง', slow: 'ลองหลายครั้งเกินไป กรุณารอ 15 นาที' };
    function show(r) { $('#k-st').textContent = !r.on ? 'ยังไม่ได้เปิดใช้ ตอนนี้ระบบตรวจ QR บนสลิป สลิปซ้ำ และเวลาโอนจากรูป แล้วรอร้านตรวจยอดเงินเอง' : !r.ok ? 'เปิดใช้อยู่ แต่บริการตอบว่าใช้ไม่ได้ (' + r.why + ') ตรวจแพ็กเกจใน EasySlip' : 'เปิดใช้แล้ว' + (r.left != null ? ' เหลือ ' + baht(r.left) + ' ครั้ง' : '') + (r.until ? ' ถึง ' + U.date(r.until) : ''); $('#k-key').value = ''; $('#k-off').hidden = !r.on; }
    Net.staff({ op: 'slipKey' }).then(show, function () { $('#k-st').textContent = 'โหลดไม่ได้ กรุณาโหลดหน้าใหม่'; }); box.addEventListener('change', function (e) { e.stopPropagation(); });
    $('form').addEventListener('submit', function (e) { e.preventDefault(); if (go.disabled) return; err.textContent = ''; go.disabled = true; go.textContent = 'กำลังตรวจ'; Net.staff({ op: 'slipKeySave', key: $('#k-key').value.trim() }).then(function (r) { show(r); U.toast(icon('check') + '<span>เปิดใช้การตรวจสลิปแล้ว</span>'); }, function (x) { err.textContent = WHY[x.message] || WHY['slip-net']; }).then(function () { go.disabled = false; go.textContent = 'ตรวจและบันทึก'; }); });
    $('#k-off').addEventListener('click', function () { U.sure('เลิกใช้การตรวจสลิปกับธนาคาร', 'กุญแจจะถูกลบ และร้านต้องตรวจยอดเงินเองทุกใบ', 'เลิกใช้', function () { Net.staff({ op: 'slipKeyDrop' }).then(show, function () { err.textContent = 'ทำรายการไม่ได้ กรุณาลองอีกครั้ง'; }); }); });
  }
  // อีเมลที่เว็บใช้ส่งลิงก์ตั้งรหัสผ่าน รหัสไม่เคยถูกส่งกลับมาที่หน้านี้
  function mailBox(box) {
    if (!box) return; var $ = function (q) { return box.querySelector(q); }, err = $('#m-er'), go = $('form .btn');
    var WHY = { email: 'อีเมลไม่ถูกต้อง', 'mail-pass': 'รหัสผ่านสำหรับแอปต้องเป็นตัวอักษรภาษาอังกฤษ 16 ตัว', 'mail-auth': 'Google ไม่รับอีเมลหรือรหัสนี้ ตรวจว่าเป็นรหัสผ่านสำหรับแอปของ Gmail นี้', 'mail-fail': 'ส่งไม่สำเร็จ กรุณาลองอีกครั้ง', slow: 'ลองหลายครั้งเกินไป กรุณารอ 15 นาที' };
    function show(r) { $('#m-st').textContent = r.user ? 'เปิดใช้แล้ว ส่งจาก ' + r.user + ' ลูกค้าที่ลืมรหัสผ่านได้ลิงก์ทางอีเมลเอง' : 'ยังไม่ได้ตั้ง ลูกค้าที่ลืมรหัสผ่านต้องแจ้งร้านทางแชท'; $('#m-user').value = r.user; $('#m-pass').value = ''; $('#m-off').hidden = !r.user; }
    Net.staff({ op: 'mail' }).then(show, function () { $('#m-st').textContent = 'โหลดไม่ได้ กรุณาโหลดหน้าใหม่'; });
    box.addEventListener('change', function (e) { e.stopPropagation(); }); // ไม่ใช่ค่าที่บันทึกเองเมื่อแก้
    $('form').addEventListener('submit', function (e) { e.preventDefault(); if (go.disabled) return; err.textContent = ''; go.disabled = true; go.textContent = 'กำลังส่งทดสอบ'; Net.staff({ op: 'mailSave', user: $('#m-user').value, password: $('#m-pass').value }).then(function (r) { show(r); U.toast(icon('check') + '<span>ส่งอีเมลทดสอบไปที่ ' + esc(r.user) + ' แล้ว</span>', 5000); }, function (x) { err.textContent = WHY[x.message] || WHY['mail-fail']; }).then(function () { go.disabled = false; go.textContent = 'บันทึกและส่งทดสอบ'; }); });
    $('#m-off').addEventListener('click', function () { U.confirm({ title: 'เลิกใช้อีเมลนี้', text: 'เว็บจะส่งลิงก์ตั้งรหัสผ่านให้ลูกค้าเองไม่ได้', yes: 'เลิกใช้' }).then(function (y) { if (y) Net.staff({ op: 'mailDrop' }).then(show, function () { err.textContent = 'ทำรายการไม่ได้ กรุณาลองอีกครั้ง'; }); }); });
  }
  function restore() {
    U.dialog({ key: 'restore', title: 'กู้คืนข้อมูล', body: '<div class="f"><label for="rs">วางข้อมูลสำรอง</label><textarea id="rs" rows="8"></textarea><p class="err" id="e-rs" role="alert"></p></div><p class="muted small">ข้อมูลร้านที่ใช้อยู่จะถูกแทนที่ด้วยข้อมูลสำรอง</p>', foot: '<button type="button" class="btn ghost" data-x>ยกเลิก</button><button type="button" class="btn" data-act="go">กู้คืน</button>',
      init: function (d, close) { wire(d, { go: function () { if (!S.importAll(d.querySelector('#rs').value.trim())) { d.querySelector('#e-rs').textContent = 'ข้อความนี้ไม่ใช่ข้อมูลสำรองของร้าน หรือคัดลอกมาไม่ครบ'; return; } close(); window.App.brandChanged(); again(); U.toast(icon('check') + '<span>กู้คืนแล้ว</span>'); } }); } });
  }

  // บันทึกถึงเจ้าของโหลดเฉพาะหลังบ้าน ไม่มีไฟล์ก็ใช้งานได้ปกติ
  var noted = false;
  function loadNotes() {
    if (noted) return; noted = true;
    (Net.on ? [] : [['data/owner-notes.js', '#admin-missing']]).forEach(function (f) { var s = document.createElement('script'); s.src = f[0]; s.onload = function () { if (location.hash === f[1]) again(); }; document.head.appendChild(s); });
  }

  // เปิดกล่องเดิมคืน จากชื่อที่กล่องนั้นใส่ไว้
  function open(key) { var k = key.split(' '); ({ order: orderDialog, product: productDialog, costs: costDialog, import: importDialog, restore: restore }[k[0]] || function () {})(k[1]); }

  return { open: open, head: function () { loadNotes(); return head(); }, marks: marks, page: page, tsv: tsv, replyText: replyText, askList: askList, addSamples: addSamples, kit: { headline: headline, btn: btn, wire: wire, input: input, sw: sw, again: again, tile: tile, bt: bt, grid: grid, csv: csv, addStock: addStock, cell: cell, phoneText: phoneText, addressOf: addressOf } };
})();
