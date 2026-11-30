// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between five screens: title, play, paused, game over and win.
//
// ?seed=N fixes the world. ?shot=day|night|build|survive (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createWorld, EVENT_BUILD, EVENT_DAY, EVENT_EAT, EVENT_GATHER, EVENT_HIT, EVENT_KILL, EVENT_OVER, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';
import { sfx, unlockAudio } from './audio.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, false, null);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (sx, sy) => renderer.toWorld(sx, sy));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let buildOpen = false;
  let buildKind = 'fire';
  let moveTarget = null;
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    moveTarget = null;
    buildOpen = false;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Gather wood and stone, build a campfire before nightfall, survive 3 days.');
  }

  function daysSurvived() {
    return world.state.won ? 3 : Math.max(0, world.state.day - 1);
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    const days = daysSurvived();
    if (days > best) {
      best = days;
      saveBest(best);
    }
    announce(won ? `You survived 3 days! Best ${best}.` : `Game over on day ${world.state.day}. Best ${best} days.`);
    if (won) sfx.win();
    else sfx.lose();
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM) {
      unlockAudio();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) startGame();
      else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    } else if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
  }

  function handleClick() {
    const click = input.takeClick();
    if (!click) return;
    unlockAudio();
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) {
      startGame();
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const w = input.mouseWorld();
    if (!w) return;
    const p = world.state.player;
    if (buildOpen) {
      // A click in build mode places the chosen building.
      const before = world.state.stats.built;
      world.step(0, { mx: 0, my: 0, place: buildKind, placeX: w.x, placeY: w.y });
      if (world.state.stats.built > before) {
        sfx.build();
        buildOpen = false;
      }
      return;
    }
    // Click a wolf close by to swing at it; click a resource to walk over and gather it;
    // click empty ground to walk there.
    const wolf = world.state.wolves.find((v) => Math.hypot(v.x - w.x, v.y - w.y) < 30);
    if (wolf) {
      moveTarget = { x: wolf.x, y: wolf.y };
      return;
    }
    const res = world.state.resources.find((r) => Math.hypot(r.x - w.x, r.y - w.y) < r.radius + 14);
    if (res) {
      moveTarget = { x: res.x, y: res.y };
      return;
    }
    moveTarget = { x: w.x, y: w.y };
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { mx: 0, my: 0 });
      return;
    }
    const dir = input.direction();
    const stepInput = {
      mx: dir.x,
      my: dir.y,
      interact: input.gatherPressed(),
      attack: input.swingPressed(),
      eat: input.eatPressed(),
      select: input.slotPressed(),
    };
    if (input.buildPressed()) {
      buildOpen = !buildOpen;
      buildKind = 'fire';
      announce(buildOpen ? 'Build menu open. 1 campfire, 2 wall, 3 workbench.' : 'Build menu closed.');
    }
    if (buildOpen) {
      const kind = input.buildKindPressed();
      if (kind) buildKind = kind;
    }
    if (moveTarget) {
      const p = world.state.player;
      const d = Math.hypot(moveTarget.x - p.x, moveTarget.y - p.y);
      if (d < 14) moveTarget = null;
      else {
        stepInput.tx = moveTarget.x;
        stepInput.ty = moveTarget.y;
        // Auto-gather a resource we walked up to, auto-swing at a wolf in reach.
        const res = world.state.resources.find((r) => Math.hypot(r.x - p.x, r.y - p.y) < 95);
        if (res && Math.hypot(res.x - moveTarget.x, res.y - moveTarget.y) < 40) stepInput.interact = true;
        const wolf = world.state.wolves.find((v) => Math.hypot(v.x - p.x, v.y - p.y) < 100);
        if (wolf) stepInput.attack = true;
      }
    }
    const events = world.step(STEP, stepInput);
    if (events & EVENT_HIT) {
      sfx.hit();
      announce(`Wolf bite! Health ${Math.ceil(world.state.player.health)}.`);
    }
    if (events & EVENT_GATHER) sfx.chop();
    if (events & EVENT_BUILD) sfx.build();
    if (events & EVENT_KILL) {
      sfx.wolfDie();
      announce('Wolf felled. +2 meat.');
    }
    if (events & EVENT_EAT) sfx.eat();
    if (events & EVENT_DAY) {
      sfx.dawn();
      announce(`Day ${world.state.day}.`);
    }
    if (events & EVENT_OVER) endGame(false);
    else if (events & EVENT_WIN) endGame(true);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handleClick();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, buildOpen, buildKind);
  }

  // Leaving the tab pauses a running game rather than letting wolves bite unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberwood survival. Press Space or click to start. Gather, build a campfire before night, survive 3 days.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
