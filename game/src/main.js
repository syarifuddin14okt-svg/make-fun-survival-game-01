// Emberhollow — the game itself: the loop, the keyboard and mouse, the day that turns
// into night, the screens, and the debug hooks the headless tests drive. The rules live
// in player.js, hounds.js and world.js; this file only wires them together.
import { VIEW_W, VIEW_H, WORLD_W, WORLD_H, DAY_LENGTH, NIGHT_LENGTH, DAYS_TO_WIN, HOUND_NIGHT_COUNT } from './config.js';
import { mulberry32 } from './random.js';
import { createWorld } from './world.js';
import { createPlayer, updatePlayer, swingHatchet, pickBerries, eatBerry, buildCampfire, buildFence } from './player.js';
import { spawnHounds, updateHounds, houndsTonight } from './hounds.js';
import { drawFrame, isNight } from './render.js';
import { playSound, setMuted, isMuted, startCrackle, stopCrackle } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(window.location.search);
const seedParam = Number(params.get('seed'));
const SEED = Number.isInteger(seedParam) && seedParam > 0 ? seedParam : 20261130;

/** A fresh game: a new valley, a warden in its middle, the first morning ahead. */
export function createGame(seed) {
  const rng = mulberry32(seed);
  const world = createWorld(seed);
  const game = {
    seed,
    rng,
    world,
    player: createPlayer(WORLD_W / 2, WORLD_H / 2),
    hounds: [],
    camera: { x: WORLD_W / 2 - VIEW_W / 2, y: WORLD_H / 2 - VIEW_H / 2 },
    screen: 'title',
    day: 1,
    clock: 0, // seconds into the current day+night cycle
    time: 0, // total seconds since the game began
    rain: 0,
    rainTimer: 40,
    nightSpawned: false,
    messages: [],
    floaters: [],
    lastStarveMsg: -99,
    overReason: '',
  };
  return game;
}

let game = createGame(SEED);

const input = { up: false, down: false, left: false, right: false };

const EVENT_TEXT = {
  'chop': 'Chop!',
  'fell-tree': 'Felled a pine — +3 wood',
  'mine': 'Clink!',
  'broke-rock': 'Broke a rock — +2 stone',
  'pick-berry': 'Picked a berry',
  'bush-bare': 'That bush is picked bare',
  'eat': 'Ate a berry — warm and sweet',
  'no-berry': 'No berries to eat — pick some first (E)',
  'full': 'Already full',
  'built-fire': 'Campfire built — the night fears its light',
  'built-fence': 'Spike fence raised — hounds will think twice',
  'need-more': 'Not enough gathered yet — keep foraging',
  'no-room': 'No room to build here — step aside',
  'hit-hound': 'Your hatchet finds the hound!',
  'hound-down': 'The gloomhound falls — a fang is yours',
  'hound-bite': 'A hound tears at you!',
  'hound-howl': 'A howl threads the dark…',
  'starving': 'Your belly is empty — eat, or waste away',
};

function say(text) {
  game.messages.push({ text, t: game.time });
  if (game.messages.length > 6) game.messages.shift();
  if (statusEl) statusEl.textContent = text;
}

function floater(x, y, text) {
  game.floaters.push({ x, y, text, t: 1.4 });
}

function handleEvents(events) {
  for (const ev of events) {
    playSound(ev);
    if (EVENT_TEXT[ev]) say(EVENT_TEXT[ev]);
    if (ev === 'fell-tree') floater(game.player.x, game.player.y - 24, '+3 Wood');
    if (ev === 'broke-rock') floater(game.player.x, game.player.y - 24, '+2 Stone');
    if (ev === 'pick-berry') floater(game.player.x, game.player.y - 24, '+1 Berry');
    if (ev === 'hound-down') floater(game.player.x, game.player.y - 24, '+1 Fang');
  }
}

/** The sun sets: loose the night's hounds and warn the warden. */
function beginNight() {
  game.nightSpawned = true;
  const count = houndsTonight(game.day);
  spawnHounds(game, count);
  playSound('nightfall');
  say(`Night ${game.day} falls — ${count} gloomhound${count === 1 ? '' : 's'} on the hunt!`);
  if (statusEl) statusEl.textContent = `Night ${game.day}. ${count} gloomhounds hunt. Stay in the firelight.`;
}

/** Dawn breaks: the hounds melt away, the day count rises, the valley breathes. */
function beginDay() {
  game.day += 1;
  game.clock = 0;
  game.nightSpawned = false;
  game.hounds = [];
  playSound('dawn');
  if (game.day > DAYS_TO_WIN) {
    game.screen = 'win';
    playSound('win');
    say('Five dawns — you endured!');
    return;
  }
  say(`Day ${game.day} dawns — the hounds are gone. Gather, build, eat.`);
}

function updateCamera() {
  const cam = game.camera;
  cam.x = game.player.x - VIEW_W / 2;
  cam.y = game.player.y - VIEW_H / 2;
  cam.x = Math.max(0, Math.min(WORLD_W - VIEW_W, cam.x));
  cam.y = Math.max(0, Math.min(WORLD_H - VIEW_H, cam.y));
}

