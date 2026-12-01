// Emberhollow — everything the eye sees: the valley, the warden, the hounds, the night
// and its pools of firelight, the weather, and the HUD in the same painted style as the
// world. No images are loaded; every shape is drawn from the game's own state.
import {
  VIEW_W, VIEW_H, WORLD_W, WORLD_H, DAY_LENGTH, NIGHT_LENGTH, DAYS_TO_WIN,
  CAMPFIRE_WOOD, CAMPFIRE_STONE, FENCE_WOOD, PLAYER_LIGHT_RADIUS,
  FIRE_LIGHT_RADIUS, SWING_TIME,
} from './config.js';

const NIGHT_ALPHA = 0.78; // how dark the night gets outside the firelight

/** 0..1 daylight: 1 at noon, 0 in the deep night, easing through dawn and dusk. */
export function daylight(game) {
  const cycle = DAY_LENGTH + NIGHT_LENGTH;
  const t = (game.clock % cycle) / cycle;
  const dayEnd = DAY_LENGTH / cycle;
  const blend = 0.06; // of the cycle, eased at each edge
  if (t < dayEnd - blend) return 1;
  if (t < dayEnd + blend) {
    const u = (t - (dayEnd - blend)) / (blend * 2);
    return 1 - smooth(u);
  }
  if (t < 1 - blend) return 0;
  const u = (t - (1 - blend)) / (blend * 2);
  return smooth(u);
}
function smooth(u) {
  const x = Math.max(0, Math.min(1, u));
  return x * x * (3 - 2 * x);
}

/** True when the sun is down. */
export function isNight(game) {
  return (game.clock % (DAY_LENGTH + NIGHT_LENGTH)) >= DAY_LENGTH;
}

