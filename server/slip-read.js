// อ่านรูปสลิป: QR เล็กบนสลิป กับข้อความวันที่และเวลาโอน ทำบนเซิร์ฟเวอร์ของเว็บเองทั้งหมด ไม่ส่งรูปออกไปที่ไหนและไม่ใช้ AI
// ตัวอ่าน QR คือ zxing ตัวอ่านตัวหนังสือคือ tesseract ทั้งสองเป็น WebAssembly โหลดเมื่อมีสลิปเข้ามาเท่านั้น
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

// ไฟล์ .wasm และ .gz ต้องอยู่ใน includeFiles ของ vercel.json ด้วย
const DATA = { tha: new URL('../node_modules/@tesseract.js-data/tha/4.0.0_best_int/tha.traineddata.gz', import.meta.url), eng: new URL('../node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', import.meta.url) };
const sharp = async () => (await import('sharp')).default, SAFE = { limitInputPixels: 4e7 };
// ลองใหม่ได้ถ้าโหลดครั้งแรกไม่สำเร็จ
const once = (fn) => { let p; return () => (p = p || fn().catch((e) => { p = null; throw e; })); };

const reader = once(async () => {
  const z = await import('zxing-wasm/reader'), b = readFileSync(new URL('../node_modules/zxing-wasm/dist/reader/zxing_reader.wasm', import.meta.url));
  await z.prepareZXingModule({ overrides: { wasmBinary: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }, fireImmediately: true }); return z.readBarcodes;
});
// ข้อความใน QR ทุกตัวที่เจอในรูป ภาพเล็กหรือเบลอลองขยายอีกรอบ
export async function codes(img) {
  const read = await reader(), make = await sharp(), out = new Set();
  for (const side of [0, 2200]) {
    let s = make(img, SAFE).rotate().flatten({ background: '#fff' }).toColourspace('srgb'); if (side) s = s.resize(side, side, { fit: 'inside', kernel: 'cubic' }).sharpen();
    const { data, info } = await s.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    if (data.length !== info.width * info.height * 4) throw new Error('pixels'); // ขนาดไม่ตรง ตัวอ่านจะอ่านเลยไปถึงรูปก่อนหน้าที่ค้างในหน่วยความจำ
    for (const r of await read({ data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length), width: info.width, height: info.height, colorSpace: 'srgb' }, { formats: ['QRCode'], tryHarder: true, tryInvert: true, maxNumberOfSymbols: 6 })) if (r.text) out.add(r.text);
    if (out.size) break;
  }
  return [...out];
}

const LANGS = { all: 'tha+eng', eng: 'eng' }, engines = {};
const engine = (k) => (engines[k] = engines[k] || once(async () => {
  const core = (await import('tesseract.js-core/tesseract-core-simd-lstm.js')).default, T = await core({ wasmBinary: readFileSync(new URL('../node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm', import.meta.url)), print() {}, printErr() {} });
  for (const l of LANGS[k].split('+')) T.FS.writeFile(`./${l}.traineddata`, gunzipSync(readFileSync(DATA[l])));
  const api = new T.TessBaseAPI(); if (api.Init(null, LANGS[k], 1)) throw new Error('ocr init'); return { T, api };
}))();
// อ่านตัวหนังสือจากรูปเป็นบรรทัด
async function words(png, mode, k) {
  const { T, api } = await engine(k); T.FS.writeFile('/input', png); api.SetPageSegMode(mode); if (api.SetImageFile(1, 0) === 1) throw new Error('ocr image');
  api.Recognize(null); const t = api.GetTSVText(0), lines = new Map();
  for (const r of t.split('\n')) { const c = r.split('\t'); if (c[0] !== '5' || !c[11] || !c[11].trim()) continue; const at = c.slice(1, 5).join(); if (!lines.has(at)) lines.set(at, []); lines.get(at).push(c[11].trim()); }
  return [...lines.values()].map((l) => l.join(' '));
}
// อ่านสองรอบต่างขนาดกัน ให้ผู้เรียกเทียบว่าตรงกันหรือไม่
export async function texts(img, k = 'all') {
  const make = await sharp(), out = [];
  for (const [w, mode] of [[1000, 11], [1400, 6]]) {
    const s = make(img, SAFE).rotate().flatten({ background: '#fff' }).resize({ width: w, height: w * 3, fit: 'inside' }).greyscale().normalise();
    out.push(await words(await s.png().toBuffer(), mode, k));
  }
  return out;
}
