/* บัญชีของลูกค้า: เมนูด้านซ้าย ข้อมูลของฉัน ที่อยู่ เปลี่ยนรหัสผ่าน และการซื้อของฉัน
   ฟอร์มและการคุยกับเซิร์ฟเวอร์ใช้ของ js/member.js */
window.Account = (function () {
  'use strict';
  var S = window.Store, U = window.UI, Shop = window.Shop, M = window.Member, Net = window.Net, K = M.kit, esc = U.esc, icon = U.icon;
  function done(t) { U.toast(icon('check') + '<span>' + t + '</span>'); }
  function money(n) { return '฿' + U.baht(n); }

  // ---------- โครงหน้า ----------
  var MENU = [['', 'ข้อมูลของฉัน', 1], ['address', 'ที่อยู่', 1], ['password', 'เปลี่ยนรหัสผ่าน', 1], ['orders', 'การซื้อของฉัน']];
  function side(at) {
    var m = M.me(), a = function (x) { return '<a href="#account' + (x[0] ? '-' + x[0] : '') + '"' + (x[0] === at ? ' aria-current="page"' : '') + '>'; };
    return '<aside class="acs"><div class="acw"><span class="av">' + K.face(m) + '</span><div><b>' + esc(m.user || M.full(m)) + '</b><a href="#account">' + icon('edit', 17) + 'แก้ไขข้อมูลส่วนตัว</a></div></div><nav aria-label="บัญชีของฉัน"><p class="acg">' + icon('user', 22) + 'บัญชีของฉัน</p>' +
      MENU.filter(function (x) { return x[2]; }).map(function (x) { return a(x) + x[1] + '</a>'; }).join('') + a(MENU[3]).replace('<a ', '<a class="acg" ') + icon('bill', 22) + MENU[3][1] + '</a><button type="button" class="acg" data-out>' + icon('back', 22) + 'ออกจากระบบ</button></nav></aside>';
  }
  function frame(at, title, html, after) {
    return { title: title, html: '<section class="acb"><div class="wrap ac">' + side(at) + '<div class="acm">' + html + '</div></div></section>', after: function (root) {
      var nav = root.querySelector('.acs nav'), on = nav.querySelector('[aria-current]'); if (on && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = on.offsetLeft - 18;
      fresh(root); return after(root);
    } };
  }
  function head(title, lead, more) { return '<header class="ach"><div><h1 tabindex="-1">' + title + '</h1>' + (lead ? '<p>' + lead + '</p>' : '') + '</div>' + (more || '') + '</header>'; }
  // ข้อมูลอาจเพิ่งแก้จากอีกเครื่อง ถามเซิร์ฟเวอร์แล้ววาดใหม่ถ้าไม่ได้กำลังพิมพ์หรือเปิดกล่องอยู่
  var asked = 0;
  function fresh(root) {
    if (!K.live || asked > Date.now() - 20000) return; asked = Date.now();
    K.ask({ op: 'me' }).then(function (r) { var was = JSON.stringify(M.me()), a = document.activeElement; K.keep(r.me); if (was !== JSON.stringify(r.me) && root.isConnected && !document.querySelector('dialog[open]') && !(a && root.contains(a) && /^(INPUT|SELECT)$/.test(a.tagName))) window.App.refresh(); }, function () {});
  }

  // ---------- ข้อมูลของฉัน ----------
  function row(id, label, inner) { return '<div class="acr"><label for="' + id + '">' + label + '</label><div>' + inner + '</div></div>'; }
  // อีเมลและเบอร์ปิดไว้บางส่วน กดเปลี่ยนจึงเห็นช่องกรอก
  function veil(id, label, type, val, shown, more) {
    var input = '<input type="' + type + '" id="' + id + '" value="' + esc(val) + '" ' + more + '>';
    return row(id, label, shown ? '<p class="vl"><span>' + esc(shown) + '</span><button type="button" class="link" data-open="' + id + '" aria-label="เปลี่ยน' + label + '">เปลี่ยน</button></p><div hidden>' + input + '</div>' : input);
  }
  function hideMail(e) { var i = e.indexOf('@'); return i < 1 ? '' : e.slice(0, Math.min(2, i - 1)) + '********' + e.slice(i); }
  function hidePhone(p) { return p ? '*'.repeat(Math.max(0, p.length - 2)) + p.slice(-2) : ''; }
  function profile() {
    var m = M.me(), t = m.title || '', own = t && K.TITLES.indexOf(t) < 0;
    return frame('', 'ข้อมูลของฉัน', '<div class="acp">' + head('ข้อมูลของฉัน', 'จัดการข้อมูลส่วนตัวของคุณ เพื่อความปลอดภัยของบัญชีนี้') + '<div class="acf"><form novalidate>' +
      row('ac-user', 'ชื่อผู้ใช้', '<input type="text" id="ac-user" value="' + esc(m.user) + '" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="30"><span class="hint">ใช้เข้าสู่ระบบแทนเบอร์โทรได้</span>') +
      row('ac-pick', 'คำนำหน้า', '<select id="ac-pick" data-title="ac-title"><option value="">เลือกคำนำหน้า</option>' + K.TITLES.map(function (x) { return '<option' + (x === t ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '<option value="+"' + (own ? ' selected' : '') + '>อื่น ๆ</option></select><div' + (own ? '' : ' hidden') + ' style="margin-top:10px"><input type="text" id="ac-title" aria-label="พิมพ์คำนำหน้า" value="' + esc(t) + '" maxlength="20"></div>') +
      row('ac-first', 'ชื่อ', '<input type="text" id="ac-first" value="' + esc(m.first) + '" autocomplete="given-name" maxlength="60">') + row('ac-last', 'นามสกุล', '<input type="text" id="ac-last" value="' + esc(m.last) + '" autocomplete="family-name" maxlength="60">') +
      '<div class="acr"><span>อีเมล</span><div><p class="vl"><span>' + esc(hideMail(m.email) || 'ยังไม่มี') + '</span><button type="button" class="link" data-mail aria-label="เปลี่ยนอีเมล">' + (m.email ? 'เปลี่ยน' : 'เพิ่ม') + '</button></p></div></div>' + veil('ac-phone', 'หมายเลขโทรศัพท์', 'tel', K.phone(m.phone), hidePhone(m.phone), 'autocomplete="tel" inputmode="tel" maxlength="16"') +
      '<div class="acr"><span></span><div><p class="err" role="alert"></p><button class="btn">บันทึก</button></div></div></form><div class="acph">' + K.photoBox(m) + '</div></div></div><p class="acx"><button type="button" class="link dl" data-gone>ลบบัญชี</button></p>', function (root) {
      K.wirePhoto(root, K.savePhoto);
      root.querySelectorAll('[data-open]').forEach(function (b) { b.addEventListener('click', function () { b.parentNode.nextElementSibling.hidden = false; b.parentNode.hidden = true; var i = root.querySelector('#' + b.dataset.open); i.focus(); i.select(); }); });
      K.wire(root.querySelector('form'), function (v) { return K.check(v, 'ac-') || { op: 'save', title: v('ac-title'), first: v('ac-first'), last: v('ac-last'), phone: v('ac-phone'), user: v('ac-user') }; }, function (r) { K.keep(r.me); window.App.refresh(); done('บันทึกแล้ว'); });
      root.querySelector('[data-mail]').addEventListener('click', mailDialog);
      root.querySelector('[data-gone]').addEventListener('click', function () { U.confirm({ title: 'ลบบัญชีนี้', text: 'ชื่อ เบอร์โทร และที่อยู่ในบัญชีจะถูกลบและกู้คืนไม่ได้ คำสั่งซื้อที่ส่งให้ร้านแล้วยังอยู่กับร้าน', yes: 'ลบบัญชี', danger: true }).then(function (y) { if (y) K.ask({ op: 'remove' }).then(function () { K.forget(); done('ลบบัญชีแล้ว'); window.App.go('home'); }, fail); }); });
    });
  }
  // เปลี่ยนอีเมล: ต้องเป็นอีเมลจริง เลือกบัญชีใหม่ผ่าน Google หรือกดลิงก์ที่ส่งไปอีเมลใหม่ ระหว่างนั้นอีเมลเดิมยังใช้อยู่
  function mailDialog() {
    var m = M.me(), g = K.googleBox();
    U.dialog({ key: 'mail', title: m.email ? 'เปลี่ยนอีเมล' : 'เพิ่มอีเมล', cls: 'small', body: '<div class="stack mlx">' + (m.email ? '<p>อีเมลเดิมยังใช้อยู่จนกว่าจะยืนยันอีเมลใหม่เสร็จ</p>' : '') + (g ? '<section class="solo"><h3>เชื่อมต่อ Gmail ใหม่</h3><p class="small">เลือกบัญชี Gmail ที่ต้องการใช้ ต่อไปปุ่ม Google จะเข้าด้วยบัญชีนี้</p>' + g + '</section>' : '') + '<div id="ml-box"></div><p class="err" id="ml-err" role="alert"></p></div>',
      init: function (d, close) {
        d.addEventListener('click', function (e) { if (e.target.closest('[data-chat]')) close(); });
        var err = d.querySelector('#ml-err'), box = d.querySelector('#ml-box');
        if (g) K.wireGoogle(d, function (c) { err.textContent = ''; K.ask(K.live ? { op: 'mail-google', credential: c } : { op: 'google', phone: m.phone, first: m.first, last: m.last }).then(function (r) { close(); saved(r, 'เปลี่ยนเป็น ' + esc(r.me.email) + ' แล้ว'); }, function (e) { err.textContent = K.why(e); }); });
        (K.live ? K.ask({ op: 'canmail' }) : Promise.resolve({ on: false })).then(function (r) {
          if (!r.on) { if (!g) box.innerHTML = '<p>ตอนนี้เปลี่ยนอีเมลเองยังไม่ได้ กรุณาแจ้งร้านทางแชท</p><button type="button" class="btn" data-chat="ขอเปลี่ยนอีเมลของบัญชี ">แชทกับร้าน</button>'; return; }
          box.innerHTML = '<form novalidate><h3>' + (g ? 'หรือส่งลิงก์ไปที่อีเมลใหม่' : 'ส่งลิงก์ไปที่อีเมลใหม่') + '</h3>' + K.f('ml-to', 'อีเมลใหม่', 'email', '', 'autocomplete="email" maxlength="120"') + '<p class="err" role="alert"></p><button class="btn wide">ส่งลิงก์ยืนยัน</button></form>'; var to = '';
          K.wire(box.querySelector('form'), function (v) { to = v('ml-to'); return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(to) ? { op: 'mail-send', email: to } : K.WHY.email; }, function () { d.querySelector('.mlx').innerHTML = '<p role="status"><b>ส่งลิงก์ไปที่ ' + esc(to) + ' แล้ว</b></p><p>เปิดอีเมลแล้วกดลิงก์ภายใน 30 นาที ถ้าไม่เจอให้ดูในโฟลเดอร์สแปม</p>' + (m.email ? '<p>ระหว่างนี้อีเมลเดิมยังใช้ได้</p>' : ''); });
        }, function (e) { if (!g) err.textContent = K.why(e); });
      } });
  }
  function fail(e) { U.toast('<span>' + K.why(e) + '</span>'); }

  // ---------- ที่อยู่ ----------
  function addresses() {
    var l = M.me().addrs || [];
    return frame('address', 'ที่อยู่ของฉัน', '<div class="acp">' + head('ที่อยู่ของฉัน', '', '<button type="button" class="btn" data-new>' + icon('plus', 20) + 'เพิ่มที่อยู่ใหม่</button>') + (l.length ? '<ul class="adl">' + l.map(function (a, i) {
      return '<li><div><p class="adn"><b>' + esc(a.name) + '</b><span>' + esc(K.phone(a.phone)) + '</span></p><p>' + esc(a.detail) + '</p><p>' + esc([a.subdistrict, a.district, a.province, a.zip].filter(Boolean).join(', ')) + '</p>' + (i ? '' : '<span class="def">ค่าเริ่มต้น</span>') + '</div><div class="adb"><p><button type="button" class="link" data-edit="' + esc(a.id) + '" aria-label="แก้ไขที่อยู่ ' + esc(a.detail) + '">แก้ไข</button><button type="button" class="link" data-del="' + esc(a.id) + '" aria-label="ลบที่อยู่ ' + esc(a.detail) + '">ลบ</button></p>' + (i ? '<button type="button" class="btn ghost sm" data-top="' + esc(a.id) + '">ตั้งเป็นค่าเริ่มต้น</button>' : '') + '</div></li>';
    }).join('') + '</ul>' : '<div class="empty">' + icon('pin', 54) + '<h2>ยังไม่มีที่อยู่</h2><p>เพิ่มไว้แล้วเลือกใช้ตอนสั่งซื้อได้เลย</p></div>') + '</div>', function (root) {
      function get(id) { return (M.me().addrs || []).find(function (a) { return a.id === id; }); }
      root.addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b) return; var d = b.dataset;
        if ('new' in d) addressDialog(null); else if (d.edit) addressDialog(get(d.edit));
        else if (d.top) { b.disabled = true; K.ask({ op: 'addr-top', id: d.top }).then(function (r) { saved(r, 'ตั้งเป็นค่าเริ่มต้นแล้ว'); }, function (x) { b.disabled = false; fail(x); }); }
        else if (d.del) U.confirm({ title: 'ลบที่อยู่นี้', text: S.addressText(get(d.del)), yes: 'ลบที่อยู่', danger: true }).then(function (y) { if (y) K.ask({ op: 'addr-drop', id: d.del }).then(function (r) { saved(r, 'ลบที่อยู่แล้ว'); }, fail); });
      });
    });
  }
  function saved(r, t) { K.keep(r.me); window.App.refresh(); done(t); }
  function addressDialog(a) {
    var m = M.me(), n = (m.addrs || []).length, first = a ? m.addrs[0].id === a.id : !n, v = a || { name: n ? '' : M.full(m), phone: n ? '' : m.phone };
    U.dialog({ key: 'addr', title: a ? 'แก้ไขที่อยู่' : 'เพิ่มที่อยู่ใหม่', body: '<form id="adf" class="stack" novalidate><div class="grid2">' + Shop.field('ad-name', 'ชื่อ-นามสกุลผู้รับ', '<input type="text" id="ad-name" name="name" autocomplete="name" maxlength="80" value="' + esc(v.name) + '">') + Shop.field('ad-phone', 'เบอร์โทรศัพท์', '<input type="tel" id="ad-phone" name="phone" autocomplete="tel" inputmode="tel" maxlength="16" value="' + esc(v.phone) + '">') + '</div>' + Shop.addressFields('ad-', v) +
      (first ? '' : '<label class="ck"><input type="checkbox" name="top"><span>ตั้งเป็นที่อยู่เริ่มต้น</span></label>') + '<p class="err" id="ad-err" role="alert"></p></form>', foot: '<button type="button" class="btn ghost" data-x>ยกเลิก</button><button class="btn" form="adf">บันทึก</button>',
      init: function (d, close) {
        var f = d.querySelector('#adf'), el = f.elements, go = d.querySelector('[form=adf]'), place = Shop.placePicker(f, v);
        function val(k) { return (el[k].value || '').trim(); }
        function bad(k, msg) { var i = el[k], e = d.querySelector('#e-ad-' + k); e.textContent = msg || ''; if (msg) { i.setAttribute('aria-invalid', 'true'); i.setAttribute('aria-describedby', e.id); } else { i.removeAttribute('aria-invalid'); i.removeAttribute('aria-describedby'); } return msg ? i : null; }
        f.addEventListener('change', function (e) { var k = e.target.name; if (place.change(k)) bad('zip'); if (k !== 'top' && val(k)) bad(k); });
        f.addEventListener('submit', function (e) {
          e.preventDefault(); if (go.disabled) return; var ph = K.digits(val('phone')), errs = [bad('name', val('name').length < 2 ? 'กรุณากรอกชื่อผู้รับ' : ''), bad('phone', /^0\d{8,9}$/.test(ph) ? '' : 'กรุณากรอกเบอร์โทรศัพท์ 9–10 หลัก ขึ้นต้นด้วย 0')].concat(Shop.addressErrors(val, bad)).filter(Boolean);
          if (errs.length) { errs[0].focus(); return; } go.disabled = true;
          K.ask({ op: 'addr-put', id: a ? a.id : '', top: !!(el.top && el.top.checked), address: { name: val('name'), phone: ph, detail: val('detail'), subdistrict: val('subdistrict'), district: val('district'), province: val('province'), zip: val('zip') } }).then(function (r) { close(); saved(r, 'บันทึกที่อยู่แล้ว'); }, function (x) { go.disabled = false; d.querySelector('#ad-err').textContent = K.why(x); });
        });
      } });
  }

  // ---------- รหัสผ่าน ----------
  function password() {
    var m = M.me(), g = m.google ? '' : K.googleBox(), name = m.pass ? 'เปลี่ยนรหัสผ่าน' : 'ตั้งรหัสผ่าน';
    return frame('password', name, '<div class="acp">' + head(name, 'เปลี่ยนแล้วเครื่องอื่นที่เข้าค้างไว้จะออกจากระบบ') + '<div class="acq">' + K.form((m.pass ? K.pass('pw-old', 'รหัสผ่านเดิม', 'current-password') : '') + K.pass('pw-new', 'รหัสผ่านใหม่', 'new-password', 'อย่างน้อย 8 ตัว') + K.pass('pw-two', 'รหัสผ่านใหม่อีกครั้ง', 'new-password'), 'บันทึกรหัสผ่าน', 'pw') +
      (m.google ? '<h2>บัญชี Google</h2><p>เชื่อมแล้ว' + (m.google === true ? '' : ' ' + esc(m.google)) + '</p>' : g ? '<h2>เชื่อมกับ Google</h2><div class="solo">' + g + '</div><p class="err" id="g-err2" role="alert"></p>' : '') + '</div></div>', function (root) {
      K.wire(root.querySelector('#pw'), function () { var x = function (i) { var e = root.querySelector(i); return e ? e.value : ''; }, n = x('#pw-new'); return K.live && m.pass && !x('#pw-old') ? 'กรุณากรอกรหัสผ่านเดิม' : K.live && n.length < 8 ? K.WHY.weak : n !== x('#pw-two') ? 'รหัสผ่านใหม่ทั้งสองช่องไม่ตรงกัน' : { op: 'password', old: x('#pw-old'), password: n, keep: !S.get('once', false) }; }, function (r) { K.keep(r.me); window.App.refresh(); done('เปลี่ยนรหัสผ่านแล้ว'); });
      if (g) K.wireGoogle(root, function (c) { K.ask(K.live ? { op: 'link', credential: c } : { op: 'google', phone: m.phone, first: m.first, last: m.last }).then(function (r) { K.keep(r.me); window.App.refresh(); done('เชื่อมกับ Google แล้ว'); }, function (e) { root.querySelector('#g-err2').textContent = K.why(e); }); });
    });
  }

  // ---------- การซื้อของฉัน ----------
  var TABS = [['all', 'ทั้งหมด'], ['pay', 'ที่ต้องชำระ'], ['send', 'ที่ต้องจัดส่ง'], ['get', 'ที่ต้องได้รับ'], ['done', 'สำเร็จแล้ว'], ['cancel', 'ยกเลิก']], tab = 'all', q = '';
  function group(o) { return o.status === 'new' ? (o.pay === 'cod' || o.slip ? 'send' : 'pay') : { paid: 'send', packing: 'send', shipped: 'get', done: 'done', cancel: 'cancel' }[o.status]; }
  function flat(s) { return String(s).toLowerCase().replace(/\s+/g, ''); }
  function card(o) {
    var b = S.brand(), end = /^(done|cancel)$/.test(o.status), id = esc(o.id);
    return '<article class="acp po"><header><b>' + esc(b.name) + '</b><button type="button" class="btn sm" data-chat="สอบถามคำสั่งซื้อ ' + id + ' ">' + icon('chat', 19) + 'พูดคุย</button><span class="st ' + esc(o.status) + '">' + S.orderLabel(o) + '</span></header><p class="pid">คำสั่งซื้อ ' + id + ' · ' + U.dateTime(o.at) + (o.track ? '<br>เลขพัสดุ <b>' + esc(o.track) + '</b> <button type="button" class="link" data-copy="' + esc(o.track) + '">คัดลอก</button>' : '') + '</p><ul>' + o.items.map(function (i) {
      var p = S.product(i.pid), open = p && !p.hidden; return '<li>' + (p ? Shop.thumb(p) : '<div class="th">' + icon('box', 34) + '</div>') + '<div><h2>' + (open ? '<a href="#p-' + esc(i.pid) + '">' + esc(i.name) + '</a>' : esc(i.name)) + '</h2>' + (i.label ? '<p class="muted">ตัวเลือกสินค้า: ' + esc(i.label) + '</p>' : '') + '<p>x' + i.qty + '</p></div><span class="nb">' + money(i.price) + '</span></li>';
    }).join('') + '</ul><footer><p>รวมการสั่งซื้อ: <b>' + money(o.total) + '</b>' + (o.ship == null ? '<small>ยังไม่รวมค่าจัดส่ง</small>' : '') + '</p><div class="btns"><button type="button" class="btn' + (end ? '' : ' ghost') + '" data-again="' + id + '">ซื้ออีกครั้ง</button>' + (Shop.canPay(o) ? '<a class="btn ghost" href="#order-' + id + '">ดูรายละเอียด</a><a class="btn" href="#pay-' + id + '">ชำระเงิน</a>' : '<a class="btn' + (end ? ' ghost' : '') + '" href="#order-' + id + '">ดูรายละเอียด</a>') + '</div></footer></article>';
  }
  function purchases() {
    return frame('orders', 'การซื้อของฉัน', '<h1 class="vh" tabindex="-1">การซื้อของฉัน</h1><div class="acp pot" role="group" aria-label="สถานะคำสั่งซื้อ">' + TABS.map(function (t) { return '<button type="button" id="pt-' + t[0] + '" data-tab="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div><div class="poq">' + icon('search', 24) + '<input type="search" id="po-q" aria-label="ค้นหาคำสั่งซื้อ" placeholder="ค้นหาด้วยเลขคำสั่งซื้อ หรือชื่อสินค้า" maxlength="60" value="' + esc(q) + '"></div><div id="pol" aria-live="polite"></div>', function (root) {
      function draw() {
        var k = flat(q), l = S.bought().filter(function (o) { return (tab === 'all' || group(o) === tab) && (!k || flat(o.id + o.items.map(function (i) { return i.name + i.label; }).join(' ')).indexOf(k) > -1); });
        root.querySelectorAll('[data-tab]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.tab === tab); });
        root.querySelector('#pol').innerHTML = l.length ? l.map(card).join('') : '<div class="acp"><div class="empty">' + icon('bill', 54) + '<h2>' + (k ? 'ไม่พบคำสั่งซื้อที่ค้นหา' : tab === 'all' ? 'ยังไม่มีคำสั่งซื้อ' : 'ไม่มีคำสั่งซื้อในสถานะนี้') + '</h2>' + (k || tab !== 'all' ? '' : '<a class="btn" href="#shop">เลือกดูสินค้า</a>') + '</div></div>';
        U.hold(root.querySelector('#pol'));
      }
      root.querySelector('#po-q').addEventListener('input', function (e) { q = e.target.value; draw(); });
      root.addEventListener('click', function (e) { var b = e.target.closest('[data-tab], [data-again]'); if (!b) return; if (b.dataset.tab) { tab = b.dataset.tab; draw(); } else again(b.dataset.again); });
      draw(); if (Net.on) Net.follow(S.bought().filter(function (o) { return !o.byHand && !/^(done|cancel)$/.test(o.status); }), window.App.refresh);
      M.orders(window.App.refresh);
    });
  }
  // ใส่ของชุดเดิมลงตะกร้าตามราคาวันนี้ ของที่เลิกขายหรือซ่อนอยู่ข้ามและบอกชื่อ
  function again(id) {
    var o = S.seen(id), miss = [], n = 0; if (!o) return;
    o.items.forEach(function (i) { var p = S.product(i.pid), v = p && p.variants.find(function (x) { return x.id === i.vid; }); if (p && !p.hidden && S.canBuy(p, v) && S.addToCart(i.pid, i.vid, i.qty)) n++; else miss.push(i.name); });
    if (n) window.App.go('cart'); U.toast((n ? icon('check') : '') + '<span>' + (n ? 'เพิ่มลงตะกร้าแล้ว' : '') + (miss.length ? (n ? ' ยกเว้น ' : '') + esc(miss.join(', ')) + ' ไม่พร้อมจำหน่าย' : '') + '</span>');
  }

  var PAGES = { '': profile, address: addresses, password: password, orders: purchases };
  function page(h) { return M.me() ? (Object.prototype.hasOwnProperty.call(PAGES, h) ? PAGES[h] : profile)() : M.login(); }
  return { page: page };
})();
