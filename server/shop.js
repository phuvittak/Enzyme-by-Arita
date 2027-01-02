// ข้อมูลร้านสำหรับตอบลูกค้าในแชท LINE และแชทในเว็บ
// ใช้สำเนาที่จำไว้ ไม่ต้องอ่านที่เก็บข้อมูลทุกข้อความ ร้านแก้ราคาแล้วสำเนาถูกล้างทันที (purge ใน server/web.js)
import { getCache } from '@vercel/functions';
import { read } from './db.js';
import { open } from './logic.js';
import { SHOP_COPY } from './web.js';

export async function shop(fresh) {
  const c = getCache(); let d = fresh ? null : await c.get(SHOP_COPY).catch(() => null);
  if (!d) { const { brand, products, replies, dataVersion } = open(await read('shop')).dump(); d = { brand, products, replies, dataVersion }; await c.set(SHOP_COPY, d, { ttl: 3600 }).catch((e) => console.error('shop copy', e.message)); }
  return open(Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined)), true);
}