function update(dt) {
  if (game.screen !== 'play') return;
  game.time += dt;
  const cycle = DAY_LENGTH + NIGHT_LENGTH;
  game.clock += dt;
  if (game.clock >= cycle) beginDay();
  else if (!game.nightSpawned && game.clock >= DAY_LENGTH) beginNight();

  // Weather: a rain shower rolls in now and then, and rolls out again.
  game.rainTimer -= dt;
  if (game.rainTimer <= 0) {
    game.rainTimer = 35 + game.rng() * 40;
    game.rain = game.rain > 0 ? 0 : 0.4 + game.rng() * 0.5;
  }

  handleEvents(updatePlayer(game, input, dt));
  handleEvents(updateHounds(game, dt));

  for (let i = game.floaters.length - 1; i >= 0; i -= 1) {
    game.floaters[i].t -= dt;
    if (game.floaters[i].t <= 0) game.floaters.splice(i, 1);
  }
  for (const fire of game.world.campfires) fire.flame += dt;
  for (const drop of game.world.drops) drop.bob += dt;

  if (game.world.campfires.length > 0) startCrackle();
  else stopCrackle();

  if (game.player.hp <= 0) {
    game.screen = 'over';
    game.overReason = game.player.hunger <= 0 ? 'hunger' : 'hounds';
    playSound('gameover');
    stopCrackle();
    say('The night took Wren.');
  }
  updateCamera();
}

function frame(now) {
  const dt = Math.min(0.05, (now - frame.last) / 1000 || 0.016);
  frame.last = now;
  update(dt);
  drawFrame(ctx, game);
  if (game.screen === 'play' || game.screen === 'paused') requestAnimationFrame(frame);
  else if (game.screen === 'title' || game.screen === 'over' || game.screen === 'win') {
    // Keep the title and end screens alive so their backdrop stays painted.
    drawFrame(ctx, game);
  }
}
frame.last = 0;

function startGame() {
  game = createGame(SEED);
  game.screen = 'play';
  say('Day 1 — gather wood and stone before dark. The hounds come at night.');
  frame.last = performance.now();
  requestAnimationFrame(frame);
}

function togglePause() {
  if (game.screen === 'play') {
    game.screen = 'paused';
    say('Paused.');
  } else if (game.screen === 'paused') {
    game.screen = 'play';
    frame.last = performance.now();
    requestAnimationFrame(frame);
    say('Back to the valley.');
  }
}

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const k = e.code;
  if (k === 'KeyW' || k === 'ArrowUp') input.up = true;
  else if (k === 'KeyS' || k === 'ArrowDown') input.down = true;
  else if (k === 'KeyA' || k === 'ArrowLeft') input.left = true;
  else if (k === 'KeyD' || k === 'ArrowRight') input.right = true;
  else if (k === 'Enter' && game.screen === 'title') { playSound('click'); startGame(); }
  else if (k === 'KeyR' && (game.screen === 'over' || game.screen === 'win')) { playSound('click'); startGame(); }
  else if (k === 'KeyP' && (game.screen === 'play' || game.screen === 'paused')) togglePause();
  else if (k === 'KeyM') { setMuted(!isMuted()); say(isMuted() ? 'Sound off' : 'Sound on'); }
  else if (game.screen === 'play') {
    if (k === 'Space') { e.preventDefault(); handleEvents(swingHatchet(game)); }
    else if (k === 'KeyE') handleEvents([pickBerries(game)].filter(Boolean));
    else if (k === 'KeyF') handleEvents([eatBerry(game)].filter(Boolean));
    else if (k === 'KeyC') handleEvents([buildCampfire(game)].filter(Boolean));
    else if (k === 'KeyV') handleEvents([buildFence(game)].filter(Boolean));
  }
});
window.addEventListener('keyup', (e) => {
  const k = e.code;
  if (k === 'KeyW' || k === 'ArrowUp') input.up = false;
  else if (k === 'KeyS' || k === 'ArrowDown') input.down = false;
  else if (k === 'KeyA' || k === 'ArrowLeft') input.left = false;
  else if (k === 'KeyD' || k === 'ArrowRight') input.right = false;
});

// Mouse: click to swing the hatchet toward the cursor.
canvas.addEventListener('mousedown', (e) => {
  if (game.screen !== 'play') return;
  const rect = canvas.getBoundingClientRect();
  const wx = (e.clientX - rect.left) * (VIEW_W / rect.width) + game.camera.x;
  const wy = (e.clientY - rect.top) * (VIEW_H / rect.height) + game.camera.y;
  game.player.facing = Math.atan2(wy - game.player.y, wx - game.player.x);
  handleEvents(swingHatchet(game));
});

// ---- hooks the headless tests (and only the tests) use -----------------------
// window.__ember exposes live state so a test can read the game without guessing.
// window.__shotReady is set once a ?shot= scene has been staged and drawn.
window.__ember = {
  get game() { return game; },
  get input() { return input; },
  startGame,
  isNight: () => isNight(game),
  version: 'emberhollow-1.0',
};

const shotName = params.get('shot');
if (shotName) {
  // Screenshot mode: stage the scene, draw it once, and stop. No loop runs, so the
  // staged frame is exactly what the screenshot shows.
  game.screen = stageShot(shotName, game);
  game.time = 12; // a settled clock, so swaying and flames read mid-motion
  drawFrame(ctx, game);
  window.__shotReady = true;
} else {
  drawFrame(ctx, game);
  frame.last = performance.now();
  requestAnimationFrame(frame);
}