function drawTerrain(ctx, cam, game) {
  const { world } = game;
  // Meadow base with soft mown patches, so the ground reads as grass, not flat colour.
  ctx.fillStyle = '#5d8a4a';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = 'rgba(0,0,0,0.05)';
  for (let i = 0; i < 40; i += 1) {
    const px = ((i * 397) % WORLD_W) - cam.x;
    const py = ((i * 211) % WORLD_H) - cam.y;
    ctx.beginPath();
    ctx.ellipse(px, py, 180 + (i % 5) * 30, 110 + (i % 3) * 26, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let i = 0; i < 30; i += 1) {
    const px = ((i * 523 + 90) % WORLD_W) - cam.x;
    const py = ((i * 317 + 40) % WORLD_H) - cam.y;
    ctx.beginPath();
    ctx.ellipse(px, py, 150 + (i % 4) * 24, 90 + (i % 3) * 20, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // The pond: deep blue water with a pale rim and a slow glint.
  const pond = world.pond;
  const px = pond.x - cam.x;
  const py = pond.y - cam.y;
  ctx.fillStyle = '#7fae9e';
  ctx.beginPath();
  ctx.arc(px, py, pond.r + 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3f7d8c';
  ctx.beginPath();
  ctx.arc(px, py, pond.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  const glint = (game.time * 0.4) % (Math.PI * 2);
  ctx.beginPath();
  ctx.ellipse(px + Math.cos(glint) * 60, py + Math.sin(glint) * 30, 46, 12, 0.3, 0, Math.PI * 2);
  ctx.fill();
  // World rim: a dark tree line hems the valley in.
  ctx.strokeStyle = '#3d5c33';
  ctx.lineWidth = 26;
  ctx.strokeRect(13 - cam.x, 13 - cam.y, WORLD_W - 26, WORLD_H - 26);
}

function drawTuftsAndFlowers(ctx, cam, game) {
  const { world } = game;
  ctx.strokeStyle = '#4c7a3c';
  ctx.lineWidth = 2;
  for (const tuft of world.tufts) {
    const x = tuft.x - cam.x;
    const y = tuft.y - cam.y;
    if (x < -20 || x > VIEW_W + 20 || y < -20 || y > VIEW_H + 20) continue;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + tuft.lean * 10 - 4, y - 12);
    ctx.moveTo(x, y);
    ctx.lineTo(x + tuft.lean * 10, y - 15);
    ctx.moveTo(x, y);
    ctx.lineTo(x + tuft.lean * 10 + 4, y - 11);
    ctx.stroke();
  }
  for (const flower of world.flowers) {
    const x = flower.x - cam.x;
    const y = flower.y - cam.y;
    if (x < -20 || x > VIEW_W + 20 || y < -20 || y > VIEW_H + 20) continue;
    ctx.fillStyle = flower.color;
    ctx.beginPath();
    ctx.arc(x, y - 4, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f5f0e6';
    ctx.beginPath();
    ctx.arc(x, y - 4, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#6b4a2f';
  for (const stump of world.stumps) {
    const x = stump.x - cam.x;
    const y = stump.y - cam.y;
    if (x < -30 || x > VIEW_W + 30 || y < -30 || y > VIEW_H + 30) continue;
    ctx.beginPath();
    ctx.ellipse(x, y, 14, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a9805a';
    ctx.beginPath();
    ctx.ellipse(x, y, 10, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6b4a2f';
  }
}

function drawDrops(ctx, cam, game) {
  for (const drop of game.world.drops) {
    const bob = Math.sin(game.time * 3 + drop.bob) * 3;
    const x = drop.x - cam.x;
    const y = drop.y - cam.y + bob;
    if (x < -30 || x > VIEW_W + 30 || y < -30 || y > VIEW_H + 30) continue;
    ctx.fillStyle = 'rgba(255,240,170,0.85)';
    ctx.beginPath();
    ctx.arc(x, y - 6, 12, 0, Math.PI * 2);
    ctx.fill();
    // A small drawn icon for the drop, so it reads with no font at all.
    if (drop.kind === 'wood') {
      ctx.fillStyle = '#7a5a35';
      ctx.fillRect(x - 6, y - 10, 12, 7);
      ctx.fillStyle = '#a9805a';
      ctx.fillRect(x - 6, y - 10, 3, 7);
    } else if (drop.kind === 'stone') {
      ctx.fillStyle = '#8d8f96';
      ctx.beginPath();
      ctx.arc(x, y - 6, 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (drop.kind === 'berry') {
      ctx.fillStyle = '#c23b4e';
      ctx.beginPath();
      ctx.arc(x - 3, y - 8, 3.5, 0, Math.PI * 2);
      ctx.arc(x + 3, y - 4, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#f5f0e6';
      ctx.beginPath();
      ctx.moveTo(x - 4, y - 12);
      ctx.lineTo(x + 4, y - 12);
      ctx.lineTo(x, y - 2);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawTree(ctx, x, y, tree, time) {
  const sway = Math.sin(time * 0.8 + tree.sway) * 2;
  ctx.fillStyle = tree.kind === 'birch' ? '#e8e0cc' : '#6b4a2f';
  ctx.fillRect(x - 4, y - 16, 8, 22);
  const green = tree.kind === 'birch' ? '#7fae5a' : '#2f6b3a';
  const dark = tree.kind === 'birch' ? '#5d8a4a' : '#245c2f';
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(x + sway - 26, y - 8);
  ctx.lineTo(x + sway, y - 58);
  ctx.lineTo(x + sway + 26, y - 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = green;
  ctx.beginPath();
  ctx.moveTo(x + sway - 20, y - 22);
  ctx.lineTo(x + sway, y - 62);
  ctx.lineTo(x + sway + 20, y - 22);
  ctx.closePath();
  ctx.fill();
  if (tree.hits < tree.maxHits) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(x - 14, y - 78, 28, 5);
    ctx.fillStyle = '#e07840';
    ctx.fillRect(x - 14, y - 78, 28 * (tree.hits / tree.maxHits), 5);
  }
}

function drawRock(ctx, x, y, rock) {
  ctx.fillStyle = '#8d8f96';
  ctx.beginPath();
  ctx.moveTo(x - rock.size, y + 6);
  ctx.lineTo(x - rock.size * 0.6, y - rock.size * 0.8);
  ctx.lineTo(x + rock.size * 0.5, y - rock.size);
  ctx.lineTo(x + rock.size, y + 2);
  ctx.lineTo(x + rock.size * 0.6, y + 8);
  ctx.lineTo(x - rock.size * 0.5, y + 9);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#b9bcc2';
  ctx.beginPath();
  ctx.moveTo(x - rock.size * 0.6, y - rock.size * 0.8);
  ctx.lineTo(x + rock.size * 0.5, y - rock.size);
  ctx.lineTo(x + rock.size * 0.2, y - rock.size * 0.3);
  ctx.lineTo(x - rock.size * 0.3, y - rock.size * 0.2);
  ctx.closePath();
  ctx.fill();
  if (rock.hits < rock.maxHits) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(x - 14, y - rock.size - 12, 28, 5);
    ctx.fillStyle = '#e07840';
    ctx.fillRect(x - 14, y - rock.size - 12, 28 * (rock.hits / rock.maxHits), 5);
  }
}

function drawBush(ctx, x, y, bush, time) {
  const sway = Math.sin(time * 1.1 + bush.sway) * 1.5;
  ctx.fillStyle = '#3f7a34';
  ctx.beginPath();
  ctx.arc(x - 12 + sway, y - 4, 13, 0, Math.PI * 2);
  ctx.arc(x + 10 + sway, y - 6, 14, 0, Math.PI * 2);
  ctx.arc(x + sway, y - 12, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c23b4e';
  const shown = Math.min(bush.berries, 4);
  const spots = [[-14, -8], [8, -14], [2, -4], [14, -2]];
  for (let i = 0; i < shown; i += 1) {
    ctx.beginPath();
    ctx.arc(x + spots[i][0] + sway, y + spots[i][1], 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  if (bush.berries === 0) {
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('picked bare', x, y - 26);
  }
}

function drawCampfire(ctx, x, y, fire, time) {
  // Stone ring.
  ctx.fillStyle = '#8d8f96';
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * 20, y + Math.sin(a) * 12, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Logs.
  ctx.strokeStyle = '#6b4a2f';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x - 12, y + 4);
  ctx.lineTo(x + 12, y - 4);
  ctx.moveTo(x - 12, y - 4);
  ctx.lineTo(x + 12, y + 4);
  ctx.stroke();
  // Flame: three licks that dance with the clock.
  const flick = Math.sin(time * 9 + fire.x) * 3;
  const flames = [
    { w: 22, h: 30, c: '#e07840' },
    { w: 15, h: 22, c: '#f2a541' },
    { w: 8, h: 14, c: '#ffe08a' },
  ];
  for (const f of flames) {
    ctx.fillStyle = f.c;
    ctx.beginPath();
    ctx.moveTo(x - f.w / 2, y);
    ctx.quadraticCurveTo(x - f.w / 2 + flick, y - f.h * 0.7, x + flick * 0.4, y - f.h);
    ctx.quadraticCurveTo(x + f.w / 2 + flick, y - f.h * 0.7, x + f.w / 2, y);
    ctx.closePath();
    ctx.fill();
  }
  // Warm glow on the ground.
  const glow = ctx.createRadialGradient(x, y, 4, x, y, 70);
  glow.addColorStop(0, 'rgba(242,165,65,0.35)');
  glow.addColorStop(1, 'rgba(242,165,65,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, 70, 0, Math.PI * 2);
  ctx.fill();
}

function drawFence(ctx, x, y) {
  ctx.strokeStyle = '#7a5a35';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (const dx of [-14, 0, 14]) {
    ctx.beginPath();
    ctx.moveTo(x + dx, y + 8);
    ctx.lineTo(x + dx, y - 20);
    ctx.stroke();
    ctx.fillStyle = '#a9805a';
    ctx.beginPath();
    ctx.moveTo(x + dx - 4, y - 20);
    ctx.lineTo(x + dx, y - 28);
    ctx.lineTo(x + dx + 4, y - 20);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = '#8a6a42';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 18, y - 8);
  ctx.lineTo(x + 18, y - 8);
  ctx.moveTo(x - 18, y + 2);
  ctx.lineTo(x + 18, y + 2);
  ctx.stroke();
}

function drawHound(ctx, x, y, hound, time) {
  const lope = Math.sin(hound.phase) * 3;
  const body = hound.flashT > 0 ? '#8a6a6a' : '#3c3a4a';
  // Tail.
  ctx.strokeStyle = body;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x - 16, y - 6);
  ctx.quadraticCurveTo(x - 26, y - 14 + lope, x - 22, y - 20);
  ctx.stroke();
  // Legs.
  ctx.strokeStyle = '#2c2a38';
  ctx.lineWidth = 4;
  for (const lx of [-10, -3, 5, 11]) {
    ctx.beginPath();
    ctx.moveTo(x + lx, y + 2);
    ctx.lineTo(x + lx + (lx % 2 === 0 ? lope : -lope), y + 12);
    ctx.stroke();
  }
  // Body and head.
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(x, y - 6, 18, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + 16, y - 12, 9, 0, Math.PI * 2);
  ctx.fill();
  // Ears.
  ctx.beginPath();
  ctx.moveTo(x + 10, y - 18);
  ctx.lineTo(x + 12, y - 26);
  ctx.lineTo(x + 16, y - 19);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + 18, y - 19);
  ctx.lineTo(x + 21, y - 27);
  ctx.lineTo(x + 24, y - 19);
  ctx.closePath();
  ctx.fill();
  // Glowing red eyes — the threat you spot first in the dark.
  ctx.fillStyle = '#ff4d3d';
  ctx.beginPath();
  ctx.arc(x + 19, y - 14, 2.2, 0, Math.PI * 2);
  ctx.arc(x + 23, y - 14, 2.2, 0, Math.PI * 2);
  ctx.fill();
  // Health bar when hurt.
  if (hound.hp < hound.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - 16, y - 34, 32, 5);
    ctx.fillStyle = '#e23b2e';
    ctx.fillRect(x - 16, y - 34, 32 * (hound.hp / hound.maxHp), 5);
  }
  if (hound.circling) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('snarls at the firelight', x, y - 42);
  }
}

function drawPlayer(ctx, x, y, player, time) {
  const bob = player.moving ? Math.sin(player.walkPhase) * 2 : Math.sin(time * 2) * 1;
  const hurt = player.hurtT > 0 && Math.floor(time * 12) % 2 === 0;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(x, y + 14, 16, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak.
  ctx.fillStyle = hurt ? '#c25a5a' : '#7a5a35';
  ctx.beginPath();
  ctx.moveTo(x, y - 26 + bob);
  ctx.lineTo(x - 14, y + 12);
  ctx.lineTo(x + 14, y + 12);
  ctx.closePath();
  ctx.fill();
  // Hood and face.
  ctx.fillStyle = hurt ? '#c25a5a' : '#8a6a42';
  ctx.beginPath();
  ctx.arc(x, y - 18 + bob, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2d7b0';
  ctx.beginPath();
  ctx.arc(x + Math.cos(player.facing) * 3, y - 17 + bob, 7, 0, Math.PI * 2);
  ctx.fill();
  // The hatchet, mid-swing when the player strikes.
  const swing = player.swingT > 0 ? (1 - player.swingT / SWING_TIME) * 1.9 - 0.9 : -0.4;
  const armA = player.facing + swing;
  const hx = x + Math.cos(armA) * 20;
  const hy = y - 8 + bob + Math.sin(armA) * 20;
  ctx.strokeStyle = '#6b4a2f';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(player.facing) * 8, y - 8 + bob);
  ctx.lineTo(hx, hy);
  ctx.stroke();
  ctx.fillStyle = '#c9ccd2';
  ctx.beginPath();
  ctx.arc(hx + Math.cos(armA) * 6, hy + Math.sin(armA) * 6, 6, 0, Math.PI * 2);
  ctx.fill();
  // A crumb when eating.
  if (player.ateT > 0) {
    ctx.fillStyle = '#c23b4e';
    ctx.beginPath();
    ctx.arc(x + 8, y - 26 + bob, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFloaters(ctx, cam, game) {
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  for (const f of game.floaters) {
    const a = Math.max(0, Math.min(1, f.t / 0.5));
    ctx.fillStyle = `rgba(255,240,170,${a})`;
    ctx.fillText(f.text, f.x - cam.x, f.y - cam.y - (1.4 - f.t) * 34);
  }
}

function drawNight(ctx, game) {
  const light = daylight(game);
  if (light >= 0.999) return;
  const alpha = NIGHT_ALPHA * (1 - light);
  const dark = document.createElement('canvas');
  dark.width = VIEW_W;
  dark.height = VIEW_H;
  const dctx = dark.getContext('2d');
  dctx.fillStyle = `rgba(8,12,38,${alpha})`;
  dctx.fillRect(0, 0, VIEW_W, VIEW_H);
  dctx.globalCompositeOperation = 'destination-out';
  const hole = (x, y, r) => {
    const g = dctx.createRadialGradient(x, y, r * 0.15, x, y, r);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.75, 'rgba(0,0,0,0.85)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    dctx.fillStyle = g;
    dctx.beginPath();
    dctx.arc(x, y, r, 0, Math.PI * 2);
    dctx.fill();
  };
  const cam = game.camera;
  hole(game.player.x - cam.x, game.player.y - cam.y, PLAYER_LIGHT_RADIUS);
  for (const fire of game.world.campfires) {
    hole(fire.x - cam.x, fire.y - cam.y, FIRE_LIGHT_RADIUS);
  }
  ctx.drawImage(dark, 0, 0);
}

function drawWeather(ctx, game) {
  const night = isNight(game);
  if (night) {
    // Fireflies drift over the meadow after dark.
    ctx.fillStyle = 'rgba(220,255,150,0.9)';
    for (let i = 0; i < 26; i += 1) {
      const fx = ((i * 173 + game.time * 12) % (VIEW_W + 40)) - 20;
      const fy = 80 + ((i * 97) % 480) + Math.sin(game.time * 1.3 + i) * 14;
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(game.time * 2 + i * 1.7));
      ctx.globalAlpha = tw * 0.8;
      ctx.beginPath();
      ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  if (game.rain > 0) {
    ctx.strokeStyle = `rgba(180,200,230,${0.45 * game.rain})`;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 70; i += 1) {
      const rx = ((i * 191 + game.time * 420) % (VIEW_W + 60)) - 30;
      const ry = ((i * 137 + game.time * 640) % (VIEW_H + 60)) - 30;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 6, ry + 16);
      ctx.stroke();
    }
  }
}

function bar(ctx, x, y, w, h, frac, fill, label, text) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x + 2, y + 2, (w - 4) * Math.max(0, Math.min(1, frac)), h - 4);
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 6, y + h / 2);
  ctx.textAlign = 'right';
  ctx.fillText(text, x + w - 6, y + h / 2);
}

function drawHud(ctx, game) {
  const { player } = game;
  const night = isNight(game);
  // Top-left: health and hunger.
  bar(ctx, 16, 16, 250, 24, player.hp / player.maxHp, player.hp < 30 ? '#e23b2e' : '#5cb85c', 'HEALTH', `${Math.ceil(player.hp)}`);
  bar(ctx, 16, 46, 250, 24, player.hunger / player.maxHunger, '#e8a13c', 'HUNGER', `${Math.ceil(player.hunger)}`);
  // Top-centre: the day and the sun/moon dial.
  const cycle = DAY_LENGTH + NIGHT_LENGTH;
  const t = (game.clock % cycle) / cycle;
  const dayEnd = DAY_LENGTH / cycle;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(VIEW_W / 2 - 130, 12, 260, 34);
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(VIEW_W / 2 - 130, 12, 260, 34);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`DAY ${game.day} of ${DAYS_TO_WIN} — ${night ? 'NIGHT' : 'DAY'}`, VIEW_W / 2, 29);
  // The dial: a dot travels the arc from dawn to dawn.
  ctx.beginPath();
  ctx.arc(VIEW_W / 2, 74, 22, Math.PI, 0);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 3;
  ctx.stroke();
  const ang = Math.PI + t * Math.PI;
  const dx = VIEW_W / 2 + Math.cos(ang) * 22;
  const dy = 74 - Math.sin(ang) * 22;
  ctx.fillStyle = night ? '#f2e6b8' : '#ffd94d';
  ctx.beginPath();
  ctx.arc(dx, dy, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = '11px sans-serif';
  ctx.fillText(night ? 'hounds hunt' : 'gather & build', VIEW_W / 2, 104);
  // Top-right: the inventory — wood, stone, berries, fangs, each with a drawn icon.
  const items = [
    { icon: 'wood', label: 'Wood', n: player.wood },
    { icon: 'stone', label: 'Stone', n: player.stone },
    { icon: 'berry', label: 'Berry', n: player.berries },
    { icon: 'fang', label: 'Fang', n: player.fangs },
  ];
  ctx.font = 'bold 14px sans-serif';
  items.forEach((item, i) => {
    const x = VIEW_W - 16 - (items.length - i) * 62;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x, 16, 56, 64);
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, 16, 56, 64);
    const cx = x + 28;
    const cy = 32;
    if (item.icon === 'wood') {
      ctx.fillStyle = '#a9805a';
      ctx.fillRect(cx - 9, cy - 4, 18, 8);
      ctx.fillStyle = '#7a5a35';
      ctx.fillRect(cx - 9, cy - 4, 4, 8);
    } else if (item.icon === 'stone') {
      ctx.fillStyle = '#b9bcc2';
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.fill();
    } else if (item.icon === 'berry') {
      ctx.fillStyle = '#c23b4e';
      ctx.beginPath();
      ctx.arc(cx - 4, cy - 2, 4.5, 0, Math.PI * 2);
      ctx.arc(cx + 4, cy + 1, 4.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#f5f0e6';
      ctx.beginPath();
      ctx.moveTo(cx - 6, cy - 8);
      ctx.lineTo(cx + 6, cy - 8);
      ctx.lineTo(cx, cy + 6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(String(item.n), cx, 52);
    ctx.font = '11px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText(item.label, cx, 70);
    ctx.font = 'bold 14px sans-serif';
  });
  // Bottom-left: what the warden can do right now.
  const hints = [];
  const near = nearestHint(game);
  if (near) hints.push(near);
  hints.push('[Space] chop / fight  [E] pick berries  [F] eat a berry');
  hints.push(`[C] campfire (${CAMPFIRE_WOOD} wood + ${CAMPFIRE_STONE} stone)  [V] spike fence (${FENCE_WOOD} wood)  [P] pause`);
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'left';
  hints.forEach((h, i) => {
    const y = VIEW_H - 16 - (hints.length - 1 - i) * 20;
    const w = ctx.measureText(h).width + 16;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(16, y - 11, w, 18);
    ctx.fillStyle = '#fff';
    ctx.fillText(h, 24, y - 2);
  });
  // Bottom-right: the message log, newest last.
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'right';
  const shown = game.messages.slice(-3);
  shown.forEach((m, i) => {
    const y = VIEW_H - 16 - (shown.length - 1 - i) * 20;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    const w = ctx.measureText(m.text).width + 16;
    ctx.fillRect(VIEW_W - 16 - w, y - 11, w, 18);
    ctx.fillStyle = '#ffe08a';
    ctx.fillText(m.text, VIEW_W - 24, y - 2);
  });
}

function nearestHint(game) {
  const { player, world } = game;
  const inRange = (list, radius) => {
    for (const r of list) {
      const dx = r.x - player.x;
      const dy = r.y - player.y;
      if (dx * dx + dy * dy < radius * radius) return r;
    }
    return null;
  };
  if (inRange(world.bushes.filter((b) => b.berries > 0), 56)) return '→ A berry bush is in reach — press E to pick';
  if (inRange(world.trees, 80)) return '→ A pine is in reach — press Space to chop it';
  if (inRange(world.rocks, 80)) return '→ A rock is in reach — press Space to mine it';
  if (game.hounds.some((h) => h.hp > 0)) return '→ A gloomhound hunts you — Space to swing, firelight to hide';
  return null;
}

function panel(ctx, title, lines, accent) {
  ctx.fillStyle = 'rgba(10,14,24,0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 640;
  const h = 120 + lines.length * 30;
  const x = (VIEW_W - w) / 2;
  const y = (VIEW_H - h) / 2;
  ctx.fillStyle = '#1d2b1d';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = '#ffe08a';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, VIEW_W / 2, y + 52);
  ctx.fillStyle = '#f5f0e6';
  ctx.font = '17px sans-serif';
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, y + 104 + i * 30));
}

/** Draw one frame for whatever screen the game is on. */
export function drawFrame(ctx, game) {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  if (game.screen === 'title') {
    drawWorldFrame(ctx, game);
    panel(ctx, 'EMBERHOLLOW', [
      'You are Wren, warden of a valley the night owns.',
      'Gather wood, stone and berries by day. Build a campfire before dark.',
      'Gloomhounds hunt at night — firelight is your only wall.',
      'Survive 5 nights. WASD move · Space swing · E pick · F eat',
      'C campfire · V spike fence · P pause · M mute',
      'Press ENTER to begin',
    ], '#e8a13c');
    return;
  }
  drawWorldFrame(ctx, game);
  drawHud(ctx, game);
  if (game.screen === 'paused') {
    panel(ctx, 'PAUSED', ['The valley waits. Press P to keep surviving.'], '#8fb8d8');
  } else if (game.screen === 'over') {
    panel(ctx, 'THE NIGHT TOOK WREN', [
      `You survived ${game.day - 1} night${game.day - 1 === 1 ? '' : 's'} and gathered ${game.player.gathered} things.`,
      `${game.player.kills} gloomhound${game.player.kills === 1 ? '' : 's'} fell to your hatchet.`,
      'Press R to try the valley again',
    ], '#c23b4e');
  } else if (game.screen === 'win') {
    panel(ctx, 'FIVE DAWNS — YOU ENDURED', [
      'The valley is yours again. The hounds keep their distance now.',
      `Gathered ${game.player.gathered} · built ${game.player.built} · ${game.player.kills} hounds felled.`,
      'Press R to play the valley again',
    ], '#ffd94d');
  }
}

function drawWorldFrame(ctx, game) {
  const cam = game.camera;
  drawTerrain(ctx, cam, game);
  drawTuftsAndFlowers(ctx, cam, game);
  drawDrops(ctx, cam, game);
  // Everything standing in the world, drawn back to front by its feet.
  const drawables = [];
  for (const t of game.world.trees) drawables.push({ y: t.y, fn: () => drawTree(ctx, t.x - cam.x, t.y - cam.y, t, game.time) });
  for (const r of game.world.rocks) drawables.push({ y: r.y, fn: () => drawRock(ctx, r.x - cam.x, r.y - cam.y, r) });
  for (const b of game.world.bushes) drawables.push({ y: b.y, fn: () => drawBush(ctx, b.x - cam.x, b.y - cam.y, b, game.time) });
  for (const f of game.world.campfires) drawables.push({ y: f.y, fn: () => drawCampfire(ctx, f.x - cam.x, f.y - cam.y, f, game.time) });
  for (const f of game.world.fences) drawables.push({ y: f.y, fn: () => drawFence(ctx, f.x - cam.x, f.y - cam.y) });
  for (const h of game.hounds) {
    if (h.hp > 0) drawables.push({ y: h.y, fn: () => drawHound(ctx, h.x - cam.x, h.y - cam.y, h, game.time) });
  }
  drawables.push({ y: game.player.y, fn: () => drawPlayer(ctx, game.player.x - cam.x, game.player.y - cam.y, game.player, game.time) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.fn();
  drawFloaters(ctx, cam, game);
  drawWeather(ctx, game);
  drawNight(ctx, game);
}
