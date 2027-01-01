/* แชทกับร้าน: ปุ่มลอยมุมขวาล่าง กดแล้วกล่องเปิดโดยยังเลื่อนดูหน้าเว็บได้
   เว็บจริงส่งเข้าหลังบ้าน (api/chat.js) คำตอบอัตโนมัติมาจากคำถาม-คำตอบของร้านและเห็นเฉพาะลูกค้า
   หน้าตัวอย่างที่ไม่มีเซิร์ฟเวอร์เก็บข้อความในเครื่องนี้ */
window.ChatBox = (function () {
  'use strict';
  var S = window.Store, U = window.UI, Shop = window.Shop, esc = U.esc, icon = U.icon, Net = window.Net, box, pic = '', opener, stop = null, sig = '';
  function sent() { return S.get('chatLog', []); }
  function log() { return sent().concat(S.get('chatAuto', [])).sort(function (a, b) { return a.at < b.at ? -1 : a.at > b.at ? 1 : 0; }); }
  function isOpen() { return !!box && box.classList.contains('open'); }
  function time(at) { var d = new Date(at); return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) : U.dateTime(at); }
  function bubble(x) {
    if (x.w === 'c') return '<li class="me">' + (x.img ? '<img src="' + esc(x.img) + '" alt="รูปที่ส่ง">' : '') + (x.t ? '<p>' + esc(x.t).replace(/\n/g, '<br>') + '</p>' : '') + '<small>' + time(x.at) + '</small></li>';
    if (x.w === 's') return '<li class="us shop"><div class="bb">' + (x.img ? '<img src="' + esc(x.img) + '" alt="รูปจากร้าน">' : '') + '<p>' + esc(x.t).replace(/\n/g, '<br>') + '</p></div><small>ร้านตอบ ' + time(x.at) + '</small></li>';
    var hit = x.q && Shop.askResult(x.q, { quiet: true, max: 1 });
    return '<li class="us"><div class="bb">' + (hit || '<p>' + (S.replies().none ? esc(S.replies().none) : 'ขอบคุณสำหรับข้อความ ร้านจะตอบกลับในแชทนี้') + ' สนใจสินค้าหมวดไหนเป็นพิเศษ</p><div class="pk">' + window.CATS.map(function (c) { return '<a href="#shop-' + c.id + '">' + esc(c.name) + '</a>'; }).join('') + '</div>') + '</div><small>ตอบอัตโนมัติ ' + time(x.at) + '</small></li>';
  }
  function draw() {
    if (!box) return; var l = log(), ul = box.querySelector('.cb-log'), now = JSON.stringify(l); dot(); if (now === sig && ul.firstChild) return; sig = now;
    ul.innerHTML = l.length ? l.map(bubble).join('') : '<li class="hi"><p>' + esc(S.replies().hi || 'พิมพ์ข้อความด้านล่าง หรือเลือกคำถาม') + '</p><div class="pk">' + ['ค่าจัดส่งเท่าไร', 'สั่งซื้ออย่างไร', S.brand().leadTime ? 'กี่วันได้รับสินค้า' : 'ชำระเงินได้ทางใดบ้าง'].map(function (q) { return '<button type="button" data-q>' + q + '</button>'; }).join('') + '</div></li>';
    var last = ul.lastElementChild; ul.scrollTop = l.length && last ? Math.max(0, last.offsetTop - 90) : 0;
    box.querySelector('.cb-who').hidden = !!(window.Member.me() || sent().length);
  }
  // จุดแดงเมื่อร้านตอบแล้วแต่ยังไม่ได้เปิดอ่าน
  function dot() { if (!box) return; var m = sent(); if (isOpen() && m.length) S.set('chatSeen', m[m.length - 1].at); var n = Net.on ? Net.unheard() : 0, f = box.querySelector('.cb-f'); f.classList.toggle('dot', n > 0 && !isOpen()); f.setAttribute('aria-label', n && !isOpen() ? 'แชทกับร้าน ร้านตอบแล้ว' : 'แชทกับร้าน'); }
  function stage() { var s = box.querySelector('.cb-pic'); s.hidden = !pic; s.innerHTML = pic ? '<img src="' + pic + '" alt="รูปที่เลือก"><button type="button" class="ib" data-nopic aria-label="เอารูปออก">' + icon('x', 20) + '</button>' : ''; var ul = box.querySelector('.cb-log'); ul.scrollTop = ul.scrollHeight; }
  function grow() { var t = box.querySelector('textarea'); t.style.height = 'auto'; t.style.height = Math.min(120, t.scrollHeight + 4) + 'px'; }
  function auto(t) {
    var hit = t && Shop.askResult(t, { quiet: true, max: 1 }), a = S.get('chatAuto', []); if (!hit && a.some(function (x) { return !x.q; })) return;
    setTimeout(function () { a.push({ w: 'b', q: hit ? t : '', at: new Date().toISOString() }); S.set('chatAuto', a.slice(-30)); draw(); }, Net.on ? 0 : 700);
  }
  function who() { var m = window.Member.me(), d = S.get('draftOrder', {}); return m ? { name: window.Member.full(m), phone: m.phone } : { name: box.querySelector('#cb-nm').value.trim() || d.name || '', phone: box.querySelector('#cb-ph').value.trim() || d.phone || '' }; }
  function send(t, done) {
    t = t.trim(); if (!t && !pic) return; var go = box.querySelector('.go'), err = box.querySelector('.cb-err'), b = S.brand(); err.textContent = '';
    if (!Net.on) { S.set('chatLog', sent().concat({ w: 'c', t: t, img: pic, at: new Date().toISOString() }).slice(-40)); pic = ''; stage(); draw(); auto(t); if (done) done(); return; }
    if (go.disabled) return; go.disabled = true; var p = who();
    Net.say({ text: t, img: pic || undefined, name: p.name, phone: p.phone }).then(function () { go.disabled = false; pic = ''; stage(); draw(); auto(t); if (done) done(); }, function (x) {
      go.disabled = false; err.textContent = x.status === 429 ? 'ส่งหลายข้อความเกินไป กรุณารอสักครู่' : 'ส่งไม่สำเร็จ กรุณาลองอีกครั้ง' + (b.phone ? ' หรือโทร ' + b.phone : ''); });
  }
  function hear() { Net.hear().then(draw, function () {}); }
  function open(text) {
    mount(); var t = box.querySelector('textarea'); opener = document.activeElement;
    box.classList.add('open'); box.querySelector('.cb-p').hidden = false; box.querySelector('.cb-f').setAttribute('aria-expanded', 'true');
    if (Net.on && !Net.down && !stop) { if (sent().length) hear(); stop = Net.listen(draw); }
    if (text) t.value = text; sig = ''; draw(); grow(); if (text || matchMedia('(hover: hover) and (pointer: fine)').matches) t.focus({ preventScroll: true });
  }
  function close(back) { if (!box || !box.classList.contains('open')) return; box.classList.remove('open'); box.querySelector('.cb-p').hidden = true; var f = box.querySelector('.cb-f'); f.setAttribute('aria-expanded', 'false'); if (stop) { stop(); stop = null; } if (back) (opener && opener.isConnected && opener !== document.body ? opener : f).focus({ preventScroll: true }); }
  // ปุ่ม LINE ขึ้นเมื่อร้านมีไอดี หน้าตัวอย่างวางไว้ให้เห็นตำแหน่ง
  function line() { var u = Shop.lineUrl(S.brand()), t = icon('chat', 24) + '<span>LINE</span>'; return u ? '<a class="ln-f" href="' + esc(u) + '" target="_blank" rel="noopener">' + t + '</a>' : Net.on ? '' : '<button type="button" class="ln-f">' + t + '</button>'; }
  function reset() { if (box) { close(); box.remove(); box = null; } pic = ''; mount(); }
  function mount() {
    if (box) return; var b = S.brand();
    box = document.createElement('div'); box.className = 'cb';
    box.innerHTML = '<section class="cb-p" id="cb-p" aria-label="แชทกับร้าน" hidden><header><h2>แชทกับ ' + esc(b.name) + '</h2><button type="button" class="ib" data-cbx aria-label="ปิดแชท">' + icon('x', 24) + '</button></header><ul class="cb-log" aria-live="polite" tabindex="0" aria-label="ข้อความ"></ul><details class="cb-who"><summary>ฝากชื่อและเบอร์ให้ร้านโทรกลับ</summary><div><input type="text" id="cb-nm" maxlength="60" autocomplete="name" placeholder="ชื่อ" aria-label="ชื่อ"><input type="tel" id="cb-ph" maxlength="16" autocomplete="tel" inputmode="tel" placeholder="เบอร์โทรศัพท์" aria-label="เบอร์โทรศัพท์"></div></details><p class="cb-err" role="alert"></p><div class="cb-pic" hidden></div><form><label class="ib cam" title="แนบรูป"><input type="file" accept="image/png,image/jpeg,image/webp" class="vh" aria-label="แนบรูป">' + icon('camera', 27) + '</label><textarea rows="1" maxlength="1000" placeholder="พิมพ์ข้อความ" aria-label="ข้อความถึงร้าน"></textarea><button class="go">ส่ง</button></form></section>' +
      '<button type="button" class="cb-f" aria-expanded="false" aria-controls="cb-p">' + icon('chat', 24) + '<span>แชทกับร้าน</span></button>' + line();
    document.body.appendChild(box); var t = box.querySelector('textarea');
    box.addEventListener('click', function (e) {
      if (e.target.closest('.cb-f')) { if (box.classList.contains('open')) close(true); else open(); }
      else if (e.target.closest('[data-cbx]')) close(true);
      else if (e.target.closest('[data-nopic]')) { pic = ''; stage(); }
      else if (e.target.closest('[data-q]')) send(e.target.textContent);
      else if (e.target.closest('button.ln-f')) U.toast('<span>ปุ่มนี้จะเปิดแชท LINE ของร้าน เมื่อมีไอดี LINE แล้ว</span>', 4500);
      else if (e.target.closest('.cb-log a') && matchMedia('(max-width: 960px)').matches) close();
    });
    box.querySelector('form').addEventListener('submit', function (e) { e.preventDefault(); send(t.value, function () { t.value = ''; grow(); t.focus(); }); });
    t.addEventListener('input', grow); t.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); box.querySelector('form').requestSubmit(); } });
    box.querySelector('input[type=file]').addEventListener('change', function () { var i = this; U.openImage(i.files[0], function (im, err) { i.value = ''; if (err) return U.toast('<span>' + esc(err) + '</span>'); pic = U.photo(im, 900, 0); if (pic.length > 660000) pic = U.photo(im, 500, 0); stage(); }); });
    dot();
  }
  // มือถือ: เลื่อนลงอ่านสินค้า ปุ่มหลบไปให้ไม่บังข้อความ เลื่อนขึ้นหรืออยู่บนสุดจึงกลับมา (มีข้อความใหม่จะไม่หลบ)
  var lastY = 0;
  window.addEventListener('scroll', function () { var y = Math.max(0, window.scrollY), d = y - lastY; if (Math.abs(d) < 12 && y > 40) return; lastY = y; if (box) box.classList.toggle('away', d > 0 && y > 40); }, { passive: true });
  window.addEventListener('hashchange', function () { lastY = 0; if (box) box.classList.remove('away'); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && isOpen() && box.contains(document.activeElement)) close(true); });
  return { mount: mount, open: open, close: close, reset: reset, dot: dot };
})();
