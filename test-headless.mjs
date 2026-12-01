// EMBERHOLLOW — headless play-test and screenshot runner.
// Serves game/, drives it in headless Chrome with real keyboard input, plays the whole
// loop (title -> gather -> build a campfire -> eat -> night falls -> hounds hunt -> a
// bite lands -> death -> restart), takes the 4 screenshots from shots.json, then runs
// main.ts twice and compares the dossiers byte for byte.
//
//   node test-headless.mjs
// Exits 0 when every check passes, 1 otherwise.

import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire('/home/hatch/workspace/chromium-cdp/package.json');
const puppeteer = require('puppeteer-core');

const here = fileURLToPath(new URL('.', import.meta.url));
const PORT = 8904;
const BASE = `http://localhost:${PORT}`;
const SHOTS = JSON.parse(readFileSync(join(here, 'shots.json'), 'utf8'));

const CHROME_PATHS = [
  '/home/hatch/workspace/chromium-cdp/chrome-extract/opt/google/chrome/chrome',
  '/usr/bin/google-chrome-stable',
];
const CHROME = CHROME_PATHS.find((p) => existsSync(p));

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  if (!CHROME) throw new Error('no Chrome binary found');
  const server = spawn('node', [join(here, 'serve.ts'), '--port', String(PORT)], {
    cwd: here,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let serverLog = '';
  server.stdout.on('data', (d) => { serverLog += d; });
  server.stderr.on('data', (d) => { serverLog += d; });
  await sleep(1200);

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--window-size=1280,720'],
  });

  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  const outsideRequests = [];

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 720 });
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(String(err)));
    page.on('requestfailed', (req) => failedRequests.push(`${req.url()} ${req.failure()?.errorText}`));
    page.on('request', (req) => {
      const url = req.url();
      if (!url.startsWith(BASE) && !url.startsWith('data:') && !url.startsWith('blob:')) {
        outsideRequests.push(url);
      }
    });

    // --- 1. Load: title screen, no errors -----------------------------------
    await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle0', timeout: 20000 });
    await page.waitForFunction(() => typeof window.__ember !== 'undefined', { timeout: 15000 });
    await sleep(500);
    check('page loads, title screen shown', (await page.evaluate(() => window.__ember.game.screen)) === 'title');
    check('canvas has non-blank pixels', await page.evaluate(() => {
      const canvas = document.getElementById('game');
      const ctx = canvas.getContext('2d');
      const data = ctx.getImageData(0, 0, 1280, 720).data;
      let lit = 0;
      for (let i = 0; i < data.length; i += 400) if (data[i] + data[i + 1] + data[i + 2] > 24) lit += 1;
      return lit > 100;
    }));

    // --- 2. Start with Enter, walk with D ------------------------------------
    await page.keyboard.press('Enter');
    await sleep(400);
    check('Enter starts the game', (await page.evaluate(() => window.__ember.game.screen)) === 'play');
    // Clear the corridor ahead so the walk test measures walking, not a tree.
    await page.evaluate(() => {
      const g = window.__ember.game;
      const px = g.player.x;
      const py = g.player.y;
      g.world.trees = g.world.trees.filter((t) => !(t.x > px && t.x < px + 220 && Math.abs(t.y - py) < 60));
      g.world.rocks = g.world.rocks.filter((r) => !(r.x > px && r.x < px + 220 && Math.abs(r.y - py) < 60));
    });
    const x0 = await page.evaluate(() => window.__ember.game.player.x);
    await page.keyboard.down('KeyD');
    await sleep(600);
    await page.keyboard.up('KeyD');
    const x1 = await page.evaluate(() => window.__ember.game.player.x);
    check('D walks Wren right', x1 > x0 + 40, `x ${x0.toFixed(0)} -> ${x1.toFixed(0)}`);

    // --- 3. Chop a pine three times: wood grows ------------------------------
    await page.evaluate(() => {
      const g = window.__ember.game;
      const tree = g.world.trees[0];
      g.player.x = tree.x - 46;
      g.player.y = tree.y;
      g.player.facing = 0;
    });
    const wood0 = await page.evaluate(() => window.__ember.game.player.wood);
    for (let i = 0; i < 3; i += 1) {
      await page.keyboard.press('Space');
      await sleep(500);
    }
    const wood1 = await page.evaluate(() => window.__ember.game.player.wood);
    check('three hatchet swings fell a pine for +3 wood', wood1 === wood0 + 3, `wood ${wood0} -> ${wood1}`);
    check('the felled pine left a stump', (await page.evaluate(() => window.__ember.game.world.stumps.length)) >= 1);

    // --- 4. Mine a rock: stone grows ------------------------------------------
    await page.evaluate(() => {
      const g = window.__ember.game;
      const rock = g.world.rocks[0];
      g.player.x = rock.x - 50;
      g.player.y = rock.y;
      g.player.facing = 0;
    });
    const stone0 = await page.evaluate(() => window.__ember.game.player.stone);
    for (let i = 0; i < 3; i += 1) {
      await page.keyboard.press('Space');
      await sleep(500);
    }
    const stone1 = await page.evaluate(() => window.__ember.game.player.stone);
    check('three swings broke a rock for +2 stone', stone1 === stone0 + 2, `stone ${stone0} -> ${stone1}`);

    // --- 5. Pick berries, then eat one ----------------------------------------
    await page.evaluate(() => {
      const g = window.__ember.game;
      const bush = g.world.bushes.find((b) => b.berries > 0);
      g.player.x = bush.x - 40;
      g.player.y = bush.y;
    });
    const berries0 = await page.evaluate(() => window.__ember.game.player.berries);
    await page.keyboard.press('KeyE');
    await sleep(300);
    const berries1 = await page.evaluate(() => window.__ember.game.player.berries);
    check('E picks a berry off the bush', berries1 === berries0 + 1, `berries ${berries0} -> ${berries1}`);
    await page.evaluate(() => { window.__ember.game.player.hunger = 50; });
    const hunger0 = await page.evaluate(() => window.__ember.game.player.hunger);
    await page.keyboard.press('KeyF');
    await sleep(300);
    const ate = await page.evaluate(() => ({
      hunger: window.__ember.game.player.hunger,
      berries: window.__ember.game.player.berries,
    }));
    check('F eats a berry and restores hunger', ate.hunger > hunger0 + 10 && ate.berries === berries1 - 1,
      `hunger ${hunger0.toFixed(0)} -> ${ate.hunger.toFixed(0)}, berries ${berries1} -> ${ate.berries}`);

    // --- 6. Gather enough and build a campfire ---------------------------------
    await page.evaluate(() => {
      const g = window.__ember.game;
      g.player.wood = 8;
      g.player.stone = 5;
      // Clear the build spot so the test measures the build, not the terrain.
      const px = g.player.x;
      const py = g.player.y;
      g.world.trees = g.world.trees.filter((t) => Math.hypot(t.x - px, t.y - py) > 100);
      g.world.rocks = g.world.rocks.filter((r) => Math.hypot(r.x - px, r.y - py) > 100);
    });
    await page.keyboard.press('KeyC');
    await sleep(300);
    const built = await page.evaluate(() => ({
      fires: window.__ember.game.world.campfires.length,
      wood: window.__ember.game.player.wood,
      stone: window.__ember.game.player.stone,
    }));
    check('C builds a campfire for 5 wood + 3 stone', built.fires === 1 && built.wood === 3 && built.stone === 2,
      JSON.stringify(built));

    // --- 7. Build a spike fence --------------------------------------------------
    await page.evaluate(() => { window.__ember.game.player.wood = 8; });
    await page.keyboard.press('KeyV');
    await sleep(300);
    check('V builds a spike fence for 6 wood', (await page.evaluate(() => window.__ember.game.world.fences.length)) === 1);

    // --- 8. Pause / resume -------------------------------------------------------
    await page.keyboard.press('KeyP');
    await sleep(200);
    check('P pauses', (await page.evaluate(() => window.__ember.game.screen)) === 'paused');
    await page.keyboard.press('KeyP');
    await sleep(200);
    check('P resumes', (await page.evaluate(() => window.__ember.game.screen)) === 'play');

    // --- 9. Night falls: hounds spawn and hunt -----------------------------------
    await page.evaluate(() => {
      const g = window.__ember.game;
      g.clock = 74.5; // half a second before nightfall
      g.nightSpawned = false;
    });
    await sleep(1500);
    const night = await page.evaluate(() => ({
      isNight: window.__ember.isNight(),
      hounds: window.__ember.game.hounds.length,
      day: window.__ember.game.day,
    }));
    check('night falls and the hunt begins', night.isNight && night.hounds >= 2, JSON.stringify(night));

    // --- 10. A hound bite lands and hurts -----------------------------------------
    await page.evaluate(() => {
      const g = window.__ember.game;
      const hound = g.hounds[0];
      hound.x = g.player.x + 20;
      hound.y = g.player.y;
      hound.attackCd = 0;
      g.player.hp = 80;
      g.player.hurtT = 0;
    });
    await sleep(600);
    const hpAfterBite = await page.evaluate(() => window.__ember.game.player.hp);
    check('a hound bite lands for damage', hpAfterBite < 80, `HP 80 -> ${hpAfterBite}`);

    // --- 11. Kill a hound with the hatchet, take its fang --------------------------
    await page.evaluate(() => {
      const g = window.__ember.game;
      const hound = g.hounds[0];
      hound.x = g.player.x + 50;
      hound.y = g.player.y;
      hound.hp = 12;
      g.player.facing = 0;
      g.player.swingCd = 0;
    });
    await page.keyboard.press('Space');
    await sleep(500);
    const kill = await page.evaluate(() => ({
      hounds: window.__ember.game.hounds.length,
      kills: window.__ember.game.player.kills,
    }));
    check('one swing fells a wounded hound', kill.kills === 1, JSON.stringify(kill));
    // Walk over the fang drop to collect it.
    await page.evaluate(() => {
      const g = window.__ember.game;
      const drop = g.world.drops.find((d) => d.kind === 'fang');
      if (drop) { g.player.x = drop.x; g.player.y = drop.y; }
    });
    await sleep(400);
    check('the fang is collected from the ground', (await page.evaluate(() => window.__ember.game.player.fangs)) === 1);

    // --- 12. Death ends the game, R restarts it --------------------------------------
    await page.evaluate(() => {
      const g = window.__ember.game;
      g.player.hp = 1;
      g.player.hunger = 100;
      g.player.hurtT = 0;
      const hound = g.hounds[0];
      if (hound) { hound.x = g.player.x + 20; hound.y = g.player.y; hound.attackCd = 0; }
    });
    await sleep(1200);
    check('death shows the game-over screen', (await page.evaluate(() => window.__ember.game.screen)) === 'over');
    await page.keyboard.press('KeyR');
    await sleep(400);
    const restarted = await page.evaluate(() => ({
      screen: window.__ember.game.screen,
      hp: window.__ember.game.player.hp,
      day: window.__ember.game.day,
    }));
    check('R restarts a fresh valley', restarted.screen === 'play' && restarted.hp === 100 && restarted.day === 1,
      JSON.stringify(restarted));

    // --- 13. Error / network hygiene ---------------------------------------------------
    check('zero console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
    check('zero page errors', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | '));
    check('zero failed requests', failedRequests.length === 0, failedRequests.slice(0, 3).join(' | '));
    check('zero outside requests', outsideRequests.length === 0, outsideRequests.slice(0, 3).join(' | '));

    // --- 14. Screenshots from shots.json -------------------------------------------------
    for (const shot of SHOTS) {
      const shotPage = await browser.newPage();
      await shotPage.setViewport({ width: 1280, height: 720 });
      const shotErrors = [];
      shotPage.on('pageerror', (err) => shotErrors.push(String(err)));
      await shotPage.goto(`${BASE}/index.html${shot.query}`, { waitUntil: 'networkidle0', timeout: 20000 });
      await shotPage.waitForFunction(() => window.__shotReady === true, { timeout: 30000 });
      await sleep(150);
      const state = await shotPage.evaluate(() => ({
        screen: window.__ember.game.screen,
        fires: window.__ember.game.world.campfires.length,
        fences: window.__ember.game.world.fences.length,
        hounds: window.__ember.game.hounds.length,
        wood: window.__ember.game.player.wood,
        day: window.__ember.game.day,
        night: window.__ember.isNight(),
      }));
      const outPath = join(here, 'screenshots', shot.name);
      await shotPage.screenshot({ path: outPath, type: 'jpeg', quality: 82 });
      const bytes = statSync(outPath).size;
      const expect = {
        '1-day.jpg': state.screen === 'play' && state.fires === 1 && state.wood === 12 && !state.night,
        '2-gather.jpg': state.screen === 'play' && state.wood === 9 && state.fires === 0,
        '3-night.jpg': state.screen === 'play' && state.night && state.hounds === 3 && state.fires === 1,
        '4-built.jpg': state.screen === 'play' && state.fires === 1 && state.fences === 3 && state.day === 2,
      }[shot.name];
      check(`shot ${shot.name} stages its scene (${JSON.stringify(state)})`,
        shotErrors.length === 0 && bytes > 10000 && bytes <= 262144 && expect === true, `${bytes} bytes`);
      await shotPage.close();
    }
  } finally {
    await browser.close();
    server.kill();
  }

  // --- 15. Dossier: main.ts runs twice, byte-identical -------------------------------
  for (const dir of ['out1', 'out2']) {
    execFileSync('node', ['main.ts'], {
      cwd: here,
      env: { ...process.env, MAKEFUN_OUTPUT_DIR: join(here, dir) },
      stdio: 'pipe',
    });
  }
  const d1 = readFileSync(join(here, 'out1', 'dossier.json'));
  const d2 = readFileSync(join(here, 'out2', 'dossier.json'));
  check('main.ts runs twice, dossiers byte-identical', d1.equals(d2), `${d1.length} bytes`);
  check('dossier under 1.5 MiB', d1.length < 1572864, `${d1.length} bytes`);
  check('game files copied to out', existsSync(join(here, 'out1', 'game', 'index.html'))
    && existsSync(join(here, 'out1', 'game', 'src', 'main.js')));
  check('screenshots copied to out', SHOTS.every((s) => existsSync(join(here, 'out1', 'screenshots', s.name))));
  // The gate's own screenshot rules: 3-4 images, each at most 256 KiB.
  const shotSizes = SHOTS.map((s) => statSync(join(here, 'screenshots', s.name)).size);
  check('all screenshots within 256 KiB', shotSizes.every((n) => n <= 262144),
    shotSizes.map((n) => `${(n / 1024).toFixed(0)} KiB`).join(', '));

  const passed = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${passed}/${results.length} checks passed.`);
  if (failed.length > 0) {
    console.log('FAILED:');
    for (const f of failed) console.log(` - ${f.name} ${f.detail}`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('TEST RUNNER CRASHED:', err);
  process.exitCode = 1;
});
