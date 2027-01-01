// ที่เก็บข้อมูลร้าน: เอกสาร JSON แยกตามชื่อ เขียนทับได้เฉพาะเมื่อยังไม่มีใครแก้ก่อน (เทียบ etag) ข้อมูลจึงไม่หายเมื่อมีคนสั่งพร้อมกัน
// เว็บจริงใช้ Vercel Blob แบบส่วนตัว เปิดในเครื่องใช้โฟลเดอร์จาก SHOP_DB
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import * as blob from '@vercel/blob';

export class Busy extends Error {}
class Conflict extends Error {}

// ข้อมูลของเว็บทดลอง (preview) แยกจากเว็บจริงเสมอ
const ENV = process.env.VERCEL_ENV === 'production' ? 'live' : 'test';
const access = 'private';

const onBlob = {
  async read(name) {
    const r = await blob.get(`${ENV}/${name}`, { access, useCache: false, headers: { 'Accept-Encoding': 'identity' } });
    return r && r.stream ? { body: Buffer.from(await new Response(r.stream).arrayBuffer()), etag: r.blob.etag.replace(/^W\//, ''), type: r.blob.contentType } : null; // คำตอบที่บีบอัดมี W/ นำหน้า ใช้เทียบตอนเขียนไม่ได้
  },
  async write(name, body, type, etag) {
    try {
      await blob.put(`${ENV}/${name}`, body, { access, contentType: type, cacheControlMaxAge: 60, addRandomSuffix: false, allowOverwrite: !!etag, ...(etag ? { ifMatch: etag } : {}) });
    } catch (e) {
      if (e instanceof blob.BlobPreconditionFailedError || (!etag && /already exists/i.test(e.message))) throw new Conflict();
      throw e;
    }
  },
  remove: (name) => blob.del(`${ENV}/${name}`),
};

const DIR = process.env.SHOP_DB;
const onDisk = {
  async read(name) { return onDisk.get(name); },
  get(name) {
    try { const body = readFileSync(join(DIR, name)); return { body, etag: createHash('sha1').update(body).digest('hex'), type: 'application/octet-stream' }; }
    catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  },
  async write(name, body, type, etag) {
    const now = onDisk.get(name); // อ่านแล้วเขียนในจังหวะเดียว ไม่มีงานอื่นแทรก
    if ((now ? now.etag : null) !== (etag || null)) throw new Conflict();
    mkdirSync(dirname(join(DIR, name)), { recursive: true }); writeFileSync(join(DIR, name), body);
  },
  async remove(name) { rmSync(join(DIR, name), { force: true }); },
};

export const ready = !!(DIR || process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
const store = DIR ? onDisk : onBlob;

export async function read(name) { const r = await store.read(name + '.json'); return r ? JSON.parse(r.body.toString('utf8')) : null; }

// อ่าน แก้ เขียน ถ้ามีคนเขียนแทรกให้เริ่มใหม่ fn คืน undefined แปลว่าไม่ต้องเขียน
export async function update(name, fn) {
  for (let i = 0; i < 9; i++) {
    const cur = await store.read(name + '.json');
    const next = await fn(cur ? JSON.parse(cur.body.toString('utf8')) : null);
    if (next === undefined) return;
    try { await store.write(name + '.json', JSON.stringify(next), 'application/json', cur && cur.etag); return next; }
    catch (e) { if (!(e instanceof Conflict)) throw e; }
    await new Promise((ok) => setTimeout(ok, 40 * 1.6 ** i * (0.5 + Math.random())));
  }
  console.error('busy', name);
  throw new Busy();
}

export const dropFile = (name) => store.remove(name);
export const readFile = (name) => store.read(name);
export async function saveFile(name, body, type) {
  try { await store.write(name, body, type, null); } catch (e) { if (!(e instanceof Conflict)) throw e; } // ชื่อมาจากเนื้อไฟล์ มีอยู่แล้วคือไฟล์เดียวกัน
}
