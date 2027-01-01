// เลขที่เปลี่ยนทุกครั้งที่ข้อมูลร้านเปลี่ยน หลังบ้านถามทุก 20 วินาทีโดยไม่ต้องอ่านที่เก็บข้อมูล (CDN ตอบแทนจนกว่าจะถูกล้าง)
// ?line=1 เป็นเลขของแชท LINE แยกไว้ ลูกค้าทัก LINE แล้วหน้าอื่นไม่ต้องอ่านข้อมูลร้านใหม่
import { cached, json } from '../server/web.js';
export default { async fetch(req) { return json({ v: Date.now() }, 200, cached(new URL(req.url, 'http://x').searchParams.has('line') ? 'line' : 'tick', 86400)); } };
