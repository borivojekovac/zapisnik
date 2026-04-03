/**
 * Waits for the Vite dev server to be ready, then launches Electron.
 * Used by the `npm run dev` script.
 */
import { spawn } from 'child_process';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

const VITE_URL = 'http://localhost:5173';
const MAX_RETRIES = 60;
const RETRY_DELAY_MS = 500;

async function waitForVite() {
  for (let i = 0; i < MAX_RETRIES; i++) {
    try {
      const resp = await fetch(VITE_URL);
      if (resp.ok) return;
    } catch {
      // not ready yet
    }
    await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
  }
  throw new Error(`Vite dev server not ready after ${MAX_RETRIES * RETRY_DELAY_MS / 1000}s`);
}

async function main() {
  console.log('Waiting for Vite dev server...');
  await waitForVite();
  console.log('Vite ready, launching Electron...');

  const appPath = resolve(__dirname, '..');

  const isWin = process.platform === 'win32';
  const electronBin = resolve(appPath, 'node_modules', '.bin', isWin ? 'electron.cmd' : 'electron');
  const child = spawn(electronBin, [appPath], {
    cwd: appPath,
    stdio: 'inherit',
    shell: isWin,
  });
  child.on('close', (code) => process.exit(code ?? 0));
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
