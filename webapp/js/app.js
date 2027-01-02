/* เปลี่ยนหน้า หัวเว็บ ท้ายเว็บ และปุ่มที่ใช้ร่วมกันทุกหน้า */
window.App = (function () {
  'use strict';
  var S = window.Store, U = window.UI, Shop = window.Shop, Admin = window.Admin, Net = window.Net, esc = U.esc, icon = U.icon;
  var main = document.getElementById('main'), top = document.getElementById('top'), bottom = document.getElementById('bottom');
  var cleanup = null, mode = '', spots = {}, here = '', viaClick = false;

  function hash() { try { return decodeURIComponent(location.hash.slice(1)); } catch (e) { return ''; } }

  var PAGES = { cart: Shop.cart, checkout: Shop.checkout, cats: Shop.catPage, login: window.Member.login, register: window.Member.register, forgot: window.Member.forgot, privacy: window.Member.privacy, track: Shop.track, help: Shop.help, contact: Shop.help };
  // เว็บจริงต้องเข้าสู่ระบบก่อน หน้าเข้าสู่ระบบใช้โครงเดียวกับหน้าร้าน
  function locked(h) { return Net.on && !S.inside() && /^admin(-|$)/.test(h); }
  function view(h) {
    if (/^admin(-|$)/.test(h)) return locked(h) ? Net.gate(h.slice(6)) : Admin.page(h.slice(6));
    if (!h || h === 'home') return Shop.home();
    if (h === 'shop' || h.indexOf('shop-') === 0) return Shop.shop(h.slice(5));
    if (h.indexOf('p-') === 0) return Shop.product(h.slice(2));
    if (h.indexOf('order-') === 0) return Shop.order(h.slice(6));
    if (h.indexOf('pay-') === 0) return Shop.pay(h.slice(4));
    if (h.indexOf('mail-') === 0) return window.Member.newMail(h.slice(5));
    if (h.indexOf('reset-') === 0) return window.Member.reset(h.slice(6));
    if (/^account(-|$)/.test(h)) return window.Account.page(h.slice(8));
    return (Object.prototype.hasOwnProperty.call(PAGES, h) ? PAGES[h] : Shop.notFound)();
  }

  // ---------- แบรนด์ ----------
  function paint() {
    var b = S.brand(), t = window.THEMES[b.theme] || window.THEMES.k5, root = document.documentElement, r = root.style, sun = getComputedStyle(root).getPropertyValue('--sun').trim();
    r.setProperty('--ink', t.ink); r.setProperty('--ink2', t.ink2); r.setProperty('--deep', t.deep);
    document.querySelector('link[rel=icon]').href = b.logo || 'data:image/svg+xml,' + encodeURIComponent(U.mark(b, 64).replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"').replace('class="m1"', 'fill="' + t.ink + '"').replace('class="m2"', 'fill="' + sun + '"').replace('<text', '<text font-family="sans-serif" font-weight="700" font-size="20" fill="#fff"'));
  }

  // ---------- โครงหน้า ----------
  var NAV = [['home', 'หน้าแรก'], ['shop', 'สินค้า'], ['cats', 'หมวดหมู่'], ['track', 'ติดตามคำสั่งซื้อ']];
  function section(h) { return !h || h === 'home' ? 'home' : /^(shop|p-)/.test(h) ? 'shop' : h === 'cats' ? 'cats' : /^(cart|checkout)/.test(h) ? 'cart' : /^(track|order|pay-|account-orders)/.test(h) ? 'track' : /^(help|contact)/.test(h) ? 'help' : ''; }
  function shell() {
    var b = S.brand(), n = S.cartCount() || '';
    if (mode === 'admin') { top.innerHTML = Admin.head(); bottom.innerHTML = ''; return; }
    top.innerHTML = (b.draft ? '<div class="draft"><div class="wrap"><span>ฉบับร่าง<span class="lg"> ชื่อร้านและโลโก้เป็นแบบชั่วคราว</span></span><a href="#admin-brand">ตั้งชื่อร้าน</a></div></div>' : '') +
      '<header class="top"><div class="wrap"><a class="logo" href="#home">' + U.mark(b, b.logo ? 54 : 40) + '<span>' + esc(b.name) + '</span></a><nav aria-label="เมนูหลัก">' + NAV.map(function (x) { return '<a href="#' + x[0] + '" data-nav="' + x[0] + '">' + x[1] + '</a>'; }).join('') + '</nav><div class="tools"><a class="ib" href="#cart" aria-label="ตะกร้า"><span>' + icon('cart', 27) + '</span><span class="cnt" data-count>' + n + '</span></a>' + window.Member.button() + '</div></div></header>';
    var c = Shop.contacts(b);
    bottom.innerHTML = '<footer class="foot"><div class="stripe" aria-hidden="true"></div><div class="wrap"><div><a class="logo" href="#home">' + U.mark(b, b.logo ? 72 : 46) + '<span>' + esc(b.name) + '</span></a>' + (b.th ? '<p style="margin:8px 0 0">' + esc(b.th) + '</p>' : '') + (b.tagline ? '<p style="margin:4px 0 10px">' + esc(b.tagline) + '</p>' : '') + '<ul>' + c.map(function (x) { var t = icon(x.i, 20) + '<span class="ct">' + esc(x.text) + '</span>'; return '<li>' + (x.href ? '<a href="' + esc(x.href) + '">' + t + '</a>' : '<span>' + t + '</span>') + '</li>'; }).join('') + '</ul></div>' +
      '<nav aria-label="เมนูท้ายเว็บ"><h3>เมนู</h3><ul>' + NAV.map(function (x) { return '<li><a href="#' + x[0] + '">' + x[1] + '</a></li>'; }).join('') + '<li><a href="#cart">ตะกร้า</a></li></ul></nav>' +
      '<nav aria-label="ช่วยเหลือ"><h3>ช่วยเหลือ</h3><ul><li><a href="#help">คำถามที่พบบ่อย</a></li><li><button type="button" class="fl" data-chat="">แชทกับร้าน</button></li><li><a href="' + (window.Member.me() ? '#account">บัญชีของฉัน' : '#login">เข้าสู่ระบบ') + '</a></li></ul></nav>' +
      '<div class="end"><span>' + U.th('ผลิตภัณฑ์เสริมอาหารไม่มีผลในการป้องกัน หรือรักษาโรค') + '</span><a href="#privacy">ความเป็นส่วนตัว</a>' + '</div></div></footer>' +
      '<nav class="tabs" aria-label="เมนูล่าง">' + [['home', 'home', 'หน้าแรก'], ['shop', 'shelf', 'สินค้า'], ['cats', 'grid', 'หมวดหมู่'], ['track', 'bill', 'ติดตามคำสั่งซื้อ']].map(function (x) { return '<a href="#' + x[0] + '" data-nav="' + x[0] + '">' + icon(x[1], 25) + '<span>' + x[2] + '</span></a>'; }).join('') + '</nav>';
  }
  function marks() {
    var s = section(here);
    document.querySelectorAll('[data-nav]').forEach(function (a) { if (a.dataset.nav === s) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  }

  // ---------- แสดงหน้า ----------
  // แถวสินค้าที่เลื่อนด้านข้าง: เมื่อแถวใกล้เข้าจอให้โหลดภาพครบทั้งแถว ภาพจะไม่ว่างตอนเลื่อนไปดู
  var near = 'IntersectionObserver' in window && new IntersectionObserver(function (list) {
    list.forEach(function (x) { if (x.isIntersecting) { near.unobserve(x.target); x.target.querySelectorAll('img').forEach(function (i) { i.loading = 'eager'; }); } });
  }, { rootMargin: '500px 0px' });
  function render(keep) {
    var h = hash(), m = /^admin(-|$)/.test(h) && !locked(h) ? 'admin' : 'shop', y = window.scrollY, v;
    if (cleanup) { cleanup(); cleanup = null; }
    v = view(h);
    if (m !== mode) { mode = m; document.body.dataset.mode = m; shell(); }
    // ใส่ root ใหม่ทุกครั้ง ปุ่มของหน้าเก่าจะได้ไม่ทำงานซ้อน
    var root = document.createElement('div'); root.className = 'view'; root.innerHTML = v.html;
    main.replaceChildren(root); U.hold(root); here = h; marks();
    if (near) { near.disconnect(); root.querySelectorAll('.row').forEach(function (r) { near.observe(r); }); }
    if (mode === 'admin') Admin.marks(h.slice(6));
    var b = S.brand(), site = b.name === window.BRAND.name ? b.web : b.name; document.title = h && h !== 'home' ? v.title + ' · ' + site : site;
    if (v.after) cleanup = v.after(root) || null;
    if (keep) window.scrollTo(0, y);
    return root;
  }
  // วาดหน้าเดิมใหม่ แล้วคืนโฟกัสที่ปุ่มเดิม
  function refresh(sel) {
    var a = document.activeElement, id = sel || (a && a.id ? '#' + CSS.escape(a.id) : ''), root = render(true), f = id && root.querySelector(id);
    if (f) f.focus({ preventScroll: true }); else if (sel) { var h1 = root.querySelector('h1'); if (h1) h1.focus({ preventScroll: true }); }
  }
  function onHash() {
    var h = hash(); if (h === 'main') return;
    U.closeAll(); if (/^(cart|checkout|order)/.test(h)) U.hush(); render(false);
    if (h === 'contact') { var c = document.getElementById('contact'); if (c) c.scrollIntoView(); }
    else window.scrollTo(0, viaClick ? 0 : spots[h] || 0);
    var h1 = main.querySelector('h1'); (h1 && h1.hasAttribute('tabindex') ? h1 : main).focus({ preventScroll: true });
    viaClick = false;
  }

  // ---------- ปุ่มที่ใช้ทุกหน้า ----------
  document.addEventListener('click', function (e) {
    var t = e.target, a = t.closest('a[href^="#"]');
    if (t.closest('[data-skip]')) { e.preventDefault(); main.focus(); main.scrollIntoView(); return; }
    if (a) { spots[here] = window.scrollY; viaClick = true; if (a.getAttribute('href').slice(1) === (here || 'home')) { window.scrollTo(0, 0); viaClick = false; } return; }
    var b = t.closest('button'); if (!b) return;
    if (b.dataset.add) { var k = b.dataset.add.split('/'); Shop.add(k[0], k[1], 1); }
    else if ('chat' in b.dataset) { U.closeAll(); window.ChatBox.open(b.dataset.chat); }
    else if (b.dataset.copy) U.copyText(b.dataset.copy);
    else if (b.dataset.copyorder) { var o = S.seen(b.dataset.copyorder) || S.order(b.dataset.copyorder); if (o) U.copyText(S.orderText(o), 'คัดลอกสรุปคำสั่งซื้อแล้ว'); }
    else if ('gosearch' in b.dataset) { spots[here] = window.scrollY; viaClick = true; if (section(here) === 'shop' && document.getElementById('q')) document.getElementById('q').focus(); else { go('shop'); setTimeout(function () { var q = document.getElementById('q'); if (q) q.focus(); }, 60); } }
  });
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (f.matches('[data-search]')) { e.preventDefault(); Shop.list.q = f.elements.q.value; go('shop'); }
    if (f.matches('[data-ask]')) {
      e.preventDefault(); var q = f.elements.q.value.trim(), out = main.querySelector('#hits');
      out.innerHTML = q ? Shop.askResult(q) : '';
    }
  });
  function go(h) { viaClick = true; if (location.hash === '#' + h) onHash(); else location.hash = '#' + h; }

  window.addEventListener('hashchange', onHash);
  window.addEventListener('cart', function () {
    document.querySelectorAll('[data-count]').forEach(function (c) { c.textContent = S.cartCount() || ''; c.classList.remove('hop'); void c.offsetWidth; c.classList.add('hop'); });
  });
  // แท็บอื่นแก้ข้อมูล: วาดใหม่ถ้าไม่ได้กำลังพิมพ์อยู่
  window.addEventListener('store:remote', function () { var a = document.activeElement; if (a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)) return; paint(); shell(); marks(); refresh(); });

  // จุดบนปุ่มแชทเมื่อร้านตอบแล้วแต่ยังไม่ได้เปิดอ่าน
  function chatDot() { window.ChatBox.dot(); }
  function brandChanged() { paint(); shell(); marks(); if (mode === 'admin') Admin.marks(here.slice(6)); }
  function start() { paint(); mode = ''; render(false); if (hash() === 'contact') document.getElementById('contact').scrollIntoView(); }

  return { chatDot: chatDot, start: start, refresh: refresh, go: go, brandChanged: brandChanged };
})();
window.App.start(); window.ChatBox.mount();
if (window.Net.on && !window.Net.down && window.Store.get('chatLog', []).length) window.Net.hear().then(window.App.chatDot, function () {});
window.Keep.start();
