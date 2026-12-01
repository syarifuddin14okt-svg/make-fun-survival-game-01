// Emberhollow — the valley itself: where the pines, rocks, berry bushes and the pond grow,
// what blocks a walker's feet, and what the player builds on it. No drawing here, only data.
import {
  WORLD_W, WORLD_H, WORLD_TREES, WORLD_ROCKS, WORLD_BUSHES, WORLD_FLOWERS, WORLD_TUFTS,
  TREE_HITS, ROCK_HITS, BUSH_BERRIES,
} from './config.js';
import { mulberry32, range, rangeInt, pick, chance } from './random.js';

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';

const EDGE = 70; // nothing grows this close to the world's rim

/** Grow a fresh valley from a seed. Every placement is drawn from the seeded rng. */
export function createWorld(seed) {
  const rng = mulberry32(seed);
  const world = {
    seed,
    rng: mulberry32(seed + 999), // a second stream, only for loot scatter, so shots stay stable
    trees: [],
    rocks: [],
    bushes: [],
    flowers: [],
    tufts: [],
    pond: { x: WORLD_W * 0.72, y: WORLD_H * 0.30, r: 150 },
    campfires: [],
    fences: [],
    drops: [], // loose pickups on the ground: { x, y, kind: 'wood'|'stone'|'berry'|'fang', n, bob }
    stumps: [], // where a pine once stood
  };
  const taken = [];
  function farFromOthers(x, y, min) {
    for (const p of taken) {
      const dx = p.x - x;
      const dy = p.y - y;
      if (dx * dx + dy * dy < min * min) return false;
    }
    return true;
  }
  function scatter(count, minGap, place) {
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < count * 40) {
      guard += 1;
      const x = range(rng, EDGE, WORLD_W - EDGE);
      const y = range(rng, EDGE, WORLD_H - EDGE);
      const dx = x - world.pond.x;
      const dy = y - world.pond.y;
      if (dx * dx + dy * dy < (world.pond.r + 60) * (world.pond.r + 60)) continue;
      if (!farFromOthers(x, y, minGap)) continue;
      taken.push({ x, y });
      place(x, y);
      placed += 1;
    }
  }
  scatter(WORLD_TREES, 74, (x, y) => world.trees.push({
    x, y, hits: TREE_HITS, maxHits: TREE_HITS,
    kind: pick(rng, ['pine', 'pine', 'pine', 'birch']),
    sway: range(rng, 0, Math.PI * 2),
  }));
  scatter(WORLD_ROCKS, 90, (x, y) => world.rocks.push({
    x, y, hits: ROCK_HITS, maxHits: ROCK_HITS, size: rangeInt(rng, 15, 24),
  }));
  scatter(WORLD_BUSHES, 110, (x, y) => world.bushes.push({
    x, y, berries: BUSH_BERRIES, maxBerries: BUSH_BERRIES, sway: range(rng, 0, Math.PI * 2),
  }));
  scatter(WORLD_FLOWERS, 26, (x, y) => world.flowers.push({
    x, y, color: pick(rng, ['#e8a0bf', '#f2d06b', '#c9a7f5', '#f5f0e6']),
  }));
  scatter(WORLD_TUFTS, 20, (x, y) => world.tufts.push({ x, y, lean: range(rng, -0.4, 0.4) }));
  return world;
}

/** True when a circle of radius `r` at (x, y) is inside something solid. */
export function isBlocked(world, x, y, r) {
  if (x < r + 8 || y < r + 8 || x > WORLD_W - r - 8 || y > WORLD_H - r - 8) return true;
  const pdx = x - world.pond.x;
  const pdy = y - world.pond.y;
  if (pdx * pdx + pdy * pdy < (world.pond.r - 6) * (world.pond.r - 6)) return true;
  for (const t of world.trees) {
    const dx = x - t.x;
    const dy = y - t.y;
    if (dx * dx + dy * dy < (r + 13) * (r + 13)) return true;
  }
  for (const rock of world.rocks) {
    const dx = x - rock.x;
    const dy = y - rock.y;
    const rr = r + rock.size * 0.55;
    if (dx * dx + dy * dy < rr * rr) return true;
  }
  for (const fire of world.campfires) {
    const dx = x - fire.x;
    const dy = y - fire.y;
    if (dx * dx + dy * dy < (r + 18) * (r + 18)) return true;
  }
  for (const fence of world.fences) {
    const dx = x - fence.x;
    const dy = y - fence.y;
    if (dx * dx + dy * dy < (r + 16) * (r + 16)) return true;
  }
  return false;
}

/** The nearest resource of a kind within `radius` of (x, y), or null. */
export function nearestResource(world, kind, x, y, radius) {
  const list = kind === KIND_TREE ? world.trees : kind === KIND_ROCK ? world.rocks : world.bushes;
  let best = null;
  let bestD = radius * radius;
  for (const res of list) {
    if (kind === KIND_BUSH && res.berries <= 0) continue;
    const dx = res.x - x;
    const dy = res.y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = res;
    }
  }
  return best;
}

/** The nearest loose drop within `radius` of (x, y), or null. */
export function nearestDrop(world, x, y, radius) {
  let best = null;
  let bestD = radius * radius;
  for (const drop of world.drops) {
    const dx = drop.x - x;
    const dy = drop.y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = drop;
    }
  }
  return best;
}

/** Strike a tree or rock once. Returns what fell off, or null when it still stands. */
export function strikeResource(world, res, kind) {
  res.hits -= 1;
  if (res.hits > 0) return null;
  if (kind === KIND_TREE) {
    world.stumps.push({ x: res.x, y: res.y });
    world.trees.splice(world.trees.indexOf(res), 1);
    return { kind: 'wood', n: 3 };
  }
  world.rocks.splice(world.rocks.indexOf(res), 1);
  return { kind: 'stone', n: 2 };
}

/** Pick one berry off a bush. Returns false when the bush is bare. */
export function pickBerry(bush) {
  if (bush.berries <= 0) return false;
  bush.berries -= 1;
  return true;
}

/** Plant a campfire where the player stands. Returns false when the spot is blocked. */
export function addCampfire(world, x, y) {
  if (isBlocked(world, x, y, 20)) return false;
  world.campfires.push({ x, y, lit: true, flame: 0 });
  return true;
}

/** Raise a spike fence where the player stands. Returns false when the spot is blocked. */
export function addFence(world, x, y) {
  if (isBlocked(world, x, y, 20)) return false;
  world.fences.push({ x, y, angle: 0 });
  return true;
}

/** Drop a loose pickup that bobs on the ground until the player walks over it. */
export function dropLoot(world, x, y, kind, n) {
  world.drops.push({ x: x + range(world.rng, -10, 10), y: y + range(world.rng, -10, 10), kind, n, bob: 0 });
}
