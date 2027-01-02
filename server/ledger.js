// ไฟล์บัญชีใน Google Sheets: หน้าตาของแต่ละแผ่น และคำนวณว่าต้องเขียนช่องไหน ไม่มีการเรียก Google ในไฟล์นี้ (ดู server/drive.js)
// หาแถวด้วยเลขคำสั่งซื้อหรือรหัสเสมอ เรียงแถวใหม่หรือพิมพ์เพิ่มเองได้ แถวใหม่ต่อท้ายเสมอ แถวเดิมไม่ถูกย้ายหรือลบ
import { fileOf, thai } from './logic.js';

const DATE = { type: 'DATE', pattern: 'dd/mm/yyyy' }, MONEY = { type: 'NUMBER', pattern: '#,##0.00' }, COUNT = { type: 'NUMBER', pattern: '#,##0' };
// col = [หัวตาราง, ความกว้าง, รูปแบบตัวเลข]
export const TABS = {
  inc: { id: 101, title: 'รายรับ', lock: true, col: [['วันที่รับเงิน', 100, DATE], ['เลขคำสั่งซื้อ', 150], ['ลูกค้า', 150], ['สินค้า', 320], ['จำนวนชิ้น', 80, COUNT], ['ค่าสินค้า', 100, MONEY], ['ค่าส่ง', 80, MONEY], ['ยอดรวม', 100, MONEY], ['ต้นทุนสินค้า', 100, MONEY], ['กำไร (ไม่รวมค่าส่ง)', 130, MONEY], ['สถานะ', 120], ['นับเป็นรายรับ', 100], ['สลิป', 90], ['ช่องทาง', 80], ['วันที่สั่งซื้อ', 100, DATE]] },
  exp: { id: 102, title: 'รายจ่าย', tip: 'พิมพ์รายจ่ายอื่นต่อท้ายตารางได้เลย เช่น ค่าส่งพัสดุ ค่ากล่อง ใส่วันที่ รายการ และจำนวนเงิน เว้นช่องรหัสไว้', col: [['วันที่', 100, DATE], ['รายการ', 180], ['รายละเอียด', 380], ['จำนวนเงิน', 110, MONEY], ['รหัส (ระบบใส่เอง)', 150]] },
  sum: { id: 103, title: 'สรุปรายเดือน', lock: true, col: [['เดือน', 160], ['คำสั่งซื้อ', 100, COUNT], ['รายรับ', 120, MONEY], ['รายจ่าย', 120, MONEY], ['กำไร', 120, MONEY]] },
};
const M = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
export const monthName = (ym) => `${M[+ym.slice(5) - 1]} ${+ym.slice(0, 4) + 543}`; // '2027-01' > 'มกราคม 2570'

// ---------- คำสั่งซื้อ ----------
const SOLD = /^(paid|packing|shipped|done)$/;
// เก็บเงินปลายทางนับเมื่อส่งสำเร็จ วิธีอื่นนับเมื่อร้านกดเงินเข้าแล้ว กติกาเดียวกับหน้าบัญชีในหลังบ้าน
export const counts = (o) => (o.pay === 'cod' ? o.status === 'done' : SOLD.test(o.status));
// เคยรับเงินแล้ว จึงมีแถวในบัญชี แม้ย้อนสถานะหรือยกเลิกทีหลัง
export const ever = (o) => !o.sample && !o.hold && (counts(o) || (o.log || []).some((x) => x.s === (o.pay === 'cod' ? 'done' : 'paid')));
export const paidAt = (o) => { const x = (o.log || []).filter((y) => y.s === (o.pay === 'cod' ? 'done' : 'paid')).at(-1); return (x && x.at) || o.at; };
const serial = (day) => Date.parse(day + 'T00:00:00Z') / 864e5 + 25569, dayOf = (at) => thai(new Date(at)).slice(0, 10), round2 = (n) => Math.round(n * 100) / 100;
// ต้นทุนต่อชิ้น: ราคาที่จ่ายจริงในรอบสั่งซื้อมาก่อน แล้วจึงใช้ต้นทุนตอนสั่ง และต้นทุนในร้านตอนนี้
function costOf(S, book, o) {
  const r = (book.rounds || []).find((x) => x.orders.includes(o.id)); let sum = 0;
  for (const i of o.items) { const hit = r && r.items.find((x) => x.pid === i.pid && x.vid === i.vid), c = [hit && hit.cost, i.cost, S.costAt(i.pid + '/' + i.vid, 0)].find((n) => n != null); if (c == null) return null; sum += c * i.qty; }
  return round2(sum);
}
export const fileName = (o, type) => { const d = dayOf(paidAt(o)); return `${+d.slice(0, 4) + 543}${d.slice(4)} ${o.id} ${(+o.total || 0).toLocaleString('en-US')} บาท.${{ 'image/png': 'png', 'image/webp': 'webp' }[type] || 'jpg'}`; };
export const monthOf = (o) => dayOf(paidAt(o)).slice(0, 7);
export const slipLink = (id) => ({ f: `=HYPERLINK("https://drive.google.com/file/d/${id}/view","เปิดสลิป")` });
const IS_LINK = /^=HYPERLINK\("https:\/\/drive\.google\.com\/file\/d\/[\w-]+\/view","เปิดสลิป"\)$/, SLIP = 12, NONE = 'ไม่มีสลิป';

