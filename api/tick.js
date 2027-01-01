// เลขที่เปลี่ยนทุกครั้งที่ข้อมูลร้านเปลี่ยน หลังบ้านถามทุก 20 วินาทีโดยไม่ต้องอ่านที่เก็บข้อมูล (CDN ตอบแทนจนกว่าจะถูกล้าง)
import { cached, json } from '../server/web.js';
export default { async fetch() { return json({ v: Date.now() }, 200, cached('tick', 86400)); } };
