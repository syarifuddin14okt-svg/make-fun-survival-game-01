// Emberhollow — Wren, the warden: walking, swinging the hatchet, picking berries,
// eating, and building. The player never touches the canvas; it only changes state.
import {
  PLAYER_SPEED, PLAYER_RADIUS, SWING_RANGE, SWING_ARC, SWING_TIME, SWING_COOLDOWN,
  HUNGER_MAX, HUNGER_DRAIN, BERRY_FOOD, BERRY_HEAL, STARVE_DPS, FIRE_HEAL_DPS,
  CAMPFIRE_WOOD, CAMPFIRE_STONE, FENCE_WOOD, HATCHET_DAMAGE, WORLD_W, WORLD_H,
} from './config.js';
import {
  KIND_TREE, KIND_ROCK, KIND_BUSH, isBlocked, nearestResource, nearestDrop,
  strikeResource, pickBerry, addCampfire, addFence,
} from './world.js';

export function createPlayer(x, y) {
  return {
    x, y,
    hp: 100, maxHp: 100,
    hunger: 100, maxHunger: HUNGER_MAX,
    wood: 0, stone: 0, berries: 0, fangs: 0,
    facing: 0, // radians; 0 faces right
    moving: false,
    swingT: 0, // counts down while the hatchet is mid-swing
    swingCd: 0,
    hurtT: 0, // counts down while the red flash shows
    ateT: 0, // counts down while the eating crumb shows
    walkPhase: 0,
    kills: 0,
    gathered: 0,
    built: 0,
  };
}

/** True when the player stands inside any campfire's warm ring. */
export function nearFire(world, player, radius) {
  for (const fire of world.campfires) {
    const dx = player.x - fire.x;
    const dy = player.y - fire.y;
    if (dx * dx + dy * dy < radius * radius) return true;
  }
  return false;
}

function clampToWorld(player) {
  player.x = Math.max(PLAYER_RADIUS + 4, Math.min(WORLD_W - PLAYER_RADIUS - 4, player.x));
  player.y = Math.max(PLAYER_RADIUS + 4, Math.min(WORLD_H - PLAYER_RADIUS - 4, player.y));
}

/**
 * One step of the player: walk with WASD/arrows, drain hunger, starve or heal, cool the
 * hatchet down, and vacuum up any loose drop walked over. Returns short event names for
 * the sound and message systems ('' when nothing happened).
 */
export function updatePlayer(game, input, dt) {
  const { player, world } = game;
  const events = [];
  let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  if (mx !== 0 && my !== 0) {
    mx *= Math.SQRT1_2;
    my *= Math.SQRT1_2;
  }
  player.moving = mx !== 0 || my !== 0;
  if (player.moving) {
    player.facing = Math.atan2(my, mx);
    player.walkPhase += dt * 11;
    const nx = player.x + mx * PLAYER_SPEED * dt;
    const ny = player.y + my * PLAYER_SPEED * dt;
    if (!isBlocked(world, nx, player.y, PLAYER_RADIUS)) player.x = nx;
    if (!isBlocked(world, player.x, ny, PLAYER_RADIUS)) player.y = ny;
    clampToWorld(player);
  }
  if (player.swingT > 0) player.swingT -= dt;
  if (player.swingCd > 0) player.swingCd -= dt;
  if (player.hurtT > 0) player.hurtT -= dt;
  if (player.ateT > 0) player.ateT -= dt;

  player.hunger = Math.max(0, player.hunger - HUNGER_DRAIN * dt);
  if (player.hunger <= 0) {
    player.hp = Math.max(0, player.hp - STARVE_DPS * dt);
    if (game.time - (game.lastStarveMsg || -99) > 6) {
      game.lastStarveMsg = game.time;
      events.push('starving');
    }
  } else if (nearFire(world, player, 150) && player.hp < player.maxHp) {
    player.hp = Math.min(player.maxHp, player.hp + FIRE_HEAL_DPS * dt);
  }

  const drop = nearestDrop(world, player.x, player.y, 30);
  if (drop) {
    world.drops.splice(world.drops.indexOf(drop), 1);
    if (drop.kind === 'wood') player.wood += drop.n;
    else if (drop.kind === 'stone') player.stone += drop.n;
    else if (drop.kind === 'berry') player.berries += drop.n;
    else if (drop.kind === 'fang') player.fangs += drop.n;
    player.gathered += drop.n;
    events.push(`pickup-${drop.kind}`);
  }
  return events;
}

