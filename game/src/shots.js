// The screenshot scenes behind ?shot=day|night|build|survive. Each one plays the real rules
// forward from a fresh world for a fixed amount of game time, steered by a simple autopilot
// (gather by day, build a campfire before dark, stand in its light at night and swing at
// wolves, eat when hungry), so the frame is what a short game really looks like and the same
// seed always gives the same frame.

import { DAY_LENGTH, PLAYER, STEP, WIN_DAYS, WORLD } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const SAMPLE = STEP;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/**
 * One autopilot brain, used by every shot. It returns the same input object world.step()
 * takes from the keyboard/mouse, so the scenes are real play.
 */
function createPilot(world) {
  const state = world.state;
  let stuckT = 0;
  let lastX = 0;
  let lastY = 0;
  let sidestepT = 0;
  let sidestepX = 0;
  let sidestepY = 0;

  function nearestResource(kind) {
    const p = state.player;
    let best = null;
    let bestD = Infinity;
    for (const r of state.resources) {
      if (kind && r.kind !== kind) continue;
      const d = dist(p.x, p.y, r.x, r.y);
      if (d < bestD) { bestD = d; best = r; }
    }
    return best === null ? null : { resource: best, distance: bestD };
  }

  function hasBuilding(kind) {
    return state.buildings.some((b) => b.kind === kind);
  }

  function countBuilding(kind) {
    return state.buildings.filter((b) => b.kind === kind).length;
  }

  function firePos() {
    const fire = state.buildings.find((b) => b.kind === 'fire');
    return fire ? { x: fire.x, y: fire.y } : null;
  }

  function nearestWolf() {
    const p = state.player;
    let best = null;
    let bestD = Infinity;
    for (const w of state.wolves) {
      const d = dist(p.x, p.y, w.x, w.y);
      if (d < bestD) { bestD = d; best = w; }
    }
    return best === null ? null : { wolf: best, distance: bestD };
  }

  function plan() {
    const p = state.player;
    const input = { mx: 0, my: 0, interact: false, attack: false, eat: false, place: null, select: null };
    const phase = world.phaseOf();
    const fire = firePos();

    // Eat when hungry and food is at hand.
    if (p.hunger < 50) {
      if (p.inv.berries > 0) { input.select = 2; input.eat = true; return input; }
      if (p.inv.meat > 0) { input.select = 4; input.eat = true; return input; }
    }

    // At night, stand in the campfire's light and swing at any wolf that comes close.
    if ((phase === 'night' || phase === 'dusk') && fire) {
      const wolf = nearestWolf();
      if (wolf && wolf.distance < PLAYER.swingRange) {
        input.tx = wolf.wolf.x;
        input.ty = wolf.wolf.y;
        input.attack = true;
        return input;
      }
      const d = dist(p.x, p.y, fire.x + 46, fire.y + 30);
      if (d > 12) {
        input.tx = fire.x + 46;
        input.ty = fire.y + 30;
      }
      return input;
    }

    // Daytime: build the camp first, then keep gathering. When a building is affordable,
    // walk to its spot first — placing only works up close.
    function placeAt(kind, x, y) {
      const input = { mx: 0, my: 0, interact: false, attack: false, eat: false, place: null, select: null };
      if (dist(p.x, p.y, x, y) > 140) {
        input.tx = x;
        input.ty = y;
      } else {
        input.place = kind;
        input.placeX = x;
        input.placeY = y;
      }
      return input;
    }
    const wantFire = !hasBuilding('fire');
    const wantWalls = countBuilding('wall') < 2;
    const wantBench = !hasBuilding('bench');
    if (wantFire && p.inv.wood >= 5 && p.inv.stone >= 3) {
      return placeAt('fire', WORLD.width / 2 + 80, WORLD.height / 2 + 40);
    }
    if (!wantFire && wantWalls && p.inv.wood >= 4) {
      const fireAt = firePos();
      const side = countBuilding('wall') === 0 ? -80 : 80;
      return placeAt('wall', fireAt.x + side, fireAt.y - 70);
    }
    if (!wantFire && !wantWalls && wantBench && p.inv.wood >= 6 && p.inv.stone >= 4 && p.inv.fibre >= 2) {
      const fireAt = firePos();
      return placeAt('bench', fireAt.x, fireAt.y + 90);
    }

    // Gather what is needed most.
    const woodTarget = wantFire ? 5 : wantWalls || wantBench ? 16 : 10;
    const stoneTarget = wantFire ? 3 : wantBench ? 8 : 5;
    let kind = null;
    if (p.inv.wood < woodTarget) kind = 'tree';
    else if (p.inv.stone < stoneTarget) kind = 'rock';
    else if (p.inv.berries < 6) kind = 'bush';
    else if (p.inv.fibre < 2) kind = 'grass';
    else if (p.inv.wood < 20) kind = 'tree';
    else {
      // Stocked: rest near camp (or where we stand) until night or a need arises.
      const fireAt = firePos();
      if (fireAt && dist(p.x, p.y, fireAt.x + 46, fireAt.y + 30) > 12) {
        input.tx = fireAt.x + 46;
        input.ty = fireAt.y + 30;
      }
      return input;
    }
    const found = nearestResource(kind);
    if (!found) return input;
    if (found.distance < PLAYER.gatherRange - 12) {
      input.interact = true;
    } else {
      input.tx = found.resource.x;
      input.ty = found.resource.y;
    }
    return input;
  }

  function next() {
    const input = plan();
    // Stuck? Sidestep around whatever is in the way for a moment.
    const p = state.player;
    if (input.tx !== undefined) {
      if (sidestepT > 0) {
        sidestepT -= 1;
        input.tx = sidestepX;
        input.ty = sidestepY;
      } else if (dist(p.x, p.y, lastX, lastY) < 1.5) {
        stuckT += 1;
        if (stuckT > 45) {
          stuckT = 0;
          sidestepT = 40;
          const dx = input.tx - p.x;
          const dy = input.ty - p.y;
          const len = Math.hypot(dx, dy) || 1;
          sidestepX = p.x + (-dy / len) * 130;
          sidestepY = p.y + (dx / len) * 130;
          input.tx = sidestepX;
          input.ty = sidestepY;
        }
      } else {
        stuckT = 0;
      }
      lastX = p.x;
      lastY = p.y;
    }
    return input;
  }

  return { next };
}

