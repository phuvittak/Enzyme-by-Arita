// เก็บรูปสลิปและลงบัญชีใน Google Drive ของเจ้าของร้าน ทำหลังตอบหลังบ้านไปแล้ว Google ล่มจึงไม่ทำให้คำสั่งซื้อค้าง
// สิทธิ์ที่ขอคือ drive.file เห็นและแก้ได้เฉพาะไฟล์ที่ระบบนี้สร้าง กุญแจเก็บในเอกสารส่วนตัว gdrive ไม่เคยส่งไปหน้าเว็บหรือจดลงประวัติ
// แต่ละรอบเทียบคำสั่งซื้อทั้งเดือนกับแผ่นบัญชีแล้วเขียนเฉพาะที่ต่าง รอบที่พลาดจึงถูกเก็บตกในรอบถัดไปเอง และทำซ้ำได้ไม่เกิดแถวซ้อน
import { getCache, waitUntil } from '@vercel/functions';
import { tiers } from './costs.js';
import { dropFile, read, readFile, update } from './db.js';
import * as L from './ledger.js';
import { months, open } from './logic.js';
import { purge, Stop, text } from './web.js';

const DOC = 'gdrive', SCOPE = 'https://www.googleapis.com/auth/drive.file', FLAG = 'eba-gdrive-1', DAY = 86400;
const FILES = 'https://www.googleapis.com/drive/v3/files', UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files', SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets/', OAUTH = 'https://oauth2.googleapis.com/';
const FOLDER = 'application/vnd.google-apps.folder', SHEET = 'application/vnd.google-apps.spreadsheet', ID = /^[\w-]{10,200}$/;
// why: grant ต้องอนุญาตใหม่, secret รหัสลับผิด, api ยังไม่เปิดใช้ API, scope ไม่ได้ให้สิทธิ์, full พื้นที่เต็ม, head หัวตารางถูกแก้, more ยังมีสลิปค้าง, stuck ทำไม่จบ, down ติดต่อไม่ได้
export class Fail extends Error { constructor(why, api) { super(why); this.why = why; if (api) this.api = api; } }

