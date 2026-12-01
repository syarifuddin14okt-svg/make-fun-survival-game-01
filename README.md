# Emberhollow — Survive the Long Night

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/syarifuddin14okt-svg/make-fun-survival-game-01/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/syarifuddin14okt-svg/make-fun-survival-game-01/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

A complete 2D survival game that plays offline in a desktop browser from static files.
You are Wren, warden of a valley the night owns. Gather wood, stone and berries by
day, build a campfire before dark, and survive the gloomhounds that hunt at night.
Endure five nights to win.

## How to play

- **WASD / arrows** — walk
- **Space** (or mouse click) — swing the hatchet: chop pines, mine rocks, fight hounds
- **E** — pick berries off a bush
- **F** — eat a berry (restores hunger and a little health)
- **C** — build a campfire (5 wood + 3 stone): light, warmth, and a wall the hounds will not cross
- **V** — build a spike fence (6 wood)
- **P** — pause · **M** — mute · **R** — restart after the end

## The rules that matter

- **Hunger** drains all the time. An empty belly drains health. Berries are the only food.
- **Night** brings gloomhounds. They chase you, but they will not step into a campfire's light.
- **Fire heals**: standing by a campfire slowly restores health.
- **Fangs**: a slain hound drops a fang — proof of the night you survived.
- **Win**: live to see the dawn of day 6. **Lose**: fall to hunger or to the hounds.

## Run it locally

```
node serve.ts            # serves game/ at http://localhost:8080
```

## Hand it in

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` with the vendored `vendor/makefun-game.ts` library.

## Layout

- `game/index.html` — the page; everything else is drawn on one canvas
- `game/src/config.js` — every tuning number in one place
- `game/src/random.js` — the seeded generator (one seed, one valley)
- `game/src/world.js` — the valley: pines, rocks, bushes, the pond, what gets built
- `game/src/player.js` — Wren: walking, the hatchet, berries, eating, building
- `game/src/hounds.js` — the gloomhounds and the night hunt
- `game/src/render.js` — the painted world, the night and its firelight, the HUD
- `game/src/audio.js` — every sound synthesized with Web Audio; no audio files
- `game/src/shots.js` — the four screenshot scenes, staged from real game state
- `game/src/main.js` — the loop, the input, the screens
- `screenshots/` — four real renders of the game's own code
- `test-headless.mjs` — the headless play-test: plays the game, takes the screenshots,
  and checks the dossier reproduces byte for byte

## License

MIT — see `LICENSE`.
