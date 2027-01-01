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
  function keep(m) {
    var was = me(); S.set('member', m);
    if (m) { var d = S.get('draftOrder', {}); d.name = full(m); d.phone = m.phone; if (m.addr && !d.detail) Object.assign(d, m.addr); S.set('draftOrder', d); }
    if (JSON.stringify(was) !== JSON.stringify(m)) window.App.brandChanged(); return m;
  }
  // ออกจากระบบ: เครื่องที่ใช้ร่วมกันต้องไม่เหลือชื่อ ที่อยู่ และคำสั่งซื้อของสมาชิก
  function forget() { S.set('bought', S.get('bought', []).filter(function (o) { return !o.mb; })); ['draftOrder', 'chatKey', 'chatLog', 'chatSeen', 'chatAuto'].forEach(S.drop); window.ChatBox.reset(); keep(null); }

  // ---------- คุยกับเซิร์ฟเวอร์ ----------
  var WHY = { pass: 'ชื่อหรือรหัสผ่านไม่ถูกต้อง', slow: 'ลองหลายครั้งเกินไป กรุณารอ 15 นาทีแล้วลองใหม่', weak: 'รหัสผ่านต้องมีอย่างน้อย 8 ตัว', name: 'กรุณากรอกชื่อและนามสกุล', phone: 'กรุณากรอกเบอร์โทรศัพท์ 9–10 หลัก ขึ้นต้นด้วย 0',
    user: 'ชื่อผู้ใช้ต้องมี 3–30 ตัว เว้นวรรคไม่ได้ และต้องมีตัวอักษรอย่างน้อยหนึ่งตัว', email: 'อีเมลไม่ถูกต้อง', 'phone-used': 'เบอร์นี้สมัครไว้แล้ว เข้าสู่ระบบได้เลย', 'user-used': 'ชื่อผู้ใช้นี้มีคนใช้แล้ว', 'email-used': 'อีเมลนี้มีบัญชีอยู่แล้ว กรุณาเข้าสู่ระบบด้วยรหัสผ่าน แล้วเชื่อม Google ในหน้าบัญชีของฉัน',
    'google-used': 'บัญชี Google นี้ผูกกับสมาชิกคนอื่นแล้ว', google: 'Google ยืนยันตัวไม่สำเร็จ กรุณาลองอีกครั้ง' };
  function why(e) { return WHY[e.message] || 'ติดต่อร้านผ่านเว็บไม่ได้ กรุณาลองอีกครั้ง'; }
  function demo(b) {
    var m = me() || { first: 'สมใจ', last: 'ตัวอย่าง', phone: '0812345678', user: '', email: '', google: '', pass: true, addr: null };
    if (b.op === 'google') return Promise.resolve(b.phone ? { me: Object.assign(m, { first: b.first, last: b.last, phone: b.phone, email: 'somjai@example.com', google: 'somjai@example.com', pass: false }) } : { need: { first: 'สมใจ', last: 'ตัวอย่าง', email: 'somjai@example.com' } });
    if (b.op === 'photo') { m.photo = b.img; return Promise.resolve({ me: m }); }
    ['title', 'first', 'last', 'phone', 'user', 'email'].forEach(function (k) { if (b[k] != null) m[k] = k === 'phone' ? b[k].replace(/\D/g, '') : b[k]; }); return Promise.resolve({ me: m, orders: [] });
  }
  function ask(b) { return (live ? Net.member(b) : demo(b)).catch(function (e) { if (e.status === 401 && me()) { forget(); U.toast('<span>กรุณาเข้าสู่ระบบอีกครั้ง</span>'); window.App.go('login'); } throw e; }); }
  function welcome(r, text) { ticket = null; keep(r.me); U.toast(icon('check') + '<span>' + text + '</span>'); window.App.go(S.cart().length ? 'cart' : 'home'); }
  // คำสั่งซื้อที่ทำตอนลงชื่อเข้าใช้ ดึงมาให้ดูได้จากทุกเครื่อง
  var pulled = 0;
  function orders(done) { if (!live || !me() || pulled > Date.now() - 20000) return; pulled = Date.now(); ask({ op: 'orders' }).then(function (r) { var n = S.bought().length; r.orders.slice().reverse().forEach(function (o) { S.keepBought(o, true); }); if (S.bought().length !== n) done(); }, function () {}); }
  function placed(o) { var m = me(); if (!live || !m || !o.address || JSON.stringify(m.addr) === JSON.stringify(o.address)) return; ask({ op: 'address', address: o.address }).then(function (r) { keep(r.me); }, function () {}); }

  // ---------- ปุ่มบนหัวเว็บ ----------
  function button() {
    var m = me();
    if (!m) return '<div class="mb"><a class="btn ghost sm" href="#login">เข้าสู่ระบบ</a><a class="btn sm reg" href="#register">สมัครสมาชิก</a><a class="ib sign" href="#login" aria-label="เข้าสู่ระบบ">' + icon('user', 27) + '<span>เข้าสู่ระบบ</span></a></div>';
    return '<div class="mb in"><button type="button" class="av" data-me aria-expanded="false" aria-controls="me-menu" aria-label="บัญชีของ ' + esc(full(m)) + '">' + face(m) + '</button><div class="mm" id="me-menu" hidden><p><b>' + esc(full(m)) + '</b><small>' + esc(phone(m.phone)) + '</small></p><a href="#account">' + icon('user', 20) + 'บัญชีของฉัน</a><a href="#track">' + icon('bill', 20) + 'ติดตามคำสั่งซื้อ</a><button type="button" data-out>' + icon('back', 20) + 'ออกจากระบบ</button></div></div>';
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
    return '<div class="gg">' + (live && inApp ? '<p class="small">ต้องการใช้ Google ให้เปิดเว็บนี้ใน Chrome หรือ Safari</p>' : '<div id="gg">' + (live ? '' : '<button type="button" class="gb">' + G + 'ดำเนินการต่อด้วย Google</button>') + '</div>') + '<p class="or2"><span>หรือ</span></p></div>';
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
    wireGoogle(root, function (c) { err.textContent = ''; ask({ op: 'google', credential: c }).then(function (r) { if (r.need) { ticket = { c: c, need: r.need }; window.App.go('register'); if (location.hash === '#register') window.App.refresh(); } else welcome(r, 'เข้าสู่ระบบแล้ว'); }, function (e) { err.textContent = why(e); }); });
  }

  // ---------- ฟอร์ม ----------
  function f(id, label, type, val, more, hint) { return '<div class="f"><label for="' + id + '">' + label + '</label><input type="' + type + '" id="' + id + '" value="' + esc(val || '') + '" ' + (more || '') + '>' + (hint ? '<span class="hint">' + hint + '</span>' : '') + '</div>'; }
  function pass(id, label, kind, hint) { return f(id, label, 'password', '', live ? 'autocomplete="' + kind + '" maxlength="200"' : 'disabled placeholder="แบบตัวอย่าง ไม่ต้องกรอก"', hint); }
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
    rm.addEventListener('click', function () { err.textContent = ''; set('', show, err); });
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
  function savePhoto(p, show, err) { ask({ op: 'photo', img: p }).then(function (r) { keep(r.me); show(r.me.photo); U.toast(icon('check') + '<span>' + (p ? 'บันทึกรูปแล้ว' : 'ลบรูปแล้ว') + '</span>'); }, function (e) { err.textContent = e.message === 'photo-slow' ? 'วันนี้เปลี่ยนรูปครบ 5 ครั้งแล้ว กรุณาลองใหม่พรุ่งนี้' : why(e); }); }
  function names(p, m) { return titles(p, m) + '<div class="grid2">' + f(p + 'first', 'ชื่อ', 'text', m.first, 'autocomplete="given-name" maxlength="60"') + f(p + 'last', 'นามสกุล', 'text', m.last, 'autocomplete="family-name" maxlength="60"') + '</div>' + f(p + 'phone', 'เบอร์โทรศัพท์', 'tel', m.phone, 'autocomplete="tel" inputmode="tel" maxlength="16"'); }
  function extra(p, m) { return f(p + 'email', 'อีเมล', 'email', m.email, 'autocomplete="email" maxlength="120"') + f(p + 'user', 'ชื่อผู้ใช้', 'text', m.user, 'autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="30"', 'ตั้งเอง ใช้เข้าสู่ระบบแทนเบอร์โทรได้'); }
  function see() { return live ? '<label class="ck"><input type="checkbox" data-see><span>แสดงรหัสผ่าน</span></label>' : ''; }
  function page(title, lead, body) { return '<section class="wrap band sg"><div class="sgc"><h1 tabindex="-1">' + title + '</h1><p>' + lead + '</p>' + body + '</div></section>'; }
  function form(inner, go, id) { return '<form' + (id ? ' id="' + id + '"' : '') + ' novalidate>' + inner + '<p class="err" role="alert"' + (id ? '' : ' id="m-err"') + '></p><button class="btn wide">' + go + '</button></form>'; }
  function wire(fm, make, done) {
    var b = fm.querySelector('button.btn'), err = fm.querySelector('.err:not(.pherr)'), s = fm.querySelector('[data-see]');
    if (s) s.addEventListener('change', function () { fm.querySelectorAll('[autocomplete$=password]').forEach(function (i) { i.type = s.checked ? 'text' : 'password'; }); });
    fm.addEventListener('submit', function (e) {
      e.preventDefault(); if (b.disabled) return; var o = make(function (id) { var x = fm.querySelector('#' + id); return x ? x.value.trim() : ''; }); err.textContent = typeof o === 'string' ? o : ''; if (typeof o === 'string') return;
      b.disabled = true; if (o.op === 'login' && live && OWNER.test(o.name)) { Net.ownerIn(o.password).catch(function (x) { b.disabled = false; err.textContent = x.message; }); return; } ask(o).then(function (r) { b.disabled = false; done(r); }, function (x) { b.disabled = false; err.textContent = why(x); });
    });
  }
  function check(v, p) { return !v(p + 'title') ? 'กรุณาเลือกคำนำหน้า' : !v(p + 'first') || !v(p + 'last') ? WHY.name : !/^(0|66)\d{8,9}$/.test(v(p + 'phone').replace(/\D/g, '')) ? WHY.phone : ''; }

  var OWNER = /^(admin|แอดมิน|เจ้าของร้าน)$/i;
  function login() {
    if (me()) return account();
    return { title: 'เข้าสู่ระบบ', html: page('เข้าสู่ระบบ', 'ดูคำสั่งซื้อได้จากทุกเครื่อง และไม่ต้องกรอกที่อยู่ซ้ำ', googleBox() + form(f('lg-name', 'เบอร์โทรศัพท์ อีเมล หรือชื่อผู้ใช้', 'text', live ? '' : '081-234-5678', 'autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="120"') + pass('lg-pass', 'รหัสผ่าน', 'current-password') + see(), 'เข้าสู่ระบบ') + (live ? '<p class="alt">เจ้าของร้านและพนักงาน <a class="link" href="#admin">เข้าระบบหลังร้าน</a></p>' : '') + '<p class="alt">ยังไม่มีบัญชี <a class="link" href="#register">สมัครสมาชิก</a></p><p class="alt"><button type="button" class="link" data-chat="ลืมรหัสผ่าน ขอตั้งรหัสใหม่">ลืมรหัสผ่าน แจ้งร้าน</button></p>'),
      after: function (root) { withGoogle(root); wire(root.querySelector('form'), function (v) { return live && (!v('lg-name') || !v('lg-pass')) ? 'กรุณากรอกให้ครบทั้งสองช่อง' : { op: 'login', name: v('lg-name'), password: root.querySelector('#lg-pass').value }; }, function (r) { welcome(r, 'เข้าสู่ระบบแล้ว'); }); } };
  }
  function register() {
    if (me()) return account(); var t = ticket, m = t ? t.need : live ? {} : { first: 'สมใจ', last: 'ตัวอย่าง', phone: '081-234-5678' };
    if (t) return { title: 'สมัครสมาชิก', html: page('อีกขั้นเดียว', 'เชื่อมกับ Google แล้ว' + (m.email ? ' (' + esc(m.email) + ')' : '') + ' กรอกเบอร์โทรศัพท์เพื่อให้ร้านติดต่อเรื่องจัดส่ง', form(names('rg-', m), 'สมัครสมาชิก') + '<p class="alt"><button type="button" class="link" data-nog>ใช้วิธีอื่น</button></p>' + NOTE),
      after: function (root) { root.querySelector('#rg-pick').focus(); root.querySelector('[data-nog]').addEventListener('click', function () { ticket = null; window.App.refresh(); }); wire(root.querySelector('form'), function (v) { return check(v, 'rg-') || { op: 'google', credential: t.c, title: v('rg-title'), first: v('rg-first'), last: v('rg-last'), phone: v('rg-phone') }; }, joined); } };
    return { title: 'สมัครสมาชิก', html: page('สมัครสมาชิก', 'กรอกข้อมูล แล้วตั้งชื่อผู้ใช้และรหัสผ่านเอง', googleBox() + form(names('rg-', m) + extra('rg-', m) + pass('rg-pass', 'ตั้งรหัสผ่าน', 'new-password', 'อย่างน้อย 8 ตัว') + see(), 'สมัครสมาชิก') + '<p class="alt">มีบัญชีแล้ว <a class="link" href="#login">เข้าสู่ระบบ</a></p>' + NOTE),
      after: function (root) { withGoogle(root); wire(root.querySelector('form'), function (v) { var p = root.querySelector('#rg-pass').value; return check(v, 'rg-') || (live && !v('rg-email') ? 'กรุณากรอกอีเมล' : live && !v('rg-user') ? 'กรุณาตั้งชื่อผู้ใช้' : live && p.length < 8 ? WHY.weak : { op: 'register', title: v('rg-title'), first: v('rg-first'), last: v('rg-last'), phone: v('rg-phone'), user: v('rg-user'), email: v('rg-email'), password: p }); }, joined); } };
  }
  // ร้านเปิดให้เฉพาะสมาชิกสั่งซื้อ ของในตะกร้ายังอยู่ เข้าสู่ระบบแล้วกลับมาสั่งต่อได้
  function needed() { return { title: 'เข้าสู่ระบบก่อนสั่งซื้อ', html: page('เข้าสู่ระบบก่อนสั่งซื้อ', 'ร้านรับคำสั่งซื้อจากสมาชิก สินค้าในตะกร้ายังอยู่ครบ', '<div class="stack" style="margin-top:22px"><a class="btn wide" href="#login">เข้าสู่ระบบ</a><a class="btn ghost wide" href="#register">สมัครสมาชิก</a></div>') }; }
  var NOTE = '<p class="alt small muted">ร้านใช้ข้อมูลนี้เพื่อจัดส่งและติดต่อเรื่องคำสั่งซื้อ <a href="#privacy">ความเป็นส่วนตัว</a></p>';
  function account() {
    var m = me(); if (!m) return login(); var a = m.addr;
    return { title: 'บัญชีของฉัน', html: page('บัญชีของฉัน', 'ชื่อ เบอร์โทร และที่อยู่ เติมให้เองเมื่อสั่งซื้อ', photoBox(m) + form(names('ac-', { title: m.title, first: m.first, last: m.last, phone: phone(m.phone) }) + extra('ac-', m), 'บันทึก') +
      '<h2>ที่อยู่จัดส่งล่าสุด</h2><p>' + (a ? esc([a.detail, a.subdistrict, a.district, a.province, a.zip].filter(Boolean).join(' ')) : 'ระบบจำให้เมื่อสั่งซื้อครั้งแรก') + '</p>' +
      '<h2>' + (m.pass ? 'เปลี่ยนรหัสผ่าน' : 'ตั้งรหัสผ่าน') + '</h2>' + form((m.pass ? pass('pw-old', 'รหัสผ่านเดิม', 'current-password') : '') + pass('pw-new', 'รหัสผ่านใหม่', 'new-password', 'อย่างน้อย 8 ตัว') + see(), 'บันทึกรหัสผ่าน', 'pw') +
      (m.google ? '<h2>บัญชี Google</h2><p>เชื่อมแล้ว' + (m.google === true ? '' : ' ' + esc(m.google)) + '</p>' : googleBox() ? '<h2>เชื่อมกับ Google</h2><div class="solo">' + googleBox() + '</div><p class="err" id="g-err2" role="alert"></p>' : '') +
      '<p class="alt end2"><a class="link" href="#track">ติดตามคำสั่งซื้อ</a><button type="button" class="link" data-out>ออกจากระบบ</button><button type="button" class="link dl" data-gone>ลบบัญชี</button></p>'),
      after: function (root) {
        wirePhoto(root, savePhoto);
        wire(root.querySelector('form'), function (v) { return check(v, 'ac-') || { op: 'save', title: v('ac-title'), first: v('ac-first'), last: v('ac-last'), phone: v('ac-phone'), user: v('ac-user'), email: v('ac-email') }; }, function (r) { keep(r.me); U.toast(icon('check') + '<span>บันทึกแล้ว</span>'); });
        wire(root.querySelector('#pw'), function () { var o = root.querySelector('#pw-old'), n = root.querySelector('#pw-new').value; return live && n.length < 8 ? WHY.weak : { op: 'password', old: o ? o.value : '', password: n }; }, function (r) { keep(r.me); window.App.refresh(); U.toast(icon('check') + '<span>เปลี่ยนรหัสผ่านแล้ว</span>'); });
        if (!m.google) wireGoogle(root, function (c) { ask(live ? { op: 'link', credential: c } : { op: 'google', phone: m.phone, first: m.first, last: m.last }).then(function (r) { keep(r.me); window.App.refresh(); U.toast(icon('check') + '<span>เชื่อมกับ Google แล้ว</span>'); }, function (e) { root.querySelector('#g-err2').textContent = why(e); }); });
        root.querySelector('[data-gone]').addEventListener('click', function () { U.confirm({ title: 'ลบบัญชีนี้', text: 'ชื่อ เบอร์โทร และที่อยู่ในบัญชีจะถูกลบและกู้คืนไม่ได้ คำสั่งซื้อที่ส่งให้ร้านแล้วยังอยู่กับร้าน', yes: 'ลบบัญชี', danger: true }).then(function (y) { if (y) ask({ op: 'remove' }).then(function () { forget(); U.toast(icon('check') + '<span>ลบบัญชีแล้ว</span>'); window.App.go('home'); }, function (e) { U.toast('<span>' + why(e) + '</span>'); }); }); });
        if (live) { if (account.at > Date.now() - 20000) return; account.at = Date.now(); ask({ op: 'me' }).then(function (r) { var was = JSON.stringify(me()); keep(r.me); if (was !== JSON.stringify(r.me) && root.isConnected && !root.contains(document.activeElement)) window.App.refresh(); }, function () {}); }
      } };
  }
  function privacy() {
    var b = S.brand();
    return { title: 'ความเป็นส่วนตัว', html: '<section class="wrap band"><div class="sgc" style="max-width:680px"><h1 tabindex="-1">ความเป็นส่วนตัว</h1>' + [
      ['ข้อมูลที่ร้านเก็บ', 'คำนำหน้า ชื่อ นามสกุล เบอร์โทรศัพท์ ที่อยู่จัดส่ง รายการสั่งซื้อ และข้อความหรือรูปที่ส่งในแชท สมาชิกมีอีเมลและชื่อผู้ใช้ และใส่รูปโปรไฟล์ได้ รหัสผ่านเก็บแบบเข้ารหัส ร้านเปิดดูไม่ได้'],
      ['ใช้ทำอะไร', 'ใช้จัดส่งสินค้า ตอบคำถาม และติดต่อเรื่องคำสั่งซื้อ ร้านไม่ขายข้อมูลให้ผู้อื่น และส่งชื่อ เบอร์ ที่อยู่ให้บริษัทขนส่งเท่าที่จำเป็น'],
      ['เข้าสู่ระบบด้วย Google', 'ร้านได้รับเฉพาะชื่อและอีเมลจาก Google ไม่เห็นรหัสผ่านและไม่เข้าถึงข้อมูลอื่นในบัญชี'],
      ['ขอดูหรือลบข้อมูล', 'ลบบัญชีได้เองที่หน้าบัญชีของฉัน ส่วนคำสั่งซื้อและแชท แจ้งร้านให้ลบได้' + (b.phone ? ' ทางแชทหรือโทร ' + b.phone : ' ทางแชท')]
    ].map(function (x) { return '<h2 style="font-size:23px;margin:26px 0 4px">' + x[0] + '</h2><p>' + U.th(x[1]) + '</p>'; }).join('') + '</div></section>' };
  }
  return { needed: needed, expired: function () { S.drop('member'); window.App.brandChanged(); }, me: me, full: full, button: button, login: login, register: register, account: account, privacy: privacy, orders: orders, placed: placed };
})();
