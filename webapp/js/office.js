/* หลังบ้านส่วนที่สอง: รอบสั่งซื้อจากร้านต้นทาง บัญชี คำตอบอัตโนมัติ และทีมงาน ใช้เครื่องมือร่วมกับ js/admin.js (Admin.kit) */
window.Office = (function () {
  'use strict';
  var S = window.Store, U = window.UI, Shop = window.Shop, Net = window.Net, K = window.Admin.kit, esc = U.esc, baht = U.baht, icon = U.icon;
  function key(i) { return i.pid + '/' + i.vid; }
  function table(head, rows) { return '<div class="tw"><table class="tb"><thead><tr>' + head.map(function (h) { return '<th' + (h[0] === '>' ? ' class="r"' : '') + '>' + h.replace('>', '') + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div>'; }
  function toast(t) { U.toast(icon('check') + '<span>' + t + '</span>'); }
  function num(x) { x = String(x).replace(/,/g, '').trim(); return x === '' || !isFinite(+x) ? null : +x; }
  function full(i) { return i.name + (i.label ? ' ' + i.label : ''); }
  function source(id) { return S.book().sources.find(function (s) { return s.id === id; }); }

  // ---------- รอบสั่งซื้อ ----------
  // ใบที่ชำระแล้วเลือกไว้ให้เอง ใบที่ยังไม่ชำระร้านเลือกเพิ่มได้ เพราะของต้องจ่ายเงินให้ต้นทางก่อน
  var pick = {};
  function waiting() {
    var used = {}; S.book().rounds.forEach(function (r) { r.orders.forEach(function (id) { used[id] = 1; }); });
    return S.orders().filter(function (o) { return !used[o.id] && /^(new|paid|packing)$/.test(o.status) && !S.checking(o); });
  }
  function on(o) { return o.id in pick ? pick[o.id] : o.status !== 'new' || o.pay === 'cod'; }
  // ราคาส่งขึ้นกับจำนวนที่สั่งรวมกันในรอบ ร้านเลือกช่องเองได้หากต้นทางคิดอีกแบบ
  var step = '';
  function total(list) {
    var m = {}, out = []; list.forEach(function (o) { o.items.forEach(function (i) { var k = key(i), x = m[k]; if (!x) out.push(x = m[k] = { pid: i.pid, vid: i.vid, name: i.name, label: i.label, qty: 0, n: 0, cost: costNow(i) }); x.qty += i.qty; x.n++; }); });
    var at0 = stepNow(out); out.forEach(function (i) { var c = S.costAt(key(i), at0); if (c != null) i.cost = +c; });
    var at = {}; S.products(true).forEach(function (p, n) { at[p.id] = n; }); return out.sort(function (a, b) { return (at[a.pid] - at[b.pid]) || (a.vid < b.vid ? -1 : 1); });
  }
  function stepNow(items) { return step === '' ? S.stepOf(pieces(items)) : +step; }
  function stepPick(items) {
    if (!S.hasTiers()) return ''; var n = pieces(items), name = function (s) { return 'ราคาส่ง -' + s.off + '% (' + s.from + ' ชิ้นขึ้นไป)'; };
    return '<div class="f stp"><label for="b-step">ช่องราคาส่งที่ใช้คิดต้นทุน</label><select id="b-step"><option value="">ตามจำนวนรวมในรอบ: -' + S.STEPS[S.stepOf(n)].off + '%</option>' + S.STEPS.map(function (s, k) { return '<option value="' + k + '"' + (step === String(k) ? ' selected' : '') + '>' + name(s) + '</option>'; }).join('') + '</select>' + (n < S.STEPS[0].from ? '<span class="hint">รอบนี้มี ' + n + ' ชิ้น ราคาส่งเริ่มที่ ' + S.STEPS[0].from + ' ชิ้น ต้นทุนจริงอาจสูงกว่านี้</span>' : '') + '</div>';
  }
  function costNow(i) { var v = S.variant(S.product(i.pid), i.vid); return v && v.cost != null && v.cost !== '' ? +v.cost : i.cost == null ? null : i.cost; }
  function pieces(items) { return items.reduce(function (n, i) { return n + i.qty; }, 0); }
  function listText(items) { return ['รายการสั่งซื้อ ' + U.date(new Date().toISOString())].concat(items.map(function (i, n) { return (n + 1) + ') ' + full(i) + ' จำนวน ' + i.qty; }), ['รวม ' + pieces(items) + ' ชิ้น']).join('\n'); }
  // รายการแยกตามลูกค้า ใช้ได้ทั้งตอนแพ็กเองและส่งให้ต้นทางส่งถึงลูกค้า ไม่มีราคาและต้นทุน
  function packText(list) { return list.map(function (o, n) { return [(n + 1) + ') ' + o.customer.name + ' โทร ' + K.phoneText(o.customer.phone), K.addressOf(o)].concat(o.items.map(function (i) { return '- ' + full(i) + ' × ' + i.qty; }), o.note ? ['หมายเหตุ ' + o.note] : [], ['เลขคำสั่งซื้อ ' + o.id]).join('\n'); }).join('\n\n'); }
  function sumRows(items) { return items.map(function (i) { return '<tr><td><b>' + esc(i.name) + '</b><br><small>' + esc(i.label) + '</small></td><td class="r"><b class="big">' + i.qty + '</b></td><td class="r">' + (i.n || '') + '</td><td class="r">' + (i.cost == null ? 'ยังไม่ใส่' : baht(i.cost)) + '</td><td class="r">' + (i.cost == null ? '' : baht(i.cost * i.qty)) + '</td></tr>'; }); }

  function buy() {
    var w = waiting(), slips = S.orders().filter(S.checking).length, rounds = S.book().rounds;
    return { title: 'รอบสั่งซื้อ', html: K.headline('รอบสั่งซื้อ', 'รวมจำนวนที่ลูกค้าสั่ง แล้วสั่งจากร้านต้นทางทีเดียว') +
      (slips ? '<p class="note warn">มี ' + slips + ' คำสั่งซื้อที่แนบสลิปแล้วแต่ยังไม่ได้ตรวจเงินเข้า จะรวมในรอบนี้ได้หลังกดเงินเข้าแล้วที่ <a href="#admin-orders">หน้าคำสั่งซื้อ</a></p>' : '') + '<section class="pn" id="sumbox"></section>' +
      (w.length ? '<section class="pn" style="margin-top:20px"><h2>คำสั่งซื้อที่รวมในรอบนี้</h2><p class="hint">เลือกใบที่ชำระเงินแล้วให้เอง ใบที่ยังไม่ชำระให้ติ๊กเพิ่มได้</p><ul class="cks pk2">' + w.map(function (o) { return '<li><label class="ck"><input type="checkbox" data-o="' + esc(o.id) + '"' + (on(o) ? ' checked' : '') + '><span><b>' + esc(o.customer.name) + '</b> <span class="st ' + o.status + '">' + S.orderLabel(o) + '</span><small>' + esc(o.id) + ' ' + o.items.map(function (i) { return esc(full(i)) + ' × ' + i.qty; }).join(', ') + '</small></span></label></li>'; }).join('') + '</ul></section>' : '') +
      '<h2 class="sec">รอบที่สั่งแล้ว</h2>' + (rounds.length ? '<ul class="ol">' + rounds.map(function (r) { var c = S.roundCost(r), s = source(r.source); return '<li><button type="button" class="or" data-act="open" data-id="' + esc(r.id) + '"><span class="o1"><b>' + U.date(r.at) + '</b><small>' + r.orders.length + ' คำสั่งซื้อ</small></span><span class="o2"><b>' + esc(s ? s.name : 'ร้านต้นทาง') + '</b><small>' + pieces(r.items) + ' ชิ้น</small></span><span class="o3">' + r.items.map(function (i) { return esc(full(i)) + ' × ' + i.qty; }).join(', ') + '</span><span class="o4"><b>' + (c == null ? '–' : baht(c)) + '</b><small>' + (c == null ? 'ยังไม่ใส่ยอด' : 'บาท') + '</small></span><span class="o5"><span class="st ' + (r.status === 'done' ? 'done' : r.status === 'arrived' ? 'packing' : 'paid') + '">' + label(r.status) + '</span></span></button></li>'; }).join('') + '</ul>' : '<p class="note">ยังไม่มีรอบที่สั่ง</p>') + '<div class="sp">' + sources() + '</div>',
      after: function (root) {
        function chosen() { return w.filter(on); }
        function draw() {
          var l = chosen(), it = total(l), ok = it.every(function (i) { return i.cost != null; });
          root.querySelector('#sumbox').innerHTML = '<h2>ต้องสั่งจากร้านต้นทาง</h2>' + (it.length ? '<p>' + l.length + ' คำสั่งซื้อ รวม <b>' + pieces(it) + ' ชิ้น</b>' + (ok ? ' ต้นทุนประมาณ <b>' + baht(it.reduce(function (n, i) { return n + i.cost * i.qty; }, 0)) + ' บาท</b>' : '') + '</p>' + table(['สินค้า', '>จำนวน', '>กี่คำสั่งซื้อ', '>ต้นทุนต่อชิ้น', '>รวม'], sumRows(it)) + stepPick(it) + '<div class="chips cw" style="margin-top:16px">' + K.btn('close', 'บันทึกว่าสั่งรอบนี้แล้ว', 'check') + K.btn('list', 'คัดลอกรายการรวม', 'copy', 'ghost') + K.btn('pack', 'คัดลอกแยกตามลูกค้า', 'copy', 'ghost') + '</div><p class="hint">รายการรวมใช้สั่งให้ส่งมาที่ร้านทีเดียว ส่วนแบบแยกตามลูกค้ามีชื่อและที่อยู่ ใช้ตอนแพ็กของหรือให้ต้นทางส่งถึงลูกค้า</p>' : '<p class="muted">' + (w.length ? 'ยังไม่ได้เลือกคำสั่งซื้อ' : 'ยังไม่มีคำสั่งซื้อที่รอสั่ง') + '</p>');
        }
        draw(); root.addEventListener('change', function (e) { if (e.target.id === 'b-step') { step = e.target.value; draw(); root.querySelector('#b-step').focus(); return; } var id = e.target.dataset.o; if (!id) return; pick[id] = e.target.checked; draw(); });
        K.wire(root, { list: function () { U.copyText(listText(total(chosen())), 'คัดลอกแล้ว นำไปส่งให้ร้านต้นทางได้'); }, pack: function () { U.copyText(packText(chosen()), 'คัดลอกแล้ว'); }, close: function () { roundDialog(null, chosen()); }, open: function (b) { roundDialog(b.dataset.id); }, src: function (b) { sourceDialog(b.dataset.id); } });
        root.addEventListener('submit', function (e) { e.preventDefault(); if (addSource(root)) { K.again(); if (!Net.on) toast('บันทึกแล้ว'); } });
      } };
  }
  function label(s) { return S.ROUND.find(function (x) { return x.id === s; }).label; }
  function roundDialog(id, list) {
    var r = id ? S.copy(S.book().rounds.find(function (x) { return x.id === id; })) : { id: S.uid(), at: new Date().toISOString(), status: 'ordered', source: (S.book().sources[0] || {}).id || '', orders: list.map(function (o) { return o.id; }), items: total(list), ship: null, paid: null, note: '' };
    var os = r.orders.map(function (x) { return S.order(x); }), have = os.filter(Boolean), off = have.filter(function (o) { return o.status === 'cancel'; }), act = have.filter(function (o) { return o.status !== 'cancel'; }), src = S.book().sources, left = act.filter(function (o) { return o.status === 'packing' && o.fulfil !== 'pickup'; }), wait = act.filter(function (o) { return !/^(packing|shipped|done)$/.test(o.status) || o.status === 'packing' && o.fulfil === 'pickup'; });
    U.dialog({ key: 'round', title: id ? 'รอบวันที่ ' + U.date(r.at) : 'บันทึกรอบสั่งซื้อ', cls: 'wide', body: '<div class="od"><section><h3>สินค้าในรอบนี้ ' + pieces(r.items) + ' ชิ้น</h3><ul class="oi rc">' + r.items.map(function (i, n) { return '<li><span><b>' + esc(i.name) + '</b><small>' + esc(i.label) + ' × ' + i.qty + '</small></span><label><span class="hint">ต้นทุนต่อชิ้น</span><input type="number" min="0" step="0.01" inputmode="decimal" data-c="' + n + '" value="' + (i.cost == null ? '' : i.cost) + '"></label></li>'; }).join('') + '</ul>' +
      '<details class="tv"' + (id ? ' open' : '') + '><summary>ลูกค้าในรอบนี้ ' + r.orders.length + ' คำสั่งซื้อ</summary><ul class="dots">' + os.map(function (o, n) { return '<li>' + (o ? esc(o.customer.name) + ' ' + esc(o.items.map(function (i) { return full(i) + ' × ' + i.qty; }).join(', ')) + (o.status === 'cancel' ? ' <b>ยกเลิกแล้ว</b>' : '') : esc(r.orders[n])) + '</li>'; }).join('') + '</ul></details>' + (off.length ? '<p class="note">มี ' + off.length + ' คำสั่งซื้อยกเลิกหลังสั่งของแล้ว ของส่วนนี้จะเหลืออยู่ที่ร้าน</p>' : '') + '</section>' +
      '<section class="stack">' + (src.length ? '<div class="f"><label for="r-src">ร้านต้นทาง</label><select id="r-src"><option value="">ไม่ระบุ</option>' + src.map(function (s) { return '<option value="' + esc(s.id) + '"' + (s.id === r.source ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '</select></div>' : '') +
      (id ? '<div class="f"><label for="r-st">สถานะ</label><select id="r-st">' + S.ROUND.map(function (s) { return '<option value="' + s.id + '"' + (s.id === r.status ? ' selected' : '') + '>' + s.label + '</option>'; }).join('') + '</select></div>' : '') +
      '<div class="grid2">' + K.input('r-ship', 'ค่าส่งจากต้นทาง (บาท)', r.ship == null ? '' : r.ship, 'number') + K.input('r-paid', 'ยอดที่จ่ายจริง (บาท)', r.paid == null ? '' : r.paid, 'number', 'เว้นว่างได้ ระบบคิดจากต้นทุน') + '</div>' + K.input('r-note', 'บันทึก', r.note) + '<p class="tot2" id="r-tot"></p>' +
      (id ? '<div class="chips cw">' + K.btn('list', 'คัดลอกรายการรวม', 'copy', 'ghost') + K.btn('pack', 'คัดลอกแยกตามลูกค้า', 'copy', 'ghost') + (left.length ? K.btn('sent', 'ตั้ง ' + left.length + ' คำสั่งซื้อเป็นจัดส่งแล้ว', 'truck', 'ghost') : '') + '</div>' : '<p class="hint">คำสั่งซื้อที่ชำระแล้วจะเปลี่ยนเป็นเตรียมจัดส่ง ลูกค้าเห็นในหน้าติดตาม</p>') + '</section></div>',
      foot: (id ? '<button type="button" class="link dl" data-act="del">ลบรอบนี้</button>' : '') + K.btn('save', id ? 'บันทึก' : 'บันทึกรอบนี้', 'check'),
      init: function (d, close) {
        var q = function (x) { return d.querySelector(x); };
        function read() { d.querySelectorAll('[data-c]').forEach(function (i) { r.items[+i.dataset.c].cost = num(i.value); }); r.ship = num(q('#r-ship').value); r.paid = num(q('#r-paid').value); r.note = q('#r-note').value.trim(); if (q('#r-src')) r.source = q('#r-src').value; if (q('#r-st')) r.status = q('#r-st').value; }
        function tot() { read(); var c = S.roundCost(r); q('#r-tot').textContent = c == null ? 'ใส่ต้นทุนให้ครบ หรือใส่ยอดที่จ่ายจริง' : 'จ่ายร้านต้นทาง ' + baht(c) + ' บาท'; } tot(); d.addEventListener('input', tot);
        K.wire(d, { list: function () { U.copyText(listText(r.items)); }, pack: function () { U.copyText(packText(act)); },
          sent: function () { left.forEach(function (o) { S.updateOrder(o.id, { status: 'shipped' }); }); read(); if (!wait.length) r.status = 'done'; S.saveRound(r); close(); K.again(); },
          save: function () { read(); if (!S.saveRound(r)) return U.toast('<span>มีคำสั่งซื้อที่อยู่ในรอบอื่นแล้ว กรุณาโหลดหน้าใหม่</span>'); if (!id) { list.forEach(function (o) { if (o.status === 'paid') S.updateOrder(o.id, { status: 'packing' }); }); pick = {}; step = ''; } close(); K.again(); if (!Net.on) toast('บันทึกแล้ว'); },
          del: function () { U.confirm({ title: 'ลบรอบนี้', text: 'คำสั่งซื้อในรอบนี้จะกลับไปอยู่ในรายการรอสั่ง', yes: 'ลบรอบ', danger: true }).then(function (y) { if (y) { S.removeRound(r.id); close(); K.again(); } }); } });
      } });
  }

  // ---------- บัญชี ----------
  var span = 'month', SPAN = [['day', 'วันนี้'], ['week', 'สัปดาห์นี้'], ['month', 'เดือนนี้'], ['year', 'ปีนี้'], ['all', 'ทั้งหมด']], OUT = ['ค่าส่งพัสดุ', 'กล่องและวัสดุแพ็ก', 'ค่าโฆษณา', 'ค่าแรง', 'อื่น ๆ'];
  function iso(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function from(s) { var d = new Date(); d.setHours(0, 0, 0, 0); if (s === 'week') d.setDate(d.getDate() - (d.getDay() + 6) % 7); if (s === 'month') d.setDate(1); if (s === 'year') d.setMonth(0, 1); return s === 'all' ? '0000' : iso(d); }
  // เก็บเงินปลายทางนับเป็นรายรับเมื่อสำเร็จ วิธีอื่นนับเมื่อชำระแล้ว
  function got(o) { return !o.sample && (o.pay === 'cod' ? o.status === 'done' : /^(paid|packing|shipped|done)$/.test(o.status)); }
  function day(at) { return iso(new Date(at)); }
  function rowsOf(s) {
    var f = from(s), b = S.book(), out = [];
    S.orders().filter(got).forEach(function (o) { out.push({ day: day(o.at), k: 'sale', dir: 'in', cat: 'ขายสินค้า', note: o.customer.name + ' ' + o.id, amount: o.total, oid: o.id, who: o.customer.name }); });
    b.rounds.forEach(function (r) { var c = S.roundCost(r), x = source(r.source); if (c != null) out.push({ day: day(r.at), k: 'buy', dir: 'out', cat: 'จ่ายร้านต้นทาง', note: (x ? x.name + ' ' : '') + pieces(r.items) + ' ชิ้น', amount: c }); });
    b.ledger.forEach(function (e) { out.push({ id: e.id, day: e.day, k: e.dir, dir: e.dir, cat: e.cat || (e.dir === 'in' ? 'รายรับอื่น' : 'รายจ่าย'), note: e.note, amount: e.amount }); });
    return out.filter(function (x) { return x.day >= f; }).sort(function (a, b) { return a.day < b.day ? 1 : a.day > b.day ? -1 : 0; });
  }
  function dayText(d) { var p = d.split('-'); return +p[2] + ' ' + U.MON[p[1] - 1] + ' ' + (+p[0] + 543); }
  function sources() {
    var src = S.book().sources; return '<section class="pn"><h2>ผู้จัดจำหน่าย (ร้านต้นทาง)</h2><form class="aline" id="srf" novalidate><input type="text" id="sr-n" aria-label="ชื่อร้านต้นทาง" maxlength="80" placeholder="ชื่อร้านต้นทาง" autocomplete="off"><input type="text" id="sr-c" aria-label="เบอร์หรือ LINE" maxlength="80" placeholder="เบอร์หรือ LINE" autocomplete="off"><button class="btn">เพิ่ม</button><input type="text" id="sr-t" class="fw" aria-label="หมายเหตุ" maxlength="160" placeholder="หมายเหตุ (ไม่บังคับ)" autocomplete="off"></form>' +
      K.grid(['ร้านต้นทาง', 'โทร / LINE', 'หมายเหตุ', ''], src.map(function (s) { return '<tr><td><b>' + esc(s.name) + '</b></td><td>' + esc(s.contact || '–') + '</td><td>' + esc(s.note || '–') + '</td><td class="r"><button type="button" class="link" data-act="src" data-id="' + esc(s.id) + '">แก้ไข</button></td></tr>'; }), 'ยังไม่มีร้านต้นทาง') + '</section>';
  }
  function addSource(root) { var v = function (i) { return root.querySelector(i).value.trim(); }; if (!v('#sr-n')) { root.querySelector('#sr-n').focus(); return false; } S.saveSource({ id: S.uid(), name: v('#sr-n'), contact: v('#sr-c'), note: v('#sr-t') }); return true; }
  function books() {
    var l = rowsOf(span), sum = function (k) { return l.reduce(function (n, x) { return x.k === k ? n + x.amount : n; }, 0); }, sale = sum('sale'), bought = sum('buy'), inn = sum('in'), out = sum('out'), left = sale + inn - bought - out;
    var b = S.book(), unpaid = b.rounds.filter(function (r) { return S.roundCost(r) == null; }).length, sales = l.filter(function (x) { return x.k === 'sale'; }), stockable = Net.can('products'), bt = K.bt;
    var when = SPAN.find(function (s) { return s[0] === span; })[1];
    var opts = stockable ? '<option value="">— เลือกสินค้า —</option>' + S.products(true).map(function (p) { return '<optgroup label="' + esc(p.name) + '">' + p.variants.map(function (v) { var n = S.stockOf(v); return '<option value="' + esc(p.id + '/' + v.id) + '">' + esc(p.name + ' ' + [v.group, v.label].filter(Boolean).join(' ')) + (n === Infinity ? '' : ' (เหลือ ' + n + ')') + '</option>'; }).join('') + '</optgroup>'; }).join('') : '';
    return { title: 'ระบบ ERP / บัญชี', html: K.headline('ระบบ ERP / บัญชี', 'กำไรขาดทุน · รายรับ-รายจ่าย · ร้านต้นทาง · รับสินค้าเข้า', '<label class="vh" for="e-span">ช่วงเวลา</label><select id="e-span">' + SPAN.map(function (s) { return '<option value="' + s[0] + '"' + (span === s[0] ? ' selected' : '') + '>' + s[1] + '</option>'; }).join('') + '</select>' + (l.length ? K.btn('csv', 'ดาวน์โหลดเป็น Excel', 'copy', 'ghost') : '')) +
      '<div class="tiles">' + K.tile('ยอดขาย (รายได้)', bt(sale), 'รับเงินแล้ว ' + sales.length + ' คำสั่งซื้อ รวมค่าส่ง', 'accent') + K.tile('ต้นทุนขาย', bt(bought), unpaid ? 'อีก ' + unpaid + ' รอบยังไม่ใส่ยอด' : 'จ่ายร้านต้นทาง') + K.tile('กำไรขั้นต้น', bt(sale - bought), 'ขาย − ต้นทุน') + K.tile('รายรับอื่น', bt(inn), 'บันทึกเอง') + K.tile('ค่าใช้จ่าย', bt(out), 'บันทึกเอง') + K.tile('กำไรสุทธิ', bt(left), left < 0 ? 'ติดลบ' : 'หลังหักทุกอย่าง', left < 0 ? 'loss' : 'profit') + '</div>' +
      '<section class="pn"><h2>บันทึกรายรับ–รายจ่าย</h2><form class="aline" id="led" novalidate><select id="l-dir" aria-label="ประเภท"><option value="out">รายจ่าย</option><option value="in">รายรับ</option></select><input type="date" id="l-day" aria-label="วันที่" value="' + iso(new Date()) + '"><input type="text" id="l-cat" aria-label="หมวด" list="l-cats" maxlength="60" autocomplete="off" placeholder="หมวด เช่น ค่าส่งพัสดุ"><datalist id="l-cats">' + OUT.map(function (c) { return '<option>' + c + '</option>'; }).join('') + '</datalist><input type="text" id="l-note" aria-label="รายละเอียด" maxlength="160" autocomplete="off" placeholder="รายละเอียด (ไม่บังคับ)"><input type="number" id="l-amt" aria-label="จำนวนเงิน" min="0" step="0.01" inputmode="decimal" placeholder="จำนวนเงิน"><button class="btn">บันทึก</button></form><p class="err" id="l-err" role="alert"></p>' +
      K.grid(['วันที่', 'ประเภท', 'หมวด', 'รายละเอียด', '>จำนวน', ''], l.filter(function (x) { return x.id; }).slice(0, 100).map(function (x) { return '<tr><td class="nw">' + dayText(x.day) + '</td><td><span class="st ' + (x.dir === 'in' ? 'done' : 'cost') + '">' + (x.dir === 'in' ? 'รายรับ' : 'รายจ่าย') + '</span></td><td>' + esc(x.cat) + '</td><td>' + esc(x.note) + '</td><td class="r mono">' + bt(x.amount) + '</td><td class="r"><button type="button" class="link dl" data-act="rm" data-id="' + esc(x.id) + '">ลบ</button></td></tr>'; }), 'ยังไม่มีรายการ' + (span === 'all' ? '' : 'ใน' + when)) + '</section>' +
      '<div class="g2">' + sources() +
      (stockable ? '<section class="pn"><h2>รับสินค้าเข้าสต็อก</h2><form class="stack" id="rcv" novalidate><div class="f"><label for="rc-p">สินค้า</label><select id="rc-p">' + opts + '</select></div><div class="grid2"><div class="f"><label for="rc-n">จำนวนที่รับเข้า</label><input type="number" id="rc-n" min="1" step="1" inputmode="numeric" value="1"></div><div class="f"><label for="rc-c">ต้นทุนต่อชิ้น</label><input type="number" id="rc-c" min="0" step="0.01" inputmode="decimal"></div></div><p class="hint">ใส่ต้นทุนเมื่อจ่ายเงินนอกรอบสั่งซื้อ ระบบจะลงค่าใช้จ่ายให้ ของที่มาจากรอบสั่งซื้อให้เว้นว่าง เพราะลงบัญชีไว้แล้ว</p><p class="err" role="alert"></p><div><button class="btn">รับเข้าสต็อก</button></div></form></section>' : '') + '</div>' +
      '<section class="pn sp"><div class="phd"><h2>ประวัติการสั่งของจากร้านต้นทาง</h2><a class="btn sm ghost" href="#admin-buy">รอบสั่งซื้อ</a></div>' + K.grid(['วันที่', 'ร้านต้นทาง', 'รายการ', 'สถานะ', '>รวมต้นทุน'], b.rounds.slice(0, 50).map(function (r) { var c = S.roundCost(r), s = source(r.source); return '<tr><td class="nw">' + U.date(r.at) + '</td><td>' + esc(s ? s.name : '–') + '</td><td>' + r.items.map(function (i) { return esc(full(i)) + ' ×' + i.qty; }).join(', ') + '</td><td><span class="st ' + (r.status === 'done' ? 'done' : 'paid') + '">' + label(r.status) + '</span></td><td class="r mono">' + (c == null ? 'ยังไม่ใส่ยอด' : bt(c)) + '</td></tr>'; }), 'ยังไม่มีการสั่งของ') + '</section>' +
      '<section class="pn sp"><h2>ประวัติการขาย</h2><div class="tiles pair">' + K.tile('ยอดขายรวม', bt(sale), when, 'accent') + K.tile('จำนวนคำสั่งซื้อ', sales.length + ' รายการ', 'ที่รับเงินแล้ว') + '</div>' + K.grid(['เลขที่คำสั่งซื้อ', 'วันที่', 'ลูกค้า', '>ยอด'], sales.slice(0, 200).map(function (x) { return '<tr><td><b class="oid">' + esc(x.oid) + '</b></td><td class="nw">' + dayText(x.day) + '</td><td>' + esc(x.who) + '</td><td class="r mono">' + bt(x.amount) + '</td></tr>'; }), 'ยังไม่มีการขายใน' + when) + (sales.length > 200 ? '<p class="hint">แสดง 200 รายการล่าสุด ดาวน์โหลดเป็น Excel เพื่อดูครบ</p>' : '') + '</section>',
      after: function (root) {
        function v(i) { return root.querySelector(i).value.trim(); }
        root.querySelector('#e-span').addEventListener('change', function (e) { span = e.target.value; if (Net.on && (span === 'year' || span === 'all') && !Net.all()) Net.older(); else K.again(); });
        root.addEventListener('submit', function (e) {
          e.preventDefault(); var err = function (t) { (e.target.querySelector('.err') || root.querySelector('#l-err')).textContent = t; };
          if (e.target.id === 'led') { var a = num(v('#l-amt')); if (!(a > 0 && v('#l-day'))) return err('กรุณาใส่จำนวนเงินและวันที่'); S.saveEntry({ id: S.uid(), day: v('#l-day'), dir: v('#l-dir'), cat: v('#l-cat'), amount: a, note: v('#l-note') }); }
          if (e.target.id === 'srf' && !addSource(root)) return;
          if (e.target.id === 'rcv') {
            var k = v('#rc-p').split('/'), n = Math.floor(num(v('#rc-n')) || 0), c = num(v('#rc-c')), p = S.product(k[0]), m = {}; if (!p || n < 1) return err('กรุณาเลือกสินค้าและใส่จำนวน');
            m[k[1]] = n; K.addStock(k[0], m); if (c > 0) S.saveEntry({ id: S.uid(), day: iso(new Date()), dir: 'out', cat: 'รับสินค้าเข้าสต็อก', amount: Math.round(c * n * 100) / 100, note: p.name + ' ' + n + ' ชิ้น' });
          }
          K.again(); if (!Net.on) toast('บันทึกแล้ว');
        });
        K.wire(root, { rm: function (x) { U.confirm({ title: 'ลบรายการนี้', text: 'รายการนี้จะหายจากบัญชี', yes: 'ลบ', danger: true }).then(function (y) { if (y) { S.removeEntry(x.dataset.id); K.again(); } }); },
          src: function (x) { sourceDialog(x.dataset.id); },
          csv: function () { K.csv('บัญชี', [['วันที่', 'ประเภท', 'รายละเอียด', 'เงินเข้า', 'เงินออก']].concat(l.map(function (x) { return [dayText(x.day), x.cat, x.note, x.dir === 'in' ? x.amount : '', x.dir === 'out' ? x.amount : '']; })).map(function (r) { return r.map(K.cell).join('\t'); }).join('\n')); } });
      } };
  }
  function sourceDialog(id) {
    var s = source(id);
    U.dialog({ key: 'src', title: 'แก้ไขร้านต้นทาง', cls: 'small', body: '<div class="stack">' + K.input('se-n', 'ชื่อร้าน', s.name) + K.input('se-c', 'เบอร์หรือ LINE', s.contact) + K.input('se-t', 'หมายเหตุ', s.note, 'text', '', 'เช่น ขั้นต่ำต่อรอบ วันที่ส่งของ') + '</div>', foot: '<button type="button" class="link dl" data-act="del">ลบ</button>' + K.btn('save', 'บันทึก', 'check'),
      init: function (d, close) { K.wire(d, { save: function () { var v = function (x) { return d.querySelector(x).value.trim(); }; if (!v('#se-n')) return d.querySelector('#se-n').focus(); S.saveSource({ id: s.id, name: v('#se-n'), contact: v('#se-c'), note: v('#se-t') }); close(); K.again(); }, del: function () { U.sure('ลบร้านต้นทาง ' + s.name, 'ชื่อ ช่องทางติดต่อ และบันทึกของร้านนี้จะถูกลบและกู้คืนไม่ได้', 'ลบร้านต้นทาง', function () { S.removeSource(s.id); close(); K.again(); }); } }); } });
  }

  // ---------- คำตอบอัตโนมัติ ----------
  function unanswered() {
    var n = {}; S.chats().forEach(function (t) { t.m.forEach(function (x) { var q = (x.t || '').trim(); if (x.w === 'c' && (t.src !== 'line' || x.n) && q.length > 3 && !Shop.askResult(q, { quiet: true, max: 1 })) n[q] = (n[q] || 0) + 1; }); });
    S.get('asked', []).forEach(function (x) { if (!Shop.askResult(x.q, { quiet: true, max: 1 })) n[x.q] = (n[x.q] || 0) + 1; }); return Object.keys(n).map(function (q) { return { q: q, n: n[q] }; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 30);
  }
  function bot() {
    var r = S.replies(), miss = unanswered(), one = function (x) { return '<li class="rule"><div class="f"><label>คำที่ลูกค้าพิมพ์<input type="text" data-k maxlength="200" value="' + esc(x.k) + '" placeholder="เช่น ปิดรอบ, รอบสั่งของ"></label></div><div class="f"><label>คำตอบ<textarea data-a rows="2" maxlength="1000">' + esc(x.a) + '</textarea></label></div><button type="button" class="link dl" data-act="rm">ลบข้อนี้</button></li>'; };
    return { title: 'คำตอบอัตโนมัติ', html: K.headline('คำตอบอัตโนมัติ', 'ตอบในแชทหน้าเว็บ และในแชท LINE เมื่อเชื่อมบัญชีแล้ว ไม่ใช้ AI') + '<div class="ag"><section class="pn stack"><h2>ข้อความหลัก</h2><div class="f"><label for="b-hi">ข้อความทักทายเมื่อเปิดแชท</label><textarea id="b-hi" rows="2" maxlength="500" placeholder="พิมพ์ข้อความด้านล่าง หรือเลือกคำถาม">' + esc(r.hi) + '</textarea></div><div class="f"><label for="b-none">ข้อความเมื่อยังไม่มีคำตอบ</label><textarea id="b-none" rows="2" maxlength="500" placeholder="ขอบคุณสำหรับข้อความ ร้านจะตอบกลับในแชทนี้">' + esc(r.none) + '</textarea></div></section>' +
      '<section class="pn"><h2>ลองถาม</h2><div class="f"><label for="b-try">พิมพ์เหมือนลูกค้า</label><input type="text" id="b-try" autocomplete="off" placeholder="เช่น ค่าจัดส่งเท่าไร"></div><div id="b-out" style="margin-top:12px"></div></section></div>' +
      '<section class="pn" style="margin-top:20px"><h2>คำตอบที่ร้านตั้งเอง</h2><p class="hint">ใส่ได้หลายคำ คั่นด้วยจุลภาค ถ้าข้อความลูกค้ามีคำใดคำหนึ่ง ระบบใช้คำตอบนี้ก่อนคำตอบที่มีอยู่แล้ว ' + window.FAQ.length + ' ข้อ</p><ul id="rules">' + r.rules.map(one).join('') + '</ul><div class="chips cw">' + K.btn('add', 'เพิ่มคำตอบ', '', 'ghost') + K.btn('save', 'บันทึกทั้งหมด', 'check') + '</div></section>' +
      '<section class="pn" style="margin-top:20px"><h2>คำถามที่ยังไม่มีคำตอบ</h2>' + (miss.length ? '<ul class="cks">' + miss.map(function (x) { return '<li><span>' + esc(x.q.slice(0, 160)) + ' <small class="muted">' + x.n + ' ครั้ง</small></span><button type="button" class="link" data-act="from" data-q="' + esc(x.q.slice(0, 160)) + '">ตั้งคำตอบ</button></li>'; }).join('') + '</ul>' : '<p class="muted">ยังไม่มี</p>') + '</section>',
      after: function (root) {
        var ul = root.querySelector('#rules');
        function add(k) { ul.insertAdjacentHTML('beforeend', one({ k: k || '', a: '' })); ul.lastElementChild.querySelector(k ? 'textarea' : 'input').focus(); }
        function read() { return { hi: root.querySelector('#b-hi').value.trim(), none: root.querySelector('#b-none').value.trim(), rules: [].map.call(ul.children, function (li) { return { k: li.querySelector('[data-k]').value, a: li.querySelector('[data-a]').value }; }) }; }
        root.querySelector('#b-try').addEventListener('input', function (e) { var q = e.target.value.trim(); root.querySelector('#b-out').innerHTML = q ? Shop.askResult(q, { quiet: true, max: 1, rules: read().rules }) || '<p class="muted">' + esc(read().none || 'ยังไม่มีคำตอบ ลูกค้าจะเห็นข้อความเมื่อยังไม่มีคำตอบ') + '</p>' : ''; });
        K.wire(root, { add: function () { add(); }, rm: function (b) { var li = b.closest('li'), k = li.querySelector('[data-k]').value.trim(); if (!k && !li.querySelector('[data-a]').value.trim()) return li.remove(); U.sure('ลบคำตอบนี้', 'คำตอบของ “' + (k || 'ข้อที่ยังไม่ได้ใส่คำ') + '” จะถูกลบ กดบันทึกทั้งหมดอีกครั้งจึงมีผลกับเว็บ', 'ลบคำตอบ', function () { li.remove(); }); }, from: function (b) { add(b.dataset.q); }, save: function () { S.saveReplies(read()); K.again(); if (!Net.on) toast('บันทึกแล้ว'); } });
      } };
  }

  // ---------- ทีมงาน ----------
  var CAN = [['dash', 'แดชบอร์ด', 'เห็นรายได้และยอดขายรวมของร้าน'], ['orders', 'คำสั่งซื้อ', 'ดูและเปลี่ยนสถานะคำสั่งซื้อ'], ['buy', 'รอบสั่งซื้อจากร้านต้นทาง', 'เห็นต้นทุนและกำไร'], ['chat', 'ข้อความและคำตอบอัตโนมัติ', ''], ['products', 'สินค้าและราคา', ''], ['customers', 'ลูกค้าและสมาชิก', 'ตั้งรหัสชั่วคราวให้สมาชิกได้'], ['settings', 'แบรนด์และตั้งค่าเว็บไซต์', 'แก้เลขบัญชีรับเงินได้']];
  var WHY = { name: 'กรุณาใส่ชื่อ', user: 'ชื่อผู้ใช้ต้องเป็นตัวอักษรอังกฤษหรือตัวเลข 3–30 ตัว และไม่ใช่ admin', 'user-used': 'มีคนใช้ชื่อนี้แล้ว', weak: 'รหัสผ่านต้องมีอย่างน้อย 8 ตัว', gmail: 'กรุณาใส่ Gmail ให้ครบ ลงท้ายด้วย @gmail.com', 'gmail-used': 'มีทีมงานใช้ Gmail นี้แล้ว', how: 'กรุณาใส่ Gmail หรือตั้งชื่อผู้ใช้และรหัสผ่าน', can: 'กรุณาเลือกสิทธิ์อย่างน้อยหนึ่งอย่าง', many: 'เพิ่มได้ไม่เกิน 20 คน' };
  function team() {
    // แต่ละคนเป็นหนึ่งกรอบ แก้แล้วกดบันทึกในกรอบนั้น รหัสเดิมเปิดดูไม่ได้ ช่องรหัสว่าง = ไม่เปลี่ยน
    function form(s) {
      var i = s ? s.id : 'new', can = s ? s.can : [];
      return '<form class="pn tmf" data-s="' + esc(s ? s.id : '') + '" novalidate><div class="phd"><h2>' + (s ? 'พนักงาน' : '+ เพิ่มพนักงานใหม่') + '</h2>' + (s ? K.btn('del', 'ลบพนักงาน', '', 'danger') : '') + '</div><div class="grid2"><div class="f"><label for="n-' + i + '">ชื่อ</label><input type="text" id="n-' + i + '" data-k="name" maxlength="60" autocomplete="off" value="' + esc(s ? s.name : '') + '"></div><div class="f"><label for="m-' + i + '">Gmail ของพนักงาน</label><input type="email" id="m-' + i + '" data-k="gmail" maxlength="120" autocomplete="off" autocapitalize="none" spellcheck="false" value="' + esc(s ? s.gmail : '') + '" placeholder="name@gmail.com"></div></div><p class="hint">พนักงานกดปุ่ม Google ที่หน้าเข้าสู่ระบบ เลือก Gmail นี้ แล้วเข้าหลังร้านได้เลย ไม่ต้องตั้งรหัสผ่าน</p><details class="tv"' + (s && s.user ? ' open' : '') + '><summary>ใช้ชื่อผู้ใช้และรหัสผ่านแทน (ไม่บังคับ)</summary><div class="grid2"><div class="f"><label for="u-' + i + '">ชื่อผู้ใช้ (ใช้เข้าสู่ระบบ)</label><input type="text" id="u-' + i + '" data-k="user" maxlength="30" autocomplete="off" autocapitalize="none" spellcheck="false" value="' + esc(s ? s.user : '') + '" placeholder="ตัวอักษรอังกฤษหรือตัวเลข"></div><div class="f"><label for="p-' + i + '">' + (s ? 'ตั้งรหัสผ่านใหม่' : 'รหัสผ่าน') + '</label><div class="eye"><input type="password" id="p-' + i + '" data-k="password" maxlength="200" autocomplete="new-password" placeholder="' + (s ? 'เว้นว่างไว้หากไม่เปลี่ยน' : 'อย่างน้อย 8 ตัว') + '">' + K.btn('see', 'แสดง', '', 'ghost') + '</div></div></div></details>' +
        '<fieldset><legend>เข้าถึง / ใช้งานหน้า</legend><div class="cans">' + CAN.map(function (c) { return '<label class="ck"><input type="checkbox" value="' + c[0] + '"' + (can.indexOf(c[0]) > -1 ? ' checked' : '') + '><span>' + c[1] + (c[2] ? '<small>' + c[2] + '</small>' : '') + '</span></label>'; }).join('') + '</div></fieldset><p class="err" role="alert"></p><div><button class="btn">' + (s ? 'บันทึก' : 'เพิ่มพนักงาน') + '</button></div></form>';
    }
    return { title: 'จัดการทีมงาน', html: K.headline('จัดการทีมงาน', 'เฉพาะเจ้าของร้าน ใส่ Gmail ของพนักงานและเลือกสิทธิ์การใช้ระบบหลังร้านของแต่ละคน') +
      '<section class="pn"><h2>แอดมิน (เจ้าของร้าน)</h2><form class="aline" id="own" novalidate><label for="o-user">ชื่อเข้าสู่ระบบ</label><input type="text" id="o-user" maxlength="30" autocomplete="off" autocapitalize="none" spellcheck="false" value="' + esc(Net.who().user || '') + '"><button class="btn">บันทึกชื่อ</button></form><p class="err" id="o-err" role="alert"></p><p class="hint">ใช้ชื่อนี้กับรหัสผ่านของเจ้าของร้าน เข้าจากหน้าเข้าสู่ระบบปกติของเว็บได้เลย มีสิทธิ์ใช้งานทุกระบบ</p><div style="margin-top:12px">' + K.btn('pass', 'เปลี่ยนรหัสผ่าน', '', 'ghost') + '</div></section><div id="tm"><p class="muted sp">กำลังโหลด</p></div><p class="hint sp">' + (S.brand().google ? '' : '<b>ยังไม่ได้เปิดปุ่ม Google</b> เปิดที่ตั้งค่าเว็บไซต์ก่อน พนักงานจึงเข้าด้วย Gmail ได้ ') + 'พนักงานเข้าที่หน้าเข้าสู่ระบบปกติของเว็บ การลบคำสั่งซื้อ ข้อมูลสำรอง และหน้านี้ เป็นของเจ้าของร้านเท่านั้น</p>',
      after: function (root) {
        var box = root.querySelector('#tm'), all = [];
        function draw(r) { all = r.staff; box.innerHTML = all.map(form).join('') + form(null); }
        Net.staff({ op: 'staff' }).then(draw, function () { box.innerHTML = '<p class="note sp">โหลดไม่ได้ กรุณาลองอีกครั้ง</p>'; });
        root.addEventListener('submit', function (e) {
          e.preventDefault(); if (e.target.id === 'own') return rename(e.target); var f = e.target, v = function (k) { return f.querySelector('[data-k=' + k + ']').value; }, err = f.querySelector('.err'), pw = v('password'), un = v('user').trim().toLowerCase(), gm = v('gmail').trim().toLowerCase(), nm = v('name').trim(), go = f.querySelector('.btn:not([type=button])'); err.textContent = nm && !gm && !un ? WHY.how : ''; if (err.textContent) return; go.disabled = true; var old = all.find(function (x) { return x.id === f.dataset.s; }), news = gm && (!old || old.gmail !== gm);
          Net.staff({ op: 'staffSave', gmail: gm, id: f.dataset.s || undefined, name: nm, user: un, password: pw || undefined, can: [].map.call(f.querySelectorAll('fieldset input:checked'), function (i) { return i.value; }) }).then(function (r) { if (f.dataset.s) { all = r.staff; f.querySelector('[data-k=password]').value = ''; go.disabled = false; } else draw(r); if (pw) given(nm, un, pw); else if (news) invite(nm, gm); else toast('บันทึกแล้ว'); }, function (x) { go.disabled = false; err.textContent = WHY[x.message] || 'บันทึกไม่ได้ กรุณาลองอีกครั้ง'; });
        });
        function rename(f) {
          var i = f.querySelector('input'), b = f.querySelector('button'), err = root.querySelector('#o-err'); err.textContent = ''; b.disabled = true;
          Net.staff({ op: 'rename', user: i.value }).then(function (r) { b.disabled = false; i.value = Net.who().user = r.user; toast('ครั้งหน้าเข้าด้วยชื่อ ' + esc(r.user)); }, function (x) { b.disabled = false; err.textContent = x.message === 'user' ? 'ชื่อต้องมี 3–30 ตัว เว้นวรรคไม่ได้ และเป็นตัวเลขล้วนไม่ได้' : WHY[x.message] || 'บันทึกไม่ได้ กรุณาลองอีกครั้ง'; });
        }
        function invite(n, g) { var t = ['ระบบหลังร้าน ' + S.brand().name, 'เปิด ' + location.origin + '/#login', 'กดปุ่ม Google แล้วเลือก ' + g].join('\n'); U.dialog({ key: 'given', title: 'เพิ่ม ' + n + ' แล้ว', cls: 'small', body: '<p>ให้พนักงานเปิดหน้าเข้าสู่ระบบ กดปุ่ม Google แล้วเลือก <b>' + esc(g) + '</b> จะเข้าหลังร้านตามสิทธิ์ที่เลือกไว้</p>', foot: K.btn('cp', 'คัดลอกส่งให้พนักงาน', 'copy'), init: function (d) { K.wire(d, { cp: function () { U.copyText(t); } }); } }); }
        // รหัสเก็บแบบเข้ารหัส เปิดดูย้อนหลังไม่ได้ จึงให้คัดลอกไปส่งพนักงานตอนที่ตั้ง
        function given(n, u, p) { var t = ['ระบบหลังร้าน ' + S.brand().name, location.origin + '/admin', 'ชื่อผู้ใช้: ' + u, 'รหัสผ่าน: ' + p].join('\n'); U.dialog({ key: 'given', title: 'บัญชีของ ' + n, cls: 'small', body: '<p>ชื่อผู้ใช้ <b>' + esc(u) + '</b></p><p>รหัสผ่าน <b>' + esc(p) + '</b></p><p class="hint" style="margin-top:10px">ส่งให้พนักงานตอนนี้ ปิดแล้วจะดูรหัสนี้อีกไม่ได้ แต่ตั้งใหม่ได้ทุกเมื่อ</p>', foot: K.btn('cp', 'คัดลอกส่งให้พนักงาน', 'copy'), init: function (d) { K.wire(d, { cp: function () { U.copyText(t); } }); } }); }
        K.wire(root, { pass: Net.changePass, see: function (b) { var i = b.parentNode.querySelector('input'), on = i.type === 'password'; i.type = on ? 'text' : 'password'; b.textContent = on ? 'ซ่อน' : 'แสดง'; },
          del: function (b) { var f = b.closest('form'), s = all.find(function (x) { return x.id === f.dataset.s; }); U.confirm({ title: 'ลบ ' + s.name, text: (s.gmail ? s.gmail + ' ' : '') + 'จะเข้าหลังร้านไม่ได้อีก ทั้งเครื่องที่เปิดค้างไว้ ถ้ามีบัญชีลูกค้าอยู่ บัญชีนั้นยังใช้ได้', yes: 'ลบ', danger: true }).then(function (y) { if (y) Net.staff({ op: 'staffRemove', id: s.id }).then(function (r) { all = r.staff; f.remove(); toast('ลบแล้ว'); }, function () { f.querySelector('.err').textContent = 'ลบไม่ได้ กรุณาลองอีกครั้ง'; }); }); } });
      } };
  }
  // ---------- ประวัติการทำงาน ----------
  // เซิร์ฟเวอร์จดและส่งให้เฉพาะเจ้าของร้าน (server/log.js) หน้านี้อ่านอย่างเดียว
  var TYPE = [['x', 'ลบข้อมูล'], ['chat', 'ตอบลูกค้าและแชท'], ['order', 'คำสั่งซื้อและการชำระเงิน'], ['product', 'สินค้าและราคา'], ['buy', 'ต้นทุนและรอบสั่งซื้อ'], ['member', 'บัญชีลูกค้า'], ['settings', 'ตั้งค่าร้านและคำตอบอัตโนมัติ'], ['team', 'ทีมงานและรหัสผ่าน']], lf = { who: '', k: '' };
  function log() {
    function changed(c) { var v = function (x) { return x === '' ? 'ว่าง' : esc(x); }; return '<li><span>' + esc(c[0]) + '</span> ' + (c.length > 2 ? '<s>' + v(c[1]) + '</s> ' + icon('next', 14) + ' <b>' + v(c[2]) + '</b>' : '<b>' + v(c[1]) + '</b>') + '</li>'; }
    function row(e) { var f = function (o) { return new Date(e.t).toLocaleString('th-TH', Object.assign({ timeZone: 'Asia/Bangkok' }, o)); }; return '<tr><td class="nw"><b>' + f({ day: 'numeric', month: 'short', year: 'numeric' }) + '</b><small>' + f({ hour: '2-digit', minute: '2-digit', hour12: false }) + ' น.</small></td><td><b>' + esc(e.by === 'own' ? 'เจ้าของร้าน' : e.n) + '</b></td><td><span class="lga' + (e.x ? ' x' : '') + '">' + esc(e.a) + '</span>' + (e.o ? '<small>' + esc(e.o) + '</small>' : '') + '</td><td>' + (e.c ? '<ul class="lgc">' + e.c.map(changed).join('') + '</ul>' : '') + '</td></tr>'; }
    return { title: 'ประวัติการทำงาน', html: K.headline('ประวัติการทำงาน', 'เฉพาะเจ้าของร้าน ใครทำอะไรกับข้อมูลในหลังร้าน ย้อนหลัง 90 วัน') + '<section class="pn" id="lg"><p class="muted">กำลังโหลด</p></section>',
      after: function (root) {
        var box = root.querySelector('#lg'), all = [], n = 50;
        Net.staff({ op: 'log' }).then(function (r) {
          all = r.log; var who = {}; all.slice().reverse().forEach(function (e) { who[e.by] = e.by === 'own' ? 'เจ้าของร้าน' : e.n; }); if (!who[lf.who]) lf.who = '';
          var opt = function (v, t, on) { return '<option value="' + esc(v) + '"' + (v === on ? ' selected' : '') + '>' + esc(t) + '</option>'; };
          box.innerHTML = '<div class="lgf"><div class="f"><label for="l-who">คน</label><select id="l-who">' + opt('', 'ทุกคน', lf.who) + Object.keys(who).map(function (k) { return opt(k, who[k], lf.who); }).join('') + '</select></div><div class="f"><label for="l-k">ประเภท</label><select id="l-k">' + opt('', 'ทุกประเภท', lf.k) + TYPE.map(function (t) { return opt(t[0], t[1], lf.k); }).join('') + '</select></div></div><div id="ll"></div>'; draw();
        }, function () { box.innerHTML = '<p class="note">โหลดไม่ได้ กรุณาลองอีกครั้ง</p>'; });
        function draw() {
          var l = all.filter(function (e) { return (!lf.who || e.by === lf.who) && (!lf.k || (lf.k === 'x' ? e.x : e.k === lf.k)); });
          root.querySelector('#ll').innerHTML = '<p class="muted" role="status">' + l.length + ' รายการ</p>' + K.grid(['เวลา', 'ใคร', 'ทำอะไร', 'รายละเอียด'], l.slice(0, n).map(row), all.length ? 'ไม่มีรายการตามที่เลือก' : 'ยังไม่มีรายการ ระบบจะเริ่มจดเมื่อมีคนแก้ข้อมูล', 'cards lgt') + (l.length > n ? '<div class="sp">' + K.btn('more', 'ดูเพิ่มอีก ' + Math.min(50, l.length - n) + ' รายการ', '', 'ghost') + '</div>' : '');
        }
        box.addEventListener('change', function (e) { if (e.target.id === 'l-who') lf.who = e.target.value; else if (e.target.id === 'l-k') lf.k = e.target.value; else return; n = 50; draw(); });
        K.wire(root, { more: function () { n += 50; draw(); } });
      } };
  }
  return { log: log, need: function () { return total(waiting().filter(on)); }, buy: buy, books: books, bot: bot, team: team, waiting: function () { return waiting().filter(on).length; } };
})();
