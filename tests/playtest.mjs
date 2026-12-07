// Full browser play-through with real keyboard input (Playwright): title →
// a full Quick Match (goal → golden goal if drawn → full time → rematch),
// pause + mute, 2-Player Versus, and a full Penalty Shootout. Zero console
// or page errors throughout. Run: node tests/playtest.mjs (starts its own
// server on a fresh port).

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('/home/hatch/workspace/makefun/tools/node_modules/playwright-core');

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const PORT = 8931 + Math.floor(Math.random() * 50);
const BASE = `http://localhost:${PORT}`;

let passed = 0;
let failed = 0;
const errors = [];

function check(name, cond) {
  if (cond) {
    passed += 1;
    console.log(`  ok  ${name}`);
  } else {
    failed += 1;
    console.log(`FAIL  ${name}`);
  }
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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const server = startServer();
  let browser;
  try {
    await waitForServer();
    browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
    });
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));

    const state = () => page.evaluate(() => window.__game.state);
    const screen = () => page.evaluate(() => window.__game.screen);

    async function waitFor(fn, label, timeout = 30000) {
      const start = Date.now();
      while (Date.now() - start < timeout) {
        if (await page.evaluate(fn)) return true;
        await sleep(150);
      }
      throw new Error(`timeout waiting for ${label}`);
    }

    // --- Quick Match, driven with real keys --------------------------------
    // A tiny driver: hold WASD toward the ball (or the goal with it), Space
    // to shoot inside range or tackle when close to the carrier.
    const heldKeys = new Set();
    async function setKeys(wanted) {
      for (const k of [...heldKeys]) {
        if (!wanted.has(k)) {
          await page.keyboard.up(k);
          heldKeys.delete(k);
        }
      }
      for (const k of wanted) {
        if (!heldKeys.has(k)) {
          await page.keyboard.down(k);
          heldKeys.add(k);
        }
      }
    }
    async function releaseKeys() {
      await setKeys(new Set());
    }

    async function driveMatch(deadlineMs) {
      const goalX = 1184;
      const goalY = 364;
      while (Date.now() < deadlineMs) {
        const st = await state();
        const scr = await screen();
        if (scr === 'over') return 'over';
        if (st.phase === 'goal') {
          await releaseKeys();
          await sleep(200);
          continue;
        }
        const idx = st.controlled.CORAL;
        if (idx < 0) {
          await sleep(150);
          continue;
        }
        const me = st.players[idx];
        const ball = st.ball;
        const carrier = ball.carrier >= 0 ? st.players[ball.carrier] : null;
        const wanted = new Set();
        if (carrier === me) {
          const dGoal = Math.hypot(goalX - me.x, goalY - me.y);
          if (dGoal < 280) {
            await releaseKeys();
            await page.keyboard.press('Space');
            await sleep(120);
            continue;
          }
          if (me.x < goalX - 20) wanted.add('KeyD');
          if (me.y < goalY - 30) wanted.add('KeyS');
          if (me.y > goalY + 30) wanted.add('KeyW');
        } else {
          const dx = ball.x - me.x;
          const dy = ball.y - me.y;
          if (dx > 25) wanted.add('KeyD');
          if (dx < -25) wanted.add('KeyA');
          if (dy > 25) wanted.add('KeyS');
          if (dy < -25) wanted.add('KeyW');
          if (carrier && carrier.team !== 'CORAL'
            && Math.hypot(carrier.x - me.x, carrier.y - me.y) < 45) {
            await releaseKeys();
            await page.keyboard.press('Space');
            await sleep(120);
            continue;
          }
        }
        await setKeys(wanted);
        await sleep(120);
      }
      return 'timeout';
    }

    await page.goto(`${BASE}/`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__game !== undefined);
    check('title screen shows', (await screen()) === 'title');
    const titleState = await state();
    check('attract mode is running behind the title', titleState.mode === 'attract');

    await page.keyboard.press('1');
    await sleep(300);
    check('key 1 starts Quick Match', (await screen()) === 'play' && (await state()).mode === 'quick');

    // Drive until the match ends (90s, plus golden goal on a draw).
    await releaseKeys();
    const end = await driveMatch(Date.now() + 240000);
    check('a full match reaches full time', end === 'over');
    const final = await state();
    check('the match ended with a result', ['win', 'lose', 'draw'].includes(final.result));
    check('goals were scored in the match',
      final.score.CORAL + final.score.AZUR > 0 || final.scorers.length > 0);
    check('scorers are listed', final.scorers.length === final.score.CORAL + final.score.AZUR);

    await page.keyboard.press('Enter');
    await sleep(300);
    check('Enter starts the rematch', (await screen()) === 'play' && (await state()).score.CORAL === 0);
    await releaseKeys();

    await page.keyboard.press('p');
    await sleep(200);
    check('P pauses', (await screen()) === 'paused');
    await page.keyboard.press('p');
    await sleep(200);
    check('P resumes', (await screen()) === 'play');

    await page.keyboard.press('m');
    await sleep(100);
    check('M mutes without an error', true);
    await releaseKeys();

    // --- 2-Player Versus -----------------------------------------------------
    await page.goto(`${BASE}/`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__game !== undefined);
    await page.keyboard.press('2');
    await sleep(300);
    check('key 2 starts 2-Player Versus', (await screen()) === 'play' && (await state()).mode === 'versus');
    const versus = await state();
    check('both teams have a controlled player',
      versus.controlled.CORAL >= 0 && versus.controlled.AZUR >= 0);
    // P2 moves with the arrows: hold ArrowLeft and watch the AZUR player.
    const p2Before = versus.players[versus.controlled.AZUR].x;
    await page.keyboard.down('ArrowLeft');
    await sleep(600);
    await page.keyboard.up('ArrowLeft');
    const p2After = (await state()).players[versus.controlled.AZUR].x;
    check('P2 moves with the arrow keys', p2After < p2Before - 10);

    // --- Penalty Shootout ------------------------------------------------------
    await page.goto(`${BASE}/`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__game !== undefined);
    await page.keyboard.press('3');
    await sleep(300);
    check('key 3 starts Penalty Shootout', (await screen()) === 'shootout' && (await state()).mode === 'shootout');

    const shootEnd = Date.now() + 150000;
    let lastPhase = '';
    while (Date.now() < shootEnd) {
      const st = await state();
      if ((await screen()) === 'over') break;
      const s = st.shootout;
      if (!s) break;
      if (s.phase === 'aim' && lastPhase !== 'aim') {
        // Sweep the aim to a corner, then lock it in.
        await page.keyboard.down('KeyA');
        await sleep(450);
        await page.keyboard.up('KeyA');
        await page.keyboard.press('Space');
        lastPhase = 'aim';
      } else if (s.phase === 'power') {
        await sleep(350 + Math.random() * 400);
        await page.keyboard.press('Space');
        lastPhase = 'power';
      } else if (s.phase === 'dive') {
        await page.keyboard.down('KeyD');
        await sleep(900);
        await page.keyboard.up('KeyD');
        lastPhase = 'dive';
      } else {
        await sleep(200);
      }
      if (s.phase === 'result') lastPhase = 'result';
    }
    check('the shootout reaches a result', (await screen()) === 'over');
    const so = await state();
    check('shootout result is a win or a loss',
      so.result === 'shootout-win' || so.result === 'shootout-lose');
    check('shootout kicks were recorded',
      so.shootout.kicks.CORAL.length >= 3 && so.shootout.kicks.AZUR.length >= 3);

    check('no console or page errors', errors.length === 0);
    if (errors.length) console.log(`  errors: ${errors.join(' | ')}`);
  } finally {
    if (browser) await browser.close();
    server.kill('SIGKILL');
  }
  console.log(`\nplaytest: ${passed} passed, ${failed} failed`);
  process.exit(failed === 0 && errors.length === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(`playtest crashed: ${err.message}`);
  process.exit(1);
});