function orderRow(S, book, o) {
  const cost = costOf(S, book, o), goods = +o.subtotal || 0;
  return [serial(dayOf(paidAt(o))), o.id, o.customer.name, o.items.map((i) => `${i.name} ${i.label || ''}`.trim() + ' × ' + i.qty).join(', '), o.items.reduce((n, i) => n + i.qty, 0), goods, o.ship == null ? '' : +o.ship, +o.total || 0, cost == null ? '' : cost, cost == null ? '' : round2(goods - cost), S.orderLabel(o), counts(o) ? 'นับ' : 'ไม่นับ', o.slip ? '' : NONE, o.line ? 'LINE' : o.web ? 'เว็บ' : 'ร้านกรอก', serial(dayOf(o.at))];
}
const same = (a, b) => (typeof a === 'number' ? typeof b === 'number' && Math.abs(a - b) < 0.005 : String(a ?? '') === String(b ?? ''));
const index = (rows, at) => { const m = new Map(); rows.forEach((r, i) => { const k = String(r[at] ?? '').trim(); if (i && k && !m.has(k)) m.set(k, i); }); return m; };
const headOk = (tab, rows) => tab.col.every((c, i) => String((rows[0] || [])[i] ?? '') === c[0]);

// rows = ค่าที่อ่านจากแผ่นตอนนี้ (สูตรเป็นข้อความสูตร) docs = [[แฟ้มเดือน, เอกสาร]] คืน { put: [[แถว, ค่า]], need: [[แถว, คำสั่งซื้อ]] } แถวเริ่มที่ 0
export function income(S, rows, docs, book) {
  const at = index(rows, 1), put = new Map(), need = []; let end = Math.max(1, rows.length);
  const write = (i, row) => { const was = rows[i] || []; if (row.some((v, k) => !same(v, was[k]))) put.set(i, row); };
  for (const [file, d] of docs) {
    if (!d) continue; const list = d.list.filter(ever).sort((a, b) => (paidAt(a) < paidAt(b) ? -1 : 1)), here = new Set(d.list.filter((o) => !o.hold).map((o) => o.id));
    for (const o of list) {
      let i = at.get(o.id); if (i == null) at.set(o.id, (i = end++)); const row = orderRow(S, book, o), had = String((rows[i] || [])[SLIP] ?? '');
      if (had && had !== NONE) row[SLIP] = IS_LINK.test(had) ? { f: had } : had; else if (o.slip) need.push([i, o]); // เก็บแล้วไม่อัปโหลดซ้ำ
      if (row[SLIP] && row[SLIP].f) { const was = rows[i]; if (row.every((v, k) => k === SLIP || same(v, was[k]))) continue; put.set(i, row); } else write(i, row);
    }
    // ใบที่ร้านลบออกจากระบบแล้ว แถวยังอยู่แต่ไม่นับ
    for (const [id, i] of at) if (fileOf(id) === file && !here.has(id) && rows[i] && rows[i][10] !== 'ลบจากระบบแล้ว') put.set(i, gone(rows[i]));
  }
  for (const e of (book.ledger || []).filter((x) => x.dir === 'in')) { let i = at.get('บช-' + e.id); if (i == null) at.set('บช-' + e.id, (i = end++)); write(i, [serial(e.day), 'บช-' + e.id, '', [e.cat || 'รายรับอื่น', e.note].filter(Boolean).join(' '), '', '', '', e.amount, '', '', 'บันทึกเอง', 'นับ', NONE, '', '']); }
  const kept = new Set((book.ledger || []).filter((x) => x.dir === 'in').map((x) => 'บช-' + x.id));
  for (const [id, i] of at) if (id.startsWith('บช-') && !kept.has(id) && rows[i] && rows[i][10] !== 'ลบจากระบบแล้ว') put.set(i, gone(rows[i]));
  return { put, need, ok: headOk(TABS.inc, rows) };
}
const gone = (was) => TABS.inc.col.map((_, k) => (k === 10 ? 'ลบจากระบบแล้ว' : k === 11 ? 'ไม่นับ' : k === SLIP && IS_LINK.test(String(was[k] ?? '')) ? { f: was[k] } : was[k] ?? ''));
export const withSlip = (row, v) => row.map((x, k) => (k === SLIP ? v : x));

