// The world: a tile-free clearing with trees, rocks, berry bushes and grass to gather,
// buildings the player raises, wolves that hunt at night, and a day/night clock. One fixed
// step advances everything; the renderer and the screenshot autopilot both drive it through
// step(), so a screenshot is a real game state, never a staged picture.

import {
  BUILD_COST, BUILD_RADIUS, DAY_LENGTH, FIRE_LIGHT, FOOD, PHASE, PLAYER, RESOURCE,
  SCATTER, WIN_DAYS, WOLF, WORLD,
} from './config.js';
import { createRandom } from './random.js';

export const EVENT_HIT = 1;
export const EVENT_GATHER = 2;
export const EVENT_BUILD = 4;
export const EVENT_KILL = 8;
export const EVENT_OVER = 16;
export const EVENT_WIN = 32;
export const EVENT_DAY = 64;
export const EVENT_EAT = 128;

const KIND_TREE = 'tree';
const KIND_ROCK = 'rock';
const KIND_BUSH = 'bush';
const KIND_GRASS = 'grass';

function dayFraction(time) {
  return (time % DAY_LENGTH) / DAY_LENGTH;
}

export function phaseOf(time) {
  const f = dayFraction(time);
  if (f < PHASE.duskStart) return 'day';
  if (f < PHASE.nightStart) return 'dusk';
  if (f < PHASE.dawnStart) return 'night';
  return 'dawn';
}