/**
 * Run the autopilot until `until(state)` is true or `maxSeconds` pass, then return the
 * screen to draw over the world and the days survived so far.
 */
function runUntil(world, until, maxSeconds) {
  const pilot = createPilot(world);
  const limit = Math.floor(maxSeconds / SAMPLE);
  for (let i = 0; i < limit; i += 1) {
    if (world.state.won || world.state.over) break;
    if (until(world.state)) break;
    world.step(SAMPLE, pilot.next());
  }
  const best = world.state.won ? WIN_DAYS : Math.max(0, world.state.day - 1);
  if (world.state.won) return { screen: SCREEN_WIN, best };
  if (world.state.over) return { screen: SCREEN_OVER, best };
  return { screen: SCREEN_PLAY, best };
}

/**
 * Set `world` to the named scene (day, night, build or survive; any other name is day).
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'night') {
    // Gather, build a fire, then stand in its light while the wolves circle.
    return runUntil(world, (s) => s.time >= 100, 130);
  }
  if (name === 'build') {
    // A full camp — fire, two walls and a workbench — on the morning of day 2.
    return runUntil(world, (s) => {
      const has = (k) => s.buildings.some((b) => b.kind === k);
      return has('fire') && s.buildings.filter((b) => b.kind === 'wall').length >= 2 && has('bench')
        && world.phaseOf() === 'day' && s.time > DAY_LENGTH;
    }, 260);
  }
  if (name === 'survive') {
    // All three days, through the nights, to the dawn of day 4.
    return runUntil(world, (s) => s.won, WIN_DAYS * DAY_LENGTH + 10);
  }
  // Day: morning light, the player right beside a tree, mid-chop, pockets filling.
  return runUntil(world, (s) => s.time >= 8 && s.resources.some((r) => r.kind === 'tree'
    && Math.hypot(r.x - s.player.x, r.y - s.player.y) < PLAYER.gatherRange), 30);
}

export { SCREEN_TITLE };