// ---------- คุยกับ Google ----------
const keys = new Map();
async function oauth(body) {
  let r, j; try { r = await fetch(OAUTH + 'token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body).toString(), signal: AbortSignal.timeout(10000) }); j = await r.json(); } catch { throw new Fail('down'); }
  if (r.ok && j.access_token) return j; console.error('drive token', r.status, j.error);
  throw new Fail({ invalid_grant: 'grant', invalid_client: 'secret', unauthorized_client: 'secret', redirect_uri_mismatch: 'origin' }[j.error] || 'down');
}
async function token(c, fresh) {
  const k = keys.get(c.refresh); if (k && !fresh && k.until > Date.now()) return k.t;
  const j = await oauth({ client_id: c.client, client_secret: c.secret, refresh_token: c.refresh, grant_type: 'refresh_token' }); keys.clear(); keys.set(c.refresh, { t: j.access_token, until: Date.now() + ((j.expires_in || 3600) - 120) * 1000 }); return j.access_token;
}
function reason(status, e) {
  const d = (e && e.details) || [], info = d.find((x) => x.reason) || {}, r = info.reason || ((e && e.errors && e.errors[0]) || {}).reason || '';
  if (/SERVICE_DISABLED|accessNotConfigured/.test(r)) return new Fail('api', /sheets/.test(JSON.stringify([info.metadata, e.message])) ? 'sheets' : 'drive');
  if (/storageQuota/i.test(r)) return new Fail('full'); if (/SCOPE_INSUFFICIENT|insufficientPermissions/.test(r)) return new Fail('scope'); return new Fail(status === 401 ? 'grant' : 'down');
}
// คืน null เมื่อไม่พบไฟล์ ลองซ้ำครั้งเดียวเมื่อกุญแจหมดอายุหรือ Google ให้รอ
async function ask(c, url, o = {}) {
  for (let i = 0; ; i++) {
    let r; try { r = await fetch(url, { method: o.method || (o.body ? 'POST' : 'GET'), headers: { Authorization: 'Bearer ' + (await token(c, o.fresh)), ...(o.body ? { 'Content-Type': o.type || 'application/json' } : {}) }, ...(o.body ? { body: o.type ? o.body : JSON.stringify(o.body) } : {}), signal: AbortSignal.timeout(12000) }); } catch (e) { throw e instanceof Fail ? e : new Fail('down'); }
    const j = await r.json().catch(() => ({})); if (r.ok) return j; if (r.status === 404) return null;
    const f = reason(r.status, j.error), slow = r.status === 429 || r.status >= 500 || /rateLimit/i.test(JSON.stringify(j.error || '')); console.error('drive', r.status, f.why, f.api || '', String((j.error && j.error.message) || '').slice(0, 160));
    if (i || !(r.status === 401 || slow)) throw f; if (r.status === 401) o = { ...o, fresh: true }; else await new Promise((ok) => setTimeout(ok, process.env.SHOP_DB ? 1 : 1200));
  }
}
const good = (x) => { if (!x || !ID.test(x.id)) throw new Fail('down'); return x.id; };
const alive = async (c, id) => { if (!id) return false; const f = await ask(c, `${FILES}/${id}?fields=id,trashed`); return !!f && !f.trashed; };
const mark = (o) => Object.entries(o).map(([k, v]) => `appProperties has { key='${k}' and value='${v}' }`).join(' and ');
const find = async (c, props) => { const r = await ask(c, `${FILES}?${new URLSearchParams({ q: `${mark(props)} and trashed = false`, fields: 'files(id)', pageSize: '1' })}`); return (r && r.files && r.files[0] && r.files[0].id) || ''; };
const make = async (c, name, mimeType, parent, props) => good(await ask(c, `${FILES}?fields=id`, { body: { name, mimeType, appProperties: props, ...(parent ? { parents: [parent] } : {}) } }));
async function putImage(c, o, parent) {
  const old = await find(c, { order: o.id }); if (old) return good({ id: old }); // รอบก่อนอัปโหลดแล้วแต่ลงบัญชีไม่ทัน
  const f = /^i\/[0-9a-f]{32}\.(webp|png|jpg)$/.test(o.slip) ? await readFile('img/' + o.slip.slice(2)) : null; if (!f) return '';
  const type = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg' }[o.slip.split('.').pop()], cut = 'eba' + crypto.randomUUID().replace(/-/g, '');
  const meta = JSON.stringify({ name: L.fileName(o, type), parents: [parent], appProperties: { order: o.id } });
  return good(await ask(c, `${UPLOAD}?uploadType=multipart&fields=id`, { type: `multipart/related; boundary=${cut}`, body: Buffer.concat([Buffer.from(`--${cut}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${cut}\r\nContent-Type: ${type}\r\n\r\n`), f.body, Buffer.from(`\r\n--${cut}--`)]) }));
}

// ---------- โฟลเดอร์และไฟล์บัญชี ----------
// เจ้าของย้ายหรือเปลี่ยนชื่อได้ ระบบจำด้วยรหัสไฟล์ ถ้าถูกลบจึงสร้างใหม่และลงให้ครบอีกครั้ง
async function homes(c, shop, wantSlips) {
  const look = () => JSON.stringify([c.root, c.slips, c.sheet, c.dirs, c.email]), was = look(), [root, slips, sheet] = await Promise.all([alive(c, c.root), wantSlips ? alive(c, c.slips) : true, alive(c, c.sheet)]);
  if (!root) { c.root = await make(c, shop, FOLDER, '', { eba: 'root' }); } if (!slips || !c.slips) { c.slips = await make(c, 'สลิปโอนเงิน', FOLDER, c.root, { eba: 'slips' }); c.dirs = {}; } if (!sheet) { c.sheet = await make(c, 'บัญชี ' + shop, SHEET, c.root, { eba: 'sheet' }); c.raw = true; }
  if (!c.email) c.email = await mail(c); if (look() !== was) await keep(c);
}
const keep = (c) => update(DOC, (d) => (d && d.refresh === c.refresh ? { ...d, root: c.root, slips: c.slips, sheet: c.sheet, dirs: c.dirs, email: c.email, raw: !!c.raw } : undefined)); // raw = ไฟล์เปล่า ยังไม่ได้สร้างแผ่น
const mail = async (c) => { const r = await ask(c, 'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)'); return text(r && r.user && r.user.emailAddress, 120); };
async function monthDir(c, m) {
  const k = m.replace('-', ''), id = (c.dirs || {})[k]; if (await alive(c, id)) return id;
  c.dirs = { ...c.dirs, [k]: (await find(c, { slips: m })) || (await make(c, `${+m.slice(0, 4) + 543}-${m.slice(5)} ${L.monthName(m).split(' ')[0]}`, FOLDER, c.slips, { slips: m })) }; await keep(c); return good({ id: c.dirs[k] });
}
async function tabs(c) {
  const url = SHEETS + c.sheet, look = async () => { const r = await ask(c, url + '?fields=sheets.properties(sheetId,title,gridProperties.rowCount)'); if (!r) throw new Fail('down'); return (r.sheets || []).map((s) => ({ id: s.properties.sheetId || 0, title: s.properties.title, rows: (s.properties.gridProperties || {}).rowCount || 0 })); };
  let l = await look(); const miss = Object.keys(L.TABS).filter((k) => !l.some((s) => s.id === L.TABS[k].id));
  if (miss.length) {
    const name = new Set(l.map((s) => s.title)); await ask(c, url + ':batchUpdate', { body: { requests: [...miss.flatMap((k) => { const r = L.build(k, Object.keys(L.TABS).indexOf(k)); if (name.has(L.TABS[k].title)) r[0].addSheet.properties.title += ' (ระบบ)'; return r; }), ...(c.raw ? l.map((s) => ({ deleteSheet: { sheetId: s.id } })) : [])] } });
    if (c.raw) { await ask(c, url + ':batchUpdate', { body: { requests: [{ updateSpreadsheetProperties: { properties: { locale: 'th_TH', timeZone: 'Asia/Bangkok' }, fields: 'locale,timeZone' } }] } }).catch((e) => console.error('drive locale', e.why)); c.raw = false; await keep(c); } l = await look();
  }
  return Object.fromEntries(Object.entries(L.TABS).map(([k, t]) => [k, l.find((s) => s.id === t.id) || { title: t.title, rows: 0 }]));
}
async function rows(c) {
  const list = Object.values(L.TABS), r = await ask(c, `${SHEETS}${c.sheet}/values:batchGetByDataFilter`, { body: { majorDimension: 'ROWS', valueRenderOption: 'FORMULA', dateTimeRenderOption: 'SERIAL_NUMBER', dataFilters: list.map((t) => ({ gridRange: { sheetId: t.id, startRowIndex: 0, startColumnIndex: 0, endColumnIndex: t.col.length } })) } });
  const all = ((r && r.valueRanges) || []).map((v) => [((((v.dataFilters || [])[0] || {}).gridRange) || {}).sheetId, (v.valueRange && v.valueRange.values) || []]); if (all.length !== list.length) throw new Fail('down');
  return Object.fromEntries(Object.entries(L.TABS).map(([k, t]) => { const hit = all.find(([id]) => id === t.id); if (!hit) throw new Fail('down'); return [k, hit[1]]; }));
}

// ---------- ลงบัญชีหนึ่งรอบ ----------
// files = แฟ้มคำสั่งซื้อรายเดือน คืนจำนวนสลิปที่ยังไม่ได้เก็บเพราะเกิน max
async function sync(c, files, max) {
  const [shop, book, ...docs] = await Promise.all([read('shop'), read('book'), ...files.map((f) => read(f))]), { S } = open({ ...shop, tiers: tiers(), book: book || {} }), b = S.book();
  await homes(c, S.brand().name || 'ร้าน', docs.some((d) => d && d.list.some((o) => o.slip && L.ever(o))));
  const [size, now] = await (async () => { const t = await tabs(c); return [t, await rows(c)]; })(), inc = L.income(S, now.inc, files.map((f, i) => [f, docs[i]]), b), exp = L.expense(S, now.exp, b), names = Object.fromEntries(Object.entries(size).map(([k, t]) => [k, t.title]));
  const sum = L.summary(now.sum, names, [...now.inc.slice(1), ...inc.put.values()], [...now.exp.slice(1), ...exp.put.values()]); if (!inc.ok || !exp.ok || !sum.ok) throw new Fail('head');
  let bad = null; const todo = inc.need.slice(0, max), got = [];
  // รูปพลาดไม่ทำให้ตัวเลขหาย: ลงแถวที่เหลือให้เสร็จก่อนแล้วค่อยแจ้ง
  try { const dirs = {}; for (const m of new Set(todo.map(([, o]) => L.monthOf(o)))) dirs[m] = await monthDir(c, m); for (let i = 0; i < todo.length; i += 3) await Promise.all(todo.slice(i, i + 3).map(async ([at, o]) => got.push([at, await putImage(c, o, dirs[L.monthOf(o)])]))); } catch (e) { bad = e; }
  for (const [at, id] of got) { const row = inc.put.get(at) || L.TABS.inc.col.map((_, k) => (now.inc[at] || [])[k] ?? ''); inc.put.set(at, L.withSlip(row, id ? L.slipLink(id) : 'ไม่พบรูปสลิป')); }
  const requests = [['inc', inc], ['exp', exp], ['sum', sum]].flatMap(([k, x]) => [...L.grow(L.TABS[k], x.put, size[k].rows), ...L.writes(L.TABS[k], x.put)]);
  if (requests.length && !(await ask(c, `${SHEETS}${c.sheet}:batchUpdate`, { body: { requests } }))) throw new Fail('down'); if (bad) throw bad;
  return inc.need.length - todo.length;
}

// ---------- สถานะที่หลังบ้านเห็น ----------
// จำไว้ใน Runtime Cache หลังบ้านโหลดกี่ครั้งก็ไม่อ่านที่เก็บข้อมูลเพิ่ม run = เริ่มทำแล้วยังไม่จบ
const face = (d) => (d ? { on: true, err: d.err || null } : { on: false });
const setFlag = (f) => getCache().set(FLAG, f, { ttl: DAY }).catch((e) => console.error('drive flag', e.message));
export async function flag() {
  let f = await getCache().get(FLAG).catch(() => null); if (!f) { f = face(await read(DOC)); await setFlag(f); }
  const { run, files, ...rest } = f; return !rest.err && run && Date.now() - run > 90e3 ? { ...rest, err: { why: 'stuck', at: new Date(run).toISOString() } } : rest;
}
async function job(files, max = 6) {
  const was = await getCache().get(FLAG).catch(() => null); if (was && !was.on) return { on: false }; const c = await read(DOC); if (!c) { await setFlag({ on: false }); return { on: false }; }
  const old = [...((c.err && c.err.files) || []), ...((was && was.run && was.files) || [])], all = [...new Set([...files, ...old])]; await setFlag({ on: true, err: c.err || null, run: Date.now(), files: all }); let err = null, left = 0;
  try { left = await sync(c, all, max); if (left) err = { why: 'more', n: left }; } catch (e) { if (!(e instanceof Fail)) console.error('drive', e.name, e.message); err = { why: e.why || 'down', ...(e.api ? { api: e.api } : {}) }; }
  if (err) err = { ...err, at: new Date().toISOString(), files: all }; const look = (e) => (e ? [e.why, e.api, e.n, e.files.join()].join() : '');
  if (look(err) !== look(c.err)) { await update(DOC, (d) => { if (!d || d.refresh !== c.refresh) return; const { err: _, ...rest } = d; return err ? { ...rest, err } : rest; }); await setFlag({ on: true, err }); await purge('tick'); } else await setFlag({ on: true, err: c.err || null, ok: err ? undefined : Date.now() });
  return { on: true, err, left };
}
// ต่อคิวทีละรอบ กดหลายปุ่มติดกันจึงไม่เขียนชนกัน
let line = Promise.resolve();
const queue = (files, max) => { const p = line.then(() => job(files, max)); line = p.catch((e) => console.error('drive', e.name, e.message)); return p; };
// เรียกหลังคำสั่งซื้อหรือรอบสั่งซื้อเปลี่ยน ไม่ทำให้คนกดต้องรอ ในเครื่องทดลองรอให้เสร็จก่อน
export function later(files) { const p = queue(files).catch(() => {}); waitUntil(p); return process.env.SHOP_DB ? p : undefined; }

// ---------- หน้าตั้งค่า ----------
const view = (d, google) => ({ on: !!d, client: !!google, secret: !!(d && d.client === google), ...(d ? { email: d.email, at: d.at, until: d.until || '', err: d.err ? { why: d.err.why, api: d.err.api, n: d.err.n, at: d.err.at } : null, folder: d.root ? 'https://drive.google.com/drive/folders/' + d.root : '', slips: d.slips ? 'https://drive.google.com/drive/folders/' + d.slips : '', sheet: d.sheet ? `https://docs.google.com/spreadsheets/d/${d.sheet}/edit` : '', excel: d.sheet ? `https://docs.google.com/spreadsheets/d/${d.sheet}/export?format=xlsx` : '' } : {}) });
const client = async () => open(await read('shop')).S.brand().google || '';
export async function state() { const [d, g, f] = await Promise.all([read(DOC), client(), flag()]), v = view(d, g); if (v.on && !v.err && f.err) v.err = f.err; return v; }
// code มาจากหน้าต่างอนุญาตของ Google แลกเป็นกุญแจถาวรที่นี่ origin = ที่อยู่เว็บที่เปิดหน้าต่างนั้น
export async function connect(code, secret, origin) {
  const [d, id] = await Promise.all([read(DOC), client()]), key = text(secret, 100) || (d && d.client === id ? d.secret : ''); if (!id) throw new Stop(400, 'gd-client'); if (!/^[\w-]{16,100}$/.test(key)) throw new Stop(400, 'gd-secret'); if (!/^[\w./-]{10,500}$/.test(text(code, 500))) throw new Stop(400, 'gd-code');
  const swap = (redirect_uri) => oauth({ client_id: id, client_secret: key, code: text(code, 500), grant_type: 'authorization_code', redirect_uri }); let j;
  try { j = await swap(origin).catch((e) => { if (e.why !== 'origin') throw e; return swap('postmessage'); }); } catch (e) { throw new Stop(e.why === 'down' ? 502 : 400, 'gd-' + (e.why === 'grant' ? 'code' : e.why || 'down')); }
  if (!String(j.scope || '').split(' ').includes(SCOPE)) throw new Stop(400, 'gd-scope'); if (!j.refresh_token) throw new Stop(400, 'gd-again');
  const c = { client: id, secret: key, refresh: j.refresh_token }, email = await mail(c).catch((e) => (e.why === 'api' ? '' : Promise.reject(new Stop(502, 'gd-down'))));
  // บัญชีเดิมใช้โฟลเดอร์และไฟล์เดิมต่อ บัญชีใหม่เริ่มสร้างใหม่ทั้งชุด
  await update(DOC, (x) => { const same = x && (!email || x.email === email); return { ...(same ? { root: x.root, slips: x.slips, sheet: x.sheet, dirs: x.dirs, raw: x.raw } : {}), ...c, email: email || (same ? x.email : ''), at: new Date().toISOString(), ...(j.refresh_token_expires_in ? { until: new Date(Date.now() + j.refresh_token_expires_in * 1000).toISOString() } : {}) }; });
  await setFlag({ on: true, err: null }); return state();
}
// ไล่ตรวจทุกเดือนและส่งที่ค้าง หน้าเว็บเรียกซ้ำจนไม่เหลือ
export async function fill() { const r = await queue(months(24), 9); if (!r.on) throw new Stop(409, 'gd-off'); return { ...(await state()), left: r.left || 0 }; }
// ไฟล์ใน Google Drive ยังอยู่ ลบแค่กุญแจของเรา
export async function drop() { const d = await read(DOC); if (d) { await fetch(OAUTH + 'revoke', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: d.refresh }).toString(), signal: AbortSignal.timeout(8000) }).catch(() => {}); await dropFile(DOC + '.json'); } keys.clear(); await setFlag({ on: false }); return view(null, await client()); }
