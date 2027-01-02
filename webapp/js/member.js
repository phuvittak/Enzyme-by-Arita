/* ลงชื่อเข้าใช้ของลูกค้า: ปุ่มบนหัวเว็บ หน้าเข้าสู่ระบบ สมัครสมาชิก และบัญชีของฉัน
   เว็บจริงคุยกับ api/member.js ส่วนหน้าตัวอย่าง (ไม่มีเซิร์ฟเวอร์) ใช้ข้อมูลสมมติและไม่รับรหัสผ่าน */
window.Member = (function () {
  'use strict';
  var S = window.Store, U = window.UI, Net = window.Net, esc = U.esc, icon = U.icon, live = Net.on;
  var ticket = null; // ใบยืนยันจาก Google ระหว่างรอกรอกเบอร์โทร อยู่ในหน่วยความจำเท่านั้น
  function me() { return S.get('member', null); }
  function full(m) { return ((m.title || '') + m.first + ' ' + m.last).trim(); }
  function face(m) { return m.photo ? '<img src="' + esc(m.photo) + '" alt="">' : esc((/[A-Za-z0-9\u0E01-\u0E2E]/.exec(m.first) || ['ส'])[0].toUpperCase()); }
  function phone(p) { return p.length === 10 ? p.slice(0, 3) + '-' + p.slice(3, 6) + '-' + p.slice(6) : p; }
  var PARTS = ['name', 'phone', 'detail', 'subdistrict', 'district', 'province', 'zip'];
  function digits(p) { return String(p || '').replace(/\D/g, '').replace(/^66(?=\d{8,9}$)/, '0'); }
  function same(a, d) { return PARTS.every(function (k) { return k === 'phone' ? digits(a.phone) === digits(d.phone) : (a[k] || '') === (d[k] || ''); }); }
  function pick(d, a) { PARTS.forEach(function (k) { d[k] = a[k] || ''; }); return d; }
  function keep(m) {
    var was = me(); S.set('member', m);
    if (m) {
      // เติมฟอร์มสั่งซื้อให้ แต่ไม่ทับชื่อและที่อยู่ที่ลูกค้าพิมพ์เอง ที่อยู่ที่เพิ่งลบหรือแก้ในสมุดให้เริ่มจากค่าเริ่มต้นใหม่
      var d = S.get('draftOrder', {}), has = function (x) { return x && (x.addrs || []).some(function (a) { return same(a, d); }); };
      if (d.detail && has(was) && !has(m)) PARTS.forEach(function (k) { delete d[k]; });
      if (!d.detail && m.addrs && m.addrs[0]) pick(d, m.addrs[0]);
      if (!d.name || (was && d.name === full(was))) d.name = full(m); if (!d.phone || (was && d.phone === was.phone)) d.phone = m.phone; S.set('draftOrder', d);
    }
    if (m && !(was && was.phone === m.phone)) { S.drop('hereAt'); setTimeout(here, 300); } if (JSON.stringify(was) !== JSON.stringify(m)) window.App.brandChanged(); return m;
  }
  // ออกจากระบบ: เครื่องที่ใช้ร่วมกันต้องไม่เหลือชื่อ ที่อยู่ และคำสั่งซื้อของสมาชิก
  function forget() { S.set('bought', S.get('bought', []).filter(function (o) { return !o.mb; })); ['draftOrder', 'chatKey', 'chatLog', 'chatSeen', 'chatAuto'].forEach(S.drop); window.ChatBox.reset(); keep(null); }

  // ---------- คุยกับเซิร์ฟเวอร์ ----------
  var WHY = { pass: 'ชื่อหรือรหัสผ่านไม่ถูกต้อง', slow: 'ลองหลายครั้งเกินไป กรุณารอ 15 นาทีแล้วลองใหม่', weak: 'รหัสผ่านต้องมีอย่างน้อย 8 ตัว', name: 'กรุณากรอกชื่อและนามสกุล', phone: 'กรุณากรอกเบอร์โทรศัพท์ 9–10 หลัก ขึ้นต้นด้วย 0',
    user: 'ชื่อผู้ใช้ต้องมี 3–30 ตัว เว้นวรรคไม่ได้ และต้องมีตัวอักษรอย่างน้อยหนึ่งตัว', email: 'อีเมลไม่ถูกต้อง', 'phone-used': 'เบอร์นี้สมัครไว้แล้ว เข้าสู่ระบบได้เลย', 'user-used': 'ชื่อผู้ใช้นี้มีคนใช้แล้ว', 'email-used': 'อีเมลนี้มีบัญชีอยู่แล้ว กรุณาเข้าสู่ระบบด้วยรหัสผ่าน แล้วเชื่อม Google ในหน้าเปลี่ยนรหัสผ่าน',
    'google-used': 'บัญชี Google นี้ผูกกับสมาชิกคนอื่นแล้ว', google: 'Google ยืนยันตัวไม่สำเร็จ กรุณาลองอีกครั้ง',
    'email-same': 'เป็นอีเมลเดียวกับที่ใช้อยู่แล้ว', 'mail-old': 'ลิงก์นี้หมดอายุหรือใช้ไปแล้ว กรุณาขอเปลี่ยนอีเมลใหม่อีกครั้ง',
    'reset-old': 'ลิงก์นี้หมดอายุหรือใช้ไปแล้ว กรุณาขอลิงก์ใหม่', 'mail-fail': 'ส่งอีเมลไม่สำเร็จ กรุณาลองอีกครั้ง หรือแจ้งร้านทางแชท', 'mail-off': 'ร้านยังไม่ได้เปิดส่งอีเมล กรุณาแจ้งร้านทางแชท',
    address: 'กรุณากรอกที่อยู่ให้ครบ', 'address-full': 'เก็บที่อยู่ได้สูงสุด 10 ที่ กรุณาลบที่ไม่ใช้ก่อน', 'address-gone': 'ที่อยู่นี้ถูกลบไปแล้ว กรุณาโหลดหน้าใหม่' };
  function why(e) { return WHY[e.message] || 'ติดต่อร้านผ่านเว็บไม่ได้ กรุณาลองอีกครั้ง'; }
  function demo(b) {
    var m = me() || { first: 'สมใจ', last: 'ตัวอย่าง', phone: '0812345678', user: '', email: '', google: '', pass: true, addrs: [] };
    if (b.op === 'google') return Promise.resolve(b.phone ? { me: Object.assign(m, { first: b.first, last: b.last, phone: b.phone, email: 'somjai@example.com', google: 'somjai@example.com', pass: false }) } : { need: { first: 'สมใจ', last: 'ตัวอย่าง', email: 'somjai@example.com' } });
    if (/^addr/.test(b.op)) {
      var l = m.addrs || [], i = l.findIndex(function (x) { return x.id === b.id; }), row = b.op === 'addr-top' ? l[i] : Object.assign({}, b.address, { id: b.id || S.uid() });
      if (b.op === 'addr-drop') l = l.filter(function (x) { return x.id !== b.id; }); else if (b.op === 'addr-top' || b.top) l = [row].concat(l.filter(function (x) { return x.id !== b.id; })); else if (i > -1) l[i] = row; else if (!l.some(function (x) { return same(x, row); })) l.push(row);
      m.addrs = l; return Promise.resolve({ me: m });
    }
    if (b.op === 'photo') { m.photo = b.img; return Promise.resolve({ me: m }); }
    ['title', 'first', 'last', 'phone', 'user', 'email'].forEach(function (k) { if (b[k] != null) m[k] = k === 'phone' ? b[k].replace(/\D/g, '') : b[k]; }); return Promise.resolve({ me: m, orders: [] });
  }
  function ask(b) { return (live ? Net.member(b) : demo(b)).catch(function (e) { if (e.status === 401 && me()) { forget(); U.toast('<span>กรุณาเข้าสู่ระบบอีกครั้ง</span>'); window.App.go('login'); } throw e; }); }
  function welcome(r, text, once) { ticket = null; S.set('once', !!once); keep(r.me); U.toast(icon('check') + '<span>' + text + '</span>'); window.App.go(S.cart().length ? 'cart' : 'home'); }
  // คำสั่งซื้อที่ทำตอนลงชื่อเข้าใช้ ดึงมาให้ดูได้จากทุกเครื่อง
  var pulled = 0;
  function orders(done) { if (!live || !me() || pulled > Date.now() - 20000) return; pulled = Date.now(); ask({ op: 'orders' }).then(function (r) { var n = JSON.stringify(S.bought()); r.orders.slice().reverse().forEach(function (o) { S.keepBought(o, true); }); if (JSON.stringify(S.bought()) !== n) done(); }, function () {}); }
  function placed(o) { var m = me(); if (!m || !o.address) return; var a = Object.assign({ name: o.customer.name, phone: o.customer.phone }, o.address); if ((m.addrs || []).some(function (x) { return same(x, a); })) return; ask({ op: 'address', address: a }).then(function (r) { keep(r.me); }, function () {}); }

  // ---------- ปุ่มบนหัวเว็บ ----------
  function button() {
    var m = me();
    if (!m) return '<div class="mb"><a class="btn ghost sm" href="#login">เข้าสู่ระบบ</a><a class="btn sm reg" href="#register">สมัครสมาชิก</a><a class="ib sign" href="#login" aria-label="เข้าสู่ระบบ">' + icon('user', 27) + '<span>เข้าสู่ระบบ</span></a></div>';
    return '<div class="mb in"><button type="button" class="av" data-me aria-expanded="false" aria-controls="me-menu" aria-label="บัญชีของ ' + esc(full(m)) + '">' + face(m) + '</button><div class="mm" id="me-menu" hidden><p><b>' + esc(full(m)) + '</b><small>' + esc(phone(m.phone)) + '</small></p><a href="#account">' + icon('user', 20) + 'บัญชีของฉัน</a><a href="#account-orders">' + icon('bill', 20) + 'การซื้อของฉัน</a><button type="button" data-out>' + icon('back', 20) + 'ออกจากระบบ</button></div></div>';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-me]'), menu = document.getElementById('me-menu');
    if (e.target.closest('[data-out]')) { if (live) Net.member({ op: 'logout' }).catch(function () {}); forget(); U.toast(icon('check') + '<span>ออกจากระบบแล้ว</span>'); window.App.go('home'); return; }
    if (!menu) return; var open = b ? menu.hidden : false; menu.hidden = !open; document.querySelector('[data-me]').setAttribute('aria-expanded', open);
  });
  document.addEventListener('keydown', function (e) { var m = document.getElementById('me-menu'); if (e.key === 'Escape' && m && !m.hidden) { m.hidden = true; var b = document.querySelector('[data-me]'); b.setAttribute('aria-expanded', 'false'); b.focus(); } });

  // ---------- ปุ่ม Google ----------
  var G = '<svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.500c3.540 0 6.710 1.220 9.210 3.600l6.850-6.850C35.900 2.380 30.470 0 24 0 14.620 0 6.510 5.380 2.560 13.220l7.980 6.190C12.430 13.720 17.740 9.500 24 9.500z"/><path fill="#4285F4" d="M46.980 24.550c0-1.570-.15-3.090-.38-4.550H24v9.020h12.940c-.58 2.960-2.260 5.480-4.780 7.180l7.730 6c4.510-4.180 7.090-10.360 7.090-17.650z"/><path fill="#FBBC05" d="M10.530 28.590c-.48-1.450-.76-2.990-.76-4.590s.27-3.140.76-4.590l-7.980-6.190C.92 16.460 0 20.120 0 24c0 3.880.92 7.540 2.560 10.780l7.970-6.190z"/><path fill="#34A853" d="M24 48c6.480 0 11.930-2.130 15.890-5.810l-7.730-6c-2.150 1.450-4.920 2.300-8.160 2.300-6.260 0-11.570-4.220-13.470-9.910l-7.980 6.190C6.510 42.620 14.620 48 24 48z"/></svg>';
  // Google ไม่ให้ลงชื่อเข้าใช้จากเบราว์เซอร์ที่ฝังอยู่ในแอปแชท
  var inApp = /\bLine\/|FBAN|FBAV|Instagram|TikTok|musical_ly/i.test(navigator.userAgent);
  function googleBox() {
    if (live && !S.brand().google) return '';
    return '<div class="gg"><p class="or2"><span>หรือ</span></p>' + (live && inApp ? '<p class="small">ต้องการใช้ Google ให้เปิดเว็บนี้ใน Chrome หรือ Safari</p>' : '<div id="gg">' + (live ? '' : '<button type="button" class="gb">' + G + 'ดำเนินการต่อด้วย Google</button>') + '</div>') + '</div>';
  }
  var loading;
  function script() { return (loading = loading || new Promise(function (ok, no) { var s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = ok; s.onerror = function () { loading = null; no(); }; document.head.appendChild(s); })); }
  function wireGoogle(root, got) {
    var box = root.querySelector('#gg'); if (!box) return;
    if (!live) { box.querySelector('button').addEventListener('click', function () { got('demo'); }); return; }
    script().then(function () {
      if (!box.isConnected) return; window.google.accounts.id.initialize({ client_id: S.brand().google, callback: function (r) { got(r.credential); }, ux_mode: 'popup' });
      window.google.accounts.id.renderButton(box, { type: 'standard', theme: 'outline', size: 'large', text: 'continue_with', shape: 'rectangular', locale: 'th', width: Math.min(400, Math.round(box.clientWidth)) });
    }, function () { box.parentNode.hidden = true; });
  }
  function withGoogle(root) {
    var err = root.querySelector('#m-err');
    wireGoogle(root, function (c) { err.textContent = ''; ask({ op: 'google', credential: c }).then(function (r) { if (r.office) { if (r.me) keep(r.me); S.set('owner', true); location.hash = '#admin'; return; } if (r.need) { ticket = { c: c, need: r.need }; window.App.go('register'); if (location.hash === '#register') window.App.refresh(); } else welcome(r, 'เข้าสู่ระบบแล้ว'); }, function (e) { err.textContent = why(e); }); });
  }

  // ---------- ฟอร์ม ----------
  function f(id, label, type, val, more, hint) { return '<div class="f"><label for="' + id + '">' + label + '</label><input type="' + type + '" id="' + id + '" value="' + esc(val || '') + '" ' + (more || '') + '>' + (hint ? '<span class="hint">' + hint + '</span>' : '') + '</div>'; }
  function pass(id, label, kind, hint, more) { return '<div class="pwf' + (more ? ' pw2' : '') + '">' + f(id, label, 'password', '', live ? 'autocomplete="' + kind + '" maxlength="200"' : 'disabled placeholder="แบบตัวอย่าง ไม่ต้องกรอก"', hint) + '<span class="pwb">' + (live ? '<button type="button" class="ib" data-eye="' + id + '" aria-pressed="false" aria-label="แสดง' + label + '">' + icon('eye', 22) + '</button>' : '') + (more || '') + '</span></div>'; }
  document.addEventListener('click', function (e) { var b = e.target.closest('[data-eye]'), i = b && document.getElementById(b.dataset.eye); if (!i) return; var on = i.type === 'password'; i.type = on ? 'text' : 'password'; b.setAttribute('aria-pressed', on); });
  // คำนำหน้า เลือกจากรายการหรือพิมพ์เอง เช่น ดร.
  var TITLES = ['นาย', 'นาง', 'นางสาว'];
  function titles(p, m) {
    var t = m.title || '', own = t && TITLES.indexOf(t) < 0;
    return '<div class="grid2"><div class="f"><label for="' + p + 'pick">คำนำหน้า</label><select id="' + p + 'pick" data-title="' + p + 'title"><option value="">เลือกคำนำหน้า</option>' + TITLES.map(function (x) { return '<option' + (x === t ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '<option value="+"' + (own ? ' selected' : '') + '>อื่น ๆ</option></select></div><div class="f"' + (own ? '' : ' hidden') + '><label for="' + p + 'title">พิมพ์คำนำหน้า</label><input type="text" id="' + p + 'title" value="' + esc(t) + '" maxlength="20" autocomplete="honorific-prefix"></div></div>';
  }
  document.addEventListener('change', function (e) { var k = e.target.dataset && e.target.dataset.title, i = k && document.getElementById(k); if (!i) return; var own = e.target.value === '+'; i.value = own ? '' : e.target.value; i.parentNode.hidden = !own; if (own) i.focus(); });

  // ---------- รูปโปรไฟล์ ----------
  // ตัดเป็นสี่เหลี่ยมจัตุรัสกลางภาพและย่อก่อนส่ง ไฟล์จึงเล็กและไม่มีข้อมูลตำแหน่งที่ถ่ายติดไป
  function square(im) {
    var n = Math.min(im.width, im.height), c = document.createElement('canvas'), g; c.width = c.height = 320; g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 320, 320);
    g.drawImage(im, (im.width - n) / 2, (im.height - n) / 2, n, n, 0, 0, 320, 320); var o = c.toDataURL('image/webp', .85); return o.indexOf('data:image/webp') === 0 ? o : c.toDataURL('image/jpeg', .85);
  }
  function photoBox(m) { return '<div class="ph"><span class="av big">' + (m.first || m.photo ? face(m) : icon('user', 40)) + '</span><div><label class="btn ghost sm up">' + icon('camera', 20) + (m.photo ? 'เปลี่ยนรูป' : 'ใส่รูปโปรไฟล์') + '<input type="file" class="vh" data-photo accept="image/png,image/jpeg,image/webp"></label><button type="button" class="link" data-nophoto' + (m.photo ? '' : ' hidden') + '>ลบรูป</button><span class="hint">ไม่บังคับ ร้านเห็นรูปนี้ด้วย</span><p class="err pherr" role="alert"></p></div></div>'; }
  function wirePhoto(root, set) {
    var box = root.querySelector('.ph'), err = box.querySelector('.err'), rm = box.querySelector('[data-nophoto]'), img = box.querySelector('.av');
    function show(src) { img.innerHTML = src ? '<img src="' + esc(src) + '" alt="">' : icon('user', 40); rm.hidden = !src; }
    box.querySelector('[data-photo]').addEventListener('change', function (e) { var fl = e.target.files[0]; e.target.value = ''; if (!fl) return; err.textContent = ''; U.openImage(fl, function (im, bad) { if (im) set(square(im), show, err); else err.textContent = bad; }); });
    rm.addEventListener('click', function () { U.sure('ลบรูปโปรไฟล์', 'รูปนี้จะถูกลบจากบัญชีของคุณ ใส่รูปใหม่ได้ภายหลัง', 'ลบรูป', function () { err.textContent = ''; set('', show, err); }); });
  }
  // สมัครเสร็จแล้วชวนใส่รูป ข้ามได้และใส่ทีหลังได้ที่บัญชีของฉัน
  function joined(r) {
    var was = location.hash; welcome(r, 'สมัครสมาชิกแล้ว');
    // เปลี่ยนหน้าแล้วกล่องทุกอันถูกปิด จึงเปิดหลังหน้าใหม่ขึ้นก่อน
    if (location.hash === was) askPhoto(r); else window.addEventListener('hashchange', function () { setTimeout(askPhoto, 0, r); }, { once: true });
  }
  function askPhoto(r) {
    U.dialog({ key: 'photo', title: 'สมัครสมาชิกแล้ว', cls: 'small', body: '<p style="margin-bottom:16px">ใส่รูปโปรไฟล์ได้เลย หรือไว้ใส่ทีหลังที่หน้าบัญชีของฉัน</p>' + photoBox(r.me), foot: '<button type="button" class="btn" data-x>เสร็จแล้ว</button>', init: function (d) { wirePhoto(d, savePhoto); } });
  }
  function savePhoto(p, show, err) { ask({ op: 'photo', img: p }).then(function (r) { keep(r.me); show(r.me.photo); var a = document.querySelector('.acw .av'); if (a) a.innerHTML = face(r.me); U.toast(icon('check') + '<span>' + (p ? 'บันทึกรูปแล้ว' : 'ลบรูปแล้ว') + '</span>'); }, function (e) { err.textContent = e.message === 'photo-slow' ? 'วันนี้เปลี่ยนรูปครบ 5 ครั้งแล้ว กรุณาลองใหม่พรุ่งนี้' : why(e); }); }
  function names(p, m) { return titles(p, m) + '<div class="grid2">' + f(p + 'first', 'ชื่อ', 'text', m.first, 'autocomplete="given-name" maxlength="60"') + f(p + 'last', 'นามสกุล', 'text', m.last, 'autocomplete="family-name" maxlength="60"') + '</div>' + f(p + 'phone', 'เบอร์โทรศัพท์', 'tel', m.phone, 'autocomplete="tel" inputmode="tel" maxlength="16"'); }
  function extra(p, m) { return f(p + 'email', 'อีเมล', 'email', m.email, 'autocomplete="email" maxlength="120"') + f(p + 'user', 'ชื่อผู้ใช้', 'text', m.user, 'autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="30"', 'ตั้งเอง ใช้เข้าสู่ระบบแทนเบอร์โทรได้'); }
  function page(title, lead, body) { return '<section class="wrap band sg"><div class="sgc"><h1 tabindex="-1">' + title + '</h1><p>' + lead + '</p>' + body + '</div></section>'; }
  function form(inner, go, id, tail) { return '<form' + (id ? ' id="' + id + '"' : '') + ' novalidate>' + inner + '<p class="err" role="alert"' + (id ? '' : ' id="m-err"') + '></p><button class="btn wide">' + go + '</button>' + (tail || '') + '</form>'; }
  function wire(fm, make, done) {
    var b = fm.querySelector('button.btn'), err = fm.querySelector('.err:not(.pherr)');
    fm.addEventListener('submit', function (e) {
      e.preventDefault(); if (b.disabled) return; var o = make(function (id) { var x = fm.querySelector('#' + id); return x ? x.value.trim() : ''; }); err.textContent = typeof o === 'string' ? o : ''; if (typeof o === 'string') return;
      b.disabled = true; ask(o).then(function (r) { b.disabled = false; done(r); }, function (x) { b.disabled = false; err.textContent = why(x); });
    });
  }
  function check(v, p) { return !v(p + 'title') ? 'กรุณาเลือกคำนำหน้า' : !v(p + 'first') || !v(p + 'last') ? WHY.name : !/^(0|66)\d{8,9}$/.test(v(p + 'phone').replace(/\D/g, '')) ? WHY.phone : ''; }

  function login() {
    if (me()) return window.Account.page('');
    return { title: 'เข้าสู่ระบบ', html: page('เข้าสู่ระบบ', 'ดูคำสั่งซื้อได้จากทุกเครื่อง และไม่ต้องกรอกที่อยู่ซ้ำ', form(f('lg-name', 'เบอร์โทรศัพท์ อีเมล หรือชื่อผู้ใช้', 'text', live ? '' : '081-234-5678', 'autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="120"') + pass('lg-pass', 'รหัสผ่าน', 'current-password', '', '<a class="link" href="#forgot">ลืมรหัสผ่าน?</a>'), 'เข้าสู่ระบบ', '', live ? '<label class="ck"><input type="checkbox" id="lg-keep" checked><span>จดจำการเข้าสู่ระบบ</span></label>' : '') + googleBox() + '<p class="alt newm">ยังไม่มีบัญชี <a class="link" href="#register">สมัครสมาชิก</a></p>' + (live ? '<p class="alt">เจ้าของร้านและพนักงาน <a class="link" href="#admin">เข้าระบบหลังร้าน</a></p>' : '')),
      after: function (root) { withGoogle(root); wire(root.querySelector('form'), function (v) { return live && (!v('lg-name') || !v('lg-pass')) ? 'กรุณากรอกให้ครบทั้งสองช่อง' : { op: 'login', name: v('lg-name'), password: root.querySelector('#lg-pass').value, keep: !live || root.querySelector('#lg-keep').checked }; }, function (r) { if (r.office) { S.set('owner', true); location.hash = '#admin'; return; } welcome(r, 'เข้าสู่ระบบแล้ว', live && !root.querySelector('#lg-keep').checked); }); } };
  }
  function register() {
    if (me()) return window.Account.page(''); var t = ticket, m = t ? t.need : live ? {} : { first: 'สมใจ', last: 'ตัวอย่าง', phone: '081-234-5678' };
    if (t) return { title: 'สมัครสมาชิก', html: page('อีกขั้นเดียว', 'เชื่อมกับ Google แล้ว' + (m.email ? ' (' + esc(m.email) + ')' : '') + ' กรอกเบอร์โทรศัพท์เพื่อให้ร้านติดต่อเรื่องจัดส่ง', form(names('rg-', m), 'สมัครสมาชิก') + '<p class="alt"><button type="button" class="link" data-nog>ใช้วิธีอื่น</button></p>' + NOTE),
      after: function (root) { root.querySelector('#rg-pick').focus(); root.querySelector('[data-nog]').addEventListener('click', function () { ticket = null; window.App.refresh(); }); wire(root.querySelector('form'), function (v) { return check(v, 'rg-') || { op: 'google', credential: t.c, title: v('rg-title'), first: v('rg-first'), last: v('rg-last'), phone: v('rg-phone') }; }, joined); } };
    return { title: 'สมัครสมาชิก', html: page('สมัครสมาชิก', 'กรอกข้อมูล แล้วตั้งชื่อผู้ใช้และรหัสผ่านเอง', form(names('rg-', m) + extra('rg-', m) + pass('rg-pass', 'ตั้งรหัสผ่าน', 'new-password', 'อย่างน้อย 8 ตัว'), 'สมัครสมาชิก') + googleBox() + '<p class="alt">มีบัญชีแล้ว <a class="link" href="#login">เข้าสู่ระบบ</a></p>' + NOTE),
      after: function (root) { withGoogle(root); wire(root.querySelector('form'), function (v) { var p = root.querySelector('#rg-pass').value; return check(v, 'rg-') || (live && !v('rg-email') ? 'กรุณากรอกอีเมล' : live && !v('rg-user') ? 'กรุณาตั้งชื่อผู้ใช้' : live && p.length < 8 ? WHY.weak : { op: 'register', title: v('rg-title'), first: v('rg-first'), last: v('rg-last'), phone: v('rg-phone'), user: v('rg-user'), email: v('rg-email'), password: p }); }, joined); } };
  }
  // ลืมรหัสผ่าน: เว็บส่งลิงก์ไปที่อีเมลของบัญชี ถ้าร้านยังไม่ตั้งอีเมลให้แจ้งทางแชทแทน
  var CHAT = '<button type="button" class="link" data-chat="ลืมรหัสผ่าน ขอตั้งรหัสใหม่">แจ้งร้านทางแชท</button>', code = '';
  function forgot() {
    return { title: 'ลืมรหัสผ่าน', html: page('ลืมรหัสผ่าน', 'เว็บจะส่งลิงก์ตั้งรหัสใหม่ไปที่อีเมลที่ใช้สมัคร', '<div id="fg">' + form(f('fg-name', 'เบอร์โทรศัพท์ อีเมล หรือชื่อผู้ใช้', 'text', '', 'autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="120"'), 'ส่งลิงก์ทางอีเมล') + '<p class="alt">เข้าอีเมลนั้นไม่ได้ ' + CHAT + '</p></div><p class="alt" style="text-align:center"><a class="link" href="#login">กลับไปเข้าสู่ระบบ</a></p>'),
      after: function (root) {
        var box = root.querySelector('#fg');
        function off() { box.innerHTML = '<div class="box2"><p>ตอนนี้เว็บยังส่งอีเมลเองไม่ได้ แจ้งร้านแล้วร้านจะตั้งรหัสชั่วคราวให้</p><button type="button" class="btn wide" data-chat="ลืมรหัสผ่าน ขอตั้งรหัสใหม่">แจ้งร้านทางแชท</button></div>'; }
        if (live) Net.member({ op: 'canmail' }).then(function (r) { if (!r.on) off(); }, function () {});
        wire(box.querySelector('form'), function (v) { return v('fg-name') ? { op: 'forgot', name: v('fg-name') } : 'กรุณากรอกเบอร์โทรศัพท์ อีเมล หรือชื่อผู้ใช้'; }, function () { box.innerHTML = '<div class="box2" role="status"><h2>ตรวจอีเมลของคุณ</h2><p>ถ้ามีบัญชีที่ตรงกับที่กรอก ลิงก์ตั้งรหัสใหม่จะถึงภายในไม่กี่นาที ใช้ได้ 30 นาที</p><p>หาไม่เจอ ให้ดูในจดหมายขยะ หรือ ' + CHAT + '</p></div>'; });
      } };
  }
  function reset(t) {
    if (t) { code = t; history.replaceState(null, '', '#reset-'); } if (!code) return forgot();
    return { title: 'ตั้งรหัสผ่านใหม่', html: page('ตั้งรหัสผ่านใหม่', 'ตั้งแล้วเครื่องอื่นที่เข้าค้างไว้จะออกจากระบบ', form(pass('rs-new', 'รหัสผ่านใหม่', 'new-password', 'อย่างน้อย 8 ตัว') + pass('rs-two', 'รหัสผ่านใหม่อีกครั้ง', 'new-password'), 'บันทึกรหัสผ่าน') + '<p class="alt"><a class="link" href="#forgot">ขอลิงก์ใหม่</a></p>'),
      after: function (root) { wire(root.querySelector('form'), function () { var n = root.querySelector('#rs-new').value; return n.length < 8 ? WHY.weak : n !== root.querySelector('#rs-two').value ? 'รหัสผ่านทั้งสองช่องไม่ตรงกัน' : { op: 'reset', token: code, password: n }; }, function (r) { code = ''; if (me() && me().user !== r.me.user) forget(); welcome(r, 'ตั้งรหัสผ่านใหม่แล้ว'); }); } };
  }
  // เปิดจากลิงก์ในอีเมลใหม่ เปิดจากเครื่องไหนก็ได้ ไม่ต้องเข้าสู่ระบบ
  var mailCode = '';
  function newMail(t) {
    if (t) { mailCode = t; history.replaceState(null, '', '#mail-'); }
    return { title: 'ยืนยันอีเมลใหม่', html: page('ยืนยันอีเมลใหม่', mailCode ? 'กดปุ่มด้านล่างเพื่อเปลี่ยนอีเมลของบัญชีมาเป็นอีเมลนี้' : WHY['mail-old'], mailCode ? '<form novalidate style="margin-top:22px"><p class="err" role="alert"></p><button class="btn wide">ยืนยันอีเมลนี้</button></form>' : '<p class="alt"><a class="link" href="#account">บัญชีของฉัน</a></p>'), after: function (root) {
      var fm = root.querySelector('form'); if (!fm) return;
      wire(fm, function () { return { op: 'mail-use', token: mailCode }; }, function (r) {
        mailCode = ''; root.querySelector('.sgc').innerHTML = '<h1 tabindex="-1">เปลี่ยนอีเมลแล้ว</h1><p>บัญชีนี้ใช้ ' + esc(r.email) + ' แล้ว</p><p style="margin-top:22px"><a class="btn wide" href="' + (me() ? '#account">บัญชีของฉัน' : '#login">เข้าสู่ระบบ') + '</a></p>';
        if (me()) ask({ op: 'me' }).then(function (x) { keep(x.me); }, function () {});
      });
    } };
  }
  // ร้านเปิดให้เฉพาะสมาชิกสั่งซื้อ ของในตะกร้ายังอยู่ เข้าสู่ระบบแล้วกลับมาสั่งต่อได้
  function needed() { return { title: 'เข้าสู่ระบบก่อนสั่งซื้อ', html: page('เข้าสู่ระบบก่อนสั่งซื้อ', 'ร้านรับคำสั่งซื้อจากสมาชิก สินค้าในตะกร้ายังอยู่ครบ', '<div class="stack" style="margin-top:22px"><a class="btn wide" href="#login">เข้าสู่ระบบ</a><a class="btn ghost wide" href="#register">สมัครสมาชิก</a></div>') }; }
  var NOTE = '<p class="alt small muted">ร้านใช้ข้อมูลนี้เพื่อจัดส่งและติดต่อเรื่องคำสั่งซื้อ <a href="#privacy">ความเป็นส่วนตัว</a></p>';
  function privacy() {
    var b = S.brand();
    return { title: 'ความเป็นส่วนตัว', html: '<section class="wrap band"><div class="sgc" style="max-width:680px"><h1 tabindex="-1">ความเป็นส่วนตัว</h1>' + [
      ['ข้อมูลที่ร้านเก็บ', 'คำนำหน้า ชื่อ นามสกุล เบอร์โทรศัพท์ ที่อยู่จัดส่ง รายการสั่งซื้อ ข้อความหรือรูปที่ส่งในแชท และสลิปการโอนที่แนบ สมาชิกมีอีเมลและชื่อผู้ใช้ และใส่รูปโปรไฟล์ได้ รหัสผ่านเก็บแบบเข้ารหัส ร้านเปิดดูไม่ได้'],
      ['เวลาที่เข้าเว็บ', 'ร้านเห็นวันเวลาที่สมาชิกสมัคร และเห็นว่าสมาชิกกำลังเปิดเว็บอยู่หรือเพิ่งออกไปภายในหนึ่งชั่วโมง ไม่เก็บว่าดูหน้าไหน'],
      ['ใช้ทำอะไร', 'ใช้จัดส่งสินค้า ตอบคำถาม และติดต่อเรื่องคำสั่งซื้อ สลิปใช้ตรวจเงินเข้า อีเมลใช้ยืนยันตัวและส่งลิงก์ตั้งรหัสผ่านใหม่ ร้านอาจเก็บสำเนาสลิปและบัญชีการขายไว้ใน Google Drive ของร้าน ร้านไม่ขายข้อมูลให้ผู้อื่น และส่งชื่อ เบอร์ ที่อยู่ให้บริษัทขนส่งเท่าที่จำเป็น'],
      ['เข้าสู่ระบบด้วย Google', 'ร้านได้รับเฉพาะชื่อและอีเมลจาก Google ไม่เห็นรหัสผ่านและไม่เข้าถึงข้อมูลอื่นในบัญชี'],
      ['ขอดูหรือลบข้อมูล', 'ลบบัญชีได้เองที่หน้าบัญชีของฉัน ส่วนคำสั่งซื้อและแชท แจ้งร้านให้ลบได้' + (b.phone ? ' ทางแชทหรือโทร ' + b.phone : ' ทางแชท')]
    ].map(function (x) { return '<h2 style="font-size:23px;margin:26px 0 4px">' + x[0] + '</h2><p>' + U.th(x[1]) + '</p>'; }).join('') + '</div></section>' };
  }
  // เข้าแบบไม่จดจำ: คุกกี้หายเมื่อปิดเบราว์เซอร์ เปิดเว็บใหม่จึงถามเซิร์ฟเวอร์ก่อน ถ้าหมดแล้วให้ลบข้อมูลในเครื่องด้วย
  if (live && me() && S.get('once', false)) Net.member({ op: 'me' }).catch(function (e) { if (e.status === 401) { forget(); if (/^#(account|checkout|cart|track|order)/.test(location.hash)) window.App.refresh(); } });
  // บอกร้านว่ากำลังเปิดเว็บอยู่ นาทีละครั้งเฉพาะแท็บที่กำลังดู หลายแท็บนับเป็นครั้งเดียว
  function here() { if (!live || document.hidden || !me() || Math.abs(Date.now() - S.get('hereAt', 0)) < 50000) return; S.set('hereAt', Date.now()); Net.member({ op: 'here' }).catch(function () {}); }
  if (live) { setTimeout(here, 1500); setInterval(here, 60000); document.addEventListener('visibilitychange', here); }
  return { gsi: script, newMail: newMail, needed: needed, expired: function () { S.drop('member'); window.App.brandChanged(); }, me: me, full: full, button: button, login: login, register: register, forgot: forgot, reset: reset, same: same, pick: pick,
    kit: { live: live, ask: ask, why: why, keep: keep, forget: forget, face: face, phone: phone, digits: digits, photoBox: photoBox, wirePhoto: wirePhoto, savePhoto: savePhoto, TITLES: TITLES, f: f, pass: pass, form: form, wire: wire, check: check, WHY: WHY, googleBox: googleBox, wireGoogle: wireGoogle }, privacy: privacy, orders: orders, placed: placed };
})();
