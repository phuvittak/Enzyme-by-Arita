// Google จำลองสำหรับทดสอบ: แลกกุญแจ Drive และ Sheets เก็บไฟล์และช่องไว้ในหน่วยความจำ ไม่ต่อเน็ต
export function fakeGoogle() {
  const g = { files: new Map(), books: new Map(), log: [], off: '', token: 'refresh-' + Math.random().toString(36).slice(2).padEnd(12, 'x'), secret: 'GOCSPX-test-secret-0000', code: '4/0test-code-abc', email: 'owner@example.com', n: 0, origin: '', more: {} }, web = globalThis.fetch;
  const ok = (x) => new Response(JSON.stringify(x), { status: 200 }), no = (status, error) => new Response(JSON.stringify({ error }), { status });
  const add = (meta, body) => { const id = 'file' + String(++g.n).padStart(12, '0'); g.files.set(id, { id, trashed: false, ...meta, body }); if (/spreadsheet/.test(meta.mimeType)) g.books.set(id, [{ id: 0, title: 'ชีต1', rows: 1000, cells: [] }]); return { id }; };
  const gone = (f) => f.trashed || (f.parents || []).some((p) => !g.files.has(p) || gone(g.files.get(p)));
  const val = (v) => (!v ? undefined : v.formulaValue ?? v.numberValue ?? v.stringValue);
  function edit(book, r) {
    const [k, x] = Object.entries(r)[0], sheet = (id) => { const s = book.find((y) => y.id === id); if (!s) throw new Error('no sheet ' + id); return s; };
    if (k === 'addSheet') { if (book.some((s) => s.title === x.properties.title)) throw new Error('title'); book.push({ id: x.properties.sheetId, title: x.properties.title, rows: x.properties.gridProperties.rowCount, cells: [] }); }
    else if (k === 'deleteSheet') book.splice(book.indexOf(sheet(x.sheetId)), 1); else if (k === 'appendDimension') sheet(x.sheetId).rows += x.length;
    else if (k === 'updateCells') { const s = sheet(x.start.sheetId); x.rows.forEach((row, i) => { const at = x.start.rowIndex + i; if (at >= s.rows) throw new Error('beyond grid'); s.cells[at] = s.cells[at] || []; row.values.forEach((v, c) => { s.cells[at][x.start.columnIndex + c] = val(v.userEnteredValue); }); }); }
  }
  globalThis.fetch = async (u, o = {}) => {
    const url = new URL(u), at = url.pathname; if (!/googleapis\.com$/.test(url.host)) return web(u, o); g.log.push([o.method || 'GET', url.host + at, o.body]); if (g.off === 'net') throw new Error('net');
    if (at === '/token') { const b = new URLSearchParams(o.body); if (b.get('client_secret') !== g.secret) return new Response('{"error":"invalid_client"}', { status: 401 }); if (b.get('grant_type') === 'refresh_token') return b.get('refresh_token') === g.token && g.off !== 'grant' ? ok({ access_token: 'access', expires_in: 1 }) : new Response('{"error":"invalid_grant"}', { status: 400 }); if (b.get('code') !== g.code) return new Response('{"error":"invalid_grant"}', { status: 400 }); if (g.origin && b.get('redirect_uri') !== g.origin) return new Response('{"error":"redirect_uri_mismatch"}', { status: 400 }); return ok({ access_token: 'access', expires_in: 1, refresh_token: g.token, scope: 'https://www.googleapis.com/auth/drive.file', ...g.more }); }
    if (at === '/revoke') return ok({}); if (o.headers.Authorization !== 'Bearer access') return no(401, { message: 'auth' });
    if (url.host === 'sheets.googleapis.com') {
      if (g.off === 'sheets') return no(403, { message: 'Google Sheets API has not been used', details: [{ reason: 'SERVICE_DISABLED', metadata: { service: 'sheets.googleapis.com' } }] }); const id = at.split('/')[3].split(':')[0], f = g.files.get(id), book = g.books.get(id); if (!f) return no(404, {});
      if (at.endsWith(':batchUpdate')) { const copy = structuredClone(book); try { JSON.parse(o.body).requests.forEach((r) => edit(copy, r)); } catch (e) { return no(400, { message: e.message }); } g.books.set(id, copy); return ok({}); }
      if (at.endsWith('values:batchGetByDataFilter')) return ok({ valueRanges: JSON.parse(o.body).dataFilters.map((d) => { const s = book.find((x) => x.id === d.gridRange.sheetId), l = (s ? s.cells : []).map((r) => { const c = Array.from({ length: d.gridRange.endColumnIndex }, (_, i) => (r && r[i]) ?? ''); while (c.length && c.at(-1) === '') c.pop(); return c; }); for (let i = 0; i < l.length; i++) l[i] = l[i] || []; while (l.length && !l.at(-1).length) l.pop(); return { valueRange: { values: l }, dataFilters: [d] }; }) });
      return ok({ sheets: book.map((s) => ({ properties: { sheetId: s.id, title: s.title, gridProperties: { rowCount: s.rows } } })) });
    }
    if (g.off === 'drive') return no(403, { message: 'Google Drive API has not been used', errors: [{ reason: 'accessNotConfigured' }] });
    if (at === '/drive/v3/about') return ok({ user: { emailAddress: g.email } });
    if (at.startsWith('/upload/')) { if (g.off === 'full') return no(403, { errors: [{ reason: 'storageQuotaExceeded' }] }); const b = Buffer.from(o.body), t = b.toString('latin1'), cut = '\r\n--' + /boundary=(\w+)/.exec(o.headers['Content-Type'])[1], p = t.split('\r\n\r\n'), head = p[0].length + 4, meta = JSON.parse(b.subarray(head, t.indexOf(cut, head)).toString('utf8')), img = head + p[1].length + 4; return ok(add({ ...meta, mimeType: 'image' }, b.subarray(img, t.lastIndexOf(cut)))); }
    if (at === '/drive/v3/files' && o.method === 'POST') return ok(add(JSON.parse(o.body))); if (at === '/drive/v3/files') { const want = [...url.searchParams.get('q').matchAll(/key='([^']+)' and value='([^']+)'/g)]; return ok({ files: [...g.files.values()].filter((f) => !gone(f) && want.every(([, k, v]) => f.appProperties && f.appProperties[k] === v)).map((f) => ({ id: f.id })) }); }
    const f = g.files.get(at.split('/').pop()); return f ? ok({ id: f.id, trashed: gone(f) }) : no(404, {});
  };
  g.back = () => { globalThis.fetch = web; }; g.sheet = (title) => { const f = [...g.files.values()].filter((x) => g.books.has(x.id) && !gone(x)).at(-1), s = f && g.books.get(f.id).find((x) => x.title === title); return s ? s.cells : []; }; g.named = (re) => [...g.files.values()].filter((f) => re.test(f.name)); return g;
}
