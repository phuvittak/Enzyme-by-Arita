/* หลังบ้าน > แชท LINE: เชื่อมบัญชี LINE ของร้านให้ลูกค้าสั่งซื้อในแชทได้ ตัวร้านในแชทอยู่ที่ server/line.js
   รหัสของ LINE ส่งไปเก็บที่เซิร์ฟเวอร์ ไม่เคยถูกส่งกลับมาที่หน้านี้ */
window.LineBot = (function () {
  'use strict';
  var U = window.UI, Net = window.Net, esc = U.esc, MANAGER = 'https://manager.line.biz/';
  var WHY = {
    'line-id': 'Channel ID เป็นตัวเลข 10 หลัก กรุณาตรวจอีกครั้ง', 'line-secret': 'Channel secret เป็นตัวอักษรและตัวเลข 32 ตัว กรุณาตรวจอีกครั้ง',
    'line-auth': 'LINE ไม่รับรหัสคู่นี้ ตรวจว่า Channel ID กับ Channel secret มาจากบัญชีเดียวกัน', 'line-hook': 'บันทึกแล้ว แต่ตั้งที่อยู่รับข้อความไม่สำเร็จ กรุณากดเชื่อมต่ออีกครั้ง',
    slow: 'ลองหลายครั้งเกินไป กรุณารอ 15 นาที', fail: 'เชื่อมต่อไม่สำเร็จ กรุณาลองอีกครั้ง'
  };
  function shown() { return Net.on && Net.can('owner'); }
  function html() {
    return !shown() ? '' : '<section class="pn stack" id="lbot"><h2>ให้ลูกค้าสั่งซื้อใน LINE</h2><p class="lst wait2" id="lb-st" role="status"><span>กำลังโหลด</span></p><ul class="dots" id="lb-do" hidden></ul>' +
      '<form class="stack" novalidate><div class="f"><label for="lb-id">Channel ID</label><input type="text" id="lb-id" inputmode="numeric" maxlength="20" autocomplete="off"></div><div class="f"><label for="lb-key">Channel secret</label><input type="password" id="lb-key" maxlength="60" autocomplete="off"><span class="hint" id="lb-kh">เก็บไว้ที่เซิร์ฟเวอร์ของร้านเท่านั้น อย่าส่งให้ใครทางแชท</span></div><p class="err" id="lb-er" role="alert"></p><div class="chips"><button class="btn">เชื่อมต่อ</button><button type="button" class="btn ghost" id="lb-re" hidden>ตรวจซ้ำ</button><button type="button" class="btn ghost" id="lb-off" hidden>เลิกใช้</button></div></form>' +
      '<ol class="hint mst"><li>เปิด <a href="' + MANAGER + '" target="_blank" rel="noopener">LINE Official Account Manager</a> ในคอมพิวเตอร์ แล้วเลือกบัญชีของร้าน</li><li>กด <b>ตั้งค่า</b> มุมขวาบน เลือก <b>Messaging API</b> แล้วกดเปิดใช้ ช่องผู้ให้บริการ (Provider) ใส่ชื่อร้านได้เลย</li><li>คัดลอก Channel ID กับ Channel secret จากหน้านั้นมาใส่ที่นี่ แล้วกดเชื่อมต่อ ถ้าไม่เห็น ดูได้ที่ <a href="https://developers.line.biz/console/" target="_blank" rel="noopener">LINE Developers</a> แท็บ Basic settings</li><li>กลับไปที่ <b>ตั้งค่าการตอบกลับ</b> เปิด <b>แชท</b> กับ <b>Webhook</b> และปิด <b>ข้อความตอบกลับอัตโนมัติ</b></li><li>ลงทะเบียนใช้ Reply API กับ LINE ก่อนวันที่ 1 ก.พ. 2570 ระบบจึงจะตอบลูกค้าได้ต่อ ฟรี 25,000 ข้อความต่อเดือน <a href="https://lineforbusiness.com/th/news/20261221" target="_blank" rel="noopener">ดูขั้นตอนของ LINE</a></li></ol></section>';
  }
  function wire(root) {
    var box = root.querySelector('#lbot'); if (!box) return;
    var $ = function (q) { return box.querySelector(q); }, go = $('form .btn'), err = $('#lb-er');
    function show(r) {
      if (!box.isConnected) return; var st = $('#lb-st'), todo = [], line = window.Store.brand().line;
      if (r.on && r.ok === false) todo.push('LINE ไม่รับรหัสที่บันทึกไว้แล้ว ใส่ Channel secret ใหม่แล้วกดเชื่อมต่อ');
      if (r.on && r.ok && !r.hook) todo.push('เปิด Webhook ใน LINE Official Account Manager ที่ ตั้งค่า > ตั้งค่าการตอบกลับ');
      if (r.on && r.ok && !r.chat) todo.push('เปิดแชทในหน้าเดียวกัน แอดมินจึงจะตอบลูกค้าเองได้');
      if (r.on && !r.menu) todo.push('เมนูล่างแชทยังไม่ขึ้น กดเชื่อมต่ออีกครั้ง');
      if (r.on && r.basic && line && line !== r.basic && line !== r.premium) todo.push('ไอดี LINE ในเว็บคือ ' + line + ' แต่บัญชีที่เชื่อมคือ ' + r.basic + ' ควรใช้บัญชีเดียวกัน');
      st.className = 'lst ' + (!r.on || todo.length ? 'wait2' : 'ok2');
      st.innerHTML = (r.on && !todo.length ? window.UI.icon('okay', 22) : '') + '<span>' + (!r.on ? 'ยังไม่ได้เชื่อม ลูกค้าทักได้แต่ยังสั่งซื้อในแชทไม่ได้' : todo.length ? 'เชื่อมกับ ' + esc(r.name + ' ' + r.basic) + ' แล้ว เหลืออีก ' + todo.length + ' อย่าง' : 'พร้อมขาย เชื่อมกับ ' + esc(r.name + ' ' + r.basic) + ' ลองพิมพ์ "เมนู" ในแชทของร้านได้เลย') + '</span>';
      $('#lb-do').hidden = !todo.length; $('#lb-do').innerHTML = todo.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('');
      $('#lb-id').value = r.id || ''; $('#lb-key').value = ''; $('#lb-key').placeholder = r.on ? 'บันทึกไว้แล้ว ใส่ใหม่เมื่อต้องการเปลี่ยน' : ''; $('#lb-off').hidden = $('#lb-re').hidden = !r.on; go.textContent = r.on ? 'เชื่อมต่อใหม่' : 'เชื่อมต่อ';
    }
    function look() { return Net.staff({ op: 'line', check: true }).then(show, function () { $('#lb-st').innerHTML = '<span>โหลดไม่ได้ กรุณาโหลดหน้าใหม่</span>'; }); }
    look();
    $('form').addEventListener('submit', function (e) {
      e.preventDefault(); if (go.disabled) return; var was = go.textContent; err.textContent = ''; go.disabled = true; go.textContent = 'กำลังเชื่อมต่อ';
      Net.staff({ op: 'lineSave', id: $('#lb-id').value, secret: $('#lb-key').value }).then(function (r) { Net.lineStart(); show(r); }, function (x) { go.textContent = was; err.textContent = WHY[x.message] || WHY.fail; }).then(function () { go.disabled = false; });
    });
    $('#lb-re').addEventListener('click', function () { err.textContent = ''; look(); });
    $('#lb-off').addEventListener('click', function () { U.confirm({ title: 'เลิกขายใน LINE', text: 'ลูกค้ายังทักร้านได้ แต่สั่งซื้อในแชทไม่ได้ คำสั่งซื้อที่เข้ามาแล้วยังอยู่ครบ', yes: 'เลิกใช้' }).then(function (y) { if (y) Net.staff({ op: 'lineDrop' }).then(show, function () { err.textContent = 'ทำรายการไม่ได้ กรุณาลองอีกครั้ง'; }); }); });
  }
  return { html: html, wire: wire };
})();
