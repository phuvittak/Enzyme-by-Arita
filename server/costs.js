// ราคาส่งจากร้านต้นทาง 3 ช่อง (-5% ตั้งแต่ 5 ชิ้น, -10% ตั้งแต่ 20, -15% ตั้งแต่ 50) อยู่ในค่า COSTS ของ Vercel
// โค้ดชุดนี้เปิดให้ใครก็อ่านได้ ตัวเลขต้นทุนจึงห้ามอยู่ในไฟล์ใด ๆ ใช้เฉพาะ api/admin และส่งเฉพาะคนที่มีสิทธิ์ดูต้นทุน
// รูปแบบ: {"รหัสสินค้า/รหัสแบบ":[ช่อง1,ช่อง2,ช่อง3]}
export function tiers(text = process.env.COSTS) {
  const out = {}; let o; try { o = JSON.parse(text || '{}'); } catch { console.error('COSTS: not JSON'); return out; }
  for (const [k, l] of Object.entries(o || {})) if (/^[a-z0-9-]+\/[a-z0-9-]+$/.test(k) && Array.isArray(l) && l.length === 3 && l.every((n) => Number.isFinite(n) && n >= 0)) out[k] = l;
  return out;
}
