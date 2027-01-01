// ตรวจใบยืนยันตัวจาก Google ตาม https://developers.google.com/identity/gsi/web/guides/verify-google-id-token
import { createPublicKey, verify } from 'node:crypto';
import { Stop } from './web.js';

let keys = null;
async function key(kid) {
  if (!keys || keys.until < Date.now() || !keys.map[kid]) {
    if (keys && keys.at > Date.now() - 60e3) return keys.map[kid]; // kid แปลกไม่ทำให้โหลดซ้ำรัว ๆ
    const r = await fetch('https://www.googleapis.com/oauth2/v3/certs'); if (!r.ok) throw new Stop(503, 'google');
    const age = +(/max-age=(\d+)/.exec(r.headers.get('cache-control') || '') || [0, 600])[1];
    keys = { at: Date.now(), until: Date.now() + age * 1000, map: Object.fromEntries((await r.json()).keys.map((k) => [k.kid, createPublicKey({ key: k, format: 'jwk' })])) };
  }
  return keys.map[kid];
}
export async function person(token, client) {
  const bad = () => new Stop(403, 'google'), p = typeof token === 'string' && token.length < 4000 ? token.split('.') : []; if (!client) throw new Stop(503, 'google-off'); if (p.length !== 3) throw bad();
  let h, c; try { [h, c] = p.slice(0, 2).map((x) => JSON.parse(Buffer.from(x, 'base64url').toString('utf8'))); } catch { throw bad(); }
  const k = h && h.alg === 'RS256' && (await key(h.kid)); if (!k || !verify('RSA-SHA256', Buffer.from(p[0] + '.' + p[1]), k, Buffer.from(p[2], 'base64url'))) throw bad();
  const now = Date.now() / 1000; if (c.aud !== client || !['accounts.google.com', 'https://accounts.google.com'].includes(c.iss) || !(c.exp > now) || !c.sub) throw bad();
  return { sub: String(c.sub), email: c.email_verified ? String(c.email || '').toLowerCase() : '', first: String(c.given_name || c.name || '').slice(0, 60), last: String(c.family_name || '').slice(0, 60) };
}
