/* เว็บจริงคุยกับเซิร์ฟเวอร์ผ่านไฟล์นี้: ส่งคำสั่งซื้อ ดูสถานะ เข้าหลังบ้าน และบันทึกสิ่งที่ร้านแก้
   ทำงานเมื่อ data/published.js มาจากเซิร์ฟเวอร์ (มี window.ONLINE) เปิดจากไฟล์หรือหน้าตัวอย่างไฟล์นี้ไม่ทำอะไร */
window.Net = (function () {
  'use strict';
  var S = window.Store, U = window.UI, on = !!window.ONLINE, down = on && !!window.ONLINE.down, esc = U.esc, icon = U.icon;

  function call(path, body, wait) {
    var c = new AbortController(), t = setTimeout(function () { c.abort(); }, wait || 20000);
    return fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: c.signal, credentials: 'same-origin' }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { if (r.ok) return j; throw Object.assign(new Error(j.error || 'server'), { status: r.status, data: j }); });
    }).finally(function () { clearTimeout(t); });
  }
  function admin(body, wait) { return call('api/admin', body, wait); }

  // ---------- ลูกค้า ----------
  // เลขคำสั่งซื้อคงเดิมเมื่อกดส่งซ้ำ ถ้ารอบแรกถึงร้านแล้วแต่คำตอบหาย จะไม่เกิดคำสั่งซื้อซ้อน
  function orderId(f) {
    var now = new Date(), sig = JSON.stringify([f.customer, f.address, f.fulfil, f.pay, f.note, S.get('cart', [])]), was = S.get('sending');
    if (was && was.sig === sig && now - was.at < 36e5) return was.id;
    was = { id: S.newId(now), sig: sig, at: +now }; S.set('sending', was); return was.id;
  }
  function order(f, trap) {
    var list = S.cart().map(function (l) { return { pid: l.pid, vid: l.vid, qty: l.qty }; }), q = S.quote(list, f.fulfil, f.address && f.address.province);
    if (down) return Promise.reject(Object.assign(new Error('off'), { status: 503 }));
    if (q.bad.length) return Promise.reject(Object.assign(new Error('changed'), { status: 409, data: { bad: q.bad } }));
    var body = { id: f.id, items: list, total: q.total, customer: f.customer, fulfil: f.fulfil, address: f.address, pay: f.pay, note: f.note, web: trap || undefined };
    return call('api/order', body).catch(function (e) { // เน็ตสะดุด ลองอีกครั้งด้วยเลขเดิม
      if (e.status && e.status !== 500 && e.message !== 'busy') throw e;
      return new Promise(function (ok) { setTimeout(ok, 1500); }).then(function () { return call('api/order', body); });
    }).then(function (r) { S.keepBought(r.order); S.clearCart(); S.drop('sending'); return r.order; }, function (e) { if (e.data && e.data.shop) S.republish(e.data.shop); throw e; });
  }
  function slip(o, img) { return call('api/slip', { id: o.id, phone: o.customer.phone, img: img }, 40000).then(function (r) { S.keepBought(r.order, true); return r.order; }); }
  // บอกร้านว่าลูกค้าบันทึกรูป QR แล้ว ไม่สำเร็จก็ไม่กวนลูกค้า
  function savedQr(o) { return call('api/slip', { op: 'qr', id: o.id, phone: o.customer.phone }).catch(function () {}); }
  function track(list) {
    return call('api/track', { list: list }).then(function (r) {
      var fresh = r.orders.filter(function (o) { var was = S.seen(o.id); return !was || JSON.stringify(was) !== JSON.stringify(o); });
      fresh.slice().reverse().forEach(function (o) { S.keepBought(o, true); });
      // ใบที่ร้านลบแล้ว เอาออกจากเครื่องลูกค้าด้วย
      var gone = (r.gone || []).filter(function (id) { var o = S.seen(id); return o && !o.byHand; }); if (gone.length) S.dropBought(gone);
      return { orders: r.orders, changed: fresh.length + gone.length > 0 };
    });
  }
  function byPhone(phone) { return call('api/track', { phone: phone }); }
  // ข้อความถึงร้าน: ถามคำตอบใหม่เฉพาะตอนเปิดกล่องข้อความค้างไว้
  function talkKey(make) { var k = S.get('chatKey'); if (!k && make) { var r = new Uint8Array(24); crypto.getRandomValues(r); k = btoa(String.fromCharCode.apply(null, r)).replace(/\+/g, '-').replace(/\//g, '_'); S.set('chatKey', k); } return k; }
  function heard(r) { S.set('chatLog', r.m); return r.m; }
  function say(f) { return call('api/chat', { op: 'say', key: talkKey(true), text: f.text, img: f.img, name: f.name, phone: f.phone }).then(heard); }
  function hear() { var k = talkKey(); return k ? call('api/chat', { op: 'get', key: k }).then(heard) : Promise.resolve([]); }
  function listen(got) {
    var last = 0, t = setInterval(function () { if (document.hidden || !talkKey()) return; tick().then(function (v) { if (v === last) return; last = v; return hear().then(got); }).catch(function () {}); }, 10000);
    return function () { clearInterval(t); };
  }
  function member(b) { return call('api/member', b); }
  // ร้านตอบแล้วแต่ลูกค้ายังไม่ได้อ่าน
  function unheard() { var m = S.get('chatLog', []), seen = S.get('chatSeen', ''); return m.filter(function (x) { return x.w === 's' && x.at > seen; }).length; }

  // สถานะคำสั่งซื้อเปลี่ยนเองตลอดที่ลูกค้าเปิดหน้านั้นไว้ ถามเลขเวอร์ชันทุก 15 วินาที (CDN ตอบแทน) และอ่านคำสั่งซื้อจริงเมื่อร้านเปลี่ยนอะไรแล้วเท่านั้น
  var told = {};
  function follow(root, pick, done) {
    if (!on || down) return; var busy = false, t = setInterval(look, 15000); document.addEventListener('visibilitychange', look); look();
    function look() {
      if (!root.isConnected) { clearInterval(t); document.removeEventListener('visibilitychange', look); return; }
      if (document.hidden || busy || typing() || told.wait > Date.now()) return;
      // ใบที่จบแล้วยังดูต่อ 30 วัน เพราะร้านเปลี่ยนสถานะกลับหรือลบได้
      var l = pick().filter(function (o) { return o && !o.byHand && (!/^(done|cancel)$/.test(o.status) || Date.now() - new Date(o.at) < 2592e6); }).slice(0, 12); if (!l.length) return;
      var key = l.map(function (o) { return o.id; }).join(); busy = true;
      tick().then(function (v) {
        if (told.key === key && told.v === v && Date.now() - told.at < 6e5) return;
        return track(l.map(function (o) { return { id: o.id, phone: o.customer.phone }; })).then(function (r) { told = { key: key, v: v, at: Date.now() }; if (r.changed && root.isConnected) done(); });
      }).catch(function () { told = { wait: Date.now() + 60000 }; }).then(function () { busy = false; });
    }
  }

  // ---------- บันทึกสิ่งที่ร้านแก้ ----------
  var queue = [], busy = false, timer = 0, fails = 0, files = {}, version = 0, poll = 0, pollLine = 0, all = false, token = '', out = false;
  function send(fn, args) { queue.push({ fn: fn, args: S.copy(args) }); if (out) return again(); clearTimeout(timer); timer = setTimeout(flush, 350); }
  function pending() { return queue.length > 0 || busy; }
  function note(html, ms) { U.toast(html, ms); }
  function flush() {
    if (busy || !queue.length || out) return; busy = true; var batch = queue.slice(0, 40), slow = setTimeout(function () { note('<span>กำลังบันทึก</span>', 20000); }, 900);
    admin({ op: 'do', ops: batch }, 30000).then(function (r) {
      queue.splice(0, batch.length); fails = 0; busy = false; clearTimeout(slow);
      if (queue.length) return flush();
      adopt(r); note(icon('check') + '<span>บันทึกขึ้นเว็บแล้ว</span>', 1800);
    }, function (e) {
      busy = false; clearTimeout(slow);
      if (e.status === 401) { out = true; return again(); }
      if (e.status && e.status < 500 && e.status !== 429) { queue.splice(0, batch.length); note('<span>บันทึกไม่ได้ ' + (e.status === 403 ? 'บัญชีนี้ไม่มีสิทธิ์ทำรายการนี้' : e.status === 413 ? 'ภาพหรือข้อมูลใหญ่เกินไป' : 'ระบบไม่รับข้อมูลนี้') + '</span>', 7000); return load().then(redraw, function () {}); }
      fails++; note('<span>ยังบันทึกขึ้นเว็บไม่ได้ ระบบจะลองใหม่ให้ กรุณาอย่าเพิ่งปิดหน้านี้</span>', 8000); timer = setTimeout(flush, Math.min(60000, 3000 * fails * fails));
    });
  }
  window.addEventListener('beforeunload', function (e) { if (pending()) { e.preventDefault(); e.returnValue = ''; } });

  function newest(a, b) { return a.at < b.at ? 1 : a.at > b.at ? -1 : 0; }
  function adopt(r) {
    Object.assign(files, r.orders); var list = []; Object.keys(files).forEach(function (f) { list = list.concat(files[f]); });
    shop = r.shop || shop; talks = r.chat || talks; if (r.lines !== undefined) lines = r.lines; people = r.members || people; ledger = r.book || ledger; gd = r.gd || gd; me = r.me || me; S.enter(Object.assign({}, shop, { orders: list.sort(newest), chat: mixed(), members: people, book: ledger }));
  }
  // แชท LINE: ถามเลขเวอร์ชันแยกจากข้อมูลร้าน (CDN ตอบแทน) เปิดกล่องข้อความอยู่ถามทุก 7 วินาที หน้าอื่นทุก 21 วินาที null = ยังไม่ได้เชื่อม LINE
  var lines = null, lineV = 0, turn = 0;
  function mixed() { return talks.concat(lines || []).sort(newest); }
  function lineOn() { return !!lines; }
  function lineStart() { lines = lines || []; }
  function line(op, b) {
    return admin(Object.assign({ op: 'line' + op }, b)).then(function (r) { var k = r.gone || (r.t && r.t.k); if (k) { lines = (lines || []).filter(function (t) { return t.k !== k; }).concat(r.t || []); S.set('chat', S.chats().filter(function (t) { return t.k !== k; }).concat(r.t || []).sort(newest)); } return r; });
  }
  function lookLine() {
    if (!lines || !S.inside() || document.hidden || out || !can('chat')) return; var here = location.hash === '#admin-chat'; if (!here && turn++ % 3) return;
    tick('?line=1').then(function (v) {
      if (v === lineV) return; return admin({ op: 'lines' }).then(function (r) {
        lineV = v; if (!r.lines) return; var told = waiting(), was = JSON.stringify(lines); lines = r.lines; if (JSON.stringify(lines) === was) return;
        S.set('chat', S.chats().filter(function (t) { return t.src !== 'line'; }).concat(lines).sort(newest));
        if (waiting() > told) { bell(); if (!here) note(icon('chat') + '<span>มีข้อความใหม่จากลูกค้าใน LINE</span>', 9000); }
        if (location.hash === '#admin-chat') { window.dispatchEvent(new CustomEvent('talk')); window.App.brandChanged(); } else if (typing() || pending()) window.App.brandChanged(); else redraw();
      });
    }).catch(function () {});
  }
  var shop = {}, talks = [], people = [], ledger = {}, me = null, noted = false, gd = {};
  // การเก็บสลิปและบัญชีเข้า Google: { on, err } เห็นเฉพาะเจ้าของ
  function drive(v) { if (v) gd = { on: v.on, err: v.err }; return gd; }
  function load() {
    return admin({ op: 'load', all: all || undefined, notes: !noted }).then(function (r) {
      if (r.notes) { window.OWNER_NOTES = r.notes.notes; window.OWNER_ASK = r.notes.ask; } noted = true; files = {}; adopt(r); loaded = r.now || 0; return r;
    });
  }
  // หน้าสรุปลูกค้า: ลูกค้าแก้ข้อมูลหลังจากที่โหลดไว้ หรือโหลดไว้นานเกินครึ่งชั่วโมง ให้อ่านใหม่
  var loaded = 0, loading = false;
  function latest(v, now) { if (loading || pending() || typing() || out || !loaded || !(v > loaded || now - loaded > 18e5)) return; loading = true; load().then(redraw, function () {}).then(function () { loading = false; }); }
  // สิทธิ์ของคนที่เข้าหลังบ้านอยู่ หน้าตัวอย่างที่ไม่มีเซิร์ฟเวอร์เห็นได้ทุกหน้า
  function can(k) { return !on || !me || me.owner || (k !== 'owner' && me.can.indexOf(k) > -1); }
  function who() { return !on || !me ? { owner: true, name: '' } : me; }
  function staff(b, wait) { return admin(b, wait); }
  // ทำคำสั่งหลังบ้านที่เปลี่ยนคำสั่งซื้อ แล้ววาดหน้าใหม่ด้วยข้อมูลที่ได้กลับมา
  function pull(b) { return admin(b, 30000).then(function (r) { adopt(r); redraw(); return r; }); }
  document.addEventListener('click', function (e) { if (e.target.closest('[data-leave]')) { if (pending()) U.toast('<span>กำลังบันทึกอยู่ กรุณารอสักครู่</span>'); else leave(); } });
  function older() { all = true; return load().then(redraw); }
  function typing() { var a = document.activeElement; return !!document.querySelector('dialog.dlg') || (a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && a.type !== 'checkbox' && a.type !== 'radio'); }
  function redraw() { window.App.brandChanged(); window.App.refresh(); }

  // ---------- คำสั่งซื้อใหม่ขึ้นเอง ----------
  // เวลาของข้อความล่าสุดที่รอร้านตอบ ใช้รู้ว่ามีข้อความใหม่ที่ต้องเตือน ข้อความที่ระบบตอบแล้วไม่เตือน
  function waiting() { return S.chats().reduce(function (at, t) { var m = t.wait ? t.m.filter(function (x) { return x.n; }).pop() || t.m.filter(function (x) { return x.w === 'c'; }).pop() : null; return m && m.at > at ? m.at : at; }, ''); }
  function tick(q) { return fetch('api/tick' + (q || ''), { credentials: 'omit' }).then(function (r) { return r.json(); }).then(function (j) { return j.v; }); }
  function watch() {
    clearInterval(poll); poll = setInterval(look, 20000); clearInterval(pollLine); pollLine = setInterval(lookLine, 7000);
  }
  function look() {
    if (!S.inside() || document.hidden || pending() || out) return;
    tick().then(function (v) {
      if (v === version || pending()) return; var had = {}, slips = {}, told = waiting(); S.orders().forEach(function (o) { had[o.id] = 1; if (o.slip) slips[o.slip] = 1; });
      return load().then(function () {
        version = v; var fresh = S.orders().filter(function (o) { return !had[o.id] && o.web; });
        var box = location.hash === '#admin-chat'; if (box) window.dispatchEvent(new CustomEvent('talk')); // กล่องข้อความวาดตัวเองใหม่เฉพาะส่วนที่เปลี่ยน แชทที่เปิดอยู่จึงไม่กระตุก
        if (box || typing()) window.App.brandChanged(); else redraw();
        if (!fresh.length && waiting() > told) { bell(); if (!box) note(icon('chat') + '<span>มีข้อความใหม่จากลูกค้า</span>', 9000); }
        var paid = S.orders().filter(function (o) { return S.checking(o) && !slips[o.slip]; });
        if (paid.length && !fresh.length) { bell(); note(icon('bill') + '<span>ลูกค้าแนบสลิปแล้ว ' + (paid.length > 1 ? paid.length + ' รายการ' : esc(paid[0].customer.name) + ' ' + U.baht(paid[0].total) + ' บาท') + ' กรุณาตรวจเงินเข้า</span>', 9000); }
        if (fresh.length) { bell(); note(icon('bill') + '<span>คำสั่งซื้อใหม่ ' + (fresh.length > 1 ? fresh.length + ' รายการ' : esc(fresh[0].customer.name) + ' ' + U.baht(fresh[0].total) + ' บาท') + '</span>', 9000); }
      });
    }).catch(function (e) { if (e.status === 401) { out = true; again(); } });
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { look(); turn = 0; lookLine(); } });
  function bell() {
    try {
      var A = new (window.AudioContext || window.webkitAudioContext)();
      [[660, 0], [880, .18]].forEach(function (x) { var o = A.createOscillator(), g = A.createGain(), t = A.currentTime + x[1]; o.frequency.value = x[0]; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.18, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .5); o.connect(g); g.connect(A.destination); o.start(t); o.stop(t + .55); });
      setTimeout(function () { A.close(); }, 1200);
    } catch (e) { /* เบราว์เซอร์ไม่ให้เล่นเสียงก่อนแตะหน้าจอ */ }
  }

  // ---------- เข้าหลังบ้าน ----------
  var WHY = { pass: 'รหัสผ่านไม่ถูกต้อง', slow: 'ลองหลายครั้งเกินไป กรุณารอ 15 นาทีแล้วลองใหม่', weak: 'รหัสผ่านต้องมีอย่างน้อย 8 ตัว', link: 'ลิงก์นี้ใช้ไปแล้วหรือหมดอายุ' };
  function why(e) { return WHY[e.message] || 'ติดต่อเว็บไม่ได้ กรุณาลองอีกครั้ง'; }
  function pass(id, label, kind, hint) { return '<div class="f"><label for="' + id + '">' + label + '</label><input type="password" id="' + id + '" autocomplete="' + kind + '" maxlength="200">' + (hint ? '<span class="hint">' + hint + '</span>' : '') + '</div>'; }
  var team = false; // มีทีมงานแล้วจึงถามชื่อผู้ใช้
  function form(kind) {
    var fresh = kind === 'setup';
    return '<form class="box stack" id="gate" novalidate>' + (team && !fresh ? '<div class="f"><label for="g-user">ชื่อผู้ใช้</label><input type="text" id="g-user" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="30"><span class="hint">เจ้าของร้านเว้นว่างไว้ได้</span></div>' : '<input type="text" name="username" autocomplete="username" value="admin" hidden>') + (fresh ? pass('g-new', 'รหัสผ่านใหม่', 'new-password', 'อย่างน้อย 8 ตัว และไม่ซ้ำกับที่ใช้ที่อื่น') + pass('g-two', 'รหัสผ่านใหม่อีกครั้ง', 'new-password') : pass('g-pass', 'รหัสผ่าน', 'current-password')) +
      '<label class="ck"><input type="checkbox" id="g-see"><span>แสดงรหัสผ่าน</span></label><p class="err" id="g-err" role="alert"></p><button class="btn wide">' + (fresh ? 'ตั้งรหัสผ่านและเข้าหลังบ้าน' : 'เข้าสู่ระบบ') + '</button>' + (team && !fresh && S.brand().google ? '<p class="alt small"><a href="#login">ทีมงานที่ใช้ Gmail เข้าที่นี่</a></p>' : '') + '</form>';
  }
  function wireForm(root, kind, done) {
    var f = root.querySelector('#gate'), err = root.querySelector('#g-err'), b = f.querySelector('button'), v = function (id) { return root.querySelector(id).value; };
    f.querySelector('input[type=password]').focus();
    root.querySelector('#g-see').addEventListener('change', function (e) { f.querySelectorAll('[id^=g-]:not(#g-user):not(#g-see):not(.err)').forEach(function (i) { i.type = e.target.checked ? 'text' : 'password'; }); });
    f.addEventListener('submit', function (e) {
      e.preventDefault(); if (b.disabled) return; var p = v(kind === 'setup' ? '#g-new' : '#g-pass');
      err.textContent = kind !== 'setup' ? (p ? '' : 'กรุณาใส่รหัสผ่าน') : p.length < 8 ? WHY.weak : p !== v('#g-two') ? 'รหัสผ่านสองช่องไม่ตรงกัน' : ''; if (err.textContent) return;
      b.disabled = true; admin(kind === 'setup' ? { op: 'setup', token: token, password: p } : { op: 'login', password: p, name: (root.querySelector('#g-user') || {}).value }).then(function () { token = ''; S.set('owner', true); return done(); }).catch(function (x) { b.disabled = false; err.textContent = why(x); });
    });
  }
  function begin() { return tick().catch(function () { return 0; }).then(function (v) { version = v; return load(); }).then(function () { out = false; watch(); window.App.start(); }); }
  // หน้าแรกของ #admin เมื่อยังไม่ได้เข้าสู่ระบบ ลิงก์ตั้งรหัสคือ #admin-setup-… อ่านแล้วลบออกจากแถบที่อยู่ทันที
  function gate(sub) {
    var m = /^setup-([\w-]{20,})$/.exec(sub); if (m) { token = m[1]; history.replaceState(null, '', '#admin'); }
    return { title: 'หลังบ้าน', html: '<section class="gatew"><div class="gate"><a class="logo" href="#home">' + U.mark(S.brand(), 58) + '<span>' + U.esc(S.brand().name) + '</span></a><h1 tabindex="-1">ระบบหลังร้าน</h1><div id="gate-in"><p class="muted">กำลังเปิด</p></div></div></section>', after: function (root) {
      var box = root.querySelector('#gate-in');
      function show(text, kind) { box.innerHTML = '<p class="lead2">' + text + '</p>' + (kind ? form(kind) : '<button type="button" class="btn" id="g-re">ลองอีกครั้ง</button>'); if (kind) wireForm(box, kind, begin); else box.querySelector('#g-re').addEventListener('click', function () { location.reload(); }); }
      if (down) return show('ตอนนี้ติดต่อที่เก็บข้อมูลของร้านไม่ได้');
      admin({ op: 'state', token: token || undefined }).then(function (r) { team = !!r.team;
        if (token && r.link) return show(r.set ? 'ตั้งรหัสผ่านใหม่ รหัสเดิมจะใช้ไม่ได้อีก' : 'ตั้งรหัสผ่านสำหรับเข้าหลังบ้าน ใช้ครั้งต่อไปทุกเครื่อง', 'setup');
        if (r.in) return begin();
        if (!r.set) return show('ยังไม่ได้ตั้งรหัสผ่าน กรุณาเปิดลิงก์ตั้งรหัสผ่านที่ได้รับ');
        show(token ? WHY.link + ' ใส่รหัสผ่านที่ตั้งไว้ได้เลย' : team ? 'สำหรับเจ้าของร้านและพนักงาน' : 'สำหรับเจ้าของร้าน ใส่รหัสผ่านอย่างเดียว ไม่ต้องใส่ชื่อ', 'login');
      }).catch(function (e) { show(why(e)); });
    } };
  }
  // หมดเวลาเข้าสู่ระบบระหว่างแก้งาน: ใส่รหัสในกล่อง แล้วบันทึกสิ่งที่ค้างต่อ
  function again() {
    if (document.querySelector('dialog[data-key=login]')) return;
    U.dialog({ key: 'login', title: 'เข้าสู่ระบบอีกครั้ง', cls: 'small', body: '<p>สิ่งที่แก้ค้างไว้จะบันทึกต่อให้หลังเข้าสู่ระบบ</p>' + form('login'), init: function (d, close) { wireForm(d, 'login', function () { out = false; close(); if (queue.length) flush(); else return load().then(redraw); }); }, onClose: function () { if (out && !queue.length) location.reload(); } });
  }
  function leave(everywhere) { return admin({ op: everywhere ? 'logoutAll' : 'logout' }).then(function () { if (everywhere) return; S.drop('owner'); queue = []; location.hash = '#home'; location.reload(); }); }
  function changePass() {
    U.dialog({ key: 'pass', title: 'เปลี่ยนรหัสผ่าน', cls: 'small', body: '<form class="stack" id="cp" novalidate><input type="text" name="username" autocomplete="username" value="admin" hidden>' + pass('c-old', 'รหัสผ่านเดิม', 'current-password') + pass('c-new', 'รหัสผ่านใหม่', 'new-password', 'อย่างน้อย 8 ตัว') + pass('c-two', 'รหัสผ่านใหม่อีกครั้ง', 'new-password') + '<p class="err" id="c-err" role="alert"></p><button class="btn">เปลี่ยนรหัสผ่าน</button></form>',
      init: function (d, close) {
        d.querySelector('#cp').addEventListener('submit', function (e) {
          e.preventDefault(); var v = function (q) { return d.querySelector(q).value; }, err = d.querySelector('#c-err'); err.textContent = v('#c-new').length < 8 ? WHY.weak : v('#c-new') !== v('#c-two') ? 'รหัสผ่านใหม่สองช่องไม่ตรงกัน' : ''; if (err.textContent) return;
          admin({ op: 'password', old: v('#c-old'), password: v('#c-new') }).then(function () { close(); note(icon('check') + '<span>เปลี่ยนแล้ว เครื่องอื่นต้องเข้าสู่ระบบใหม่</span>', 4000); }, function (x) { err.textContent = x.message === 'pass' ? 'รหัสผ่านเดิมไม่ถูกต้อง' : why(x); });
        });
      } });
  }

  return { line: line, lineOn: lineOn, lineStart: lineStart, slip: slip, savedQr: savedQr, pull: pull, latest: latest, can: can, who: who, drive: drive, staff: staff, member: member, say: say, hear: hear, listen: listen, unheard: unheard, on: on, down: down, orderId: orderId, order: order, track: track, byPhone: byPhone, follow: follow, send: send, pending: pending, gate: gate, leave: leave, changePass: changePass, older: older, all: function () { return all; }, look: look };
})();
