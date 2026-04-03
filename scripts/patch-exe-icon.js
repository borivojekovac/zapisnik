import { rcedit } from 'rcedit';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');

const exePath = path.join(root, 'dist-electron', 'win-unpacked', 'Zapisnik.exe');
const icoPath = path.join(root, 'build', 'icon.ico');

console.log(`Patching icon on ${exePath}...`);

try {
  await rcedit(exePath, {
    icon: icoPath,
    'version-string': {
      ProductName: 'Zapisnik',
      FileDescription: 'Zapisnik - Audio/Video Transcription',
      CompanyName: '',
      LegalCopyright: '',
    },
    'product-version': '1.0.0',
    'file-version': '1.0.0',
  });
  console.log('Done! Zapisnik.exe now has the custom icon.');
} catch (err) {
  console.error('Failed to patch exe icon:', err.message);
  process.exit(1);
}
