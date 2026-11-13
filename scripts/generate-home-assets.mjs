import sharp from 'sharp';
import fs from 'fs/promises';
import path from 'path';

const grid1Path = 'src/assets/images/categories_grid_1_1794056098105.jpg';
const grid2Path = 'src/assets/images/categories_grid_2_1794056100965.jpg';
const heroMealPath = 'src/assets/images/hero_burger_meal_1794056102256.jpg';
const scooterPath = 'src/assets/images/scooter_courier_3d_1794056102508.jpg';

const categoriesDir = path.resolve('public/categories');
const heroDir = path.resolve('public/hero');
const illustrationsDir = path.resolve('public/illustrations');

/**
 * Removes a near-uniform background color (sampled from image corners) using smooth Euclidean distance matting.
 */
async function removeBackgroundAndSave(
  inputBuffer,
  outputPath,
  {
    targetWidth,
    targetHeight,
    format = 'webp',
    lowThreshold = 14,
    highThreshold = 38,
    protectBottomShadow = false,
  }
) {
  const { data, info } = await sharp(inputBuffer)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;

  // Sample corners to get average background RGB
  const sampleCoords = [
    [4, 4],
    [w - 5, 4],
    [4, Math.floor(h * 0.3)],
    [w - 5, Math.floor(h * 0.3)],
  ];
  let bgR = 0,
    bgG = 0,
    bgB = 0;
  for (const [sx, sy] of sampleCoords) {
    const idx = (sy * w + sx) * 4;
    bgR += data[idx];
    bgG += data[idx + 1];
    bgB += data[idx + 2];
  }
  bgR /= sampleCoords.length;
  bgG /= sampleCoords.length;
  bgB /= sampleCoords.length;

  // Flood-fill / border-connected background mask + smooth edge feathering
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let qHead = 0;
  let qTail = 0;

  const colorDist = (idx) => {
    const dr = data[idx] - bgR;
    const dg = data[idx + 1] - bgG;
    const db = data[idx + 2] - bgB;
    return Math.sqrt(dr * dr + dg * dg + db * db);
  };

  const tryPush = (x, y) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const p = y * w + x;
    if (visited[p]) return;
    const dist = colorDist(p * 4);
    if (dist < highThreshold) {
      visited[p] = 1;
      queue[qTail++] = p;
    }
  };

  // Seed from all 4 outer edges
  for (let x = 0; x < w; x++) {
    tryPush(x, 0);
    tryPush(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    tryPush(0, y);
    tryPush(w - 1, y);
  }

  while (qHead < qTail) {
    const p = queue[qHead++];
    const x = p % w;
    const y = (p - x) / w;
    tryPush(x + 1, y);
    tryPush(x - 1, y);
    tryPush(x, y + 1);
    tryPush(x, y - 1);
  }

  // Apply smooth alpha ramp to border-connected background pixels
  for (let p = 0; p < w * h; p++) {
    if (!visited[p]) continue;
    const idx = p * 4;
    const dist = colorDist(idx);
    if (dist <= lowThreshold) {
      data[idx + 3] = 0;
    } else {
      const ratio = (dist - lowThreshold) / (highThreshold - lowThreshold);
      data[idx + 3] = Math.round(Math.max(0, Math.min(1, ratio)) * 255);
    }
  }

  let pipeline = sharp(data, {
    raw: { width: w, height: h, channels: 4 },
  })
    .trim({ threshold: 5 })
    .resize(targetWidth, targetHeight, {
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    });

  if (format === 'png') {
    await pipeline.png({ compressionLevel: 8 }).toFile(outputPath);
  } else {
    await pipeline.webp({ quality: 95, alphaQuality: 100 }).toFile(outputPath);
  }
}

async function sliceGrid(gridPath, names) {
  const meta = await sharp(gridPath).metadata();
  const w = meta.width;
  const h = meta.height;
  const halfW = Math.floor(w / 2);
  const halfH = Math.floor(h / 2);
  const inset = 22; // skip white divider lines and outer margin

  const quadrants = [
    { name: names[0], left: inset, top: inset, width: halfW - inset * 2, height: halfH - inset * 2 },
    { name: names[1], left: halfW + inset, top: inset, width: halfW - inset * 2, height: halfH - inset * 2 },
    { name: names[2], left: inset, top: halfH + inset, width: halfW - inset * 2, height: halfH - inset * 2 },
    { name: names[3], left: halfW + inset, top: halfH + inset, width: halfW - inset * 2, height: halfH - inset * 2 },
  ];

  for (const q of quadrants) {
    const croppedBuf = await sharp(gridPath)
      .extract({ left: q.left, top: q.top, width: q.width, height: q.height })
      .toBuffer();

    const outPath = path.join(categoriesDir, `${q.name}.webp`);
    await removeBackgroundAndSave(croppedBuf, outPath, {
      targetWidth: 128,
      targetHeight: 128,
      format: 'webp',
      lowThreshold: 10,
      highThreshold: 26,
    });
  }
}

async function main() {
  await fs.mkdir(categoriesDir, { recursive: true });
  await fs.mkdir(heroDir, { recursive: true });
  await fs.mkdir(illustrationsDir, { recursive: true });

  // 1. Slice and background-remove the 8 3D category icons into 128x128 transparent WebP
  await sliceGrid(grid1Path, ['restaurants', 'cafes', 'sweets', 'supermarket']);
  await sliceGrid(grid2Path, ['pizza', 'fast-food', 'drinks', 'healthy']);

  // 2. Process Hero Burger Combo into transparent PNG
  const heroRawBuf = await fs.readFile(heroMealPath);
  await removeBackgroundAndSave(
    heroRawBuf,
    path.join(heroDir, 'burger-combo.png'),
    {
      targetWidth: 720,
      targetHeight: 420,
      format: 'png',
      lowThreshold: 16,
      highThreshold: 38,
    }
  );

  // 3. Process 3D Scooter Courier into transparent WebP and SVG wrapper
  const scooterRawBuf = await fs.readFile(scooterPath);
  const scooterWebpPath = path.join(illustrationsDir, 'delivery-scooter.webp');
  await removeBackgroundAndSave(scooterRawBuf, scooterWebpPath, {
    targetWidth: 360,
    targetHeight: 360,
    format: 'webp',
    lowThreshold: 14,
    highThreshold: 34,
  });

  // Also embed the transparent WebP inside delivery-scooter.svg so /illustrations/delivery-scooter.svg renders the 3D render
  const scooterWebpBuf = await fs.readFile(scooterWebpPath);
  const base64Webp = scooterWebpBuf.toString('base64');
  const svgWrapper = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 360" width="360" height="360">
  <image href="data:image/webp;base64,${base64Webp}" width="360" height="360" preserveAspectRatio="xMidYMid contain" />
</svg>`;
  await fs.writeFile(path.join(illustrationsDir, 'delivery-scooter.svg'), svgWrapper, 'utf8');

  console.log('Successfully generated all 3D category WebP icons, hero burger PNG, and 3D scooter illustration!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
