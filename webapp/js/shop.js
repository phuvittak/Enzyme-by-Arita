/* หน้าร้านทุกหน้า แต่ละฟังก์ชันคืน { title, html, after } ให้ js/app.js เอาไปแสดง */
window.Shop = (function () {
  'use strict';
  var S = window.Store, U = window.UI, Net = window.Net, esc = U.esc, baht = U.baht, icon = U.icon;
  var A = window.Answers, fill = A.fill, shipWords = A.shipWords, contacts = A.contacts, lineUrl = A.lineUrl, lineFills = A.lineFills, search = A.search; // js/answers.js
  var CAT = {}; window.CATS.forEach(function (c) { CAT[c.id] = c; });

  // ---------- ชิ้นส่วนที่ใช้ซ้ำ ----------
  // ใช้ภาพสินค้าจริงเท่านั้น สินค้าที่ยังไม่มีภาพแสดงเป็นป้ายชื่อ ไม่วาดภาพแทน
  function pic(p, src, alt) {
    src = src || p.img;
    return src ? '<span class="pr" style="--h:' + (+p.h || 70) + '%"><img src="' + esc(src) + '" alt="' + esc(alt == null ? p.name : alt) + '" loading="lazy" decoding="async"></span>' : '<span class="noimg" aria-hidden="true">' + U.th(p.name) + '</span>';
  }
  function flag(p) { return !S.brand().draft ? '' : !p.img ? '<span class="flag">รอภาพสินค้า</span>' : p.imgNote ? '<span class="flag">รอภาพขนาดจริง</span>' : ''; }
  function tag(p) { var t = U.price(p); return '<p class="tag">' + (t === U.ASK ? t : t.replace(/ บาท$/, ' <small>บาท</small>').replace(/^เริ่ม /, '<small>เริ่ม</small> ')) + '</p>'; }
  function sizeText(p) { return p.variants.length === 1 ? p.variants[0].label : p.variants.length + ' แบบ'; }
  function action(p) {
    var pr = S.priced(p);
    if (!pr.length) return '<a class="btn ghost sm" href="#p-' + p.id + '">ดูรายละเอียด</a>';
    if (!p.variants.some(function (v) { return S.canBuy(p, v); })) return '<button class="btn sm" disabled>สินค้าหมด</button>';
    if (p.variants.length > 1) return '<a class="btn sm" href="#p-' + p.id + '">เลือกแบบ</a>';
    return '<button type="button" class="btn sm" data-add="' + p.id + '/' + p.variants[0].id + '">เพิ่มลงตะกร้า<span class="vh"> ' + esc(p.name) + '</span></button>';
  }
  function card(p) {
    return '<li class="it ' + p.cat + '">' + flag(p) + '<div class="stage">' + pic(p) + '</div><div class="board"></div>' + tag(p) +
      '<div class="nm"><h3><a href="#p-' + p.id + '">' + U.th(p.name) + '</a></h3><p>' + esc(p.type) + '<b>' + esc(sizeText(p)) + '</b></p></div><div class="act">' + action(p) + '</div></li>';
  }
  function thumb(p) { return '<div class="th ' + p.cat + '">' + (p.img ? pic(p) : icon('box', 34)) + '</div>'; }
  function byCat(id) { return S.products().filter(function (p) { return p.cat === id; }); }

  function needs(f) {
    if (!S.brand().draft) return '';
    var b = S.brand(), w = f.wait || (f.id === 'lead' && !b.leadTime ? 'ระยะเวลาจัดส่ง' : f.id === 'returns' && !b.returns ? 'เงื่อนไขการคืนสินค้าฉบับเต็ม' : f.id === 'contact' && !b.line ? 'LINE ของร้าน' : f.id === 'ship' && b.shipping.mode === 'tell' ? 'อัตราค่าจัดส่ง' : '');
    return w ? '<br><span class="wait">รอข้อมูล: ' + esc(w) + '</span>' : '';
  }
  function answer(f) { return U.th(fill(f.a)) + (f.link ? ' <a class="nb" href="' + f.link[0] + '">' + esc(f.link[1]) + '</a>' : '') + needs(f); }
  function qa(f, open) { return '<details class="qa"' + (open ? ' open' : '') + '><summary><span>' + U.th(f.q) + '</span></summary><div>' + answer(f) + '</div></details>'; }

  function priceHit(p) {
    var v = S.priced(p);
    return '<div class="hit"><h3>' + U.th(p.name) + ' ราคาเท่าไร</h3><p>' + (v.length ? v.map(function (x) { return esc([x.group, x.label].filter(Boolean).join(' ')) + ' ' + baht(x.price) + ' บาท'; }).join('<br>') : 'ร้านอยู่ระหว่างกำหนดราคา กรุณาสอบถามทางแชท') + '</p><a class="link" href="#p-' + p.id + '">ดูสินค้านี้ ' + icon('next', 18) + '</a></div>';
  }
  // o.quiet = ระหว่างพิมพ์ในกล่องแชท ไม่พบก็เงียบไว้และไม่จดเป็นคำถามที่ยังไม่มีคำตอบ
  function askResult(q, o) {
    o = o || {}; var r = A.find(q, o), faq = r.faq || [];
    if (r.own) return '<div class="hit"><p>' + esc(r.own).replace(/\n/g, '<br>') + '</p></div>';
    if (r.prices) return r.prices.map(priceHit).join('');
    if (faq.length) return faq.map(function (f) { return '<div class="hit' + (f.care ? ' care' : '') + '"><h3>' + U.th(f.q) + '</h3><p>' + answer(f) + '</p>' + (f.p && f.p.length === 1 ? '<a class="link" href="#p-' + f.p[0] + '">ดูสินค้านี้ ' + icon('next', 18) + '</a>' : '') + '</div>'; }).join('');
    var send = '<button type="button" class="link" data-chat="' + esc(q) + '">ส่งคำถามนี้ให้ร้าน ' + icon('next', 18) + '</button>';
    // เรื่องที่ร้านต้องตอบเอง ในกล่องแชทข้อความถึงร้านแล้ว จึงไม่ต้องมีปุ่มส่ง
    if (r.shop && r.shop.a) return '<div class="hit care"><p>' + U.th(fill(r.shop.a)) + '</p>' + (o.quiet ? '<p>ร้านจะตอบกลับในแชทนี้</p>' : send) + '</div>';
    if (r.shop && !o.quiet) { S.logAsk(q); return '<div class="hit"><h3>เรื่องนี้ให้ร้านตอบโดยตรง</h3><p>ส่งคำถามนี้ไว้ ร้านจะตอบกลับทางแชท</p>' + send + '</div>'; }
    if (r.products) return '<div class="hit"><h3>สินค้าที่เกี่ยวข้อง</h3><p>' + r.products.map(function (p) { return '<a href="#p-' + p.id + '">' + esc(p.name) + '</a> ' + esc(U.price(p)); }).join('<br>') + '</p></div>';
    if (o.quiet) return ''; S.logAsk(q);
    return '<div class="hit"><h3>ยังไม่มีคำตอบสำหรับคำถามนี้</h3><p>ลองใช้คำที่สั้นลง หรือส่งคำถามนี้ให้ร้านตอบ</p>' + send + '</div>';
  }
  function askForm(id, val) { return '<form class="askform" data-ask><label class="vh" for="' + id + '">พิมพ์คำถาม</label><input type="search" id="' + id + '" name="q" placeholder="เช่น ค่าจัดส่งเท่าไร" autocomplete="off" value="' + esc(val || '') + '"><button class="btn">ค้นหาคำตอบ</button></form>'; }

  // ---------- 1 กระปุกรับประทานได้กี่วัน ----------
  // คิดจากจำนวนในกระปุกกับจำนวนครั้งต่อวัน (perDay ใน data/products.js)
  function dayText(n) { return n === Math.floor(n) ? n + ' วัน' : n % 1 === .5 ? Math.floor(n) + ' วันครึ่ง' : 'เกือบ ' + Math.ceil(n) + ' วัน'; }
  function daysBlock(p) {
    var v = p.perDay && p.variants.find(function (x) { return x.count && x.price != null; }); if (!v) return '';
    return '<section><h2>1 กระปุก รับประทานได้กี่วัน</h2><div class="bars">' + [1, 2].map(function (each) {
      return '<div><b>ครั้งละ ' + each + ' ' + esc(v.unit) + '</b><div class="bar"><i style="width:' + 62 / each + '%"></i><em>' + dayText(v.count / p.perDay / each) + '</em></div></div>';
    }).join('') + '</div></section>';
  }
  // ---------- อัตราส่วนผสม และเวลาดื่ม ----------
  function mixTable(p) {
    return !p.mix ? '' : '<table class="mixt"><caption>อัตราส่วนผสมตามการใช้งาน</caption><thead><tr><th scope="col">การใช้งาน</th><th scope="col">ผง</th><th scope="col">น้ำ</th></tr></thead><tbody>' + p.mix.map(function (m) { return '<tr><th scope="row">' + U.th(m[0]) + '<small>' + U.th(m[3]) + '</small></th><td>' + esc(m[1]) + '</td><td>' + esc(m[2]) + '</td></tr>'; }).join('') + '</tbody></table>';
  }
  function times(p) {
    return !p.times ? '' : '<div class="times"><p>' + U.th(p.times.dose) + '</p><ol>' + p.times.at.map(function (t) { return '<li><b>' + esc(t[0]) + '</b><span>' + U.th(t[1]) + '</span></li>'; }).join('') + '</ol></div>';
  }

  // ---------- หน้าแรก ----------
  // หัวข้อใหญ่บนสุดใช้คำใต้ชื่อร้าน (แก้ที่หลังบ้าน > แบรนด์) หลังบ้านใช้ข้อความเดียวกันในภาพตัวอย่าง
  function headline(b) { return U.th(b.tagline || b.name); }
  // ช่องหมวดบนชั้นวางในหน้าแรก วางเฉพาะภาพสินค้าจริงของหมวดนั้น
  function catTile(c) {
    var items = byCat(c.id), shots = items.filter(function (p) { return p.img; }), tall = shots.filter(function (p) { return !p.wide; }).slice(0, 4);
    if (!tall.length) tall = shots.slice(0, 1);
    return '<a class="cat ' + c.id + '" href="#shop-' + c.id + '"><span class="stage">' + (tall.length ? tall.map(function (p) { return pic(p, '', ''); }).join('') : items.slice(0, 1).map(function (p) { return pic(p); }).join('')) + '</span><span class="cap"><b>' + U.th(c.name) + '</b><small>' + items.length + ' รายการ</small></span></a>';
  }
  // ---------- หน้าหมวดหมู่ ----------
  function catPage() {
    return { title: 'หมวดหมู่', html: '<section class="wrap" style="padding-block:30px 24px"><h1 tabindex="-1">หมวดหมู่</h1><p style="margin-top:4px">เลือกหมวดเพื่อดูสินค้าและราคา</p></section><div class="cl">' + window.CATS.map(function (c) {
      return '<section class="cr ' + c.id + '">' + catTile(c) + '<div><h2><a href="#shop-' + c.id + '">' + U.th(c.name) + '</a></h2><p>' + U.th(c.desc) + '</p><ul>' + byCat(c.id).map(function (p) { return '<li><a href="#p-' + p.id + '">' + U.th(p.name) + '</a><span>' + esc(U.price(p)) + '</span></li>'; }).join('') + '</ul></div></section>';
    }).join('') + '</div>' };
  }
  function facts() {
    var b = S.brand(), ship = shipWords();
    return '<section class="facts" aria-label="การจัดส่งและการติดต่อ"><ul class="wrap">' + [
      ['truck', ship[0], ship[1], ''],
      ['chat', 'สอบถามร้านได้ทุกหน้า', b.line ? 'ข้อความส่งเข้า LINE ของร้าน' : 'ดูคำตอบได้ทันที หรือส่งคำถามให้ร้าน', '<button type="button" class="link" data-chat="">พิมพ์คำถาม</button>'],
      b.phone ? ['phone', 'โทร. ' + b.phone, 'สอบถามหรือแจ้งคำสั่งซื้อทางโทรศัพท์', '<a class="link" href="tel:' + b.phone.replace(/[^\d+]/g, '') + '">โทรหาร้าน</a>'] : ['pin', 'จัดส่งพัสดุทั่วประเทศ', 'ร้านส่งเลขพัสดุให้ทางแชท', '']
    ].map(function (f) { return '<li>' + icon(f[0], 34) + '<div><h2>' + esc(f[1]) + '</h2><p>' + U.th(f[2]) + '</p>' + f[3] + '</div></li>'; }).join('') + '</ul></section>';
  }
  // หมวดที่มีสินค้าเดียว แสดงเต็มแถวพร้อมทุกแบบและราคา แทนการ์ดใบเดียวบนชั้นยาว
  function feature(p, h) {
    return '<div class="feat"><div class="wrap"><div class="stage">' + flag(p) + pic(p) + '</div><div class="side"><' + h + '><a href="#p-' + p.id + '">' + U.th(p.name) + '</a></' + h + '><p>' + U.th(p.type) + '</p><ul>' + p.variants.map(function (v) {
      return '<li><span>' + esc([v.group, v.label].filter(Boolean).join(' ')) + '</span><b>' + (v.price == null ? U.ASK : baht(v.price) + ' บาท') + '</b>' + (v.price == null ? '<a class="btn ghost sm" href="#p-' + p.id + '">ดูรายละเอียด</a>' : S.canBuy(p, v) ? '<button type="button" class="btn sm" data-add="' + p.id + '/' + v.id + '">เพิ่มลงตะกร้า<span class="vh"> ' + esc(p.name + ' ' + v.label) + '</span></button>' : '<button class="btn sm" disabled>สินค้าหมด</button>') + '</li>';
    }).join('') + '</ul>' + times(p) + (p.warn && p.warn[0] ? '<p class="small">' + U.th(p.warn[0]) + '</p>' : '') + '<a class="link" href="#p-' + p.id + '">' + ((p.how || []).length || p.mix || p.times ? 'ดูวิธีใช้' : 'ดูรายละเอียด') + ' ' + icon('next', 18) + '</a></div></div></div>';
  }
  function shelf(id) {
    var c = CAT[id], items = byCat(id); if (!items.length) return '';
    return '<section class="shelf ' + id + '" aria-labelledby="h-' + id + '"><div class="wrap hd"><h2 id="h-' + id + '">' + U.th(c.name) + '</h2>' + (items.length > 1 ? '<a class="link" href="#shop-' + id + '">ดูทั้งหมด<span class="lg">' + items.length + ' รายการ</span>' + icon('next', 18) + '</a>' : '') + '<p>' + U.th(c.desc) + '</p></div>' +
      (items.length === 1 ? feature(items[0], 'h3') : '<ul class="row" tabindex="0" aria-label="สินค้าหมวด' + esc(c.name) + '">' + items.map(card).join('') + '</ul>') + '</section>';
  }
  function home() {
    var b = S.brand(), cats = window.CATS.filter(function (c) { return byCat(c.id).length; });
    var html = '<section class="hero"><div class="wrap"><div><h1>' + headline(b) + '</h1><p>' + U.th('ผลิตภัณฑ์คุณภาพจากเครือ K5 เพื่อคุณและครอบครัว') + '</p></div>' +
      '<form class="sky" data-search role="search"><label class="vh" for="q-home">ค้นหาสินค้า</label><input type="search" id="q-home" name="q" placeholder="เช่น เจลล้างหน้า ยาสีฟัน" autocomplete="off"><button class="btn">ค้นหา</button></form></div></section>' +
      '<nav class="cats" aria-label="เลือกสินค้าตามหมวด" style="--n:' + cats.length + '">' + cats.map(catTile).join('') + '</nav>' + facts() + cats.map(function (c) { return shelf(c.id); }).join('') +
      '<section class="band"><div class="wrap"><h2>ขั้นตอนการสั่งซื้อ</h2><ol class="steps">' + [
        ['เลือกสินค้าลงตะกร้า', 'เลือกแบบและจำนวน ระบบคำนวณยอดรวมพร้อมค่าจัดส่งให้ทันที'], ['กรอกที่อยู่จัดส่ง', b.membersOnly ? 'เข้าสู่ระบบสมาชิก แล้วใส่ชื่อ เบอร์โทรศัพท์ และที่อยู่' : 'ใช้ชื่อ เบอร์โทรศัพท์ และที่อยู่ ไม่ต้องสมัครสมาชิก'],
        S.payOptions()[0].id === 'later' ? ['ยืนยันคำสั่งซื้อ', 'คำสั่งซื้อส่งถึงร้านทันที ร้านแจ้งเลขบัญชีหลังยืนยันยอด'] : ['โอนเงินและแนบสลิป', 'หน้าถัดไปมีช่องทางโอนเงินและช่องแนบสลิป ร้านตรวจสอบแล้วจึงเตรียมจัดส่ง']
      ].map(function (s) { return '<li><h3>' + s[0] + '</h3><p>' + s[1] + '</p></li>'; }).join('') + '</ol></div></section>' + askSection();
    return { title: b.name, html: html };
  }
  function askSection() {
    var all = A.list(), top = ['k5-how', 'ship', 'pay', 'reg', 'returns'].map(function (id) { return all.find(function (f) { return f.id === id; }); }).filter(Boolean);
    return '<section class="band" style="padding-top:0"><div class="wrap askbox"><div><h2>สอบถามก่อนสั่งซื้อ</h2><p style="margin-top:6px">พิมพ์คำถามสั้น ๆ ระบบจะแสดงคำตอบที่ร้านเตรียมไว้</p>' + askForm('ask-home') + '<div class="hits" id="hits" aria-live="polite"></div><p style="margin-top:14px"><button type="button" class="btn ghost" data-chat="">' + icon('chat') + 'สอบถามร้านโดยตรง</button></p></div><div><div class="qas">' + top.map(function (f) { return qa(f); }).join('') + '</div><p><a class="link" href="#help">คำถามทั้งหมด ' + all.length + ' ข้อ ' + icon('next', 18) + '</a></p></div></div></section>';
  }

  // ---------- หน้าสินค้าทั้งหมด ----------
  var list = { q: '', sort: 'cat' };
  function shop(cat) {
    var c = CAT[cat];
    return { title: c ? c.name : 'สินค้าทั้งหมด', html: '<section class="wrap" style="padding-block:26px 22px"><h1 tabindex="-1">' + (c ? U.th(c.name) : 'สินค้าทั้งหมด') + '</h1><p style="margin:4px 0 18px">' + U.th(c ? c.desc : 'จัดเรียงตามหมวดสินค้า') + '</p>' +
      '<div class="find"><div><label class="vh" for="q">ค้นหาสินค้า</label><input type="search" id="q" placeholder="ค้นหาสินค้า" value="' + esc(list.q) + '" autocomplete="off"></div><div><label class="vh" for="sort">เรียงตาม</label><select id="sort"><option value="cat">ตามหมวด</option><option value="low">ราคาต่ำไปสูง</option><option value="high">ราคาสูงไปต่ำ</option></select></div></div>' +
      '<nav class="chips" style="margin-top:14px" aria-label="หมวดสินค้า"><a class="chip" href="#shop"' + (c ? '' : ' aria-current="page"') + '>ทั้งหมด <b>' + S.products().length + '</b></a>' + window.CATS.map(function (x) { return '<a class="chip" href="#shop-' + x.id + '"' + (x.id === cat ? ' aria-current="page"' : '') + '>' + esc(x.name) + ' <b>' + byCat(x.id).length + '</b></a>'; }).join('') + '</nav><p class="vh" id="found" role="status"></p></section><div id="results"></div>',
      after: function (root) {
        var q = root.querySelector('#q'), s = root.querySelector('#sort'), out = root.querySelector('#results'), on = root.querySelector('.chips [aria-current]'); s.value = list.sort;
        if (on) on.parentNode.scrollLeft = on.offsetLeft - on.parentNode.offsetLeft - 60; // มือถือแถบหมวดเลื่อนข้างได้ ให้หมวดที่เลือกอยู่ในจอ
        function wall(items) { return '<ul class="wallgrid">' + items.map(card).join('') + '</ul>'; }
        function draw() {
          list.q = q.value; list.sort = s.value;
          var asked = list.q.trim(), r = (asked ? search(asked) : S.products()).filter(function (p) { return !c || p.cat === cat; });
          var key = function (p) { var m = S.minPrice(p); return m == null ? (list.sort === 'low' ? 1e9 : -1) : m; };
          if (list.sort === 'low') r.sort(function (a, b) { return key(a) - key(b); }); if (list.sort === 'high') r.sort(function (a, b) { return key(b) - key(a); });
          root.querySelector('#found').textContent = 'พบ ' + r.length + ' รายการ';
          var other = !r.length && c && asked ? search(asked).length : 0;
          // ไม่ได้ค้นหาและไม่ได้เรียงราคา: แยกเป็นหมวดตามแผ่นพับ
          out.innerHTML = !r.length ? '<div class="wrap" style="padding-bottom:50px"><div class="empty">' + icon('search', 54) + '<h2>' + (asked ? 'ไม่พบสินค้าที่ตรงกับ “' + esc(asked) + '”' : 'หมวดนี้ยังไม่มีสินค้า') + '</h2><p>' + (other ? 'มี ' + other + ' รายการในหมวดอื่น' : 'ลองใช้คำที่สั้นลง หรือเลือกดูตามหมวด') + '</p><button type="button" class="btn" data-clearq="' + (other || !asked ? 'all' : '') + '">' + (other ? 'แสดงจากทุกหมวด' : asked ? 'ล้างคำค้นหา' : 'ดูสินค้าทั้งหมด') + '</button></div></div>'
            : asked || list.sort !== 'cat' ? wall(r)
            : window.CATS.map(function (x) { var g = r.filter(function (p) { return p.cat === x.id; }); return !g.length ? '' : '<section class="shelf ' + x.id + '">' + (c ? '' : '<div class="wrap hd"><h2>' + U.th(x.name) + '</h2><p>' + U.th(x.desc) + '</p></div>') + (g.length === 1 ? feature(g[0], c ? 'h2' : 'h3') : wall(g)) + '</section>'; }).join('');
          U.hold(out); fit();
        }
        // เฉลี่ยจำนวนต่อแถวให้ชั้นเต็มทุกแถว เช่น 6 ชิ้นวาง 3+3 ไม่ใช่ 5+1
        function fit() { out.querySelectorAll('.wallgrid').forEach(function (g) { var n = g.children.length, w = g.clientWidth - 2 * parseFloat(getComputedStyle(g).paddingLeft), most = Math.max(2, Math.floor(w / (w < 620 ? 160 : 230))); g.style.setProperty('--c', Math.ceil(n / Math.ceil(n / most))); }); }
        q.addEventListener('input', draw); s.addEventListener('change', draw); draw(); window.addEventListener('resize', fit);
        out.addEventListener('click', function (e) { var b = e.target.closest('[data-clearq]'); if (!b) return; if (b.dataset.clearq === 'all') location.hash = '#shop'; else { q.value = ''; draw(); q.focus(); } });
        return function () { window.removeEventListener('resize', fit); };
      } };
  }

  // ---------- หน้าสินค้าเดียว ----------
  function perUnit(v) { return v.count > 1 && v.price != null ? 'เฉลี่ย' + v.unit + 'ละ ' + baht(v.price / v.count) + ' บาท' : ''; }
  function product(id) {
    var p = S.product(id); if (!p || p.hidden) return notFound();
    var c = CAT[p.cat], first = p.variants.find(function (v) { return S.canBuy(p, v); }) || p.variants[0], buyable = p.variants.some(function (v) { return S.canBuy(p, v); });
    var imgs = p.img ? [p.img].concat(p.more || []) : [], b = S.brand(), steps = p.how || [], faq = A.list().filter(function (f) { return (f.p || []).indexOf(p.id) > -1 && !(f.how && steps.length); });
    var groups = []; p.variants.forEach(function (v) { var g = groups.find(function (x) { return x.n === (v.group || ''); }); if (!g) groups.push(g = { n: v.group || '', v: [] }); g.v.push(v); });
    var ask = (p.ask || []).filter(function (a) { return !(S.get('askDone', {})[p.id] || []).includes(a); });
    var warn = (p.supplement ? window.SUPPLEMENT_WARN : []).concat(p.warn || []);
    var how = steps.length || p.mix || p.times ? '<section><h2>' + (p.supplement ? 'วิธีรับประทาน' : p.cat === 'drink' ? 'วิธีดื่ม' : 'วิธีใช้') + '</h2>' + (steps.length ? '<ol class="do">' + steps.map(function (h) { return '<li><span>' + U.th(h) + '</span></li>'; }).join('') + '</ol>' : '') + times(p) + mixTable(p) + '</section>' : '';
    var plan = daysBlock(p), ship = shipWords().join(' ');
    // คำเตือนไปอยู่คอลัมน์ที่สั้นกว่า นับคร่าว ๆ จากจำนวนบรรทัดของแต่ละฝั่ง
    var longer = steps.length + (p.mix ? 5 : 0) + (p.times ? 2 : 0) + (p.facts || []).length + 2 > faq.length * 1.2 + (plan ? 3 : 0);
    var facts = '<section><h2>ข้อมูลสินค้า</h2><dl class="kv">' + (p.facts || []).concat([['แบบที่จำหน่าย', groups.map(function (g) { return (g.n ? g.n + ' ' : '') + g.v.map(function (v) { return v.label; }).join(', '); }).join(' และ ')], ['หมวดสินค้า', c.name]]).map(function (f) { return '<div><dt>' + esc(f[0]) + '</dt><dd>' + U.th(f[1]) + '</dd></div>'; }).join('') + '</dl></section>';
    var care = warn.length ? '<section class="caut"><h2>คำเตือน</h2><ul>' + warn.map(function (w) { return '<li>' + U.th(w) + '</li>'; }).join('') + '</ul></section>' : '';
    var asked = faq.length ? '<section><h2>คำถามเกี่ยวกับสินค้านี้</h2><div class="qas">' + faq.map(function (f) { return qa(f); }).join('') + '</div></section>' : '';
    var lone = how && !plan && !care && !asked; // ไม่มีอะไรไว้ฝั่งขวา ให้ข้อมูลสินค้าไปอยู่ตรงนั้น
    var html = '<article><div class="pdp"><div class="show ' + p.cat + '">' + flag(p) + '<p class="incat"><a href="#shop-' + p.cat + '">' + U.th(c.name) + '</a></p><div class="stage" id="stage">' + pic(p) + '</div><div class="board"></div>' + (p.imgNote ? '<p class="imgnote">' + U.th(p.imgNote) + '</p>' : '') + (imgs.length > 1 ? '<div class="thumbs">' + imgs.map(function (s, i) { return '<button type="button" data-img="' + esc(s) + '" aria-pressed="' + (!i) + '" aria-label="ภาพที่ ' + (i + 1) + '"><img src="' + esc(s) + '" alt=""></button>'; }).join('') + '</div>' : '') + '</div>' +
      '<div class="buy"><nav class="crumb" aria-label="เส้นทาง"><a href="#shop">สินค้า</a><span aria-hidden="true">/</span><a href="#shop-' + p.cat + '">' + U.th(c.name) + '</a></nav><h1 tabindex="-1" style="font-size:clamp(28px,3.4vw,40px)">' + U.th(p.name) + '</h1><p>' + U.th(p.type) + (p.variants.length === 1 ? ' · ' + esc(p.variants[0].label) : '') + '</p>' +
      '<p class="big" id="price" aria-live="polite"></p><p class="muted" id="unit"></p>' +
      (p.variants.length > 1 ? groups.map(function (g, gi) { return '<fieldset class="vars"><legend>' + esc(g.n || 'เลือกแบบ') + '</legend><div>' + g.v.map(function (v) { var off = v.price != null && S.stockOf(v) <= 0; return '<label class="var"><input type="radio" name="v" id="v-' + v.id + '" value="' + v.id + '"' + (v.id === first.id ? ' checked' : '') + (off ? ' disabled' : '') + '><span>' + esc(v.label) + '<small>' + (off ? 'สินค้าหมด' : v.price == null ? U.ASK : baht(v.price) + ' บาท') + '</small></span></label>'; }).join('') + '</div></fieldset>'; }).join('') : '') +
      (buyable ? '<div class="get"><div class="qty"><button type="button" data-step="-1" aria-label="ลดจำนวน">' + icon('minus') + '</button><input type="number" id="qty" value="1" min="1" max="999" inputmode="numeric" aria-label="จำนวน"><button type="button" data-step="1" aria-label="เพิ่มจำนวน">' + icon('plus') + '</button></div><button type="button" class="btn" data-buy="add">เพิ่มลงตะกร้า</button><button type="button" class="btn ghost" data-buy="now">สั่งซื้อทันที</button></div>'
        : '<div class="get">' + (S.priced(p).length ? '<button class="btn" disabled>สินค้าหมด</button>' : '<button type="button" class="btn" data-chat="สอบถามราคา ' + esc(p.name) + '">สอบถามราคา</button>') + '</div>') +
      '<p class="small muted" id="left" style="margin-top:10px"></p>' +
      '<ul class="also"><li>' + icon('truck') + '<span>' + U.th(ship) + '</span></li><li>' + icon('chat') + '<button type="button" class="link" id="askthis" data-chat="">สอบถามสินค้านี้</button></li></ul>' +
      (b.draft && ask.length ? '<p class="need"><b>รอข้อมูลจากร้าน</b> ' + ask.map(U.th).join(' · ') + '</p>' : '') + '</div></div>' +
      '<div class="band"><div class="wrap info ' + p.cat + '">' +
      '<div>' + how + (lone ? '' : facts) + (longer ? '' : care) + '</div><div>' + (lone ? facts : '') + plan + (longer ? care : '') + asked + '</div></div></div></article>';
    var more = byCat(p.cat).filter(function (x) { return x.id !== p.id; });
    if (more.length) html += '<section class="shelf ' + p.cat + '"><div class="wrap hd" style="padding-bottom:6px"><h2>สินค้าอื่นในหมวดเดียวกัน</h2></div><ul class="row" tabindex="0" aria-label="สินค้าอื่นในหมวดเดียวกัน">' + more.map(card).join('') + '</ul></section>';
    if (buyable) html += '<div class="stick" id="stick"><b><span id="price2"></span>' + (p.variants.length > 1 ? '<small id="var2"></small>' : '') + '</b><button type="button" class="btn" data-buy="add">เพิ่มลงตะกร้า</button></div>';
    return { title: p.name, html: html, after: function (root) {
      var qty = root.querySelector('#qty');
      function cur() { var r = root.querySelector('input[name=v]:checked'); return S.variant(p, r ? r.value : first.id); }
      function draw() {
        var v = cur(), n = qty ? Math.max(1, +qty.value || 1) : 1, left = S.stockOf(v);
        root.querySelector('#price').textContent = v.price == null ? U.ASK : baht(v.price) + ' บาท';
        root.querySelector('#unit').textContent = [p.variants.length > 1 ? [v.group, v.label].filter(Boolean).join(' ') : '', perUnit(v)].filter(Boolean).join(' · ');
        root.querySelector('#left').textContent = left === Infinity || v.price == null ? '' : left ? 'คงเหลือ ' + left + ' ชิ้น' : 'แบบนี้สินค้าหมด';
        var p2 = root.querySelector('#price2'); if (p2) p2.textContent = v.price == null ? U.ASK : baht(v.price * n) + ' บาท';
        var v2 = root.querySelector('#var2'); if (v2) v2.textContent = v.label;
        root.querySelector('#askthis').dataset.chat = 'สอบถาม ' + [p.name, v.group, v.label].filter(Boolean).join(' ') + ' ';
        root.querySelectorAll('[data-buy]').forEach(function (x) { x.disabled = !S.canBuy(p, v); });
      }
      root.addEventListener('change', function (e) { if (e.target.name === 'v' || e.target.id === 'qty') draw(); });
      root.addEventListener('click', function (e) {
        var s = e.target.closest('[data-step]'), im = e.target.closest('[data-img]'), buy = e.target.closest('[data-buy]');
        if (s && s.closest('.get')) { qty.value = Math.max(1, Math.min(999, (+qty.value || 1) + +s.dataset.step)); draw(); }
        if (im) { root.querySelector('#stage').innerHTML = pic(p, im.dataset.img); root.querySelectorAll('[data-img]').forEach(function (x) { x.setAttribute('aria-pressed', x === im); }); }
        if (buy) { var ok = add(p.id, cur().id, Math.max(1, +qty.value || 1), buy.dataset.buy === 'now'); if (ok && buy.dataset.buy === 'now') location.hash = '#cart'; }
      });
      draw();
      var st = root.querySelector('#stick'), get = root.querySelector('.get'); if (!st) return;
      // แถบซื้อด้านล่างบนมือถือ: ซ่อนเฉพาะตอนที่ปุ่มจริงมองเห็นอยู่ (136 = ความสูงแถบซื้อกับเมนูล่าง)
      function peek() { var r = get.getBoundingClientRect(); st.hidden = r.bottom > 0 && r.top < window.innerHeight - 136; }
      window.addEventListener('scroll', peek, { passive: true }); window.addEventListener('resize', peek); peek();
      return function () { window.removeEventListener('scroll', peek); window.removeEventListener('resize', peek); };
    } };
  }
  function add(pid, vid, n, quiet) {
    var got = S.addToCart(pid, vid, n), p = S.product(pid);
    if (!got) { U.toast('<span>เพิ่มไม่ได้ สินค้าคงเหลือมีเท่านี้</span>'); return false; }
    if (!quiet) U.toast(icon('check') + '<span>เพิ่ม ' + esc(p.name) + (got > 1 ? ' ' + got + ' ชิ้น' : '') + ' ลงตะกร้าแล้ว</span><a href="#cart">ดูตะกร้า</a>');
    return true;
  }
  function notFound() { return { title: 'ไม่พบหน้าที่ต้องการ', html: '<section class="wrap band"><div class="empty">' + icon('search', 54) + '<h1 tabindex="-1">ไม่พบหน้าที่ต้องการ</h1><p>ลิงก์อาจไม่ครบ หรือสินค้าไม่ได้แสดงแล้ว</p><a class="btn" href="#shop">ดูสินค้าทั้งหมด</a></div></section>' }; }

  // ---------- ตะกร้า ----------
  function totals(sum, ship, pickup) {
    return '<dl><div><dt>ค่าสินค้า</dt><dd>' + baht(sum) + ' บาท</dd></div><div><dt>ค่าจัดส่ง</dt><dd>' + (pickup ? 'รับที่ร้าน' : ship == null ? 'ร้านแจ้งก่อนชำระเงิน' : ship ? baht(ship) + ' บาท' : 'จัดส่งฟรี') + '</dd></div><div class="tot"><dt>ยอดรวม</dt><dd>' + baht(sum + (ship || 0)) + ' บาท</dd></div></dl>';
  }
  // ตะกร้าว่าง: วางสินค้าจริงของร้านบนชั้นแทนรูปไอคอน แล้วให้เลือกหมวดต่อได้ทันที
  function emptyCart() {
    var shots = [], all = S.products().filter(function (p) { return p.img && !p.wide; });
    window.CATS.forEach(function (c) { var p = all.find(function (x) { return x.cat === c.id; }); if (p) shots.push(p); }); all.forEach(function (p) { if (shots.length < 4 && shots.indexOf(p) < 0) shots.push(p); });
    return '<section class="ecart"><div class="stage" aria-hidden="true">' + shots.slice(0, 4).map(function (p) { return pic(p, '', ''); }).join('') + '</div><div class="board"></div><div class="wrap"><h1 tabindex="-1">ยังไม่มีสินค้าในตะกร้า</h1><p>สินค้าที่เลือกไว้จะแสดงที่นี่</p><a class="btn" href="#shop">เลือกดูสินค้า</a><nav aria-label="หมวดสินค้า"><ul>' + window.CATS.filter(function (c) { return byCat(c.id).length; }).map(function (c) { return '<li><a class="chip" href="#shop-' + c.id + '">' + esc(c.name) + '</a></li>'; }).join('') + '</ul></nav></div></section>';
  }
  function cart() {
    var lines = S.cart(), sum = S.cartSum(), s = S.brand().shipping;
    if (!lines.length) return { title: 'ตะกร้าสินค้า', html: emptyCart() };
    var count = lines.reduce(function (n, l) { return n + l.qty; }, 0), gap = s.mode === 'flat' && +s.freeOver > sum ? +s.freeOver - sum : 0;
    return { title: 'ตะกร้าสินค้า', html: '<section class="wrap band"><h1 tabindex="-1">ตะกร้าสินค้า</h1><p class="muted" id="picked">เลือกไว้ ' + lines.length + ' รายการ รวม ' + count + ' ชิ้น</p><div class="two"><ul class="line">' + lines.map(function (l) {
      var k = l.pid + '/' + l.vid, name = l.p.name + ' ' + l.v.label;
      return '<li class="ln"><a class="lp" href="#p-' + l.pid + '" tabindex="-1" aria-hidden="true">' + thumb(l.p) + '</a><div><h3><a href="#p-' + l.pid + '" style="text-decoration:none">' + esc(l.p.name) + '</a></h3><p class="small muted">' + esc([l.v.group, l.v.label].filter(Boolean).join(' ')) + ' · ' + baht(l.v.price) + ' บาท</p><div class="ctl"><div class="qty"><button type="button" data-q="' + k + '" data-to="' + (l.qty - 1) + '" aria-label="ลดจำนวน ' + esc(name) + '">' + icon('minus') + '</button><input type="number" id="q-' + l.pid + '-' + l.vid + '" data-qi="' + k + '" value="' + l.qty + '" min="0" max="999" inputmode="numeric" aria-label="จำนวน ' + esc(name) + '"><button type="button" data-q="' + k + '" data-to="' + (l.qty + 1) + '" aria-label="เพิ่มจำนวน ' + esc(name) + '">' + icon('plus') + '</button></div><button type="button" class="ib" data-q="' + k + '" data-to="0" aria-label="ลบ ' + esc(name) + '">' + icon('trash') + '</button></div></div><div class="r"><b>' + baht(l.qty * l.v.price) + ' บาท</b></div></li>';
    }).join('') + '</ul><aside class="sum"><h2>สรุปยอดสั่งซื้อ</h2>' + totals(sum, S.shipFee(sum)) + '<p class="small muted">' + U.th(shipWords().join(' ')) + '</p>' + (gap ? '<p class="small">สั่งซื้อเพิ่มอีก ' + baht(gap) + ' บาท จัดส่งฟรี</p>' : '') + '<a class="btn wide" href="#checkout">ดำเนินการสั่งซื้อ</a><a class="link" href="#shop">เลือกสินค้าเพิ่ม</a></aside></div></section>',
      after: function (root) {
        root.addEventListener('click', function (e) { var b = e.target.closest('[data-q]'); if (!b) return; var k = b.dataset.q.split('/'), want = +b.dataset.to, got = S.setQty(k[0], k[1], want); if (got < want) U.toast('<span>สินค้าคงเหลือมีเท่านี้</span>'); window.App.refresh('[data-q="' + b.dataset.q + '"][data-to]'); });
        root.addEventListener('change', function (e) { var k = e.target.dataset.qi; if (!k) return; k = k.split('/'); S.setQty(k[0], k[1], e.target.value); window.App.refresh('#' + e.target.id); });
      } };
  }

  // ---------- สั่งซื้อ ----------
  var addrLoad;
  function loadAddress() {
    if (window.THAI_ADDRESS) return Promise.resolve(window.THAI_ADDRESS);
    if (!addrLoad) addrLoad = new Promise(function (ok, no) { var s = document.createElement('script'); s.src = 'data/thai-address.js'; s.onload = function () { window.THAI_ADDRESS ? ok(window.THAI_ADDRESS) : no(); }; s.onerror = function () { addrLoad = null; no(); }; document.head.appendChild(s); });
    return addrLoad;
  }
  function field(id, label, input, hint) { return '<div class="f"><label for="' + id + '">' + label + '</label>' + input + (hint ? '<span class="hint">' + hint + '</span>' : '') + '<span class="err" id="e-' + id + '" role="alert"></span></div>'; }
  // ช่องจังหวัด อำเภอ ตำบล ที่เลือกต่อกันและเติมรหัสไปรษณีย์ให้ ใช้ทั้งหน้าสั่งซื้อและสมุดที่อยู่
  function placePicker(f, d, done) {
    var el = f.elements, A = null;
    function opts(sel, arr, first, val) { sel.innerHTML = '<option value="">' + first + '</option>' + arr.map(function (x) { return '<option>' + esc(x) + '</option>'; }).join(''); sel.disabled = !arr.length; sel.value = arr.indexOf(val) > -1 ? val : ''; }
    function districts(val) { var P = A && A[el.province.value]; opts(el.district, P ? Object.keys(P) : [], P ? 'เลือกอำเภอ / เขต' : 'เลือกจังหวัดก่อน', val); }
    function subs(val) { var D = A && A[el.province.value] && A[el.province.value][el.district.value], a = []; if (D) Object.keys(D).forEach(function (z) { a = a.concat(D[z].split('|')); }); opts(el.subdistrict, a.sort(function (x, y) { return x.localeCompare(y, 'th'); }), D ? 'เลือกตำบล / แขวง' : 'เลือกอำเภอก่อน', val); }
    function zip() { var D = A[el.province.value][el.district.value]; Object.keys(D).forEach(function (z) { if (D[z].split('|').indexOf(el.subdistrict.value) > -1) el.zip.value = z; }); }
    loadAddress().then(function (x) { if (!f.isConnected) return; A = x; opts(el.province, Object.keys(A), 'เลือกจังหวัด', d.province); districts(d.district); subs(d.subdistrict); if (done) done(); }, function () {
      // โหลดรายชื่อไม่ได้ ให้พิมพ์เอง
      ['province', 'district', 'subdistrict'].forEach(function (n) { var s = el[n], i = document.createElement('input'); i.type = 'text'; i.id = s.id; i.name = n; i.maxLength = 60; i.value = d[n] || ''; s.replaceWith(i); }); if (done) done();
    });
    return { on: function () { return !!A; }, change: function (n) {
      if (!A) return false; if (n === 'province') { districts(''); subs(''); el.zip.value = ''; } if (n === 'district') { subs(''); el.zip.value = ''; } if (n === 'subdistrict' && el.subdistrict.value) { zip(); return true; } return false;
    } };
  }
  function addressFields(p, d) {
    return field(p + 'detail', 'บ้านเลขที่ หมู่ ซอย ถนน', '<input type="text" id="' + p + 'detail" name="detail" autocomplete="street-address" maxlength="160" value="' + esc(d.detail || '') + '">') +
      '<div class="grid2">' + field(p + 'province', 'จังหวัด', '<select id="' + p + 'province" name="province" disabled><option value="">กำลังโหลด</option></select>') + field(p + 'district', 'อำเภอ / เขต', '<select id="' + p + 'district" name="district" disabled><option value="">เลือกจังหวัดก่อน</option></select>') + field(p + 'subdistrict', 'ตำบล / แขวง', '<select id="' + p + 'subdistrict" name="subdistrict" disabled><option value="">เลือกอำเภอก่อน</option></select>') + field(p + 'zip', 'รหัสไปรษณีย์', '<input type="text" id="' + p + 'zip" name="zip" inputmode="numeric" maxlength="5" autocomplete="postal-code" value="' + esc(d.zip || '') + '">') + '</div>';
  }
  function addressErrors(val, bad) {
    return [bad('detail', val('detail').length < 2 ? 'กรุณากรอกบ้านเลขที่ และถนนหรือหมู่' : ''), bad('province', val('province') ? '' : 'กรุณาเลือกจังหวัด'), bad('district', val('district') ? '' : 'กรุณาเลือกอำเภอหรือเขต'), bad('subdistrict', val('subdistrict') ? '' : 'กรุณาเลือกตำบลหรือแขวง'), bad('zip', /^\d{5}$/.test(val('zip')) ? '' : 'กรุณากรอกรหัสไปรษณีย์ 5 หลัก')];
  }
  function checkout() {
    var lines = S.cart(); if (!lines.length) return cart(); if (Net.on && S.brand().membersOnly && !window.Member.me()) return window.Member.needed();
    var d = S.get('draftOrder', {}), b = S.brand(), pays = S.payOptions(), v = function (k) { return esc(d[k] || ''); };
    var ful = b.pickup.on && d.fulfil === 'pickup' ? 'pickup' : 'ship', pay = pays.some(function (p) { return p.id === d.pay; }) ? d.pay : pays[0].id;
    var mem = window.Member.me(), go = Net.on && /^(promptpay|bank)$/.test(pays[0].id) && S.shipFee(0) != null ? 'ไปหน้าชำระเงิน' : 'ยืนยันการสั่งซื้อ', book = (mem && mem.addrs) || [], at = book.findIndex(function (a) { return window.Member.same(a, d); });
    return { title: 'ข้อมูลการสั่งซื้อ', html: '<section class="wrap band"><h1 tabindex="-1">ข้อมูลการสั่งซื้อ</h1><form id="co" class="two" novalidate><div>' + (book.length ? '<fieldset class="box" id="book"' + (ful === 'pickup' ? ' hidden' : '') + '><legend>ที่อยู่ของฉัน</legend><div class="opt">' + book.map(function (a, i) { return '<label><input type="radio" name="pick" id="pk-' + i + '" value="' + i + '"' + (i === at ? ' checked' : '') + '><span>' + esc(a.name) + ' · ' + esc(a.phone) + '<small>' + esc(S.addressText(a)) + '</small></span></label>'; }).join('') + '<label><input type="radio" name="pick" id="pk-new" value="new"' + (at < 0 ? ' checked' : '') + '><span>ใช้ที่อยู่อื่น</span></label></div></fieldset>' : '') + '<fieldset class="box"><legend>ผู้รับสินค้า</legend><div class="grid2">' +
      field('c-name', 'ชื่อ-นามสกุล', '<input type="text" id="c-name" name="name" autocomplete="name" maxlength="80" value="' + v('name') + '">') + field('c-phone', 'เบอร์โทรศัพท์', '<input type="tel" id="c-phone" name="phone" autocomplete="tel" inputmode="tel" maxlength="16" placeholder="08x xxx xxxx" value="' + v('phone') + '">') + '</div></fieldset>' +
      (b.pickup.on ? '<fieldset class="box"><legend>วิธีรับสินค้า</legend><div class="opt"><label><input type="radio" name="fulfil" id="ful-ship" value="ship"' + (ful === 'ship' ? ' checked' : '') + '><span>จัดส่งตามที่อยู่</span></label><label><input type="radio" name="fulfil" id="ful-pickup" value="pickup"' + (ful === 'pickup' ? ' checked' : '') + '><span>รับที่ร้าน<small>' + esc(b.pickup.place) + '</small></span></label></div></fieldset>' : '') +
      '<fieldset class="box" id="addr"' + (ful === 'pickup' ? ' hidden' : '') + '><legend>ที่อยู่จัดส่ง</legend><div class="stack">' + addressFields('c-', d) + '</div></fieldset>' +
      '<fieldset class="box"><legend>วิธีชำระเงิน</legend><div class="opt">' + pays.map(function (p) { return '<label><input type="radio" name="pay" id="pay-' + p.id + '" value="' + p.id + '"' + (p.id === pay ? ' checked' : '') + '><span>' + esc(p.label) + '<small>' + esc(p.note) + '</small></span></label>'; }).join('') + '</div></fieldset>' +
      '<div class="box">' + field('c-note', 'ข้อความถึงร้าน (ไม่บังคับ)', '<textarea id="c-note" name="note" maxlength="300">' + v('note') + '</textarea>') + '</div></div>' +
      '<aside class="sum"><h2>รายการสินค้า</h2><ul>' + lines.map(function (l) { return '<li style="display:flex;justify-content:space-between;gap:14px;padding:5px 0"><span>' + esc(l.p.name) + ' <span class="muted">' + esc([l.v.group, l.v.label].filter(Boolean).join(' ')) + ' <span class="nb">× ' + l.qty + '</span></span></span><span class="nb">' + baht(l.qty * l.v.price) + '</span></li>'; }).join('') + '</ul><div id="tot" aria-live="polite"></div><button class="btn wide">' + go + '</button><p class="small muted" style="margin-top:10px">' + (Net.on && pays.some(function (p) { return /^(promptpay|bank)$/.test(p.id); }) ? 'โอนเงินและแนบสลิปในหน้าถัดไป ร้านจะได้รับคำสั่งซื้อหลังแนบสลิปแล้ว' : 'หน้านี้ยังไม่มีการเรียกเก็บเงิน ร้านจะยืนยันยอดให้ทราบก่อน') + '</p>' + (Net.on ? '<p class="small muted">ร้านใช้ชื่อ เบอร์โทร และที่อยู่นี้เพื่อจัดส่งและติดต่อเรื่องคำสั่งซื้อเท่านั้น</p><div class="vh" aria-hidden="true"><input type="text" name="web" tabindex="-1" autocomplete="off"></div>' : '') + '</aside></form></section>',
      after: function (root) {
        var f = root.querySelector('#co'), el = f.elements, place;
        function val(n) { var x = el[n]; return x ? (x.value || '').trim() : ''; }
        function sumup() { var pk = val('fulfil') === 'pickup', s = S.cartSum(); root.querySelector('#tot').innerHTML = totals(s, pk ? 0 : S.shipFee(s, val('province')), pk); }
        function keep() { S.set('draftOrder', { name: val('name'), phone: val('phone'), detail: val('detail'), province: val('province') || (place.on() ? '' : d.province), district: val('district') || (place.on() ? '' : d.district), subdistrict: val('subdistrict') || (place.on() ? '' : d.subdistrict), zip: val('zip'), pay: val('pay'), fulfil: val('fulfil') || 'ship', note: val('note') }); }
        function bad(id, msg) { var i = root.querySelector('#c-' + id), e = root.querySelector('#e-c-' + id); e.textContent = msg || ''; if (msg) { i.setAttribute('aria-invalid', 'true'); i.setAttribute('aria-describedby', e.id); } else { i.removeAttribute('aria-invalid'); i.removeAttribute('aria-describedby'); } return msg ? i : null; }
        // แก้ช่องเองแล้วไม่ตรงกับที่อยู่ในสมุด ให้ตัวเลือกด้านบนเปลี่ยนตาม
        function onBook() { var k = S.get('draftOrder', {}), i = book.findIndex(function (a) { return window.Member.same(a, k); }), r = root.querySelector('#pk-' + (i < 0 ? 'new' : i)); if (r) r.checked = true; }
        place = placePicker(f, d, sumup);
        f.addEventListener('change', function (e) {
          var n = e.target.name;
          if (n === 'pick') { var dr = S.get('draftOrder', {}), a = book[+e.target.value]; window.Member.pick(dr, a || { name: dr.name, phone: dr.phone }); S.set('draftOrder', dr); window.App.refresh(); if (!a) { var x = document.getElementById('c-detail'); if (x) x.focus(); } return; }
          if (place.change(n)) bad('zip');
          if (n === 'fulfil') root.querySelectorAll('#addr, #book').forEach(function (x) { x.hidden = val('fulfil') === 'pickup'; });
          if (/^(name|phone|detail|province|district|subdistrict|zip)$/.test(n) && val(n)) bad(n); sumup(); keep(); onBook();
        });
        f.addEventListener('input', function (e) { if (e.target.name !== 'pick') keep(); }); sumup();
        f.addEventListener('submit', function (e) {
          e.preventDefault(); var pk = val('fulfil') === 'pickup', ph = val('phone').replace(/[^\d+]/g, '').replace(/^\+?66/, '0');
          var errs = [bad('name', val('name').length < 2 ? 'กรุณากรอกชื่อผู้รับ' : ''), bad('phone', /^0\d{8,9}$/.test(ph) ? '' : 'กรุณากรอกเบอร์โทรศัพท์ 9–10 หลัก ขึ้นต้นด้วย 0')];
          if (!pk) errs = errs.concat(addressErrors(val, bad));
          errs = errs.filter(Boolean); if (errs.length) { errs[0].focus(); return; }
          var order = { customer: { name: val('name'), phone: ph }, fulfil: pk ? 'pickup' : 'ship', address: pk ? null : { detail: val('detail'), subdistrict: val('subdistrict'), district: val('district'), province: val('province'), zip: val('zip') }, pay: val('pay'), note: val('note') }, btn = f.querySelector('.sum .btn');
          function placed(o) { keep(); window.Member.placed(o); var k = S.get('draftOrder', {}); k.note = ''; S.set('draftOrder', k); location.hash = (canPay(o) && payWays(o).length ? '#pay-' : '#order-') + o.id; }
          if (!Net.on) return placed(S.placeOrder(order).order);
          if (btn.disabled) return; btn.disabled = true; btn.textContent = 'กำลังส่งคำสั่งซื้อ'; order.id = Net.orderId(order);
          Net.order(order, el.web.value).then(placed, function (x) {
            btn.disabled = false; btn.textContent = go; if (!f.isConnected) return;
            if (x.message === 'changed') return changed(x.data); if (x.message === 'member') { window.Member.expired(); return window.App.refresh(); }
            U.dialog({ key: 'fail', title: 'ส่งคำสั่งซื้อไม่สำเร็จ', cls: 'small', body: '<p>' + (x.status === 429 ? 'มีการสั่งซื้อจากเครื่องนี้หลายครั้ง กรุณาลองใหม่ภายหลัง' : 'ติดต่อร้านผ่านเว็บไม่ได้ในขณะนี้') + ' หรือสรุปคำสั่งซื้อแล้วโทรหรือส่งข้อความให้ร้านเองได้</p>', foot: '<button type="button" class="btn ghost" data-hand>สรุปแล้วแจ้งร้านเอง</button><button type="button" class="btn" data-x>กลับไปลองอีกครั้ง</button>',
              init: function (d2, close) { d2.querySelector('[data-hand]').addEventListener('click', function () { close(); placed(S.placeOrder(order).order); }); } });
          });
        });
      } };
  }

  // ราคาหรือจำนวนเปลี่ยนระหว่างที่ลูกค้ากำลังสั่ง: ปรับตะกร้าให้ตรง แล้วให้ลูกค้าตรวจก่อนยืนยันใหม่
  function changed(x) {
    var bad = x.bad || [], text = bad.map(function (i) { return i.name + (i.left ? ' เหลือ ' + i.left + ' ชิ้น' : ' ไม่พร้อมจำหน่าย'); });
    bad.forEach(function (i) { S.setQty(i.pid, i.vid, i.left || 0); });
    window.App.brandChanged(); if (bad.length) window.App.go('cart'); else window.App.refresh();
    U.dialog({ key: 'changed', title: 'กรุณาตรวจรายการอีกครั้ง', cls: 'small', body: '<p>' + (bad.length ? 'ปรับจำนวนในตะกร้าให้แล้ว' : 'ร้านเพิ่งปรับราคาหรือวิธีชำระเงิน ยอดรวมใหม่แสดงในหน้านี้แล้ว') + '</p>' + (text.length ? '<ul class="dots">' + text.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : ''), foot: '<button type="button" class="btn" data-x>ตกลง</button>' });
  }

  // ---------- คำสั่งซื้อ ----------
  function way(o) {
    if (o.status === 'cancel') return '<p><span class="st cancel">ยกเลิกแล้ว</span></p>';
    var st = S.steps(o), at = st.indexOf(o.status);
    return '<ol class="way" aria-label="สถานะคำสั่งซื้อ">' + st.map(function (s, i) { return '<li class="' + (i <= at ? 'on' : '') + '"' + (i === at ? ' aria-current="step"' : '') + '>' + (s === 'new' && at > 0 ? 'สั่งซื้อแล้ว' : S.stepLabel(o, s)) + '</li>'; }).join('') + '</ol>';
  }
  // ---------- ชำระเงิน ----------
  // โอนแล้วแนบสลิป ระบบพาไปหน้าคำสั่งซื้อทันที ร้านตรวจเงินเข้าแล้วเปลี่ยนสถานะเอง
  function canPay(o) { return Net.on && !o.byHand && o.status === 'new' && o.pay !== 'cod' && !o.slip; }
  function payWays(o) {
    var p = S.brand().pay, pp = p.promptpay.on && window.MEQR.isValidId(p.promptpay.id), bk = p.bank.on && p.bank.no; if (o.ship == null) return [];
    return [pp && o.pay !== 'bank' ? 'promptpay' : '', bk && o.pay !== 'promptpay' ? 'bank' : ''].filter(Boolean);
  }
  // รูป QR สำหรับบันทึก: ยอด ชื่อบัญชี เลขคำสั่งซื้อ และเวลาที่จองไว้ อยู่ในรูปเดียว
  function qrCard(o, pp) {
    return new Promise(function (ok, no) {
      var im = new Image(); im.onerror = no; im.onload = function () {
        var W = 1000, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = W; c.height = 1360; g.fillStyle = '#fff'; g.fillRect(0, 0, W, c.height); g.textAlign = 'center';
        function say(t, y, f, k) { g.fillStyle = k || '#2f3851'; g.font = f + ' ' + getComputedStyle(document.body).fontFamily; g.fillText(t, W / 2, y, W - 80); }
        say(S.brand().name, 90, '600 48px'); say(baht(o.total) + ' บาท', 190, '600 84px'); g.drawImage(im, 120, 230, 760, 760); say(pp.name || 'พร้อมเพย์ ' + pp.id, 1060, '600 46px'); say('คำสั่งซื้อ ' + o.id, 1130, '400 38px'); say('จองเวลาไว้ ' + U.stamp(o.at), 1200, '400 38px'); say('โอนหลังเวลานี้ แล้วแนบสลิปที่หน้าเว็บ', 1270, '400 34px', '#5d6475');
        c.toBlob(function (b) { if (b) ok({ blob: b, url: c.toDataURL('image/png') }); else no(); }, 'image/png');
      }; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(window.MEQR.promptPaySvg(pp.id, o.total, { fit: 760 }).replace(/<svg (?![^>]*xmlns=)/, '<svg xmlns="http://www.w3.org/2000/svg" '));
    });
  }
  // iPhone บันทึกลงคลังรูปผ่านเมนูแชร์ เครื่องอื่นดาวน์โหลด โทรศัพท์เห็นรูปใหญ่ให้กดค้างบันทึกได้ด้วย เผื่อแอปที่เปิดอยู่ไม่ให้ดาวน์โหลด
  function keepQr(o, c) {
    var name = 'QR-' + o.id + '.png', f = null, touch = matchMedia('(pointer: coarse)').matches; try { f = new File([c.blob], name, { type: 'image/png' }); } catch (e) {}
    if (touch) U.dialog({ key: 'qr', title: 'บันทึกรูป QR', cls: 'small', body: '<p>ถ้ารูปไม่ลงเครื่องเอง ให้กดค้างที่รูปแล้วเลือกบันทึก</p><img class="qrbig" src="' + c.url + '" alt="QR ชำระเงิน ' + baht(o.total) + ' บาท">' });
    if (touch && f && /iP(hone|ad|od)|Macintosh/.test(navigator.userAgent) && navigator.canShare && navigator.canShare({ files: [f] })) return navigator.share({ files: [f] }).catch(function () {});
    var a = document.createElement('a'); a.href = URL.createObjectURL(c.blob); a.download = name; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000); if (!touch) U.toast(icon('check') + '<span>บันทึกรูป QR แล้ว</span>');
  }
  function pay(id) {
    var o = S.seen(id); if (!o || !Net.on || o.byHand || o.status !== 'new' || o.pay === 'cod') return order(id);
    var p = S.brand().pay, w = payWays(o), lead = w.length ? '<p class="amt">' + baht(o.total) + ' บาท</p>' + (o.hold ? '<p>ร้านจะได้รับคำสั่งซื้อนี้หลังโอนเงินและแนบสลิปแล้ว</p>' : '') + '<p class="since">ระบบจองเวลาไว้ที่ <b>' + U.stamp(o.at) + '</b> รับเฉพาะสลิปที่โอนหลังเวลานี้</p>' : '<p>ร้านจะแจ้งเลขบัญชี' + (o.ship == null ? 'และค่าจัดส่ง' : '') + 'ให้ก่อน ได้รับแล้วโอนเงินและแนบสลิปที่หน้านี้ได้เลย</p>';
    return { title: 'ชำระเงิน', html: '<section class="wrap band payp"><h1 tabindex="-1">ชำระเงิน</h1><p class="muted">คำสั่งซื้อ ' + esc(o.id) + '</p>' + lead + '<div class="two pay2"><div>' +
      (w.indexOf('promptpay') > -1 ? '<div class="qr"><h2>สแกนด้วยแอปธนาคาร</h2>' + window.MEQR.promptPaySvg(p.promptpay.id, o.total) + '<p>' + esc(p.promptpay.name || 'พร้อมเพย์ ' + p.promptpay.id) + '</p><button type="button" class="btn ghost" id="qrsave">' + icon('down') + 'บันทึกรูป QR</button><p class="small">จ่ายจากเครื่องเดียวกัน ให้บันทึกรูปแล้วเปิดจากแอปธนาคาร</p></div>' : '') +
      (w.indexOf('bank') > -1 ? '<div class="box bk"><h2>โอนเข้าบัญชี</h2><p>' + esc(p.bank.bank) + '</p><p class="no">' + esc(p.bank.no) + '</p><p>' + esc(p.bank.name) + '</p><button type="button" class="btn ghost sm" data-copy="' + esc(p.bank.no) + '">' + icon('copy', 20) + 'คัดลอกเลขบัญชี</button></div>' : '') +
      (w.length ? '' : '<button type="button" class="btn ghost" data-chat="สอบถามเลขบัญชี คำสั่งซื้อ ' + esc(o.id) + ' ">' + icon('chat') + 'สอบถามเลขบัญชี</button>') + '</div>' +
      '<div class="box stack slipb"><h2>' + (o.slip ? 'ส่งสลิปใหม่' : 'โอนแล้วแนบสลิป') + '</h2><p>เลือกรูปสลิปเต็มใบที่เห็น QR บนสลิปชัด ระบบตรวจแล้วไปหน้าถัดไปทันที</p><label class="btn wide up">' + icon('camera', 22) + '<span>เลือกรูปสลิป</span><input type="file" class="vh" id="slip" accept="image/png,image/jpeg,image/webp"></label><p class="err" role="alert"></p><button type="button" class="btn ghost wide" id="tochat" hidden>' + icon('chat') + 'ส่งรูปนี้ให้ร้านตรวจทางแชท</button><p class="small muted">ร้านใช้สลิปนี้เพื่อตรวจเงินเข้าเท่านั้น</p></div></div><p style="margin-top:20px"><a class="link" href="#order-' + esc(o.id) + '">ดูคำสั่งซื้อ ชำระภายหลัง</a> &nbsp; <button type="button" class="link" data-chat="สอบถามการชำระเงิน ' + esc(o.id) + ' ">แชทกับร้าน</button></p></section>',
      after: function (root) {
        var i = root.querySelector('#slip'), err = root.querySelector('.slipb .err'), t = root.querySelector('.slipb .up span'), ask = root.querySelector('#tochat'), last = null, save = root.querySelector('#qrsave');
        if (save) qrCard(o, p.promptpay).then(function (c) { save.addEventListener('click', function () { Net.savedQr(o); keepQr(o, c); }); }, function () { save.hidden = true; });
        // ระบบไม่รับสลิป ลูกค้าที่โอนจริงต้องไปต่อได้เสมอ กดครั้งเดียวรูปกับเลขคำสั่งซื้อถึงร้าน
        ask.addEventListener('click', function () {
          if (!last || ask.disabled) return; ask.disabled = true; var m = last;
          Net.say({ text: 'โอนเงินแล้ว คำสั่งซื้อ ' + o.id + ' ยอด ' + baht(o.total) + ' บาท แต่ระบบไม่รับสลิป: ' + m.why, img: m.img, name: o.customer.name, phone: o.customer.phone }).then(function () { ask.hidden = true; last = null; if (root.isConnected) { err.textContent = 'ส่งรูปถึงร้านแล้ว ร้านจะตรวจและตอบกลับในแชท ไม่ต้องโอนซ้ำ'; window.ChatBox.open(); } }, function () { ask.disabled = false; err.textContent = 'ส่งทางแชทไม่สำเร็จ กรุณาลองอีกครั้ง' + (S.brand().phone ? ' หรือโทร ' + S.brand().phone : ''); });
        });
        i.addEventListener('change', function () {
          var file = i.files[0]; i.value = ''; if (!file) return; err.textContent = ''; ask.hidden = true;
          U.openImage(file, function (im, bad) {
            if (bad) { err.textContent = bad; return; } var img = U.shrink(im, 1400, 640000); i.disabled = true; t.textContent = 'กำลังตรวจสลิป';
            Net.slip(o, img).then(function () { if (root.isConnected) window.App.go('order-' + o.id); }, function (e) {
              i.disabled = false; t.textContent = 'เลือกรูปสลิป';
              var d = e.data || {}, why = { 'slip-noqr': 'ไม่พบ QR ของสลิปในรูปนี้ เลือกรูปสลิปเต็มใบจากแอปธนาคารที่ไม่ถูกตัดหรือเบลอ', 'slip-used': 'สลิปใบนี้เคยใช้กับคำสั่งซื้ออื่นแล้ว', 'slip-old': 'สลิปนี้โอนก่อนเวลาที่จองไว้ สลิปโอน ' + (d.slipAt ? U.stamp(d.slipAt) : '') + ' แต่คำสั่งซื้อนี้จองเวลาไว้ ' + U.stamp(d.orderAt || o.at), 'slip-fake': 'ธนาคารไม่พบรายการโอนของสลิปนี้', 'slip-to': 'สลิปนี้โอนเข้าบัญชีอื่น ไม่ใช่บัญชีของร้าน', gone: 'ไม่พบคำสั่งซื้อนี้ในระบบ', 'slip-many': 'ส่งสลิปครบ 3 ครั้งแล้ว', full: 'ตอนนี้แนบสลิปที่หน้านี้ไม่ได้', slow: 'ลองหลายครั้งเกินไป รอสักครู่แล้วลองใหม่' }[e.message];
              err.textContent = e.message === 'slip-closed' ? 'ร้านยืนยันคำสั่งซื้อนี้แล้ว ไม่ต้องแนบสลิป' : why ? why + ' ถ้าโอนให้คำสั่งซื้อนี้แล้วจริง กดส่งรูปให้ร้านตรวจได้' : 'ส่งสลิปไม่สำเร็จ กรุณาลองอีกครั้ง หรือกดส่งรูปให้ร้านตรวจ';
              if (e.message !== 'slip-closed') { last = { why: why || 'ส่งไม่สำเร็จ', img: U.shrink(im, 1100, 640000) }; ask.hidden = false; ask.disabled = false; }
            });
          });
        });
        Net.follow(root, function () { return [S.seen(o.id)]; }, function () { var n = S.seen(o.id); if (!n || n.status !== 'new') window.App.go('order-' + o.id); });
      } };
  }
  // ปุ่มคัดลอกเล็กที่อยู่ติดท้ายเลข
  function copyNo(x, what) { return '<button type="button" class="cpn" data-copy="' + esc(x) + '" aria-label="คัดลอก' + what + ' ' + esc(x) + '">' + icon('copy', 18) + 'คัดลอก</button>'; }
  function order(id) {
    var o = S.seen(id); if (!o) return { title: 'ไม่พบคำสั่งซื้อ', html: '<section class="wrap band"><div class="empty">' + icon('bill', 54) + '<h1 tabindex="-1">ไม่พบคำสั่งซื้อนี้ในอุปกรณ์เครื่องนี้</h1><p>' + (Net.on ? 'ค้นหาด้วยเลขคำสั่งซื้อและเบอร์โทรศัพท์ที่ใช้สั่งได้' : 'เปิดดูคำสั่งซื้อได้จากอุปกรณ์ที่ใช้สั่งซื้อเท่านั้น') + '</p><a class="btn" href="#track">คำสั่งซื้อของฉัน</a></div></section>' };
    var got = Net.on && !o.byHand; // ร้านได้รับผ่านเว็บแล้ว ลูกค้าไม่ต้องส่งสรุปเอง
    var b = S.brand(), text = S.orderText(o), url = lineUrl(b, text), qr = !Net.on && o.pay === 'promptpay' && b.pay.promptpay.on && window.MEQR.isValidId(b.pay.promptpay.id) && o.status === 'new' && o.ship != null;
    var isNew = o.status === 'new', fills = lineFills(b), copyBtn = function (cls) { return '<button type="button" class="btn ' + cls + '" data-copyorder="' + esc(o.id) + '">' + icon('copy') + 'คัดลอกสรุป</button>'; };
    // โทรศัพท์: LINE เปิดพร้อมสรุปทั้งข้อความ คอมพิวเตอร์: LINE รับข้อความจากลิงก์ไม่ได้ จึงให้คัดลอกไปวาง
    var send = !url ? '<div class="btns">' + (b.phone ? '<a class="btn" href="tel:' + b.phone.replace(/[^\d+]/g, '') + '">' + icon('phone') + 'โทรแจ้ง ' + esc(b.phone) + '</a>' : '') + copyBtn('light') + '</div>'
      : '<div class="on-phone"><div class="btns"><a class="btn chat" href="' + esc(url) + '" target="_blank" rel="noopener">' + (fills ? 'ส่งเข้า LINE ของร้าน' : 'เปิด LINE ของร้าน') + '</a>' + copyBtn('light') + '</div><p class="small" style="margin-top:10px">' + (fills ? 'LINE จะเปิดพร้อมสรุปนี้ กดส่งอีกครั้งเพื่อส่งถึงร้าน' : 'คัดลอกสรุปก่อน แล้วนำไปวางในแชท') + '</p></div>' +
        '<div class="on-pc sendpc"><div class="lineqr">' + window.MEQR.svg(lineUrl(b), { fit: 160, border: 1, label: 'QR เปิด LINE ของร้าน' }) + '</div><div><ol><li>กดคัดลอกสรุป</li><li>เปิดแชทของร้านใน LINE บนคอมพิวเตอร์ ถ้ายังไม่ได้เพิ่มเพื่อน ให้สแกน QR นี้ด้วยโทรศัพท์ก่อน</li><li>วางสรุปในแชทแล้วกดส่ง</li></ol><div class="btns">' + copyBtn('') + '</div></div></div>';
    return { title: o.id, html: '<section class="done band"><div class="wrap"><div><h1 tabindex="-1">' + (!isNew ? esc(S.orderLabel(o)) : o.slip ? 'ได้รับสลิปแล้ว รอร้านตรวจเงินเข้า' : o.hold ? 'รอชำระเงิน' : got ? 'ร้านได้รับคำสั่งซื้อแล้ว' : url ? 'กรุณาส่งสรุปนี้เข้า LINE ของร้าน' : 'กรุณาแจ้งคำสั่งซื้อนี้กับร้าน') + '</h1>' + (isNew && (!got || o.hold) ? '' : way(o)) + '<p class="ono"><span>คำสั่งซื้อ</span> <b>' + esc(o.id) + '</b> ' + copyNo(o.id, 'เลขคำสั่งซื้อ') + '</p>' + (o.track ? '<p class="ono"><span>เลขพัสดุ</span> <b>' + esc(o.track) + '</b> ' + copyNo(o.track, 'เลขพัสดุ') + '</p>' : '') + '<p style="margin-top:8px">' + (isNew && o.slip ? 'ร้านตรวจแล้วสถานะจะเปลี่ยนเป็นชำระเงินแล้ว ไม่ต้องโอนซ้ำ เก็บเลขคำสั่งซื้อนี้ไว้ ใช้ดูสถานะได้จากทุกเครื่อง' : isNew && o.hold ? 'ร้านจะได้รับคำสั่งซื้อนี้หลังโอนเงินและแนบสลิปแล้ว' : isNew && got ? 'ร้านจะติดต่อกลับที่ ' + esc(o.customer.phone) + ' เพื่อยืนยันยอด' + (o.ship == null ? 'และค่าจัดส่ง ' : '') + (o.pay === 'later' ? 'และแจ้งเลขบัญชี' : '') + ' เก็บเลขคำสั่งซื้อนี้ไว้ ใช้ดูสถานะพร้อมเบอร์โทรศัพท์ได้จากทุกเครื่อง' : isNew ? 'ร้านจะได้รับคำสั่งซื้อเมื่อคุณ' + (url ? 'ส่งข้อความนี้' : 'โทรแจ้งหรือส่งข้อความนี้') + ' จากนั้นร้านจะยืนยันยอด' + (o.ship == null ? 'และค่าจัดส่ง' : '') + 'กลับไป' : baht(o.total) + ' บาท · ' + U.dateTime(o.at)) + '</p>' + (got ? '<div class="btns">' + (isNew && o.slip ? '<a class="link" href="#pay-' + esc(o.id) + '">แนบรูปผิด ส่งสลิปใหม่</a>' : '') + (canPay(o) ? '<a class="btn" href="#pay-' + esc(o.id) + '">' + (payWays(o).length ? 'ชำระเงินและแนบสลิป' : 'แนบสลิปการโอน') + '</a>' : '') + '</div>' : send) +
      (b.draft && !b.line ? '<p style="margin-top:12px"><span class="wait" style="margin:0">รอข้อมูล: LINE ของร้าน</span></p>' : '') + '</div>' +
      (qr ? '<div class="qr"><h2 style="font-size:20px">สแกนเพื่อชำระ ' + baht(o.total) + ' บาท</h2>' + window.MEQR.promptPaySvg(b.pay.promptpay.id, o.total) + '<p>' + esc(b.pay.promptpay.name || 'พร้อมเพย์ ' + b.pay.promptpay.id) + '</p></div>' : '<div><div class="slip" tabindex="0" aria-label="สรุปคำสั่งซื้อ">' + esc(text) + '</div>' + (got ? '<p class="cps">' + copyBtn('light') + '</p>' : '') + '</div>') + '</div></section>' +
      '<section class="wrap band oend">' + (o.status === 'new' && !got ? '<p style="margin-top:6px">ร้านจะแจ้งการยืนยัน วันจัดส่ง และเลขพัสดุทางแชท</p>' : o.hold ? '<p style="margin-top:6px">รอชำระเงิน กลับมาโอนและแนบสลิปได้ที่หน้านี้หรือที่การซื้อของฉัน</p>' : '') + (o.pay === 'bank' && o.status === 'new' && !o.slip ? '<p class="need">โอนเข้าบัญชี ' + esc([b.pay.bank.bank, b.pay.bank.no, b.pay.bank.name].filter(Boolean).join(' · ')) + (o.ship == null ? ' หลังร้านยืนยันค่าจัดส่ง' : ' ยอด ' + baht(o.total) + ' บาท') + (got ? '' : ' แล้วส่งหลักฐานการโอนทางแชท') + '</p>' : '') + (qr ? '<div class="slip" style="margin-top:24px" tabindex="0" aria-label="สรุปคำสั่งซื้อ">' + esc(text) + '</div>' : '') + '<p class="btns"><button type="button" class="btn ghost" data-chat="สอบถามคำสั่งซื้อ ' + esc(o.id) + ' ">' + icon('chat') + 'สอบถามคำสั่งซื้อนี้</button><a class="link" href="#track">คำสั่งซื้อทั้งหมดของฉัน</a></p></section>', after: function (root) { if (got) Net.follow(root, function () { return [S.seen(id)]; }, window.App.refresh); } };
  }
  // ผลค้นหาจากเบอร์อย่างเดียว: ใครรู้เบอร์ก็ค้นได้ เซิร์ฟเวอร์จึงไม่ส่งชื่อ ที่อยู่ และเลขคำสั่งซื้อเต็มมา
  function foundRow(o) {
    var own = S.bought().find(function (x) { return x.at === o.at && x.total === o.total; });
    return orderRow(own || o, own);
  }
  // สถานะขึ้นก่อน แล้วตามด้วยเลขคำสั่งซื้อกับปุ่มคัดลอก
  function orderRow(o, open) {
    return '<article class="oc"><p><span class="st ' + esc(o.status) + '">' + esc(S.orderLabel(o)) + '</span></p><h3 class="ono">' + (open ? '<a href="#order-' + esc(o.id) + '">' + esc(o.id) + '</a> ' + copyNo(o.id, 'เลขคำสั่งซื้อ') : esc(o.id)) + '</h3><p class="small muted">' + U.dateTime(o.at) + '</p><p>' + o.items.map(function (i) { return esc(i.name) + ' × ' + i.qty; }).join(', ') + '</p>' + (open && o.track ? '<p class="ono"><span>เลขพัสดุ</span> <b>' + esc(o.track) + '</b> ' + copyNo(o.track, 'เลขพัสดุ') + '</p>' : '') + '<div class="oce"><b class="ocs">' + baht(o.total) + ' บาท</b>' + (open ? '<a class="link" href="#order-' + esc(o.id) + '">ดูรายละเอียด</a>' : '') + '</div></article>';
  }
  function track() {
    var os = S.bought(), find = !Net.on ? '' : '<form id="tk" class="box trk" novalidate><h2>ค้นหาคำสั่งซื้อ</h2><p>ใส่แค่เบอร์โทรศัพท์ที่ใช้สั่งก็ค้นหาได้ ใส่เลขคำสั่งซื้อด้วยจะเห็นที่อยู่และเลขพัสดุ</p><div class="grid2">' + field('tk-ph', 'เบอร์โทรศัพท์', '<input type="tel" id="tk-ph" maxlength="16" autocomplete="tel" inputmode="tel">') + field('tk-id', 'เลขคำสั่งซื้อ (ไม่ใส่ก็ได้)', '<input type="text" id="tk-id" maxlength="20" placeholder="ORD-…" autocomplete="off" autocapitalize="characters" spellcheck="false">') + '</div><button class="btn">ค้นหา</button><p class="err" id="tk-err" role="alert"></p><div id="tk-out" aria-live="polite"></div></form><p class="btns tkc"><button type="button" class="btn ghost" data-chat="">' + icon('chat') + 'แชทกับร้าน</button>' + (lineUrl(S.brand()) ? '<a class="btn chat" href="' + esc(lineUrl(S.brand())) + '" target="_blank" rel="noopener">LINE ของร้าน</a>' : '') + '</p>';
    function after(root) {
      Net.follow(root, S.bought, window.App.refresh);
      window.Member.orders(window.App.refresh); var f = root.querySelector('#tk'); if (!f) return;
      f.addEventListener('submit', function (e) {
        e.preventDefault(); var id = f.querySelector('#tk-id').value.trim().toUpperCase(), ph = f.querySelector('#tk-ph').value, err = f.querySelector('#tk-err'), btn = f.querySelector('button'), out = f.querySelector('#tk-out'), d = ph.replace(/\D/g, '').replace(/^66/, '0');
        out.innerHTML = ''; if (d.length < 9) { err.textContent = 'กรุณากรอกเบอร์โทรศัพท์ให้ครบ'; f.querySelector('#tk-ph').focus(); return; }
        if (id && !/^ORD-\d{6}-[2-9A-Z]{4}$/.test(id)) { err.textContent = 'เลขคำสั่งซื้อไม่ครบ ลบออกแล้วค้นหาด้วยเบอร์อย่างเดียวได้'; f.querySelector('#tk-id').focus(); return; }
        btn.disabled = true; err.textContent = '';
        (id ? Net.track([{ id: id, phone: ph }]) : Net.byPhone(d)).then(function (r) { btn.disabled = false; if (!id) { if (r.found.length) out.innerHTML = '<h3>พบ ' + r.found.length + ' คำสั่งซื้อ</h3>' + r.found.map(foundRow).join(''); else err.textContent = 'ไม่พบคำสั่งซื้อจากเบอร์นี้ใน 3 เดือนล่าสุด'; return; } if (r.orders.length) window.App.go('order-' + id); else err.textContent = 'ไม่พบคำสั่งซื้อที่ตรงกับเลขและเบอร์นี้'; }, function (x) { btn.disabled = false; err.textContent = x.status === 429 ? 'ค้นหาหลายครั้งเกินไป กรุณารอสักครู่' : 'ค้นหาไม่ได้ในขณะนี้ กรุณาลองอีกครั้ง'; });
      });
    }
    return { title: 'ติดตามคำสั่งซื้อ', html: '<section class="wrap band"><h1 tabindex="-1">ติดตามคำสั่งซื้อ</h1>' + (os.length ? '<p style="margin:4px 0 20px">' + (window.Member.me() ? 'คำสั่งซื้อของบัญชีนี้และจากเครื่องนี้' : 'แสดงคำสั่งซื้อที่ทำจากอุปกรณ์เครื่องนี้ <a href="#login">เข้าสู่ระบบ</a>เพื่อดูของเครื่องอื่น') + '</p>' + os.map(function (o) { return orderRow(o, true); }).join('') : '<div class="empty">' + icon('bill', 54) + '<h2>ยังไม่มีคำสั่งซื้อจากอุปกรณ์เครื่องนี้</h2><p>' + (Net.on ? 'หากสั่งซื้อจากอุปกรณ์อื่น ค้นหาได้ด้านล่าง' : 'หากสั่งซื้อจากอุปกรณ์อื่น ส่งเลขคำสั่งซื้อให้ร้านตรวจสอบทางแชทได้') + '</p><a class="btn" href="#shop">เลือกดูสินค้า</a></div>') + find + '</section>', after: after };
  }

  // ข้อความในหลังบ้าน กล่องแชทฝั่งลูกค้าอยู่ใน chatbox.js
  function bubbles(m) { return m.map(function (x) { return '<li class="' + (x.w === 's' ? 'us' : x.w === 'b' ? 'us bot' : 'me') + '">' + (x.img ? '<img src="' + esc(x.img) + '" alt="รูปที่ส่ง">' : '') + (x.t ? '<p>' + esc(x.t).replace(/\n/g, '<br>') + '</p>' : '') + '<small>' + (x.w === 's' ? 'ร้าน · ' : x.w === 'b' ? 'ระบบ · ' : '') + U.dateTime(x.at) + '</small></li>'; }).join(''); }

  // ---------- ถาม-ตอบและติดต่อ ----------
  function help() {
    var b = S.brand(), c = contacts(b), G = window.FAQ_GROUPS;
    function group(g) { return '<section><h2>' + U.th(g.name) + '</h2><div class="qas">' + A.list().filter(function (f) { return f.g === g.id; }).map(function (f) { return qa(f); }).join('') + '</div></section>'; }
    return { title: 'ถาม-ตอบ', html: '<section class="shelf k5" style="padding-bottom:clamp(30px,4vw,48px)"><div class="wrap"><h1 tabindex="-1">สอบถามก่อนสั่งซื้อ</h1><p style="margin-top:4px">พิมพ์คำถามสั้น ๆ ระบบจะแสดงคำตอบจากข้อมูลที่ร้านเตรียมไว้</p><div style="max-width:640px">' + askForm('ask-help') + '<div class="hits" id="hits" aria-live="polite"></div></div></div></section>' +
      '<section class="wrap band"><div class="info faqs"><div>' + G.slice(0, 2).map(group).join('') + '</div><div>' + G.slice(2).map(group).join('') + '</div></div></section>' +
      '<section class="band" style="background:var(--tint)" id="contact"><div class="wrap contact"><div><h2>ติดต่อร้าน</h2>' + (c.length ? '<dl class="kv">' + c.map(function (x) { return '<div><dt>' + esc(x.name) + '</dt><dd>' + (x.href ? '<a href="' + esc(x.href) + '"' + (/^https/.test(x.href) ? ' target="_blank" rel="noopener"' : '') + '>' + esc(x.text) + '</a>' : esc(x.text)) + '</dd></div>'; }).join('') + '</dl>' : '<p style="margin-top:8px">ร้านอยู่ระหว่างเตรียมช่องทางติดต่อ</p>') +
      '<p style="margin-top:18px"><button type="button" class="btn" data-chat="">' + icon('chat') + 'พิมพ์คำถามถึงร้าน</button></p>' + (b.draft && !b.line ? '<p class="wait">รอข้อมูล: LINE ของร้าน</p>' : '') + '</div>' +
      (lineUrl(b) ? '<div class="on-pc lineqr">' + window.MEQR.svg(lineUrl(b), { fit: 200, border: 1, label: 'QR เปิด LINE ของร้าน' }) + '<p class="small">สแกนด้วยโทรศัพท์เพื่อเปิด LINE ของร้าน</p></div>' : '') + '</div></section>' };
  }

  return { headline: headline, catTile: catTile, home: home, shop: shop, product: product, cart: cart, checkout: checkout, order: order, pay: pay, canPay: canPay, track: track, help: help, notFound: notFound, add: add, catPage: catPage, askResult: askResult, lineUrl: lineUrl, bubbles: bubbles, contacts: contacts, shipWords: shipWords, pic: pic, thumb: thumb, field: field, placePicker: placePicker, addressFields: addressFields, addressErrors: addressErrors, way: way, list: list, CAT: CAT, search: search, loadAddress: loadAddress };
})();
