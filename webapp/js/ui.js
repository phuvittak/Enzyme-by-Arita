/* ของใช้ร่วมกันทุกหน้า: รูปแบบตัวเลข ไอคอน ข้อความแจ้ง กล่องยืนยัน คัดลอก */
window.UI = (function () {
  'use strict';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  // คำที่เบราว์เซอร์มักตัดกลางคำ ให้อยู่บรรทัดเดียวกัน (พบคำอื่นที่ถูกตัด เติมในรายการนี้ได้)
  var KEEP = /(รับประทาน|รักษาโรค|หรือไม่|ภัสร์นลิน|นีโอชายน์|ซีซาดี้|เฟรชชี่คลีน|พาวเดอร์|แคปซูล|ซ่อนเร้น|ผิวพรรณ|และความสะอาด|ครบวงจร|เครื่องยนต์|สัตว์เลี้ยง|สเปรย์|แคตตาล็อก|สต็อก|เอนไซม์|แลคโตบาซิลลัส|โปรตีเอส|อะไมเลส|เซลลูเลส|ยูรีเอส|ไลเปส|อาร์จินีน|กลูตามีน|กัมมันต์|คาโมมายล์|มาสคาร่า|อายไลเนอร์|พาราเบน|พร้อมเพย์|ทำความสะอาด|ความสะอาด|น้ำสะอาด|ส่วนประกอบ|หนังศีรษะ|แผ่นพับ|ตารางราคา|หน้าร้าน|คำสั่งซื้อ|สั่งซื้อ|ค่าจัดส่ง|จัดส่ง|ชำระเงิน|คัดลอก|ที่อยู่)/g;
  function th(s) { return esc(s).replace(KEEP, '<wbr><span class="nb">$1</span>').replace(/<\/span>(?=[ก-ฮเ-ไ])/g, '</span><wbr>'); }
  // ทำแบบเดียวกันกับข้อความที่วาดลงหน้าแล้ว ข้ามช่องกรอก และกล่องที่จัดเรียงลูกเป็นแถว
  function hold(root) {
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), list = [], n;
    while ((n = w.nextNode())) if (n.nodeValue.search(KEEP) > -1) list.push(n);
    list.forEach(function (n) {
      var p = n.parentElement, t = document.createElement('template');
      if (!p || p.closest('.nb,option,textarea,svg,script,style') || /flex|grid/.test(getComputedStyle(p).display)) return;
      t.innerHTML = th(n.nodeValue); n.replaceWith(t.content);
    });
  }
  function baht(n) { return (Math.round((+n || 0) * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
  var ASK = 'สอบถามราคา'; // ข้อความแทนราคา ของสินค้าที่ยังไม่มีราคา
  function price(p) {
    var a = window.Store.priced(p).map(function (v) { return v.price; });
    if (!a.length) return ASK;
    return (p.variants.length > 1 && Math.min.apply(null, a) !== Math.max.apply(null, a) ? 'เริ่ม ' : '') + baht(Math.min.apply(null, a)) + ' บาท';
  }
  var MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  function date(iso) { var d = new Date(iso); return d.getDate() + ' ' + MON[d.getMonth()] + ' ' + (d.getFullYear() + 543); }
  // เวลาไทยเสมอ ไม่ว่าเครื่องตั้งเขตเวลาไว้ที่ไหน stamp('2027-01-01T16:32:05.000Z') = ละเอียดถึงวินาที stamp('2027-01-01T23:32') = เวลาที่อ่านจากสลิป เป็นเวลาไทยอยู่แล้ว
  function stamp(t) {
    var z = /Z$/.test(t), d = z ? new Date(+new Date(t) + 252e5).toISOString() : String(t), day = +d.slice(8, 10) + ' ' + MON[+d.slice(5, 7) - 1] + ' ' + (+d.slice(0, 4) + 543);
    return d.length < 16 ? day : day + ' เวลา ' + d.slice(11, z ? 19 : 16) + ' น.';
  }
  function dateTime(iso) { var d = new Date(iso), n = function (x) { return ('0' + x).slice(-2); }; return date(iso) + ' ' + n(d.getHours()) + ':' + n(d.getMinutes()); }

  var P = {
    home: '<path d="M4 11.500 12 4l8 7.500V20h-5.500v-5.500h-5V20H4z"/>',
    shelf: '<path d="M3 10h18M3 20h18M6 10V5h4v5M13 10V3h4v7M7 20v-5h3v5M14 20v-6h4v6"/>',
    ask: '<path d="M4 5h16v11h-8l-5 4v-4H4z"/><path d="M9.800 8.600c.3-1.200 1.200-1.800 2.300-1.800 1.300 0 2.300.8 2.300 2 0 1.700-2.300 1.700-2.300 3.200M12.100 13.700v.1"/>',
    chat: '<path d="M4 5h16v11h-8l-5 4v-4H4z"/><path d="M8.300 10.500h.1M12 10.500h.1M15.700 10.500h.1"/>',
    bill: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
    cart: '<path d="M3 5h3l2 11h10l2.500-8H7"/><circle cx="9.500" cy="19.500" r="1.400"/><circle cx="16.500" cy="19.500" r="1.400"/>',
    search: '<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500"/>',
    x: '<path d="m6 6 12 12M18 6 6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
    trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>', copy: '<path d="M9 9h11v11H9z"/><path d="M5 15H4V4h11v1"/>',
    check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>', phone: '<path d="M6 4h4l1.500 4.500L9 10.500c1 2 2.500 3.500 4.500 4.500l2-2.500L20 14v4c0 1.500-1 2-2 2C10.500 20 4 13.500 4 6c0-1 .5-2 2-2z"/>',
    pin: '<path d="M12 21c4-5 6.500-8 6.500-11.500a6.500 6.500 0 0 0-13 0C5.500 13 8 16 12 21z"/><circle cx="12" cy="9.500" r="2.200"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', chart: '<path d="M4 20h16M7 20v-7M12 20V6M17 20v-10"/>', box: '<path d="M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9"/>',
    users: '<circle cx="9" cy="8.500" r="3.200"/><path d="M3 20c0-3.500 2.700-5.500 6-5.500s6 2 6 5.500M16 5.500a3 3 0 0 1 0 6M17 14.500c2.500.5 4 2.500 4 5.500"/>',
    paint: '<path d="M4 4h13v6H4zM17 7h3v5h-8v3M10.500 15h3v6h-3z"/>', gear: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.1M4 12h.1M4 18h.1"/>', next: '<path d="m9 5 7 7-7 7"/>', prev: '<path d="m15 5-7 7 7 7"/>',
    truck: '<path d="M3 6h11v11H3zM14 10h4l3 3.500V17h-7"/><circle cx="7" cy="18" r="1.800"/><circle cx="17" cy="18" r="1.800"/>', clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.500V12l3 2"/>',
    eye: '<path d="M2.500 12C5 7.500 8.300 5.500 12 5.500s7 2 9.500 6.500c-2.500 4.500-5.800 6.500-9.500 6.500S5 16.500 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>',
    todo: '<circle cx="12" cy="12" r="8.500"/>', okay: '<circle cx="12" cy="12" r="8.500"/><path d="m8 12.300 2.800 2.800L16 9.500"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4.500 20.500c.4-4.300 3.300-6.500 7.500-6.500s7.100 2.200 7.500 6.500"/>', grid: '<path d="M4 4h6.500v6.500H4zM13.500 4H20v6.500h-6.500zM4 13.500h6.500V20H4zM13.500 13.500H20V20h-6.500z"/>',
    down: '<path d="M12 4v11m0 0 4.500-4.500M12 15l-4.500-4.500M4.500 19.500h15"/>',
    send: '<path d="M20 4 10.500 13.500M20 4l-6 16-3.500-6.500L4 10z"/>', more: '<path d="M5 12h.1M12 12h.1M19 12h.1" stroke-width="3.200"/>',
    camera: '<path d="M4 8h4l1.500-2.500h5L16 8h4v11H4z"/><circle cx="12" cy="13" r="3.300"/>', back: '<path d="M10 6 4 12l6 6M4 12h16"/>', store: '<path d="M4 10v10h16V10M3 10l2-6h14l2 6zM10 20v-6h4v6"/>'
  };
  function icon(n, size) { return '<svg class="i" width="' + (size || 22) + '" height="' + (size || 22) + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + (P[n] || '') + '</svg>'; }

  // ตราร้านชั่วคราว: ป้ายทรงฉลาก K5 กับตัวอักษรแรกของชื่อ หรือโลโก้ที่อัปโหลด
  function firstLetter(name) { var m = String(name).replace(/^(ร้าน|บริษัท)\s*/, '').match(/[A-Za-z0-9\u0E01-\u0E2E]/); return m ? m[0].toUpperCase() : 'ร'; }
  function mark(b, size) {
    if (b.logo) return '<img class="mark" src="' + esc(b.logo) + '" alt="" width="' + size + '" height="' + size + '">';
    return '<svg class="mark" width="' + size + '" height="' + size + '" viewBox="0 0 44 44" aria-hidden="true"><path class="m2" d="M3 2h38v26c0 7.500-7.500 11.500-19 14C10.500 39.500 3 35.500 3 28z"/><path class="m1" d="M5.800 4.800h32.400v23c0 5.800-6.100 9.100-16.200 11.300C11.900 36.900 5.800 33.600 5.800 27.800z"/><text x="22" y="28" text-anchor="middle">' + esc(firstLetter(b.name)) + '</text></svg>';
  }

  var toastBox, toastTimer;
  function toast(html, ms) {
    if (!toastBox) { toastBox = document.createElement('div'); toastBox.className = 'toast'; toastBox.setAttribute('role', 'status'); toastBox.setAttribute('popover', 'manual'); document.body.appendChild(toastBox); }
    toastBox.innerHTML = html; clearTimeout(toastTimer);
    // เปิดเป็น popover เพื่อให้อยู่เหนือกล่องที่เปิดค้างอยู่
    if (toastBox.showPopover) { if (toastBox.matches(':popover-open')) toastBox.hidePopover(); toastBox.showPopover(); }
    void toastBox.offsetWidth; toastBox.classList.add('on');
    toastTimer = setTimeout(function () { toastBox.classList.remove('on'); }, ms || 3200);
  }

  function hush() { if (toastBox) toastBox.classList.remove('on'); }

  // กล่องในหน้าเว็บ (แทน alert / confirm)
  function dialog(o) {
    var d = document.createElement('dialog'), last = document.activeElement;
    d.className = 'dlg ' + (o.cls || ''); d.setAttribute('aria-label', o.title); if (o.key) d.dataset.key = o.key;
    d.innerHTML = '<div class="dlg-h"><h2>' + esc(o.title) + '</h2><button type="button" class="ib" data-x aria-label="ปิด">' + icon('x') + '</button></div><div class="dlg-b">' + o.body + '</div>' + (o.foot ? '<div class="dlg-f">' + o.foot + '</div>' : '');
    document.body.appendChild(d); hold(d);
    function close() { if (d.open) d.close(); }
    d.addEventListener('close', function () { d.remove(); if (o.onClose) o.onClose(); if (last && last.isConnected) last.focus({ preventScroll: true }); });
    d.addEventListener('click', function (e) { if (e.target === d || e.target.closest('[data-x]')) close(); });
    if (d.showModal) d.showModal(); else d.setAttribute('open', '');
    if (o.init) o.init(d, close);
    return { el: d, close: close };
  }
  function closeAll() { document.querySelectorAll('dialog.dlg').forEach(function (d) { if (d.open) d.close(); }); }
  function confirm(o) {
    return new Promise(function (yes) {
      var ok = false;
      dialog({ title: o.title, cls: 'small', body: '<p>' + esc(o.text) + '</p>', foot: '<button type="button" class="btn ghost" data-x>' + esc(o.no || 'ยกเลิก') + '</button><button type="button" class="btn ' + (o.danger ? 'danger' : '') + '" data-ok>' + esc(o.yes) + '</button>',
        init: function (d, close) { d.querySelector('[data-ok]').addEventListener('click', function () { ok = true; close(); }); }, onClose: function () { yes(ok); } });
    });
  }

  // กฎของร้าน: ทุกปุ่มลบถามยืนยันหนึ่งครั้ง และบอกว่าจะลบอะไร (ยกเว้นเอาของออกจากตะกร้า)
  function sure(title, text, yes, go) { confirm({ title: title, text: text, yes: yes, danger: true }).then(function (y) { if (y) go(); }); }

  // คัดลอก ถ้าเบราว์เซอร์ไม่ยอม เปิดกล่องข้อความให้กดค้างคัดลอกเอง
  function copyText(text, done) {
    function manual() { dialog({ title: 'คัดลอกข้อความนี้', body: '<p>กดค้างที่ข้อความ เลือกทั้งหมด แล้วคัดลอก</p><textarea id="copy-box" rows="12" readonly>' + esc(text) + '</textarea>', init: function (d) { var t = d.querySelector('textarea'); t.focus(); t.select(); } }); }
    if (!navigator.clipboard || !navigator.clipboard.writeText) return manual();
    navigator.clipboard.writeText(text).then(function () { toast(icon('check') + '<span>' + esc(done || 'คัดลอกแล้ว') + '</span>'); }, manual);
  }

  // ---------- ภาพที่อัปโหลด ----------
  function openImage(file, cb) {
    if (!file || !/^image\/(png|jpe?g|webp|gif)$/.test(file.type)) return cb(null, 'ใช้ไฟล์ภาพ JPG, PNG หรือ WebP');
    var url = URL.createObjectURL(file), im = new Image();
    im.onload = function () { cb(im); URL.revokeObjectURL(url); };
    im.onerror = function () { URL.revokeObjectURL(url); cb(null, 'เปิดภาพนี้ไม่ได้ กรุณาลองไฟล์อื่น'); };
    im.src = url;
  }
  function toCanvas(im, max) {
    var k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
    c.getContext('2d', { willReadFrequently: true }).drawImage(im, 0, 0, c.width, c.height); return c;
  }
  // ลบพื้นหลังสีเรียบ: ไล่จากขอบภาพเข้าไปเท่าที่สียังใกล้สีพื้น (level 0 = ไม่ลบ, ยิ่งมากยิ่งลบกว้าง)
  function clearBackground(c, level) {
    var w = c.width, h = c.height, g = c.getContext('2d'), im = g.getImageData(0, 0, w, h), d = im.data, i, x, y, tol = level * level;
    var edge = [[], [], []]; function sample(p) { for (var k = 0; k < 3; k++) edge[k].push(d[p * 4 + k]); }
    for (x = 0; x < w; x++) { sample(x); sample((h - 1) * w + x); } for (y = 0; y < h; y++) { sample(y * w); sample(y * w + w - 1); }
    var bg = edge.map(function (a) { a.sort(function (m, n) { return m - n; }); return a[a.length >> 1]; });
    function far(p) { var r = d[p * 4] - bg[0], s = d[p * 4 + 1] - bg[1], t = d[p * 4 + 2] - bg[2]; return (r * r + s * s + t * t) / 3; }
    var gone = new Uint8Array(w * h), stack = [];
    function visit(p) { if (!gone[p] && far(p) <= tol) { gone[p] = 1; stack.push(p); } }
    for (x = 0; x < w; x++) { visit(x); visit((h - 1) * w + x); } for (y = 0; y < h; y++) { visit(y * w); visit(y * w + w - 1); }
    while (stack.length) { i = stack.pop(); x = i % w; if (x) visit(i - 1); if (x < w - 1) visit(i + 1); if (i >= w) visit(i - w); if (i < w * (h - 1)) visit(i + w); }
    for (i = 0; i < w * h; i++) {
      if (gone[i]) { d[i * 4 + 3] = 0; continue; }
      x = i % w; // ขอบที่ติดพื้นหลังให้โปร่งบางส่วน จะได้ไม่เป็นหยัก
      if ((x && gone[i - 1]) || (x < w - 1 && gone[i + 1]) || (i >= w && gone[i - w]) || (i < w * (h - 1) && gone[i + w])) d[i * 4 + 3] = Math.min(255, 90 + far(i) / (tol * 3 + 1) * 165);
    }
    g.putImageData(im, 0, 0); return c;
  }
  function trim(c) {
    var w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data, l = w, r = -1, t = h, b = -1;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 24) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y; }
    if (r < 0 || (l === 0 && t === 0 && r === w - 1 && b === h - 1)) return c;
    var o = document.createElement('canvas'); o.width = r - l + 1; o.height = b - t + 1; o.getContext('2d').drawImage(c, -l, -t); return o;
  }
  function photo(im, max, level) {
    var c = toCanvas(im, max); if (level > 0) clearBackground(c, level); c = trim(c);
    var out = c.toDataURL('image/webp', .86);
    return out.indexOf('data:image/webp') === 0 ? out : c.toDataURL('image/png'); // Safari ยังเขียน WebP ไม่ได้
  }
  // ภาพถ่ายทั้งใบ เช่น สลิป ไม่ตัดขอบ ย่อจนไม่เกินขนาดที่ส่งได้
  function shrink(im, max, limit) {
    var out, n = 0; do { var c = toCanvas(im, max), g = c.getContext('2d'); g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); out = c.toDataURL('image/jpeg', .82); max = Math.round(max * .8); } while (out.length > limit && ++n < 8); return out;
  }
  return { shrink: shrink, esc: esc, th: th, hold: hold, ASK: ASK, baht: baht, price: price, date: date, dateTime: dateTime, stamp: stamp, icon: icon, mark: mark, toast: toast, hush: hush, dialog: dialog, closeAll: closeAll, confirm: confirm, sure: sure, copyText: copyText, openImage: openImage, photo: photo, MON: MON };
})();
