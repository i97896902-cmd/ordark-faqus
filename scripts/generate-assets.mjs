import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const PUBLIC_DIR = path.join(process.cwd(), 'public');
const STORES_DIR = path.join(PUBLIC_DIR, 'stores');
const PLACEHOLDERS_DIR = path.join(PUBLIC_DIR, 'placeholders');

async function generateAssets() {
  if (!fs.existsSync(PLACEHOLDERS_DIR)) {
    fs.mkdirSync(PLACEHOLDERS_DIR, { recursive: true });
  }

  // 1. Convert public/stores/*.png to compressed .webp
  if (fs.existsSync(STORES_DIR)) {
    const files = fs.readdirSync(STORES_DIR).filter((f) => f.endsWith('.png'));
    for (const file of files) {
      const srcPath = path.join(STORES_DIR, file);
      const outName = file.replace(/\.png$/, '.webp');
      const outPath = path.join(STORES_DIR, outName);
      await sharp(srcPath)
        .resize({ width: 640, withoutEnlargement: true })
        .webp({ quality: 80 })
        .toFile(outPath);
      console.log(`Converted ${file} -> ${outName}`);
    }
  }

  // 2. Create bespoke SVG placeholders for each category using @theme tokens
  const svgTemplates = {
    restaurant: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300">
      <rect width="400" height="300" fill="#F5F7F3"/>
      <rect x="16" y="16" width="368" height="268" rx="14" fill="#FFFFFF" stroke="#DDE3DC" stroke-width="2"/>
      <circle cx="200" cy="135" r="46" fill="#E6F2EE" stroke="#0B6B4C" stroke-width="2.5"/>
      <path d="M186 112v22c0 6 5 10 10 10v22m-10-54v14m10-14v14m18-14c6 0 10 8 10 18v8h-10v28" stroke="#0B6B4C" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      <text x="200" y="215" text-anchor="middle" fill="#17231E" font-family="sans-serif" font-size="16" font-weight="700">مطاعم ومشويات فاقوس</text>
    </svg>`,
    cafe: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300">
      <rect width="400" height="300" fill="#F5F7F3"/>
      <rect x="16" y="16" width="368" height="268" rx="14" fill="#FFFFFF" stroke="#DDE3DC" stroke-width="2"/>
      <circle cx="200" cy="135" r="46" fill="#E6F2EE" stroke="#0B6B4C" stroke-width="2.5"/>
      <path d="M178 125h34v18a17 17 0 0 1-34 0v-18zm34 4h6a8 8 0 0 1 0 16h-6m-28 20h28" stroke="#0B6B4C" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      <text x="200" y="215" text-anchor="middle" fill="#17231E" font-family="sans-serif" font-size="16" font-weight="700">كافيهات ومشروبات</text>
    </svg>`,
    bakery: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300">
      <rect width="400" height="300" fill="#F5F7F3"/>
      <rect x="16" y="16" width="368" height="268" rx="14" fill="#FFFFFF" stroke="#DDE3DC" stroke-width="2"/>
      <circle cx="200" cy="135" r="46" fill="#FCE8EE" stroke="#B0123F" stroke-width="2.5"/>
      <path d="M176 145c0-14 10-26 24-26s24 12 24 26H176zm8 0v12h32v-12" stroke="#B0123F" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      <text x="200" y="215" text-anchor="middle" fill="#17231E" font-family="sans-serif" font-size="16" font-weight="700">مخابز وحلويات شرقية</text>
    </svg>`,
    sweets: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300">
      <rect width="400" height="300" fill="#F5F7F3"/>
      <rect x="16" y="16" width="368" height="268" rx="14" fill="#FFFFFF" stroke="#DDE3DC" stroke-width="2"/>
      <circle cx="200" cy="135" r="46" fill="#FCE8EE" stroke="#B0123F" stroke-width="2.5"/>
      <path d="M176 145c0-14 10-26 24-26s24 12 24 26H176zm8 0v12h32v-12" stroke="#B0123F" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      <text x="200" y="215" text-anchor="middle" fill="#17231E" font-family="sans-serif" font-size="16" font-weight="700">حلويات ومخبوزات طازجة</text>
    </svg>`,
    supermarket: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300">
      <rect width="400" height="300" fill="#F5F7F3"/>
      <rect x="16" y="16" width="368" height="268" rx="14" fill="#FFFFFF" stroke="#DDE3DC" stroke-width="2"/>
      <circle cx="200" cy="135" r="46" fill="#E6F2EE" stroke="#0B6B4C" stroke-width="2.5"/>
      <path d="M178 122h44l-5 28h-34l-5-28zm8 36a3 3 0 1 0 0 6 3 3 0 0 0 0-6zm24 0a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" stroke="#0B6B4C" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      <text x="200" y="215" text-anchor="middle" fill="#17231E" font-family="sans-serif" font-size="16" font-weight="700">سوبر ماركت ومقاضي البيت</text>
    </svg>`,
    pharmacy: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300">
      <rect width="400" height="300" fill="#F5F7F3"/>
      <rect x="16" y="16" width="368" height="268" rx="14" fill="#FFFFFF" stroke="#DDE3DC" stroke-width="2"/>
      <circle cx="200" cy="135" r="46" fill="#E6F2EE" stroke="#0B6B4C" stroke-width="2.5"/>
      <path d="M200 117v36m-18-18h36" stroke="#0B6B4C" stroke-width="4" stroke-linecap="round"/>
      <text x="200" y="215" text-anchor="middle" fill="#17231E" font-family="sans-serif" font-size="16" font-weight="700">صيدلية وعناية صحية</text>
    </svg>`,
    grocery: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300">
      <rect width="400" height="300" fill="#F5F7F3"/>
      <rect x="16" y="16" width="368" height="268" rx="14" fill="#FFFFFF" stroke="#DDE3DC" stroke-width="2"/>
      <circle cx="200" cy="135" r="46" fill="#E6F2EE" stroke="#0B6B4C" stroke-width="2.5"/>
      <path d="M200 115c12 0 20 10 20 22s-9 22-20 22-20-10-20-22 8-22 20-22zm0-8c4 0 8 3 8 8" stroke="#0B6B4C" stroke-width="3" stroke-linecap="round" fill="none"/>
      <text x="200" y="215" text-anchor="middle" fill="#17231E" font-family="sans-serif" font-size="16" font-weight="700">خضروات وفواكه طازجة</text>
    </svg>`,
    product: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300" width="300" height="300">
      <rect width="300" height="300" fill="#F5F7F3"/>
      <rect x="14" y="14" width="272" height="272" rx="14" fill="#FFFFFF" stroke="#DDE3DC" stroke-width="2"/>
      <circle cx="150" cy="135" r="40" fill="#E6F2EE" stroke="#0B6B4C" stroke-width="2.5"/>
      <path d="M135 135h30m-15-15v30" stroke="#0B6B4C" stroke-width="3" stroke-linecap="round"/>
      <text x="150" y="208" text-anchor="middle" fill="#4A5A53" font-family="sans-serif" font-size="15" font-weight="600">أوردرك فاقوس</text>
    </svg>`,
  };

  for (const [name, svg] of Object.entries(svgTemplates)) {
    fs.writeFileSync(path.join(PLACEHOLDERS_DIR, `${name}.svg`), svg, 'utf-8');
  }
  console.log('Generated all SVG category placeholders in public/placeholders/');
}

generateAssets().catch((err) => {
  console.error(err);
  process.exit(1);
});