/** Darkness 0 (noon) to 1 (midnight) for the renderer. */
export function darknessOf(time) {
  const f = dayFraction(time);
  if (f < PHASE.duskStart) return 0;
  if (f < PHASE.nightStart) return (f - PHASE.duskStart) / (PHASE.nightStart - PHASE.duskStart) * 0.85;
  if (f < PHASE.dawnStart) return 0.85;
  return 0.85 * (1 - (f - PHASE.dawnStart) / (1 - PHASE.dawnStart));
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createWorld(seed) {
  const state = {
    seed,
    time: 0,
    day: 1,
    over: false,
    won: false,
    player: null,
    resources: [],
    wolves: [],
    buildings: [],
    flowers: [],
    pond: null,
    messages: [],
    stats: { gathered: 0, built: 0, kills: 0, eaten: 0 },
    nightSpawnedForDay: 0,
    swingT: 0,
    biteFlash: 0,
  };

  function scatter(rng) {
    const cx = WORLD.width / 2;
    const cy = WORLD.height / 2;
    const placed = [];
    function farFromOthers(x, y, minGap) {
      for (const p of placed) if (dist(x, y, p.x, p.y) < minGap) return false;
      return dist(x, y, cx, cy) > 170;
    }
    function place(kind, count, minGap) {
      let made = 0;
      let tries = 0;
      while (made < count && tries < count * 40) {
        tries += 1;
        const x = rng.range(60, WORLD.width - 60);
        const y = rng.range(60, WORLD.height - 60);
        if (!farFromOthers(x, y, minGap)) continue;
        const def = RESOURCE[kind];
        placed.push({ x, y });
        state.resources.push({
          kind, x, y, hits: def.hits, maxHits: def.hits,
          radius: def.radius, sway: rng.range(0, Math.PI * 2), shade: rng.next(),
        });
        made += 1;
      }
    }
    place(KIND_TREE, SCATTER.tree, 74);
    place(KIND_ROCK, SCATTER.rock, 64);
    place(KIND_BUSH, SCATTER.bush, 70);
    place(KIND_GRASS, SCATTER.grass, 44);
    for (let i = 0; i < SCATTER.flower; i += 1) {
      state.flowers.push({
        x: rng.range(40, WORLD.width - 40), y: rng.range(40, WORLD.height - 40),
        hue: rng.pick(['#e8e06a', '#e87ab0', '#f4f4f4', '#c98ae8']),
      });
    }
    state.pond = { x: cx + 620, y: cy - 480, rx: 190, ry: 120 };
  }

  function reset() {
    const rng = createRandom(state.seed);
    state.time = 0;
    state.day = 1;
    state.over = false;
    state.won = false;
    state.resources = [];
    state.wolves = [];
    state.buildings = [];
    state.flowers = [];
    state.messages = [];
    state.stats = { gathered: 0, built: 0, kills: 0, eaten: 0 };
    state.nightSpawnedForDay = 0;
    state.swingT = 0;
    state.gatherT = 0;
    state.biteFlash = 0;
    state.player = {
      x: WORLD.width / 2, y: WORLD.height / 2,
      facing: -Math.PI / 2, moving: false,
      health: PLAYER.maxHealth, hunger: PLAYER.maxHunger,
      selected: 0, swinging: 0,
      inv: { wood: 0, stone: 0, berries: 2, fibre: 0, meat: 0, torch: 1 },
    };
    scatter(rng);
  }

  function say(x, y, text, color) {
    state.messages.push({ x, y, text, color: color || '#f4ead2', t: 0 });
    if (state.messages.length > 12) state.messages.shift();
  }

  function nearestFire(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const b of state.buildings) {
      if (b.kind !== 'fire') continue;
      const d = dist(x, y, b.x, b.y);
      if (d < bestD) { bestD = d; best = b; }
    }
    return best === null ? null : { building: best, distance: bestD };
  }

  function spawnWolves(day) {
    const p = state.player;
    const count = 1 + day;
    const rng = createRandom(state.seed * 31 + day * 7919 + Math.floor(state.time));
    for (let i = 0; i < count; i += 1) {
      const angle = rng.range(0, Math.PI * 2);
      const d = WOLF.spawnDistance;
      state.wolves.push({
        x: Math.max(40, Math.min(WORLD.width - 40, p.x + Math.cos(angle) * d)),
        y: Math.max(40, Math.min(WORLD.height - 40, p.y + Math.sin(angle) * d)),
        hp: WOLF.hp, biteT: rng.range(0, 0.5), growlT: 0, angle,
      });
    }
    say(p.x, p.y - 40, day === 1 ? 'Night falls — wolves are near!' : `Night ${day} — wolves are near!`, '#ffb02e');
  }

  function collide(x, y) {
    const p = state.player;
    for (const r of state.resources) {
      if (r.kind === KIND_GRASS || r.kind === KIND_BUSH) continue;
      const d = dist(x, y, r.x, r.y);
      const min = r.radius + PLAYER.radius - 6;
      if (d < min && d > 0.01) {
        const push = (min - d) / d;
        x += (x - r.x) * push;
        y += (y - r.y) * push;
      }
    }
    for (const b of state.buildings) {
      if (b.kind === 'fire') continue;
      const rr = BUILD_RADIUS[b.kind] || 26;
      const d = dist(x, y, b.x, b.y);
      const min = rr + PLAYER.radius - 8;
      if (d < min && d > 0.01) {
        const push = (min - d) / d;
        x += (x - b.x) * push;
        y += (y - b.y) * push;
      }
    }
    x = Math.max(PLAYER.radius, Math.min(WORLD.width - PLAYER.radius, x));
    y = Math.max(PLAYER.radius, Math.min(WORLD.height - PLAYER.radius, y));
    return { x, y };
  }

  function nearestResource(maxRange) {
    const p = state.player;
    let best = null;
    let bestD = Infinity;
    for (const r of state.resources) {
      const d = dist(p.x, p.y, r.x, r.y);
      if (d < maxRange && d < bestD) { bestD = d; best = r; }
    }
    return best === null ? null : { resource: best, distance: bestD };
  }

  function gather() {
    if (state.gatherT > 0) return 0;
    const found = nearestResource(PLAYER.gatherRange);
    if (!found) return 0;
    state.gatherT = 0.45;
    const r = found.resource;
    const def = RESOURCE[r.kind];
    r.hits -= 1;
    state.player.inv[def.item] += def.yield;
    state.stats.gathered += def.yield;
    const names = { tree: 'Wood', rock: 'Stone', bush: 'Berries', grass: 'Fibre' };
    say(r.x, r.y - 26, `+${def.yield} ${names[r.kind]}`, '#ffe9a8');
    if (r.hits <= 0) {
      state.resources.splice(state.resources.indexOf(r), 1);
      say(r.x, r.y - 44, r.kind === 'tree' ? 'Tree felled!' : r.kind === 'rock' ? 'Rock broken!' : 'Picked clean!', '#c9bd9a');
    }
    return EVENT_GATHER;
  }

  function swing() {
    const p = state.player;
    if (state.swingT > 0) return 0;
    state.swingT = PLAYER.swingCooldown;
    p.swinging = 0.22;
    let events = 0;
    for (const w of [...state.wolves]) {
      const d = dist(p.x, p.y, w.x, w.y);
      if (d > PLAYER.swingRange) continue;
      const ang = Math.atan2(w.y - p.y, w.x - p.x);
      let diff = Math.abs(ang - p.facing);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff > 1.2 && d > 60) continue;
      w.hp -= PLAYER.swingDamage;
      say(w.x, w.y - 22, `-${PLAYER.swingDamage}`, '#ff9a7a');
      if (w.hp <= 0) {
        state.wolves.splice(state.wolves.indexOf(w), 1);
        state.stats.kills += 1;
        p.inv.meat += 2;
        say(w.x, w.y - 40, 'Wolf down! +2 Meat', '#ffe9a8');
        events |= EVENT_KILL;
      }
    }
    return events;
  }

  function eat() {
    const p = state.player;
    const slots = ['wood', 'stone', 'berries', 'fibre', 'meat', 'torch'];
    const item = slots[p.selected];
    if (item !== 'berries' && item !== 'meat') return 0;
    if (p.inv[item] <= 0) return 0;
    const food = FOOD[item];
    p.inv[item] -= 1;
    p.hunger = Math.min(PLAYER.maxHunger, p.hunger + food.hunger);
    p.health = Math.min(PLAYER.maxHealth, p.health + food.health);
    state.stats.eaten += 1;
    say(p.x, p.y - 34, item === 'berries' ? 'Ate berries (+18 hunger)' : 'Ate cooked meat (+45 hunger)', '#a8e07a');
    return EVENT_EAT;
  }

  function canAfford(kind) {
    const cost = BUILD_COST[kind];
    const inv = state.player.inv;
    return Object.entries(cost).every(([item, n]) => inv[item] >= n);
  }

  function place(kind, x, y) {
    const p = state.player;
    if (!BUILD_COST[kind]) return 0;
    if (!canAfford(kind)) {
      const cost = BUILD_COST[kind];
      const missing = Object.entries(cost).filter(([item, n]) => p.inv[item] < n)
        .map(([item, n]) => `${n - p.inv[item]} ${item}`).join(', ');
      say(p.x, p.y - 34, `Need more: ${missing}`, '#ff9a7a');
      return 0;
    }
    if (dist(p.x, p.y, x, y) > 190) {
      say(p.x, p.y - 34, 'Too far to build there', '#ff9a7a');
      return 0;
    }
    for (const r of state.resources) {
      if (dist(x, y, r.x, r.y) < r.radius + 30) {
        say(p.x, p.y - 34, 'Blocked — clear the spot first', '#ff9a7a');
        return 0;
      }
    }
    for (const b of state.buildings) {
      if (dist(x, y, b.x, b.y) < 70) {
        say(p.x, p.y - 34, 'Too close to another building', '#ff9a7a');
        return 0;
      }
    }
    const cost = BUILD_COST[kind];
    for (const [item, n] of Object.entries(cost)) p.inv[item] -= n;
    state.buildings.push({ kind, x, y, lit: kind === 'fire', flicker: (((x * 7 + y * 13) % 100) / 10) });
    state.stats.built += 1;
    const names = { fire: 'Campfire built — wolves fear its light', wall: 'Wooden wall raised', bench: 'Workbench built' };
    say(x, y - 34, names[kind], '#ffe9a8');
    return EVENT_BUILD;
  }

  function step(dt, input) {
    if (state.over || state.won) return 0;
    let events = 0;
    const p = state.player;
    const beforePhase = phaseOf(state.time);
    state.time += dt;
    const afterPhase = phaseOf(state.time);
    const newDay = Math.floor(state.time / DAY_LENGTH) + 1;
    if (newDay !== state.day) {
      state.day = newDay;
      events |= EVENT_DAY;
      if (newDay <= WIN_DAYS) say(p.x, p.y - 40, `Day ${newDay} — survive until dawn of day ${WIN_DAYS + 1}`, '#f4ead2');
    }
    if (state.time >= WIN_DAYS * DAY_LENGTH) {
      state.won = true;
      return events | EVENT_WIN;
    }
    // Nightfall spawns the wolves; dawn sends them running.
    if (beforePhase !== 'night' && afterPhase === 'night' && state.nightSpawnedForDay !== state.day) {
      state.nightSpawnedForDay = state.day;
      spawnWolves(state.day);
    }
    if (beforePhase === 'night' && afterPhase !== 'night') {
      state.wolves = [];
    }

    // Movement: keyboard vector, or a click-to-move target.
    let mx = input.mx || 0;
    let my = input.my || 0;
    if (input.tx !== undefined && input.ty !== undefined) {
      const d = dist(p.x, p.y, input.tx, input.ty);
      if (d > 10) {
        mx = (input.tx - p.x) / d;
        my = (input.ty - p.y) / d;
      } else {
        input.tx = undefined;
        input.ty = undefined;
      }
    }
    const len = Math.hypot(mx, my);
    p.moving = len > 0.01;
    if (p.moving) {
      mx /= len;
      my /= len;
      p.facing = Math.atan2(my, mx);
      const next = collide(p.x + mx * PLAYER.speed * dt, p.y + my * PLAYER.speed * dt);
      p.x = next.x;
      p.y = next.y;
    }

    if (input.select !== undefined && input.select !== null) {
      p.selected = Math.max(0, Math.min(5, input.select));
    }
    if (input.interact) events |= gather();
    if (input.attack) events |= swing();
    if (input.eat) events |= eat();
    if (input.place) events |= place(input.place, input.placeX, input.placeY);

    // Hunger, starvation, and the campfire's warmth.
    p.hunger = Math.max(0, p.hunger - PLAYER.hungerDrain * dt);
    if (p.hunger <= 0) {
      p.health -= PLAYER.starveDrain * dt;
      if (Math.floor(state.time * 2) !== Math.floor((state.time - dt) * 2)) {
        say(p.x, p.y - 34, 'Starving!', '#ff9a7a');
      }
    }
    const fire = nearestFire(p.x, p.y);
    if (fire && fire.distance < FIRE_LIGHT) p.health = Math.min(PLAYER.maxHealth, p.health + PLAYER.fireHeal * dt);

    // Wolves hunt.
    for (const w of state.wolves) {
      w.biteT -= dt;
      w.growlT -= dt;
      const d = dist(w.x, w.y, p.x, p.y);
      const nearFire = fire && dist(w.x, w.y, fire.building.x, fire.building.y) < WOLF.fireFear;
      let tx = p.x;
      let ty = p.y;
      if (nearFire) {
        // Circle the firelight, afraid to step in.
        const ang = Math.atan2(w.y - fire.building.y, w.x - fire.building.x) + dt * 0.7;
        tx = fire.building.x + Math.cos(ang) * (WOLF.fireFear + 10);
        ty = fire.building.y + Math.sin(ang) * (WOLF.fireFear + 10);
      }
      const wd = dist(w.x, w.y, tx, ty);
      if (wd > 4) {
        const sp = nearFire ? WOLF.speed * 0.8 : WOLF.speed;
        w.x += ((tx - w.x) / wd) * sp * dt;
        w.y += ((ty - w.y) / wd) * sp * dt;
        w.angle = Math.atan2(ty - w.y, tx - w.x);
      }
      if (d < WOLF.biteRange && w.biteT <= 0) {
        w.biteT = WOLF.biteCooldown;
        p.health -= WOLF.biteDamage;
        state.biteFlash = 0.35;
        say(p.x, p.y - 34, `Wolf bite! -${WOLF.biteDamage}`, '#ff6a5a');
        events |= EVENT_HIT;
      }
      if (d < 260 && w.growlT <= 0) w.growlT = 2.5;
    }

    if (state.swingT > 0) state.swingT -= dt;
    if (state.gatherT > 0) state.gatherT -= dt;
    if (p.swinging > 0) p.swinging -= dt;
    if (state.biteFlash > 0) state.biteFlash -= dt;
    for (const m of state.messages) m.t += dt;
    state.messages = state.messages.filter((m) => m.t < 2.2);

    if (p.health <= 0) {
      p.health = 0;
      state.over = true;
      events |= EVENT_OVER;
    }
    return events;
  }

  reset();
  return {
    state,
    reset,
    step,
    phaseOf: () => phaseOf(state.time),
    darknessOf: () => darknessOf(state.time),
    dayFraction: () => dayFraction(state.time),
    nearestFire,
    canAfford,
  };
}
