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
    return S.orders().filter(function (o) { return !used[o.id] && /^(new|paid|packing)$/.test(o.status); });
  }
  function on(o) { return o.id in pick ? pick[o.id] : o.status !== 'new' || o.pay === 'cod'; }
  function total(list) {
    var m = {}, out = []; list.forEach(function (o) { o.items.forEach(function (i) { var k = key(i), x = m[k]; if (!x) out.push(x = m[k] = { pid: i.pid, vid: i.vid, name: i.name, label: i.label, qty: 0, n: 0, cost: costNow(i) }); x.qty += i.qty; x.n++; }); });
    var at = {}; S.products(true).forEach(function (p, n) { at[p.id] = n; }); return out.sort(function (a, b) { return (at[a.pid] - at[b.pid]) || (a.vid < b.vid ? -1 : 1); });
  }
  function costNow(i) { var v = S.variant(S.product(i.pid), i.vid); return v && v.cost != null && v.cost !== '' ? +v.cost : i.cost == null ? null : i.cost; }
  function pieces(items) { return items.reduce(function (n, i) { return n + i.qty; }, 0); }
  function listText(items) { return ['รายการสั่งซื้อ ' + U.date(new Date().toISOString())].concat(items.map(function (i, n) { return (n + 1) + ') ' + full(i) + ' จำนวน ' + i.qty; }), ['รวม ' + pieces(items) + ' ชิ้น']).join('\n'); }
  // รายการแยกตามลูกค้า ใช้ได้ทั้งตอนแพ็กเองและส่งให้ต้นทางส่งถึงลูกค้า ไม่มีราคาและต้นทุน
  function packText(list) { return list.map(function (o, n) { return [(n + 1) + ') ' + o.customer.name + ' โทร ' + K.phoneText(o.customer.phone), K.addressOf(o)].concat(o.items.map(function (i) { return '- ' + full(i) + ' × ' + i.qty; }), o.note ? ['หมายเหตุ ' + o.note] : [], ['เลขคำสั่งซื้อ ' + o.id]).join('\n'); }).join('\n\n'); }
  function sumRows(items) { return items.map(function (i) { return '<tr><td><b>' + esc(i.name) + '</b><br><small>' + esc(i.label) + '</small></td><td class="r"><b class="big">' + i.qty + '</b></td><td class="r">' + (i.n || '') + '</td><td class="r">' + (i.cost == null ? 'ยังไม่ใส่' : baht(i.cost)) + '</td><td class="r">' + (i.cost == null ? '' : baht(i.cost * i.qty)) + '</td></tr>'; }); }

  function buy() {
    var w = waiting(), rounds = S.book().rounds;
    return { title: 'รอบสั่งซื้อ', html: K.headline('รอบสั่งซื้อ', 'รวมจำนวนที่ลูกค้าสั่ง แล้วสั่งจากร้านต้นทางทีเดียว') +
      '<section class="pn" id="sumbox"></section>' +
      (w.length ? '<section class="pn" style="margin-top:20px"><h2>คำสั่งซื้อที่รวมในรอบนี้</h2><p class="hint">เลือกใบที่ชำระเงินแล้วให้เอง ใบที่ยังไม่ชำระให้ติ๊กเพิ่มได้</p><ul class="cks pk2">' + w.map(function (o) { return '<li><label class="ck"><input type="checkbox" data-o="' + esc(o.id) + '"' + (on(o) ? ' checked' : '') + '><span><b>' + esc(o.customer.name) + '</b> <span class="st ' + o.status + '">' + S.statusLabel(o.status) + '</span><small>' + esc(o.id) + ' ' + o.items.map(function (i) { return esc(full(i)) + ' × ' + i.qty; }).join(', ') + '</small></span></label></li>'; }).join('') + '</ul></section>' : '') +
      '<h2 class="sec">รอบที่สั่งแล้ว</h2>' + (rounds.length ? '<ul class="ol">' + rounds.map(function (r) { var c = S.roundCost(r), s = source(r.source); return '<li><button type="button" class="or" data-act="open" data-id="' + esc(r.id) + '"><span class="o1"><b>' + U.date(r.at) + '</b><small>' + r.orders.length + ' คำสั่งซื้อ</small></span><span class="o2"><b>' + esc(s ? s.name : 'ร้านต้นทาง') + '</b><small>' + pieces(r.items) + ' ชิ้น</small></span><span class="o3">' + r.items.map(function (i) { return esc(full(i)) + ' × ' + i.qty; }).join(', ') + '</span><span class="o4"><b>' + (c == null ? '–' : baht(c)) + '</b><small>' + (c == null ? 'ยังไม่ใส่ยอด' : 'บาท') + '</small></span><span class="o5"><span class="st ' + (r.status === 'done' ? 'done' : r.status === 'arrived' ? 'packing' : 'paid') + '">' + label(r.status) + '</span></span></button></li>'; }).join('') + '</ul>' : '<p class="note">ยังไม่มีรอบที่สั่ง</p>'),
      after: function (root) {
        function chosen() { return w.filter(on); }
        function draw() {
          var l = chosen(), it = total(l), ok = it.every(function (i) { return i.cost != null; });
          root.querySelector('#sumbox').innerHTML = '<h2>ต้องสั่งจากร้านต้นทาง</h2>' + (it.length ? '<p>' + l.length + ' คำสั่งซื้อ รวม <b>' + pieces(it) + ' ชิ้น</b>' + (ok ? ' ต้นทุนประมาณ <b>' + baht(it.reduce(function (n, i) { return n + i.cost * i.qty; }, 0)) + ' บาท</b>' : '') + '</p>' + table(['สินค้า', '>จำนวน', '>กี่คำสั่งซื้อ', '>ต้นทุนต่อชิ้น', '>รวม'], sumRows(it)) + '<div class="chips cw" style="margin-top:16px">' + K.btn('close', 'บันทึกว่าสั่งรอบนี้แล้ว', 'check') + K.btn('list', 'คัดลอกรายการรวม', 'copy', 'ghost') + K.btn('pack', 'คัดลอกแยกตามลูกค้า', 'copy', 'ghost') + '</div><p class="hint">รายการรวมใช้สั่งให้ส่งมาที่ร้านทีเดียว ส่วนแบบแยกตามลูกค้ามีชื่อและที่อยู่ ใช้ตอนแพ็กของหรือให้ต้นทางส่งถึงลูกค้า</p>' : '<p class="muted">' + (w.length ? 'ยังไม่ได้เลือกคำสั่งซื้อ' : 'ยังไม่มีคำสั่งซื้อที่รอสั่ง') + '</p>');
        }
        draw(); root.addEventListener('change', function (e) { var id = e.target.dataset.o; if (!id) return; pick[id] = e.target.checked; draw(); });
        K.wire(root, { list: function () { U.copyText(listText(total(chosen())), 'คัดลอกแล้ว นำไปส่งให้ร้านต้นทางได้'); }, pack: function () { U.copyText(packText(chosen()), 'คัดลอกแล้ว'); }, close: function () { roundDialog(null, chosen()); }, open: function (b) { roundDialog(b.dataset.id); } });
      } };
  }
  function label(s) { return S.ROUND.find(function (x) { return x.id === s; }).label; }
  function roundDialog(id, list) {
    var r = id ? S.copy(S.book().rounds.find(function (x) { return x.id === id; })) : { id: S.uid(), at: new Date().toISOString(), status: 'ordered', source: (S.book().sources[0] || {}).id || '', orders: list.map(function (o) { return o.id; }), items: total(list), ship: null, paid: null, note: '' };
    var os = r.orders.map(function (x) { return S.order(x); }), have = os.filter(Boolean), off = have.filter(function (o) { return o.status === 'cancel'; }), act = have.filter(function (o) { return o.status !== 'cancel'; }), src = S.book().sources, left = act.filter(function (o) { return !/^(shipped|done)$/.test(o.status); });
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
          sent: function () { left.forEach(function (o) { S.updateOrder(o.id, { status: 'shipped' }); }); read(); r.status = 'done'; S.saveRound(r); close(); K.again(); },
          save: function () { read(); if (!S.saveRound(r)) return U.toast('<span>มีคำสั่งซื้อที่อยู่ในรอบอื่นแล้ว กรุณาโหลดหน้าใหม่</span>'); if (!id) { list.forEach(function (o) { if (o.status === 'paid') S.updateOrder(o.id, { status: 'packing' }); }); pick = {}; } close(); K.again(); if (!Net.on) toast('บันทึกแล้ว'); },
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
    S.orders().filter(got).forEach(function (o) { out.push({ day: day(o.at), k: 'sale', dir: 'in', cat: 'ขายสินค้า', note: o.customer.name + ' ' + o.id, amount: o.total, ship: o.ship || 0 }); });
    b.rounds.forEach(function (r) { var c = S.roundCost(r), x = source(r.source); if (c != null) out.push({ day: day(r.at), k: 'buy', dir: 'out', cat: 'จ่ายร้านต้นทาง', note: (x ? x.name + ' ' : '') + pieces(r.items) + ' ชิ้น', amount: c }); });
    b.ledger.forEach(function (e) { out.push({ id: e.id, day: e.day, k: e.dir, dir: e.dir, cat: e.cat || (e.dir === 'in' ? 'รายรับอื่น' : 'รายจ่าย'), note: e.note, amount: e.amount }); });
    return out.filter(function (x) { return x.day >= f; }).sort(function (a, b) { return a.day < b.day ? 1 : a.day > b.day ? -1 : 0; });
  }
  function dayText(d) { var p = d.split('-'); return +p[2] + ' ' + U.MON[p[1] - 1] + ' ' + (+p[0] + 543); }
  function books() {
    var l = rowsOf(span), sum = function (k) { return l.reduce(function (n, x) { return x.k === k ? n + x.amount : n; }, 0); }, sale = sum('sale'), bought = sum('buy'), inn = sum('in'), out = sum('out'), left = sale + inn - bought - out;
    var unpaid = S.book().rounds.filter(function (r) { return S.roundCost(r) == null; }).length, by = {}, mon = span === 'year' || span === 'all';
    l.forEach(function (x) { var k = mon ? x.day.slice(0, 7) : x.day, t = by[k] || (by[k] = { n: 0, in: 0, out: 0 }); if (x.k === 'sale') t.n++; t[x.dir] += x.amount; });
    var src = S.book().sources;
    return { title: 'บัญชี', html: K.headline('บัญชี', 'เงินเข้า เงินออก และเงินที่เหลือ', l.length ? K.btn('tsv', 'คัดลอกเป็นตาราง', 'list', 'ghost') : '') + '<div class="chips cw" style="margin-bottom:20px">' + SPAN.map(function (s) { return '<button type="button" class="chip" data-act="span" data-s="' + s[0] + '" aria-pressed="' + (span === s[0]) + '">' + s[1] + '</button>'; }).join('') + '</div>' +
      '<div class="tiles">' + K.tile('รับจากลูกค้า', baht(sale) + ' บาท', l.filter(function (x) { return x.k === 'sale'; }).length + ' คำสั่งซื้อ รวมค่าจัดส่ง') + K.tile('จ่ายร้านต้นทาง', baht(bought) + ' บาท', unpaid ? 'อีก ' + unpaid + ' รอบยังไม่ใส่ยอด' : 'จากหน้ารอบสั่งซื้อ') + K.tile('รายจ่ายอื่น', baht(out) + ' บาท', inn ? 'รายรับอื่น ' + baht(inn) + ' บาท' : '') + K.tile(left < 0 ? 'ติดลบ' : 'เหลือ', baht(Math.abs(left)) + ' บาท', 'เงินเข้าลบเงินออก') + '</div>' +
      '<div class="ag"><form class="pn stack" id="led" novalidate><h2>บันทึกรายรับรายจ่าย</h2><div class="opt h2o"><label><input type="radio" name="dir" value="out" checked><span>รายจ่าย</span></label><label><input type="radio" name="dir" value="in"><span>รายรับ</span></label></div><div class="grid2">' + K.input('l-amt', 'จำนวนเงิน (บาท)', '', 'number') + K.input('l-day', 'วันที่', iso(new Date()), 'date') + '</div><div class="f"><label for="l-cat">ประเภท</label><input type="text" id="l-cat" list="l-cats" maxlength="60" autocomplete="off"><datalist id="l-cats">' + OUT.map(function (c) { return '<option>' + c + '</option>'; }).join('') + '</datalist></div>' + K.input('l-note', 'รายละเอียด (ไม่บังคับ)', '') + '<p class="err" id="l-err" role="alert"></p><button class="btn">บันทึก</button></form>' +
      '<section class="pn stack"><h2>ร้านต้นทาง</h2>' + (src.length ? '<ul class="cks">' + src.map(function (s) { return '<li><span><b>' + esc(s.name) + '</b><br><small>' + esc([s.contact, s.note].filter(Boolean).join(' · ')) + '</small></span><button type="button" class="link" data-act="src" data-id="' + esc(s.id) + '">แก้ไข</button></li>'; }).join('') + '</ul>' : '<p class="muted">เพิ่มชื่อและช่องทางติดต่อของร้านที่สั่งของ</p>') + '<div>' + K.btn('src', 'เพิ่มร้านต้นทาง', '', 'ghost') + '</div></section></div>' +
      (l.length ? '<h2 class="sec">' + (mon ? 'แยกตามเดือน' : 'แยกตามวัน') + '</h2>' + table([mon ? 'เดือน' : 'วันที่', '>คำสั่งซื้อ', '>เงินเข้า', '>เงินออก', '>เหลือ'], Object.keys(by).sort().reverse().map(function (k) { var t = by[k]; return '<tr><td>' + (mon ? U.MON[k.slice(5) - 1] + ' ' + (+k.slice(0, 4) + 543) : dayText(k)) + '</td><td class="r">' + t.n + '</td><td class="r">' + baht(t.in) + '</td><td class="r">' + baht(t.out) + '</td><td class="r">' + baht(t.in - t.out) + '</td></tr>'; })) +
        '<h2 class="sec">รายการทั้งหมด</h2>' + table(['วันที่', 'ประเภท', 'รายละเอียด', '>เงินเข้า', '>เงินออก', ''], l.slice(0, 200).map(function (x) { return '<tr><td>' + dayText(x.day) + '</td><td>' + esc(x.cat) + '</td><td>' + esc(x.note) + '</td><td class="r">' + (x.dir === 'in' ? baht(x.amount) : '') + '</td><td class="r">' + (x.dir === 'out' ? baht(x.amount) : '') + '</td><td>' + (x.id ? '<button type="button" class="link" data-act="rm" data-id="' + esc(x.id) + '">ลบ</button>' : '') + '</td></tr>'; })) + (l.length > 200 ? '<p class="hint">แสดง 200 รายการล่าสุด กดคัดลอกเป็นตารางเพื่อดูครบ</p>' : '') : '<p class="note" style="margin-top:26px">ยังไม่มีรายการในช่วงนี้</p>'),
      after: function (root) {
        root.querySelector('#led').addEventListener('submit', function (e) {
          e.preventDefault(); var v = function (i) { return root.querySelector(i).value; }, a = num(v('#l-amt')), ok = a > 0 && v('#l-day'); root.querySelector('#l-err').textContent = ok ? '' : 'กรุณาใส่จำนวนเงินและวันที่'; if (!ok) return;
          S.saveEntry({ id: S.uid(), day: v('#l-day'), dir: root.querySelector('[name=dir]:checked').value, cat: v('#l-cat').trim(), amount: a, note: v('#l-note').trim() }); K.again();
        });
        K.wire(root, { span: function (b) { span = b.dataset.s; if (Net.on && (span === 'year' || span === 'all') && !Net.all()) Net.older(); else K.again(); },
          rm: function (b) { U.confirm({ title: 'ลบรายการนี้', text: 'รายการนี้จะหายจากบัญชี', yes: 'ลบ', danger: true }).then(function (y) { if (y) { S.removeEntry(b.dataset.id); K.again(); } }); },
          src: function (b) { sourceDialog(b.dataset.id); },
          tsv: function () { U.copyText([['วันที่', 'ประเภท', 'รายละเอียด', 'เงินเข้า', 'เงินออก']].concat(l.map(function (x) { return [dayText(x.day), x.cat, x.note, x.dir === 'in' ? x.amount : '', x.dir === 'out' ? x.amount : '']; })).map(function (r) { return r.map(K.cell).join('\t'); }).join('\n'), 'คัดลอกแล้ว นำไปวางใน Excel หรือ Google Sheets ได้'); } });
      } };
  }
  function sourceDialog(id) {
    var s = source(id) || { id: S.uid(), name: '', contact: '', note: '' };
    U.dialog({ key: 'src', title: id ? 'แก้ไขร้านต้นทาง' : 'เพิ่มร้านต้นทาง', cls: 'small', body: '<div class="stack">' + K.input('sr-n', 'ชื่อร้าน', s.name) + K.input('sr-c', 'เบอร์หรือ LINE', s.contact) + K.input('sr-t', 'บันทึก', s.note, 'text', '', 'เช่น ขั้นต่ำต่อรอบ วันที่ส่งของ') + '</div>', foot: (id ? '<button type="button" class="link dl" data-act="del">ลบ</button>' : '') + K.btn('save', 'บันทึก', 'check'),
      init: function (d, close) { K.wire(d, { save: function () { var v = function (x) { return d.querySelector(x).value.trim(); }; if (!v('#sr-n')) return d.querySelector('#sr-n').focus(); S.saveSource({ id: s.id, name: v('#sr-n'), contact: v('#sr-c'), note: v('#sr-t') }); close(); K.again(); }, del: function () { S.removeSource(s.id); close(); K.again(); } }); } });
  }

  // ---------- คำตอบอัตโนมัติ ----------
  function unanswered() {
    var n = {}; S.chats().forEach(function (t) { t.m.forEach(function (x) { var q = (x.t || '').trim(); if (x.w === 'c' && q.length > 3 && !Shop.askResult(q, { quiet: true, max: 1 })) n[q] = (n[q] || 0) + 1; }); });
    S.get('asked', []).forEach(function (x) { if (!Shop.askResult(x.q, { quiet: true, max: 1 })) n[x.q] = (n[x.q] || 0) + 1; }); return Object.keys(n).map(function (q) { return { q: q, n: n[q] }; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 30);
  }
  function bot() {
    var r = S.replies(), miss = unanswered(), one = function (x) { return '<li class="rule"><div class="f"><label>คำที่ลูกค้าพิมพ์<input type="text" data-k maxlength="200" value="' + esc(x.k) + '" placeholder="เช่น ปิดรอบ, รอบสั่งของ"></label></div><div class="f"><label>คำตอบ<textarea data-a rows="2" maxlength="1000">' + esc(x.a) + '</textarea></label></div><button type="button" class="link dl" data-act="rm">ลบข้อนี้</button></li>'; };
    return { title: 'คำตอบอัตโนมัติ', html: K.headline('คำตอบอัตโนมัติ', 'ตอบในแชทหน้าเว็บทันที ไม่ใช้ AI') + '<div class="ag"><section class="pn stack"><h2>ข้อความหลัก</h2><div class="f"><label for="b-hi">ข้อความทักทายเมื่อเปิดแชท</label><textarea id="b-hi" rows="2" maxlength="500" placeholder="พิมพ์ข้อความด้านล่าง หรือเลือกคำถาม">' + esc(r.hi) + '</textarea></div><div class="f"><label for="b-none">ข้อความเมื่อยังไม่มีคำตอบ</label><textarea id="b-none" rows="2" maxlength="500" placeholder="ขอบคุณสำหรับข้อความ ร้านจะตอบกลับในแชทนี้">' + esc(r.none) + '</textarea></div></section>' +
      '<section class="pn"><h2>ลองถาม</h2><div class="f"><label for="b-try">พิมพ์เหมือนลูกค้า</label><input type="text" id="b-try" autocomplete="off" placeholder="เช่น ค่าจัดส่งเท่าไร"></div><div id="b-out" style="margin-top:12px"></div></section></div>' +
      '<section class="pn" style="margin-top:20px"><h2>คำตอบที่ร้านตั้งเอง</h2><p class="hint">ใส่ได้หลายคำ คั่นด้วยจุลภาค ถ้าข้อความลูกค้ามีคำใดคำหนึ่ง ระบบใช้คำตอบนี้ก่อนคำตอบที่มีอยู่แล้ว ' + window.FAQ.length + ' ข้อ</p><ul id="rules">' + r.rules.map(one).join('') + '</ul><div class="chips cw">' + K.btn('add', 'เพิ่มคำตอบ', '', 'ghost') + K.btn('save', 'บันทึกทั้งหมด', 'check') + '</div></section>' +
      '<section class="pn" style="margin-top:20px"><h2>คำถามที่ยังไม่มีคำตอบ</h2>' + (miss.length ? '<ul class="cks">' + miss.map(function (x) { return '<li><span>' + esc(x.q.slice(0, 160)) + ' <small class="muted">' + x.n + ' ครั้ง</small></span><button type="button" class="link" data-act="from" data-q="' + esc(x.q.slice(0, 160)) + '">ตั้งคำตอบ</button></li>'; }).join('') + '</ul>' : '<p class="muted">ยังไม่มี</p>') + '</section>',
      after: function (root) {
        var ul = root.querySelector('#rules');
        function add(k) { ul.insertAdjacentHTML('beforeend', one({ k: k || '', a: '' })); ul.lastElementChild.querySelector(k ? 'textarea' : 'input').focus(); }
        function read() { return { hi: root.querySelector('#b-hi').value.trim(), none: root.querySelector('#b-none').value.trim(), rules: [].map.call(ul.children, function (li) { return { k: li.querySelector('[data-k]').value, a: li.querySelector('[data-a]').value }; }) }; }
        root.querySelector('#b-try').addEventListener('input', function (e) { var q = e.target.value.trim(); root.querySelector('#b-out').innerHTML = q ? Shop.askResult(q, { quiet: true, max: 1, rules: read().rules }) || '<p class="muted">' + esc(read().none || 'ยังไม่มีคำตอบ ลูกค้าจะเห็นข้อความเมื่อยังไม่มีคำตอบ') + '</p>' : ''; });
        K.wire(root, { add: function () { add(); }, rm: function (b) { b.closest('li').remove(); }, from: function (b) { add(b.dataset.q); }, save: function () { S.saveReplies(read()); K.again(); if (!Net.on) toast('บันทึกแล้ว'); } });
      } };
  }

  // ---------- ทีมงาน ----------
  var CAN = [['orders', 'คำสั่งซื้อ', 'ดูและเปลี่ยนสถานะคำสั่งซื้อ'], ['buy', 'รอบสั่งซื้อและบัญชี', 'เห็นต้นทุนและกำไร'], ['chat', 'ข้อความและคำตอบอัตโนมัติ', ''], ['products', 'สินค้าและราคา', ''], ['customers', 'ลูกค้าและสมาชิก', 'ตั้งรหัสชั่วคราวให้สมาชิกได้'], ['settings', 'แบรนด์และตั้งค่าร้าน', 'แก้เลขบัญชีรับเงินได้']];
  var WHY = { name: 'กรุณาใส่ชื่อ', user: 'ชื่อผู้ใช้ต้องเป็นตัวอักษรอังกฤษหรือตัวเลข 3–30 ตัว และไม่ใช่ admin', 'user-used': 'มีคนใช้ชื่อนี้แล้ว', weak: 'รหัสผ่านต้องมีอย่างน้อย 8 ตัว', can: 'กรุณาเลือกสิทธิ์อย่างน้อยหนึ่งอย่าง', many: 'เพิ่มได้ไม่เกิน 20 คน' };
  function team() {
    return { title: 'ทีมงาน', html: K.headline('ทีมงาน', 'ให้แต่ละคนมีรหัสของตัวเอง และเห็นเฉพาะงานที่ดูแล', K.btn('add', 'เพิ่มทีมงาน', 'users')) + '<div id="tm"><p class="muted">กำลังโหลด</p></div><p class="hint" style="margin-top:16px">ทีมงานเข้าที่หน้าหลังบ้านเดียวกัน แล้วใส่ชื่อผู้ใช้กับรหัส การลบคำสั่งซื้อ ข้อมูลสำรอง และหน้าทีมงาน เป็นของเจ้าของร้านเท่านั้น</p>',
      after: function (root) {
        var box = root.querySelector('#tm'), all = [];
        function draw(r) { all = r.staff; box.innerHTML = all.length ? '<ul class="ol">' + all.map(function (s) { return '<li><button type="button" class="or tmr" data-act="edit" data-id="' + esc(s.id) + '"><span><b>' + esc(s.name) + '</b><small>' + esc(s.user) + '</small></span><span class="o3">' + CAN.filter(function (c) { return s.can.indexOf(c[0]) > -1; }).map(function (c) { return c[1]; }).join(', ') + '</span></button></li>'; }).join('') + '</ul>' : '<p class="note">ยังไม่มีทีมงาน มีเพียงเจ้าของร้าน</p>'; }
        Net.staff({ op: 'staff' }).then(draw, function () { box.innerHTML = '<p class="note">โหลดไม่ได้ กรุณาลองอีกครั้ง</p>'; });
        function edit(s) {
          U.dialog({ key: 'staff', title: s ? 'แก้ไข ' + s.name : 'เพิ่มทีมงาน', body: '<form class="stack" id="sf" novalidate>' + K.input('t-name', 'ชื่อ', s ? s.name : '') + K.input('t-user', 'ชื่อผู้ใช้', s ? s.user : '', 'text', 'ตัวอักษรอังกฤษหรือตัวเลข') + '<div class="f"><label for="t-pass">' + (s ? 'ตั้งรหัสใหม่ (เว้นว่างหากไม่เปลี่ยน)' : 'รหัสผ่าน') + '</label><input type="password" id="t-pass" autocomplete="new-password" maxlength="200"><span class="hint">อย่างน้อย 8 ตัว</span></div><fieldset><legend>ดูแลเรื่อง</legend>' + CAN.map(function (c) { return '<label class="ck"><input type="checkbox" value="' + c[0] + '"' + (s && s.can.indexOf(c[0]) > -1 ? ' checked' : '') + '><span>' + c[1] + (c[2] ? '<br><small class="muted">' + c[2] + '</small>' : '') + '</span></label>'; }).join('') + '</fieldset><p class="err" role="alert"></p></form>', foot: (s ? '<button type="button" class="link dl" data-act="del">ลบทีมงาน</button>' : '') + K.btn('save', 'บันทึก', 'check'),
            init: function (d, close) {
              var v = function (x) { return d.querySelector(x).value; }, err = d.querySelector('.err');
              function save() { Net.staff({ op: 'staffSave', id: s && s.id, name: v('#t-name'), user: v('#t-user'), password: v('#t-pass') || undefined, can: [].map.call(d.querySelectorAll('fieldset input:checked'), function (i) { return i.value; }) }).then(function (r) { draw(r); close(); toast('บันทึกแล้ว'); }, function (e) { err.textContent = WHY[e.message] || 'บันทึกไม่ได้ กรุณาลองอีกครั้ง'; }); }
              d.querySelector('form').addEventListener('submit', function (e) { e.preventDefault(); save(); });
              K.wire(d, { save: save, del: function () { U.confirm({ title: 'ลบ ' + s.name, text: 'คนนี้จะเข้าหลังบ้านไม่ได้ภายใน 1 นาที', yes: 'ลบ', danger: true }).then(function (y) { if (y) Net.staff({ op: 'staffRemove', id: s.id }).then(function (r) { draw(r); close(); }, function () { err.textContent = 'ลบไม่ได้ กรุณาลองอีกครั้ง'; }); }); } });
            } });
        }
        K.wire(root, { add: function () { edit(); }, edit: function (b) { edit(all.find(function (s) { return s.id === b.dataset.id; })); } });
      } };
  }
  return { buy: buy, books: books, bot: bot, team: team, waiting: function () { return waiting().filter(on).length; } };
})();
