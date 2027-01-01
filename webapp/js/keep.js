/* หน้าที่เปิดค้างไว้ใน Claude จะโหลดใหม่เองเมื่อมีเวอร์ชันใหม่
   ไฟล์นี้จำหน้าที่ดูอยู่ กล่องที่เปิด และช่องที่พิมพ์ค้าง แล้วใส่คืนให้ เปิดเว็บที่อื่นไฟล์นี้ไม่ทำอะไร */
window.Keep = (function () {
  'use strict';
  var S = window.Store, typed = {}, SKIP = /^(p-ppid|p-bkn|rs|copy-box)$/; // เลขพร้อมเพย์ เลขบัญชี และข้อมูลสำรอง ไม่ส่งข้าม
  function el(id) { return document.getElementById(id); }
  function val(e) { return /checkbox|radio/.test(e.type) ? e.checked : e.value; }
  document.addEventListener('input', function (e) { var t = e.target; if (t.id && !/file|password/.test(t.type) && !/password/.test(t.autocomplete) && !SKIP.test(t.id)) typed[t.id] = val(t); }, true);

  function state() {
    var d = document.querySelector('dialog.dlg[data-key]'), a = document.activeElement, mem = S.isPersistent() ? null : S.carry();
    if (mem && mem.brand) delete mem.brand.pay;
    return {
      page: location.hash.slice(1), y: Math.round(window.scrollY), box: d ? d.dataset.key : '', focus: a && a.id && a.id !== 'main' ? a.id : '',
      typed: Object.keys(typed).filter(function (id) { var e = el(id); return e && val(e) === typed[id]; }).map(function (id) { return [id, typed[id]]; }),
      // เครื่องที่ห้ามเว็บเก็บข้อมูล ตะกร้าและออเดอร์อยู่ในหน่วยความจำ ต้องพาข้ามไปด้วย
      mem: mem
    };
  }

  function put(id, v) {
    var e = el(id), more = /^v\d+-/.test(id) && document.querySelector('.dlg [data-act=addv]');
    for (var i = 0; !e && more && i < 20; i++) { more.click(); e = el(id); }
    if (!e || val(e) === v) return;
    if (v === !!v) { e.click(); return; }
    var was = e.value; e.value = v; if (e.value !== v) { e.value = was; return; }
    ['input', 'change'].forEach(function (n) { e.dispatchEvent(new Event(n, { bubbles: true })); });
  }
  function fill(s) {
    if (s.box) (s.box === 'chat' ? window.ChatBox.open : window.Admin.open)(s.box === 'chat' ? '' : s.box);
    (s.typed || []).forEach(function (x) { put(x[0], x[1]); });
    if (s.focus && el(s.focus)) el(s.focus).focus({ preventScroll: true });
    window.scrollTo(0, s.y || 0);
  }
  function restore(s) {
    if (!s || typeof s.page !== 'string') return;
    if (s.mem) { S.adopt(s.mem); window.App.brandChanged(); window.App.refresh(); }
    if (s.page === location.hash.slice(1)) return fill(s);
    window.addEventListener('hashchange', function () { fill(s); }, { once: true });
    location.hash = '#' + s.page;
  }

  function start() {
    var hot = window.claude && window.claude.hot; if (!hot) return;
    if (hot.snapshot) hot.snapshot(state);
    if (hot.ready) hot.ready(restore); else restore(hot.data);
  }
  return { start: start };
})();
