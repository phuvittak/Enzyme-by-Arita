/* หลังบ้าน > บัญชีและสลิป: เชื่อม Google Drive ของเจ้าของร้าน เปิดไฟล์บัญชีกับโฟลเดอร์สลิป และส่งที่ค้าง (server/drive.js)
   รหัสลับและกุญแจเก็บที่เซิร์ฟเวอร์ ไม่เคยถูกส่งกลับมาที่หน้านี้ */
window.DriveBox = (function () {
  'use strict';
  var U = window.UI, Net = window.Net, S = window.Store, esc = U.esc, icon = U.icon, CLOUD = 'https://console.cloud.google.com/';
  var WHY = {
    'gd-client': 'ยังไม่ได้ใส่ Client ID ของ Google ที่หน้าตั้งค่าเว็บไซต์', 'gd-secret': 'Google ไม่รับรหัสลับนี้ กดคัดลอกจากหน้า Google แล้ววางใหม่ทั้งหมด', 'gd-code': 'การอนุญาตหมดอายุ กรุณากดเชื่อมอีกครั้ง', 'gd-origin': 'Google ไม่รู้จักที่อยู่เว็บนี้ ตรวจช่อง Authorized JavaScript origins ให้เป็น ' + location.origin,
    'gd-scope': 'ยังไม่ได้ให้สิทธิ์ Google Drive กรุณากดเชื่อมอีกครั้งแล้วกดอนุญาต', 'gd-again': 'Google ไม่ส่งกุญแจถาวรมาให้ กรุณากดเชื่อมอีกครั้ง', popup_failed_to_open: 'เบราว์เซอร์ปิดกั้นหน้าต่างของ Google กรุณาอนุญาตป๊อปอัปแล้วกดอีกครั้ง', popup_closed: 'ปิดหน้าต่างของ Google ก่อนกดอนุญาต กรุณากดเชื่อมอีกครั้ง', access_denied: 'ยังไม่ได้กดอนุญาต กรุณากดเชื่อมอีกครั้ง',
    gsi: 'โหลดหน้าต่างของ Google ไม่ได้ กรุณาโหลดหน้านี้ใหม่', slow: 'ลองหลายครั้งเกินไป กรุณารอ 15 นาที', fail: 'ทำรายการไม่สำเร็จ กรุณาลองอีกครั้ง'
  };
  // สาเหตุที่ส่งไม่สำเร็จ และสิ่งที่ต้องทำ
  function trouble(e) {
    var api = e.api === 'sheets' ? 'sheets' : 'drive';
    return { grant: 'Google ตัดการเชื่อมต่อแล้ว กดเชื่อม Google Drive อีกครั้งที่ด้านล่าง', secret: 'รหัสลับใช้ไม่ได้แล้ว ใส่รหัสใหม่แล้วกดเชื่อมอีกครั้ง', scope: 'สิทธิ์ไม่ครบ กดเชื่อม Google Drive อีกครั้งแล้วกดอนุญาต', full: 'พื้นที่ Google Drive เต็ม รูปสลิปเก็บเพิ่มไม่ได้ ลบไฟล์ที่ไม่ใช้แล้วกดส่งที่ค้าง',
      api: 'ยังไม่ได้เปิดใช้ Google ' + (api === 'sheets' ? 'Sheets' : 'Drive') + ' API เปิด <a href="' + esc(apiLink(api)) + '" target="_blank" rel="noopener">หน้านี้</a> กด Enable รอหนึ่งนาทีแล้วกดส่งที่ค้าง', head: 'หัวตารางในไฟล์บัญชีถูกแก้หรือย้าย ระบบจึงหยุดลงเพื่อไม่ให้ข้อมูลผิดช่อง แก้หัวตารางกลับตามเดิมแล้วกดส่งที่ค้าง', more: 'ยังมีสลิป ' + (e.n || '') + ' ใบที่ยังไม่ได้เก็บ กดส่งที่ค้าง' }[e.why] || 'ติดต่อ Google ไม่ได้ในตอนนั้น คำสั่งซื้อไม่ได้รับผลกระทบ กดส่งที่ค้างได้เลย';
  }
  function project() { var m = /^(\d+)-/.exec(S.brand().google || ''); return m ? '?project=' + m[1] : ''; }
  function apiLink(n) { return CLOUD + 'apis/library/' + n + '.googleapis.com' + project(); }
  function a(href, text) { return '<a href="' + esc(href) + '" target="_blank" rel="noopener">' + text + '</a>'; }

  var st = null, busy = '', wrong = '', open = false, asker = null;
  function body() {
    if (!st) return '<section class="pn"><p class="muted">กำลังโหลด</p></section>';
    var id = S.brand().google || '', e = st.err, form = !st.on || open || (e && /^(grant|secret|scope)$/.test(e.why));
    return (st.on ? '<section class="pn stack"><p class="lst ' + (e ? 'wait2' : 'ok2') + '" role="status">' + (e ? '' : icon('okay', 22)) + '<span>' + (busy || (e ? trouble(e) : 'เชื่อมกับ ' + esc(st.email || 'Google Drive') + ' แล้ว กดเงินเข้าแล้วที่คำสั่งซื้อ สลิปและบัญชีจะเข้าให้เอง')) + '</span></p>' +
      (st.until ? '<p class="note bad">Google จะตัดการเชื่อมต่อวันที่ ' + U.date(st.until) + ' เพราะแอปยังอยู่ในโหมดทดสอบ เปิด ' + a(CLOUD + 'auth/audience' + project(), 'หน้านี้') + ' กด Publish app แล้วกลับมากดเชื่อมใหม่อีกครั้ง</p>' : '') +
      '<div class="chips cw" style="margin-top:14px">' + (st.sheet ? '<a class="btn" href="' + esc(st.sheet) + '" target="_blank" rel="noopener">เปิดไฟล์บัญชี</a>' : '') + (st.slips ? '<a class="btn" href="' + esc(st.slips) + '" target="_blank" rel="noopener">เปิดโฟลเดอร์สลิป</a>' : '') + (st.excel ? '<a class="btn ghost" href="' + esc(st.excel) + '" target="_blank" rel="noopener">ดาวน์โหลดเป็น Excel</a>' : '') + '<button type="button" class="btn ghost" data-act="fill"' + (busy ? ' disabled' : '') + '>' + (e ? 'ส่งที่ค้าง' : 'ตรวจให้ครบ') + '</button></div>' +
      (form ? '' : '<p class="undo"><button type="button" class="link" data-act="open">เปลี่ยน Gmail หรือเชื่อมใหม่</button><button type="button" class="link dl" data-act="off">เลิกเชื่อม</button></p>') + '</section>' : '') +
      (!form ? '' : '<section class="pn stack"><h2>' + (st.on ? 'เชื่อมใหม่' : 'เชื่อม Google Drive') + '</h2>' + (!id ? '<p class="note bad">' + WHY['gd-client'] + ' <a href="#admin-shop">ไปที่ตั้งค่า</a></p>' :
        (st.secret ? '<p class="hint">กดปุ่มแล้วเลือก Gmail ที่จะใช้เก็บไฟล์ แล้วกดอนุญาต</p>' : '<p>ทำครั้งเดียว ระบบเห็นได้เฉพาะไฟล์ที่ระบบสร้างเอง ไม่เห็นไฟล์อื่นใน Drive</p><ol class="hint mst"><li>เปิด ' + a(apiLink('drive'), 'Google Drive API') + ' และ ' + a(apiLink('sheets'), 'Google Sheets API') + ' กด <b>Enable</b> ทั้งสองหน้า</li><li>เปิด ' + a(CLOUD + 'auth/branding' + project(), 'หน้า Branding') + ' ถ้าช่องลิงก์ยังว่าง ใส่ home page เป็น <b>' + esc(location.origin) + '</b> และ privacy policy เป็น <b>' + esc(location.origin) + '/privacy</b> แล้วกด <b>Save</b></li><li>เปิด ' + a(CLOUD + 'auth/audience' + project(), 'หน้า Audience') + ' ถ้าเห็นคำว่า Testing ให้กด <b>Publish app</b></li><li>เปิด ' + a(CLOUD + 'auth/clients/' + encodeURIComponent(id) + project(), 'หน้ารหัสของเว็บ') + ' กด <b>Add secret</b> แล้วคัดลอกรหัสที่ขึ้นมาวางด้านล่าง</li><li>กดเชื่อม เลือก Gmail ที่จะใช้เก็บไฟล์ แล้วกดอนุญาต</li></ol>') +
        '<form class="stack" id="gdf" novalidate>' + (st.secret ? '' : '<div class="f"><label for="gd-key">รหัสลับ (Client secret)</label><input type="password" id="gd-key" autocomplete="off" maxlength="100"><span class="hint">ขึ้นต้นด้วย GOCSPX- เก็บไว้ที่เซิร์ฟเวอร์ของร้านเท่านั้น อย่าส่งให้ใครทางแชท</span></div>') + '<p class="err" id="gd-er" role="alert">' + esc(wrong) + '</p><div class="chips"><button class="btn"' + (busy ? ' disabled' : '') + '>' + (busy && !st.on ? esc(busy) : 'เชื่อม Google Drive') + '</button>' + (st.on && open ? '<button type="button" class="btn ghost" data-act="shut">ไม่เปลี่ยน</button>' : '') + '</div></form>') + '</section>') +
      '<section class="pn stack"><h2>ระบบทำอะไรให้</h2><ul class="dots"><li>กด <b>เงินเข้าแล้ว</b> รูปสลิปเข้าโฟลเดอร์ของเดือนนั้น ชื่อไฟล์เป็นวันที่ เลขคำสั่งซื้อ และยอด</li><li>แผ่น <b>รายรับ</b> เพิ่มแถวพร้อมลิงก์เปิดสลิป สถานะเปลี่ยนตามเมื่อกดจัดส่งหรือยกเลิก ใบที่ยกเลิกไม่นับเป็นรายรับ</li><li>แผ่น <b>รายจ่าย</b> ลงค่าสินค้าจากรอบสั่งซื้อให้ รายจ่ายอื่นพิมพ์ต่อท้ายในไฟล์ได้เลย</li><li>แผ่น <b>สรุปรายเดือน</b> คำนวณรายรับ รายจ่าย และกำไรเอง</li></ul><p class="hint">ไฟล์มีต้นทุนและชื่อลูกค้า เปิดได้เฉพาะ Gmail ของคุณ จนกว่าคุณจะแชร์ให้คนอื่นเอง</p></section>';
  }
  function paint() { var box = document.querySelector('#gd'); if (!box) return; var k = box.querySelector('#gd-key'), typed = k && k.value; box.innerHTML = body(); k = box.querySelector('#gd-key'); if (k && typed) k.value = typed; }
  function take(r) { st = r; Net.drive(r); window.Admin.marks('drive'); }
  function fail(x) { busy = ''; wrong = WHY[x && x.message] || WHY.fail; paint(); }
  // ส่งทีละชุดจนครบ ของเก่าที่มีสลิปหลายใบจึงไม่ค้างนาน
  function fill(n) {
    busy = n ? 'กำลังเก็บสลิป เหลืออีก ' + n + ' ใบ' : 'กำลังลงบัญชีและเก็บสลิป'; wrong = ''; paint();
    return Net.staff({ op: 'gdFill' }, 45000).then(function (r) { take(r); if (r.left && r.err && r.err.why === 'more' && r.left !== n) return fill(r.left); busy = ''; paint(); if (!r.err) U.toast(icon('check') + '<span>สลิปและบัญชีใน Google ครบแล้ว</span>'); }).catch(fail);
  }
  function ready() {
    var id = S.brand().google; if (!id || (asker && asker.id === id)) return;
    window.Member.gsi().then(function () {
      asker = { id: id, go: window.google.accounts.oauth2.initCodeClient({ client_id: id, scope: 'https://www.googleapis.com/auth/drive.file', ux_mode: 'popup', select_account: true, include_granted_scopes: false, error_callback: function (e) { fail({ message: e && e.type }); }, callback: function (r) {
        if (!r.code) return fail({ message: r.error }); var k = document.querySelector('#gd-key'), secret = k ? k.value.trim() : ''; busy = 'กำลังเชื่อม'; wrong = ''; paint();
        Net.staff({ op: 'gdSave', code: r.code, secret: secret }, 45000).then(function (x) { take(x); open = false; return fill(); }).catch(fail);
      } }) };
    }, function () { wrong = WHY.gsi; paint(); });
  }
  function page() {
    return { title: 'บัญชีและสลิป', html: window.Admin.kit.headline('บัญชีและสลิป', 'เก็บสลิปเข้า Google Drive และลงบัญชีใน Google Sheets ให้เอง') + '<div id="gd">' + body() + '</div>', after: function (root) {
      if (!busy) Net.staff({ op: 'gd' }).then(function (r) { take(r); paint(); }, function () { var b = document.querySelector('#gd'); if (b && !st) b.innerHTML = '<section class="pn"><p>โหลดไม่ได้ กรุณาโหลดหน้าใหม่</p></section>'; }); ready();
      root.addEventListener('submit', function (e) {
        if (e.target.id !== 'gdf') return; e.preventDefault(); var k = root.querySelector('#gd-key'), er = root.querySelector('#gd-er'); er.textContent = wrong = '';
        if (k && !/^[\w-]{16,100}$/.test(k.value.trim())) { er.textContent = 'กรุณาวางรหัสลับที่คัดลอกจากหน้า Google'; return k.focus(); } if (!asker) { er.textContent = WHY.gsi; return ready(); } asker.go.requestCode(); // ต้องเปิดหน้าต่างทันทีที่กด iPhone จึงจะยอม
      });
      window.Admin.kit.wire(root, { fill: function () { if (!busy) fill(); }, open: function () { open = true; paint(); }, shut: function () { open = false; wrong = ''; paint(); },
        off: function () { U.sure('เลิกเชื่อม Google Drive', 'ไฟล์บัญชีและสลิปที่เก็บไว้แล้วยังอยู่ใน Drive แต่รายการใหม่จะไม่เข้าให้', 'เลิกเชื่อม', function () { Net.staff({ op: 'gdDrop' }).then(function (r) { take(r); paint(); }, function () { U.toast('<span>' + WHY.fail + '</span>'); }); }); } });
    } };
  }
  return { page: page };
})();