// ---------- รายจ่าย ----------
export function expense(S, rows, book) {
  const at = index(rows, 4), put = new Map(), want = new Map(); let end = Math.max(1, rows.length);
  for (const r of [...(book.rounds || [])].reverse()) { const c = S.roundCost(r), src = (book.sources || []).find((s) => s.id === r.source); want.set('รอบ-' + r.id, [serial(dayOf(r.at)), 'จ่ายร้านต้นทาง', [src && src.name, r.items.map((i) => `${i.name} ${i.label || ''}`.trim() + ' × ' + i.qty).join(', '), c == null ? '(ยังไม่ได้ใส่ยอด)' : ''].filter(Boolean).join(' '), c == null ? '' : c]); }
  for (const e of [...(book.ledger || [])].reverse()) if (e.dir !== 'in') want.set('บช-' + e.id, [serial(e.day), e.cat || 'รายจ่าย', e.note || '', e.amount]);
  for (const [id, v] of want) { let i = at.get(id); if (i == null) at.set(id, (i = end++)); const row = [...v, id]; if (row.some((x, k) => !same(x, (rows[i] || [])[k]))) put.set(i, row); }
  for (const [id, i] of at) if (/^(รอบ|บช)-/.test(id) && !want.has(id) && rows[i] && rows[i][3] !== 0) put.set(i, [rows[i][0] ?? '', rows[i][1] ?? '', 'ลบในหลังบ้านแล้ว ' + (rows[i][2] ?? ''), 0, id]);
  return { put, ok: headOk(TABS.exp, rows) };
}

// ---------- สรุปรายเดือน ----------
const ym = (n) => { if (typeof n !== 'number' || n < 1 || n > 4e5) return ''; const d = new Date((n - 25569) * 864e5).toISOString(), y = +d.slice(0, 4); return (y > 2400 ? y - 543 : y) + d.slice(4, 7); };
// พิมพ์วันที่เองเป็น พ.ศ. หรือ ค.ศ. ก็รวมให้ทั้งสองแบบ
function monthRow(key, name) {
  const [y, m] = key.split('-').map(Number), q = (t) => `'${t.replace(/'/g, "''")}'!`, span = (c, n) => `${c},">="&DATE(${n},${m},1),${c},"<"&DATE(${n},${m + 1},1)`, both = (f) => '=' + [y, y + 543].map(f).join('+'), I = q(name.inc), E = q(name.exp);
  return [monthName(key), { f: both((n) => `COUNTIFS(${I}$B:$B,"ORD-*",${I}$L:$L,"<>ไม่นับ",${span(I + '$A:$A', n)})`) }, { f: both((n) => `SUMIFS(${I}$H:$H,${I}$L:$L,"<>ไม่นับ",${span(I + '$A:$A', n)})`) }, { f: both((n) => `SUMIFS(${E}$D:$D,${span(E + '$A:$A', n)})`) }];
}
// name = ชื่อแผ่นจริงตอนนี้ เจ้าของเปลี่ยนชื่อแผ่นได้ vals = ค่าที่จะเขียนเพิ่มในรอบนี้
export function summary(rows, name, inc, exp, now = new Date()) {
  const put = new Map(), at = index(rows, 0), have = new Set(), last = thai(now).slice(0, 7); let end = Math.max(2, rows.length);
  for (const r of [...inc, ...exp]) { const k = ym(r[0]); if (k && k >= '2026-12' && k <= last) have.add(k); } have.add(last);
  if (!at.has('รวมทั้งหมด')) put.set(1, ['รวมทั้งหมด', ...['B', 'C', 'D', 'E'].map((c) => ({ f: `=SUM(${c}3:${c})` }))]);
  for (const k of [...have].sort()) if (!at.has(monthName(k))) { const i = end++; put.set(i, [...monthRow(k, name), { f: `=C${i + 1}-D${i + 1}` }]); }
  return { put, ok: headOk(TABS.sum, rows) };
}

