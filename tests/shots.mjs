// Screenshot capture: for every shot in shots.json, open ?shot=<id>, wait
// for window.__shotReady, and save a 1280x720 JPEG (quality 90) under
// screenshots/. Then verify each file: a real JPEG, the right size, under
// the 256 KiB cap, and all four distinct. Run: node tests/shots.mjs

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('/home/hatch/workspace/makefun/tools/node_modules/playwright-core');

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
// A fresh high port per run: a leaked server from an earlier run can never
// shadow this one.
const PORT = 8931 + Math.floor(Math.random() * 50);
const BASE = `http://localhost:${PORT}`;
const shots = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8'));

let failed = 0;

/** Width/height from a JPEG's SOF marker (no image library needed). */
function jpegSize(buf) {
  let i = 2;
  while (i < buf.length - 9) {
    if (buf[i] !== 0xff) {
      i += 1;
      continue;
    }
    const marker = buf[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    const len = buf.readUInt16BE(i + 2);
    i += 2 + len;
  }
  return null;
}

function startServer() {
  return spawn('node', ['serve.ts', '--port', String(PORT)], { cwd: root, stdio: 'ignore' });
}

async function waitForServer() {
  for (let i = 0; i < 50; i += 1) {
    try {
      const res = await fetch(`${BASE}/`);
      if (res.ok) return;
    } catch {
      // Not up yet.
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('server did not start');
}

async function main() {
  const server = startServer();
  let browser;
  const hashes = new Map();
  try {
    await waitForServer();
    browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    mkdirSync(join(root, 'screenshots'), { recursive: true });
    for (const shot of shots) {
      // shots.json carries the full query string (?shot=<id>), as the kit's
      // starter does; the id is the shot= parameter inside it.
      const id = new URLSearchParams(shot.query).get('shot');
      await page.goto(`${BASE}/${shot.query}`, { waitUntil: 'load' });
      try {
        await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 30000, polling: 100 });
      } catch (err) {
        const ready = await page.evaluate(() => window.__shotReady);
        const game = await page.evaluate(() => (window.__game ? window.__game.screen : 'no __game'));
        throw new Error(`shot ${id} never signalled ready (__shotReady=${ready}, screen=${game}, pageerrors=${errors.join(' | ')})`);
      }
      // One more frame so the painted canvas is the one captured.
      await new Promise((r) => setTimeout(r, 120));
      const file = join(root, 'screenshots', shot.name);
      await page.screenshot({ path: file, type: 'jpeg', quality: 90 });
      const buf = readFileSync(file);
      const size = statSync(file).size;
      const dims = jpegSize(buf);
      const hash = createHash('sha256').update(buf).digest('hex');
      hashes.set(shot.name, hash);
      const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
      const okDims = dims && dims.width === 1280 && dims.height === 720;
      const okSize = size <= 262144 && size > 20000;
      console.log(`  ${shot.name}: ${size} bytes, ${dims ? `${dims.width}x${dims.height}` : 'unknown'}, sha256 ${hash.slice(0, 12)}…`);
      if (!isJpeg) { console.log(`FAIL  ${shot.name} is not a JPEG`); failed += 1; }
      if (!okDims) { console.log(`FAIL  ${shot.name} is not 1280x720`); failed += 1; }
      if (!okSize) { console.log(`FAIL  ${shot.name} size ${size} is outside 20 KiB..256 KiB`); failed += 1; }
      if (errors.length) { console.log(`FAIL  page errors on ${shot.name}: ${errors.join(' | ')}`); failed += 1; }
    }
    const unique = new Set(hashes.values());
    if (unique.size !== hashes.size) {
      console.log('FAIL  two screenshots are byte-identical');
      failed += 1;
    } else {
      console.log('  ok  all four screenshots are distinct');
    }
    const missing = shots.filter((s) => !existsSync(join(root, 'screenshots', s.name)));
    if (missing.length) {
      console.log(`FAIL  missing screenshots: ${missing.map((s) => s.name).join(', ')}`);
      failed += 1;
    }
  } finally {
    if (browser) await browser.close();
    server.kill('SIGKILL');
  }
  console.log(failed === 0 ? '\nshots: all checks passed' : `\nshots: ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(`shots crashed: ${err.message}`);
  process.exit(1);
});
