// สลิปจำลองสำหรับทดสอบ: QR แบบเดียวกับสลิปธนาคาร และวันเวลาโอนเป็นตัวหนังสือ ไม่มีข้อมูลคนจริง
import sharp from 'sharp';
import { open, thai } from '../server/logic.js';

const { QR } = open(null), tl = (t, v) => t + String(v.length).padStart(2, '0') + v; let n = 0;
const crc = (s) => { let c = 0xffff; for (const b of Buffer.from(s)) { c ^= b << 8; for (let i = 0; i < 8; i++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff; } return c.toString(16).toUpperCase().padStart(4, '0'); };
export const mini = (bank, ref) => { const b = tl('00', tl('00', '000001') + tl('01', bank) + tl('02', ref)) + tl('51', 'TH') + '9104'; return b + crc(b); };
export const newRef = () => 'T' + Date.now() + ++n;
// at = เวลาโอน (Date) หรือ null ถ้าไม่มีเวลาในรูป qr = ข้อความใน QR หรือ null ถ้าไม่มี QR
export async function slipPic({ at = new Date(), qr = mini('004', newRef()), text } = {}) {
  const t = thai(at || new Date()), day = text ?? (at ? `${t.slice(8, 10)}/${t.slice(5, 7)}/${+t.slice(0, 4) + 543}  ${t.slice(11, 16)}` : 'Transfer');
  const line = (y, x, s = 34) => `<text x="60" y="${y}" font-family="Loma, sans-serif" font-size="${s}" fill="#223">${x}</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1300"><rect width="900" height="1300" fill="#f4faf6"/>${line(110, 'Transfer completed', 48)}${line(190, day)}${line(420, 'xxx-x-x1234-x')}${line(620, '1,550.00')}</svg>`, parts = [];
  if (qr) parts.push({ input: await sharp(Buffer.from(QR.svg(qr, { fit: 260, border: 4 })), { density: 144 }).resize(300, 300).flatten({ background: '#fff' }).png().toBuffer(), left: 540, top: 940 });
  return 'data:image/jpeg;base64,' + (await sharp(Buffer.from(svg)).composite(parts).jpeg({ quality: 85 }).toBuffer()).toString('base64');
}