/** Swing the hatchet: fells what it touches, hurts what it hits. Returns event names. */
export function swingHatchet(game) {
  const { player, world, hounds } = game;
  if (player.swingCd > 0) return [];
  player.swingT = SWING_TIME;
  player.swingCd = SWING_COOLDOWN;
  const events = ['swing'];
  const inArc = (tx, ty) => {
    const dx = tx - player.x;
    const dy = ty - player.y;
    const d = Math.hypot(dx, dy);
    if (d > SWING_RANGE + 18) return false;
    let a = Math.atan2(dy, dx) - player.facing;
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return Math.abs(a) < SWING_ARC;
  };
  // Hounds first: a swing that can save the warden should never chop a tree instead.
  for (const hound of hounds) {
    if (hound.hp > 0 && inArc(hound.x, hound.y)) {
      hound.hp -= HATCHET_DAMAGE;
      hound.flashT = 0.18;
      hound.x += Math.cos(player.facing) * 26;
      hound.y += Math.sin(player.facing) * 26;
      events.push('hit-hound');
      if (hound.hp <= 0) {
        player.kills += 1;
        events.push('hound-down');
      }
      return events;
    }
  }
  const tree = nearestResource(world, KIND_TREE, player.x, player.y, SWING_RANGE + 20);
  if (tree && inArc(tree.x, tree.y)) {
    const loot = strikeResource(world, tree, KIND_TREE);
    events.push('chop');
    if (loot) {
      player.wood += loot.n;
      player.gathered += loot.n;
      events.push('fell-tree');
    }
    return events;
  }
  const rock = nearestResource(world, KIND_ROCK, player.x, player.y, SWING_RANGE + 20);
  if (rock && inArc(rock.x, rock.y)) {
    const loot = strikeResource(world, rock, KIND_ROCK);
    events.push('mine');
    if (loot) {
      player.stone += loot.n;
      player.gathered += loot.n;
      events.push('broke-rock');
    }
    return events;
  }
  return events;
}

/** Pick berries off the nearest bush in reach. Returns an event name or ''. */
export function pickBerries(game) {
  const { player, world } = game;
  const bush = nearestResource(world, KIND_BUSH, player.x, player.y, 56);
  if (!bush) return '';
  if (!pickBerry(bush)) return 'bush-bare';
  player.berries += 1;
  player.gathered += 1;
  return 'pick-berry';
}

/** Eat one berry: hunger and a little health back. Returns an event name or ''. */
export function eatBerry(game) {
  const { player } = game;
  if (player.berries <= 0) return 'no-berry';
  if (player.hunger >= player.maxHunger && player.hp >= player.maxHp) return 'full';
  player.berries -= 1;
  player.hunger = Math.min(player.maxHunger, player.hunger + BERRY_FOOD);
  player.hp = Math.min(player.maxHp, player.hp + BERRY_HEAL);
  player.ateT = 0.5;
  return 'eat';
}

/** Find a free spot to build on: try ahead of the warden first, then around the sides. */
function findBuildSpot(game) {
  const { player, world } = game;
  const angles = [0, Math.PI / 2, -Math.PI / 2, Math.PI, Math.PI / 4, -Math.PI / 4, (3 * Math.PI) / 4, -(3 * Math.PI) / 4];
  for (const off of angles) {
    const a = player.facing + off;
    const x = player.x + Math.cos(a) * 48;
    const y = player.y + Math.sin(a) * 48;
    if (!isBlocked(world, x, y, 20)) return { x, y };
  }
  return null;
}

/** Spend wood and stone on a campfire beside the warden. Returns an event name. */
export function buildCampfire(game) {
  const { player, world } = game;
  if (player.wood < CAMPFIRE_WOOD || player.stone < CAMPFIRE_STONE) return 'need-more';
  const spot = findBuildSpot(game);
  if (!spot || !addCampfire(world, spot.x, spot.y)) {
    return 'no-room';
  }
  player.wood -= CAMPFIRE_WOOD;
  player.stone -= CAMPFIRE_STONE;
  player.built += 1;
  return 'built-fire';
}

/** Spend wood on a spike fence beside the warden. Returns an event name. */
export function buildFence(game) {
  const { player, world } = game;
  if (player.wood < FENCE_WOOD) return 'need-more';
  const spot = findBuildSpot(game);
  if (!spot || !addFence(world, spot.x, spot.y)) {
    return 'no-room';
  }
  player.wood -= FENCE_WOOD;
  player.built += 1;
  return 'built-fence';
}

/** Hurt the player; returns false when the hit was ignored (already flashing). */
export function hurtPlayer(game, amount) {
  const { player } = game;
  if (player.hurtT > 0) return false;
  player.hp = Math.max(0, player.hp - amount);
  player.hurtT = 0.6;
  return true;
}
