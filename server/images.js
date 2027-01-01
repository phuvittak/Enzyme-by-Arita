// ภาพที่ส่งมาเป็นข้อความ เก็บเป็นไฟล์แยก ชื่อไฟล์มาจากเนื้อภาพ
import { createHash, randomBytes } from 'node:crypto';
import { saveFile } from './db.js';
import { Stop } from './web.js';

// own = ภาพของคนเดียว ใช้ชื่อสุ่ม จึงลบได้โดยไม่กระทบภาพของคนอื่นที่เนื้อภาพเหมือนกัน
export async function keepImage(x, max = 2e6, own) {
  const m = /^data:image\/(webp|png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(x); if (!m) throw new Stop(400, 'image');
  const body = Buffer.from(m[2], 'base64'); if (body.length > max) throw new Stop(413, 'big');
  const name = (own ? randomBytes(16) : createHash('sha256').update(body).digest()).toString('hex').slice(0, 32) + '.' + (m[1] === 'jpeg' ? 'jpg' : m[1]);
  await saveFile('img/' + name, body, 'image/' + m[1]); return 'i/' + name;
}
