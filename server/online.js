// สถานะออนไลน์ของสมาชิก เก็บใน Runtime Cache ของ Vercel ไม่แตะที่เก็บข้อมูลหลัก จึงไม่กินโควตา
// หายได้ทุกเมื่อ (แคชเต็มหรือโควตาฟรีหมด) ร้านยังขายได้ตามปกติ แค่จุดสถานะเป็นออฟไลน์
import { getCache } from '@vercel/functions';

const KEY = 'eba-online-1', KEEP = 60 * 60e3, MAX = 500, GAP = 45e3;
const fresh = (d, now) => Object.entries(d && typeof d === 'object' ? d : {}).filter(([, t]) => t > now - KEEP).sort((a, b) => b[1] - a[1]).slice(0, MAX);

// คืนค่าว่าก่อนหน้านี้เห็นคนนี้อยู่แล้วหรือไม่ สองคนเขียนพร้อมกันอาจหายไปหนึ่ง รอบถัดไปภายในหนึ่งนาทีกลับมาเอง
export async function beat(id) {
  const now = Date.now(), c = getCache(), d = Object.fromEntries(fresh(await c.get(KEY), now)), was = d[id] || 0;
  if (was < now - GAP) { d[id] = now; await c.set(KEY, d, { ttl: 2 * 3600 }); }
  return was > 0;
}
export async function seen() { const now = Date.now(); return { now, on: Object.fromEntries(fresh(await getCache().get(KEY), now)) }; }
// เวลาที่ข้อมูลสมาชิกเปลี่ยนล่าสุด หลังบ้านเทียบกับเวลาที่โหลด ถ้าเก่ากว่าจึงค่อยอ่านข้อมูลใหม่
const CHANGED = 'eba-members-1';
export async function touch() { try { await getCache().set(CHANGED, Date.now(), { ttl: 7 * 86400 }); } catch (e) { console.error('touch', e.message); } }
// เวลาที่บัญชีหลังบ้านเปลี่ยนล่าสุด เซิร์ฟเวอร์ทุกตัวเทียบกับชุดที่จำไว้ ลบคนหรือเปลี่ยนสิทธิ์จึงมีผลทันที
const AUTH = 'eba-auth-1';
export async function markAuth() { const t = Date.now() + Math.random(); try { await getCache().set(AUTH, t, { ttl: 86400 }); return t; } catch (e) { console.error('auth', e.message); return 0; } }
export async function authAt() { try { return +(await getCache().get(AUTH)) || 0; } catch { return 0; } }
export async function changedAt() { return +(await getCache().get(CHANGED)) || 0; }
