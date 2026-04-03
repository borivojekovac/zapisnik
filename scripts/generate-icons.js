import sharp from 'sharp';
import pngToIco from 'png-to-ico';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const svgPath = path.join(root, 'stenograf-icon.svg');
const buildDir = path.join(root, 'build');

if (!fs.existsSync(buildDir)) fs.mkdirSync(buildDir, { recursive: true });

const sizes = [16, 32, 48, 64, 128, 256, 512];

async function generate() {
  // Generate PNGs at various sizes
  for (const size of sizes) {
    await sharp(svgPath)
      .resize(size, size)
      .png()
      .toFile(path.join(buildDir, `icon-${size}.png`));
    console.log(`  Generated icon-${size}.png`);
  }

  // Copy 256 as the main icon.png (used by electron-builder and BrowserWindow)
  await sharp(svgPath).resize(256, 256).png().toFile(path.join(buildDir, 'icon.png'));
  console.log('  Generated icon.png (256x256)');

  // Generate .ico from multiple sizes (16, 32, 48, 64, 128, 256)
  const icoSources = [16, 32, 48, 64, 128, 256].map(
    (s) => path.join(buildDir, `icon-${s}.png`)
  );
  const icoBuf = await pngToIco(icoSources);
  fs.writeFileSync(path.join(buildDir, 'icon.ico'), icoBuf);
  console.log('  Generated icon.ico');

  // Cleanup intermediate PNGs (keep icon.png)
  for (const size of sizes) {
    const f = path.join(buildDir, `icon-${size}.png`);
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }

  console.log('Done! Icons saved to build/');
}

generate().catch((err) => {
  console.error('Icon generation failed:', err);
  process.exit(1);
});
