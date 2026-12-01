// Emberhollow — the four screenshot scenes. Each one sets the real game state directly
// (a seeded valley, a warden with a real inventory, built campfires and fences, hounds
// on the prowl at the edge of the firelight), then the renderer draws it exactly as a
// player would see it. Nothing here is a mock: the same state is reachable by playing.
import { createHound } from './hounds.js';
import { addCampfire, addFence } from './world.js';

function placeNearPlayer(game, dx, dy) {
  return { x: game.player.x + dx, y: game.player.y + dy };
}

/** Clear trees, rocks and bushes around (px, py) so staged structures always fit. */
function clearAround(game, px, py, r) {
  const far = (o) => {
    const dx = o.x - px;
    const dy = o.y - py;
    return dx * dx + dy * dy >= r * r;
  };
  game.world.trees = game.world.trees.filter(far);
  game.world.rocks = game.world.rocks.filter(far);
  game.world.bushes = game.world.bushes.filter(far);
}

/** Put the warden at a clearing with a pine and a berry bush close by. */
function settle(game, px, py) {
  game.player.x = px;
  game.player.y = py;
  game.camera.x = px - 640;
  game.camera.y = py - 360;
  game.camera.x = Math.max(0, Math.min(2600 - 1280, game.camera.x));
  game.camera.y = Math.max(0, Math.min(1700 - 720, game.camera.y));
}

/**
 * Stage the named scene ('day', 'gather', 'night' or 'built'; anything else is 'day')
 * and return the screen to draw over it.
 */
export function stageShot(name, game) {
  const { world, player } = game;
  game.messages = [];
  game.floaters = [];
  game.hounds = [];
  if (name === 'gather') {
    // Midday, hatchet mid-swing on a pine, a fresh stump behind, berries in hand.
    game.day = 1;
    game.clock = 30;
    game.rain = 0;
    settle(game, 1300, 850);
    clearAround(game, 1300, 850, 240);
    player.wood = 9;
    player.stone = 4;
    player.berries = 5;
    player.hunger = 82;
    player.hp = 96;
    const tree = world.trees[0];
    tree.x = player.x + 52;
    tree.y = player.y - 10;
    tree.hits = 1;
    const bush = world.bushes[0];
    bush.x = player.x - 70;
    bush.y = player.y + 60;
    bush.berries = 3;
    world.stumps.push({ x: player.x - 120, y: player.y - 40 });
    player.facing = 0;
    player.swingT = 0.18;
    player.swingCd = 0.2;
    game.floaters.push({ x: player.x + 40, y: player.y - 30, text: '+3 Wood', t: 1.0 });
    addMessage(game, 'Felled a pine — +3 wood');
    return 'play';
  }
  if (name === 'night') {
    // Night one: the campfire burns, three gloomhounds circle its light, the warden
    // stands inside the warm ring with the hatchet ready.
    game.day = 1;
    game.clock = 88; // deep into the night
    game.rain = 0;
    settle(game, 1300, 850);
    clearAround(game, 1300, 850, 380);
    player.wood = 6;
    player.stone = 2;
    player.berries = 3;
    player.hunger = 64;
    player.hp = 78;
    const fireAt = placeNearPlayer(game, 40, -30);
    addCampfire(world, fireAt.x, fireAt.y);
    player.facing = Math.PI * 0.75;
    player.swingT = 0.1;
    const spots = [[-260, -120], [300, 60], [-180, 220]];
    for (const [dx, dy] of spots) {
      const hound = createHound(player.x + dx, player.y + dy, () => 0.5);
      hound.circling = true;
      hound.phase = 1.2;
      game.hounds.push(hound);
    }
    addMessage(game, 'Night falls — the gloomhounds are hunting');
    addMessage(game, 'Stay in the firelight!');
    return 'play';
  }
  if (name === 'built') {
    // Dawn of day two: a camp with a fire and a ring of spike fences, a fang on the
    // ground from the night's fight, the warden ready for another day.
    game.day = 2;
    game.clock = 4;
    game.rain = 0.5; // a light morning rain
    settle(game, 1300, 850);
    clearAround(game, 1300, 850, 260);
    player.wood = 14;
    player.stone = 7;
    player.berries = 6;
    player.fangs = 2;
    player.hunger = 88;
    player.hp = 100;
    player.kills = 1;
    addCampfire(world, player.x + 60, player.y - 40);
    addFence(world, player.x - 90, player.y - 90);
    addFence(world, player.x - 90, player.y + 70);
    addFence(world, player.x + 160, player.y + 60);
    world.drops.push({ x: player.x + 110, y: player.y + 120, kind: 'fang', n: 1, bob: 0 });
    const tree = world.trees[0];
    tree.x = player.x - 200;
    tree.y = player.y - 120;
    addMessage(game, 'Dawn of day 2 — the camp held through the night');
    return 'play';
  }
  // 'day': the first morning — the warden, a lit campfire, a pine and a bush in reach,
  // a full belly and a full pack, the whole valley ahead.
  game.day = 1;
  game.clock = 18;
  game.rain = 0;
  settle(game, 1300, 850);
  clearAround(game, 1300, 850, 240);
  player.wood = 12;
  player.stone = 8;
  player.berries = 5;
  player.hunger = 94;
  player.hp = 100;
  addCampfire(world, player.x + 70, player.y + 50);
  const tree = world.trees[0];
  tree.x = player.x - 90;
  tree.y = player.y - 60;
  const bush = world.bushes[0];
  bush.x = player.x + 120;
  bush.y = player.y - 90;
  bush.berries = 4;
  player.facing = -0.5;
  addMessage(game, 'Day 1 — gather wood and stone before dark');
  return 'play';
}

function addMessage(game, text) {
  game.messages.push({ text, t: game.time });
}
