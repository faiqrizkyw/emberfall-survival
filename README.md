# Emberfall — Survive the Rustjacks

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/faiqrizkyw/emberfall-survival/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/faiqrizkyw/emberfall-survival/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

Emberfall is an original first-person survival shooter. You are Rin, a salvager in a vale overrun by Rustjacks — feral scrap-jackals with ember eyes, built from the machine storm's junk. Gather wood, stone and scrap by day, eat berries to stay fed, build campfires, barricades and snares, and hold the fire through five nights of hunting packs. A full day/night cycle, weather, hunger and health, a living map that regrows each dawn, and a local two-player duel on one keyboard (WASD + mouse vs arrows + /).

No build step, no network: open it in desktop Chrome and survive.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in desktop Chrome.

## Controls

| | Move | Look | Shoot | Gather | Eat | Craft bolts | Build | Run |
|---|---|---|---|---|---|---|---|---|
| Survival — Rin | WASD | Mouse (click to lock) | Click | E | F | T | B, then 1/2/3 + click | Shift |
| Duel P1 — Rin | WASD | Mouse | Click | — | — | — | — | — |
| Duel P2 — Ash | Arrow keys | Arrow ←/→ turn | / | — | — | — | — | — |

P pauses, M mutes, 2 starts the duel from the title screen.

## How it is built

- `game/index.html` + `game/style.css` — the page and its HUD chrome.
- `game/src/config.js` — every tuning number: day/night, waves, gathering, building, the rifle.
- `game/src/random.js` — a seeded generator, so a screenshot seed grows the same vale.
- `game/src/audio.js` — every sound synthesized with WebAudio; no audio files.
- `game/src/world.js` — the vale: map, day/night, rain, nodes that regrow at dawn, buildables.
- `game/src/enemies.js` — Rustjack AI: hunting, campfire keep-out, barricade chewing, snare trips, night waves.
- `game/src/player.js` — movement, hunger and health, gathering, crafting, eating, building, the rifle.
- `game/src/render.js` — the raycasting first-person renderer: scrap-metal walls, procedural sprites, sun/moon/stars/rain, muzzle flash, the rifle and gloved hands.
- `game/src/hud.js` — health/hunger bars, day dial, inventory, build bar, minimap, Rin's portrait.
- `game/src/input.js` — keyboard, mouse and pointer lock, plus the duel's second player.
- `game/src/pvp.js` — the local two-player duel: first to five kills, respawns, split screen.
- `game/src/shots.js` — fixed scenes for the maker's screenshots, played through the real rules.
- `game/src/main.js` — boot, the fixed-step loop, title/pause/game-over/victory screens.
- `main.ts` — the entry program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=zbjspkgk&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
