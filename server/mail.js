// อีเมลของร้าน: ส่งผ่าน Gmail ด้วยรหัสผ่านสำหรับแอปที่เจ้าของใส่ในหลังบ้าน เก็บในที่เก็บข้อมูลส่วนตัว ไม่เคยส่งกลับไปที่หน้าเว็บ
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import nodemailer from 'nodemailer';
import { dropFile, read, update } from './db.js';
import { limit, Stop, text } from './web.js';

// ในเครื่องและตอนทดสอบไม่ส่งจริง เขียนลงแฟ้ม outbox แทน
const DIR = process.env.SHOP_DB;
async function post(box, m) {
  if (DIR) { if (/^x+$/.test(box.pass)) throw Object.assign(new Error('bad'), { code: 'EAUTH' }); return appendFileSync(join(DIR, 'outbox'), JSON.stringify(m) + '\n'); }
  const t = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: box.user, pass: box.pass }, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 12000 });
  try { await t.sendMail(m); } finally { t.close(); }
}
const safe = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function letter(box, shop, to, subject, lines, link, button) {
  const html = `<div style="font:16px/1.7 sans-serif;color:#2f3851;max-width:520px"><h2 style="margin:0 0 12px">${safe(subject)}</h2>${lines.map((l) => `<p style="margin:0 0 12px">${safe(l)}</p>`).join('')}${link ? `<p style="margin:20px 0"><a href="${safe(link)}" style="display:inline-block;padding:12px 24px;background:#2f3851;color:#fff;text-decoration:none;border-radius:8px">${safe(button)}</a></p><p style="font-size:14px;color:#666">ถ้ากดปุ่มไม่ได้ ให้คัดลอกลิงก์นี้ไปเปิด<br>${safe(link)}</p>` : ''}</div>`;
  return { from: { name: shop, address: box.user }, to, subject, text: [...lines, link].filter(Boolean).join('\n\n'), html };
}
export async function send(shop, to, subject, lines, link, button) {
  const box = await read('mail'); if (!box) throw new Stop(409, 'mail-off');
  limit('mail', 200, 1440); // Gmail ส่งได้จำกัดต่อวัน
  try { await post(box, letter(box, shop, to, subject, lines, link, button)); } catch (e) { console.error('mail', e.code || e.name, e.responseCode || ''); throw new Stop(502, 'mail-fail'); }
}
export const state = async () => { const b = await read('mail'); return { user: b ? b.user : '' }; };
// ส่งทดสอบหาตัวเองก่อน ผ่านแล้วจึงบันทึก
export async function saveBox(shop, b) {
  const box = { user: text(b.user, 120).toLowerCase(), pass: text(b.password, 60).replace(/\s/g, ''), at: new Date().toISOString() };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(box.user)) throw new Stop(400, 'email'); if (!/^[a-z]{16}$/i.test(box.pass)) throw new Stop(400, 'mail-pass');
  try { await post(box, letter(box, shop, box.user, 'เว็บส่งอีเมลได้แล้ว', [`${shop} ใช้อีเมลนี้ส่งลิงก์ตั้งรหัสผ่านใหม่ให้ลูกค้าได้แล้ว`])); }
  catch (e) { console.error('mail', e.code || e.name, e.responseCode || ''); throw new Stop(502, e.code === 'EAUTH' ? 'mail-auth' : 'mail-fail'); }
  await update('mail', () => box); return { user: box.user };
}
export const dropBox = async () => { await dropFile('mail.json'); return { user: '' }; };
