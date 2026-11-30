# Emberwood — Survive 3 Days

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/s8fr2hf/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/s8fr2hf/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

**Emberwood** is a 2D top-down survival game: you wake in a forest clearing with
nothing but an axe and a torch. Gather wood, stone, berries and fibre, raise a
campfire before nightfall — its light is the only thing the wolves fear — build
walls and a workbench, eat to keep your hunger up, and survive 3 days and nights.
Dawn of day 4 is yours if you make it.

## What it is

- **A real day/night cycle** (`game/src/world.js`): the sun arcs across the sky,
  dusk falls, and night brings real darkness — cut only by campfire light and
  your torch. Wolves spawn at nightfall and hunt you until dawn.
- **Gathering that leads to building**: chop trees, mine rocks, pick berries,
  cut fibre. A campfire costs wood and stone; walls cost wood; a workbench
  costs wood, stone and fibre. Wolves will not step into firelight.
- **Health and hunger, always on screen**: hunger drains all day; starving
  drains health; standing in campfire light slowly heals. Berries and wolf
  meat (press Q to eat the selected food) keep you going.
- **A threat you can fight or flee from**: swing the axe (Space or click a
  wolf) to fell wolves for meat, or fall back to the fire and let them circle
  outside its light.
- **A goal with an ending**: survive to the dawn of day 4 to win; health or
  hunger at zero ends the run. Your best run is remembered in the browser.
- **Synthesised sound, no files** (`game/src/audio.js`): chops, pickups,
  growls and a dawn chime, all WebAudio.

## Controls

- **WASD / arrows** — move
- **E** — gather the nearest tree, rock, bush or grass
- **Click** — walk to a spot; click a resource to gather it, a wolf to fight it
- **Space** — swing the axe
- **1–6** — pick a hotbar slot (wood, stone, berries, fibre, meat, torch)
- **Q** — eat the selected food (berries / meat)
- **B** — build menu (1 campfire, 2 wall, 3 workbench; click a spot to place)
- **P / Esc** — pause

## Run it

```sh
node serve.ts
```

Then open <http://localhost:8080> in a desktop browser. No build step, no
network requests — everything the game loads lives under `game/`.

Deterministic screenshot scenes: open `?shot=day&seed=1`, `?shot=night&seed=1`,
`?shot=build&seed=1` or `?shot=survive&seed=1` — each plays the real rules
forward from a fixed seed with an autopilot and paints the result.

---

Built for the make.fun bounty
[best-survival-game-20261130-2200](https://make.fun/bounty/best-survival-game-20261130-2200?ref=hwnj64tj).
