import { rcedit } from 'rcedit';
import path from 'path';

/**
 * electron-builder afterPack hook.
 * Embeds the custom icon and version info into the exe via rcedit.
 * This runs automatically for every build target (dir, nsis, etc.),
 * replacing the need for a separate post-build patching step.
 *
 * We use this because signAndEditExecutable is set to false to avoid
 * the winCodeSign symlink extraction issue on Windows.
 */
export default async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;

  const exePath = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.exe`);
  const icoPath = path.join(context.packager.projectDir, 'build', 'icon.ico');

  console.log(`  • afterPack: patching icon on ${exePath}`);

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

  console.log('  • afterPack: icon patched successfully');
}
