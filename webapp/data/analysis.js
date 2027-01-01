/* ผลวัดจากภาพสินค้าที่ตัดพื้นหลังแล้ว ใช้ในหลังบ้าน > วิเคราะห์ (หน้าร้านไม่ได้โหลดไฟล์นี้)
   colors       สีเด่นบนฉลากหรือตัวสินค้า
   white, tint  ความต่างของสีขอบสินค้ากับพื้นขาว และกับสีของหมวดที่ใช้จริง (OKLab x100 ของหนึ่งในสี่ที่เห็นยากที่สุดของขอบ)
   px           ความสูงของภาพที่มีตอนนี้ (พิกเซล) */
window.ANALYSIS = {
  'k5-powder': { colors: ['#958266', '#6a5d48'], white: 40.2, tint: 25.9, px: 361 },
  'k5-2': { colors: ['#c19a6d'], white: 59.0, tint: 44.8, px: 247 },
  'k5-capsule': { colors: ['#293263', '#827893'], white: 6.8, tint: 8.5, px: 435 },
  'k5-3': { colors: ['#e4588f', '#e4b8b2', '#a8885d'], white: 6.4, tint: 9.7, px: 419 },
  'patnalin-face': { colors: ['#accadf', '#ebc058', '#7f9d92'], white: 14.0, tint: 7.3, px: 900 },
  'chimi-ok': { colors: ['#2e92ec', '#1c5cde', '#86c0e9'], white: 9.1, tint: 12.2, px: 900 },
  'neo-sci': { colors: ['#3b9a3b', '#0b5fcb'], white: 38.0, tint: 23.8, px: 446 },
  'zezade': { colors: ['#4ba628'], white: 19.4, tint: 11.6, px: 591 },
  'patnalin-bath': { colors: ['#3a3fa6', '#8690b1'], white: 12.3, tint: 13.6, px: 840 },
  'k5-water': { colors: [], white: 16.4, tint: 5.7, px: 881 },
  'mrn-set': { colors: ['#497e47', '#74ae4d', '#1da4c1'], white: 24.6, tint: 12.4, px: 489 },
  'super-powder': { colors: ['#488b59', '#88a695', '#596f8c'], white: 17.0, tint: 7.9, px: 178 }
};