// ---------- คำสั่งของ Google Sheets ----------
const cell = (v, fmt) => ({ ...(v === '' || v == null ? {} : { userEnteredValue: typeof v === 'number' ? { numberValue: v } : v.f ? { formulaValue: v.f } : { stringValue: String(v).slice(0, 5000) } }), ...(fmt ? { userEnteredFormat: { numberFormat: fmt } } : {}) });
// ข้อความเก็บเป็นข้อความเสมอ ชื่อลูกค้าที่ขึ้นต้นด้วย = จึงไม่กลายเป็นสูตร
export const writes = (tab, put) => [...put].map(([i, row]) => ({ updateCells: { start: { sheetId: tab.id, rowIndex: i, columnIndex: 0 }, rows: [{ values: row.map((v, k) => cell(v, tab.col[k][2])) }], fields: 'userEnteredValue,userEnteredFormat.numberFormat' } }));
export const grow = (tab, put, size) => { const need = Math.max(0, ...put.keys()) + 1; return need > size ? [{ appendDimension: { sheetId: tab.id, dimension: 'ROWS', length: need - size + 200 } }] : []; };
export function build(key, at) {
  const t = TABS[key], n = t.col.length, all = { sheetId: t.id, startRowIndex: 0, startColumnIndex: 0, endColumnIndex: n }, white = { red: 1, green: 1, blue: 1 };
  return [
    { addSheet: { properties: { sheetId: t.id, title: t.title, index: at, gridProperties: { rowCount: key === 'sum' ? 200 : 1000, columnCount: n + (t.tip ? 2 : 1), frozenRowCount: 1 } } } },
    { updateCells: { start: { sheetId: t.id, rowIndex: 0, columnIndex: 0 }, rows: [{ values: t.col.map((c) => ({ userEnteredValue: { stringValue: c[0] }, userEnteredFormat: { backgroundColor: { red: 0.18, green: 0.22, blue: 0.32 }, verticalAlignment: 'MIDDLE', wrapStrategy: 'WRAP', textFormat: { bold: true, foregroundColor: white } } })) }], fields: 'userEnteredValue,userEnteredFormat' } },
    ...t.col.map((c, i) => ({ updateDimensionProperties: { range: { sheetId: t.id, dimension: 'COLUMNS', startIndex: i, endIndex: i + 1 }, properties: { pixelSize: c[1] }, fields: 'pixelSize' } })),
    ...t.col.flatMap((c, i) => (c[2] ? [{ repeatCell: { range: { sheetId: t.id, startRowIndex: 1, startColumnIndex: i, endColumnIndex: i + 1 }, cell: { userEnteredFormat: { numberFormat: c[2] } }, fields: 'userEnteredFormat.numberFormat' } }] : [])),
    ...(key === 'sum' ? [{ repeatCell: { range: { sheetId: t.id, startRowIndex: 1, endRowIndex: 2, startColumnIndex: 0, endColumnIndex: n }, cell: { userEnteredFormat: { backgroundColor: { red: 1, green: 0.94, blue: 0.75 }, textFormat: { bold: true } } }, fields: 'userEnteredFormat.backgroundColor,userEnteredFormat.textFormat' } }] : []),
    ...(t.tip ? [{ updateCells: { start: { sheetId: t.id, rowIndex: 0, columnIndex: n + 1 }, rows: [{ values: [{ userEnteredValue: { stringValue: t.tip } }] }], fields: 'userEnteredValue' } }] : []),
    // ระบบเขียนแผ่นนี้เอง แก้ได้แต่ Google จะถามก่อน
    ...(t.lock ? [{ addProtectedRange: { protectedRange: { range: all, description: 'ระบบร้านลงแผ่นนี้เอง', warningOnly: true } } }] : []),
  ];
}
