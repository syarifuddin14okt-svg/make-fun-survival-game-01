// Emberhollow — the gloomhounds: the night's threat. They hunt by scent, circle a
// campfire's light instead of stepping into it, and tear at a warden caught in the open.
// A fence post stops them cold; a hatchet ends them; a dead hound leaves a fang behind.
import {
  HOUND_HP, HOUND_SPEED, HOUND_DAMAGE, HOUND_NIGHT_COUNT,
  FIRE_LIGHT_RADIUS, WORLD_W, WORLD_H,
} from './config.js';
import { isBlocked, dropLoot } from './world.js';
import { hurtPlayer } from './player.js';

export function createHound(x, y, rng) {
  return {
    x, y,
    hp: HOUND_HP, maxHp: HOUND_HP,
    speed: HOUND_SPEED * (0.9 + rng() * 0.25),
    attackCd: 0,
    flashT: 0,
    howlT: 0,
    phase: rng() * Math.PI * 2, // the lope's animation phase
    circling: false,
  };
}

/** How many hounds join tonight's hunt: two, plus one more for each day survived. */
export function houndsTonight(day) {
  return HOUND_NIGHT_COUNT + Math.max(0, day - 1);
}

/** Loose the night's hounds at the world's edge, downwind of the warden. */
export function spawnHounds(game, count) {
  const { player, rng } = game;
  for (let i = 0; i < count; i += 1) {
    const side = Math.floor(rng() * 4);
    let x;
    let y;
    if (side === 0) { x = rng() * WORLD_W; y = 60; }
    else if (side === 1) { x = rng() * WORLD_W; y = WORLD_H - 60; }
    else if (side === 2) { x = 60; y = rng() * WORLD_H; }
    else { x = WORLD_W - 60; y = rng() * WORLD_H; }
    // Never drop a hound on top of the warden: push it out to at least 500 pixels away.
    const dx = x - player.x;
    const dy = y - player.y;
    const d = Math.hypot(dx, dy);
    if (d < 500) {
      x = player.x + (dx / (d || 1)) * 500;
      y = player.y + (dy / (d || 1)) * 500;
      x = Math.max(60, Math.min(WORLD_W - 60, x));
      y = Math.max(60, Math.min(WORLD_H - 60, y));
    }
    game.hounds.push(createHound(x, y, rng));
  }
}

/** True when (x, y) lies inside any campfire's light. Hounds will not enter it. */
function insideFirelight(game, x, y) {
  for (const fire of game.world.campfires) {
    const dx = x - fire.x;
    const dy = y - fire.y;
    if (dx * dx + dy * dy < FIRE_LIGHT_RADIUS * FIRE_LIGHT_RADIUS) return true;
  }
  return false;
}

/**
 * One step of the hunt. Returns event names for sound and messages. A hound that dies
 * drops a fang where it fell; a hound that reaches the warden bites, then waits to bite again.
 */
export function updateHounds(game, dt) {
  const { player, world } = game;
  const events = [];
  for (const hound of game.hounds) {
    if (hound.hp <= 0) continue;
    if (hound.attackCd > 0) hound.attackCd -= dt;
    if (hound.flashT > 0) hound.flashT -= dt;
    if (hound.howlT > 0) hound.howlT -= dt;
    hound.phase += dt * 9;

    const dx = player.x - hound.x;
    const dy = player.y - hound.y;
    const d = Math.hypot(dx, dy) || 1;
    const nx = dx / d;
    const ny = dy / d;

    // A campfire's light is a wall: circle its rim and snarl instead of stepping in.
    const wouldEnter = insideFirelight(game, hound.x + nx * hound.speed * dt, hound.y + ny * hound.speed * dt);
    hound.circling = wouldEnter && d > 90;
    let mx = nx;
    let my = ny;
    if (hound.circling) {
      const tx = -ny; // walk sideways around the fire's rim
      const ty = nx;
      mx = tx * 0.7 + nx * 0.3;
      my = ty * 0.7 + ny * 0.3;
      if (hound.howlT <= 0) {
        hound.howlT = 3 + Math.random() * 2;
        events.push('hound-howl');
      }
    }
    const stepX = hound.x + mx * hound.speed * dt;
    const stepY = hound.y + my * hound.speed * dt;
    if (!isBlocked(world, stepX, hound.y, 14)) hound.x = stepX;
    if (!isBlocked(world, hound.x, stepY, 14)) hound.y = stepY;

    if (d < 34 && hound.attackCd <= 0) {
      hound.attackCd = 1.1;
      if (hurtPlayer(game, HOUND_DAMAGE)) events.push('hound-bite');
    }
  }
  // Sweep the fallen: drop a fang, then clear the body.
  for (let i = game.hounds.length - 1; i >= 0; i -= 1) {
    const hound = game.hounds[i];
    if (hound.hp <= 0) {
      dropLoot(world, hound.x, hound.y, 'fang', 1);
      game.hounds.splice(i, 1);
    }
  }
  return events;
}
