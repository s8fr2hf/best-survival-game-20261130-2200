// Paints the world and the HUD on a 1280x720 logical canvas, scaled to the window.
// The camera follows the player; night is a darkness layer with light cut out around the
// player, the campfire and a held torch. Every number the player needs — health, hunger,
// day and time, inventory — is on screen at all times.

import { BUILD_COST, BUILD_RADIUS, DAY_LENGTH, FIRE_LIGHT, FONT, PALETTE, PHASE, SLOTS, SLOT_LABEL, TORCH_LIGHT, VIEW, WIN_DAYS, WOLF, WORLD } from './config.js';
import { darknessOf } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

/** Deterministic speckles: the same tile always looks the same. */
function hash(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return (((h ^ (h >> 16)) >>> 0) % 1000) / 1000;
}

const TILE = 64;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const darkLayer = document.createElement('canvas');
  darkLayer.width = VIEW.width;
  darkLayer.height = VIEW.height;
  const darkCtx = darkLayer.getContext('2d');
  let cam = { x: 0, y: 0 };
  let scale = 1;

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
  }
  window.addEventListener('resize', resize);
  resize();

  function toScreen(wx, wy) {
    return { x: (wx - cam.x) * scale, y: (wy - cam.y) * scale };
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawGround(state) {
    const x0 = Math.max(0, Math.floor(cam.x / TILE) * TILE);
    const y0 = Math.max(0, Math.floor(cam.y / TILE) * TILE);
    const x1 = Math.min(WORLD.width, cam.x + VIEW.width + TILE);
    const y1 = Math.min(WORLD.height, cam.y + VIEW.height + TILE);
    for (let ty = y0; ty < y1; ty += TILE) {
      for (let tx = x0; tx < x1; tx += TILE) {
        const h = hash(tx / TILE, ty / TILE);
        ctx.fillStyle = h < 0.15 ? PALETTE.grassDry : PALETTE.grassDay;
        ctx.fillRect((tx - cam.x) * scale, (ty - cam.y) * scale, TILE * scale + 1, TILE * scale + 1);
        if (h > 0.9) {
          ctx.fillStyle = 'rgba(0,0,0,0.05)';
          ctx.fillRect((tx + 12 - cam.x) * scale, (ty + 20 - cam.y) * scale, 18 * scale, 10 * scale);
        }
      }
    }
    // The pond, north-east of camp.
    const pond = state.pond;
    const ps = toScreen(pond.x, pond.y);
    ctx.fillStyle = PALETTE.water;
    ctx.beginPath();
    ctx.ellipse(ps.x, ps.y, pond.rx * scale, pond.ry * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.ellipse(ps.x - pond.rx * 0.3, ps.y - pond.ry * 0.25, pond.rx * 0.42, pond.ry * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    // Flowers.
    for (const f of state.flowers) {
      const s = toScreen(f.x, f.y);
      if (s.x < -10 || s.x > VIEW.width * scale + 10 || s.y < -10 || s.y > VIEW.height * scale + 10) continue;
      ctx.fillStyle = f.hue;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 3 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
    // A dirt clearing where the player wakes.
    const cs = toScreen(WORLD.width / 2, WORLD.height / 2);
    ctx.fillStyle = 'rgba(138,107,74,0.35)';
    ctx.beginPath();
    ctx.ellipse(cs.x, cs.y, 72 * scale, 52 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawTree(r, time) {
    const s = toScreen(r.x, r.y);
    const sway = Math.sin(time * 1.4 + r.sway) * 3 * scale;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(s.x, s.y + 4 * scale, 20 * scale, 7 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.treeTrunk;
    ctx.fillRect((s.x - 5 * scale), (s.y - 26 * scale), 10 * scale, 30 * scale);
    const leaf = r.shade > 0.5 ? PALETTE.treeLeaf : PALETTE.treeLeaf2;
    ctx.fillStyle = leaf;
    ctx.beginPath();
    ctx.arc(s.x + sway - 12 * scale, s.y - 34 * scale, 18 * scale, 0, Math.PI * 2);
    ctx.arc(s.x + sway + 12 * scale, s.y - 34 * scale, 18 * scale, 0, Math.PI * 2);
    ctx.arc(s.x + sway, s.y - 48 * scale, 21 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.arc(s.x + sway - 6 * scale, s.y - 52 * scale, 9 * scale, 0, Math.PI * 2);
    ctx.fill();
    if (r.hits < r.maxHits) {
      ctx.fillStyle = '#f4ead2';
      ctx.font = `bold ${13 * scale}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`${r.hits}/${r.maxHits}`, s.x, s.y - 62 * scale);
    }
  }

  function drawRock(r) {
    const s = toScreen(r.x, r.y);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(s.x, s.y + 6 * scale, 20 * scale, 7 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.rock;
    ctx.beginPath();
    ctx.moveTo(s.x - 20 * scale, s.y + 8 * scale);
    ctx.lineTo(s.x - 14 * scale, s.y - 16 * scale);
    ctx.lineTo(s.x + 6 * scale, s.y - 22 * scale);
    ctx.lineTo(s.x + 20 * scale, s.y - 6 * scale);
    ctx.lineTo(s.x + 16 * scale, s.y + 10 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.rockDark;
    ctx.beginPath();
    ctx.moveTo(s.x - 6 * scale, s.y - 18 * scale);
    ctx.lineTo(s.x + 6 * scale, s.y - 22 * scale);
    ctx.lineTo(s.x + 12 * scale, s.y - 2 * scale);
    ctx.lineTo(s.x - 2 * scale, s.y - 4 * scale);
    ctx.closePath();
    ctx.fill();
    if (r.hits < r.maxHits) {
      ctx.fillStyle = '#f4ead2';
      ctx.font = `bold ${13 * scale}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`${r.hits}/${r.maxHits}`, s.x, s.y - 28 * scale);
    }
  }

  function drawBush(r) {
    const s = toScreen(r.x, r.y);
    ctx.fillStyle = PALETTE.bushLeaf;
    ctx.beginPath();
    ctx.arc(s.x - 10 * scale, s.y - 6 * scale, 13 * scale, 0, Math.PI * 2);
    ctx.arc(s.x + 10 * scale, s.y - 6 * scale, 13 * scale, 0, Math.PI * 2);
    ctx.arc(s.x, s.y - 14 * scale, 15 * scale, 0, Math.PI * 2);
    ctx.fill();
    if (r.hits > 0) {
      ctx.fillStyle = PALETTE.berry;
      for (let i = 0; i < 3 + r.hits; i += 1) {
        const a = (i / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(s.x + Math.cos(a) * 11 * scale, s.y - 10 * scale + Math.sin(a) * 7 * scale, 3.5 * scale, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawGrassTuft(r, time) {
    const s = toScreen(r.x, r.y);
    const sway = Math.sin(time * 2 + r.sway) * 2 * scale;
    ctx.strokeStyle = '#4d7a38';
    ctx.lineWidth = 2.5 * scale;
    ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(s.x + i * 6 * scale, s.y);
      ctx.lineTo(s.x + i * 7 * scale + sway, s.y - 14 * scale);
      ctx.stroke();
    }
  }

  function drawFire(b, time) {
    const s = toScreen(b.x, b.y);
    const flick = 1 + Math.sin(time * 9 + b.flicker) * 0.12 + Math.sin(time * 23 + b.flicker) * 0.06;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(s.x, s.y + 8 * scale, 26 * scale, 8 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    // Stone ring.
    ctx.fillStyle = PALETTE.rockDark;
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(s.x + Math.cos(a) * 24 * scale, s.y + Math.sin(a) * 10 * scale, 6 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
    // Crossed logs.
    ctx.strokeStyle = PALETTE.treeTrunk;
    ctx.lineWidth = 6 * scale;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(s.x - 14 * scale, s.y + 6 * scale);
    ctx.lineTo(s.x + 14 * scale, s.y - 4 * scale);
    ctx.moveTo(s.x + 14 * scale, s.y + 6 * scale);
    ctx.lineTo(s.x - 14 * scale, s.y - 4 * scale);
    ctx.stroke();
    // Flame.
    const fh = 34 * scale * flick;
    ctx.fillStyle = PALETTE.fireEdge;
    ctx.beginPath();
    ctx.moveTo(s.x - 12 * scale, s.y);
    ctx.quadraticCurveTo(s.x - 14 * scale, s.y - fh * 0.7, s.x, s.y - fh);
    ctx.quadraticCurveTo(s.x + 14 * scale, s.y - fh * 0.7, s.x + 12 * scale, s.y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.fireMid;
    ctx.beginPath();
    ctx.moveTo(s.x - 7 * scale, s.y);
    ctx.quadraticCurveTo(s.x - 8 * scale, s.y - fh * 0.5, s.x, s.y - fh * 0.68);
    ctx.quadraticCurveTo(s.x + 8 * scale, s.y - fh * 0.5, s.x + 7 * scale, s.y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.fireCore;
    ctx.beginPath();
    ctx.arc(s.x, s.y - 6 * scale, 6 * scale * flick, 0, Math.PI * 2);
    ctx.fill();
    // Embers rising.
    ctx.fillStyle = 'rgba(255,180,80,0.8)';
    for (let i = 0; i < 3; i += 1) {
      const t = ((time * 0.7 + i * 0.33 + b.flicker) % 1);
      ctx.beginPath();
      ctx.arc(s.x + Math.sin(i * 5 + time) * 8 * scale, (s.y - 20 * scale) - t * 40 * scale, 1.8 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawWall(b) {
    const s = toScreen(b.x, b.y);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(s.x, s.y + 10 * scale, 28 * scale, 8 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.wallWood;
    ctx.fillRect(s.x - 26 * scale, s.y - 34 * scale, 52 * scale, 42 * scale);
    ctx.strokeStyle = '#6e4a26';
    ctx.lineWidth = 2 * scale;
    for (let i = 1; i < 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(s.x - 26 * scale, s.y + (-34 + i * 10.5) * scale);
      ctx.lineTo(s.x + 26 * scale, s.y + (-34 + i * 10.5) * scale);
      ctx.stroke();
    }
    ctx.strokeStyle = '#5d3d1e';
    ctx.beginPath();
    ctx.moveTo(s.x - 26 * scale, s.y - 34 * scale);
    ctx.lineTo(s.x - 26 * scale, s.y + 8 * scale);
    ctx.moveTo(s.x + 26 * scale, s.y - 34 * scale);
    ctx.lineTo(s.x + 26 * scale, s.y + 8 * scale);
    ctx.stroke();
  }

  function drawBench(b) {
    const s = toScreen(b.x, b.y);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(s.x, s.y + 8 * scale, 30 * scale, 8 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.benchWood;
    ctx.fillRect(s.x - 28 * scale, s.y - 14 * scale, 56 * scale, 10 * scale);
    ctx.fillRect(s.x - 22 * scale, s.y - 4 * scale, 6 * scale, 14 * scale);
    ctx.fillRect(s.x + 16 * scale, s.y - 4 * scale, 6 * scale, 14 * scale);
    ctx.fillStyle = '#c9a06a';
    ctx.fillRect(s.x - 18 * scale, s.y - 22 * scale, 12 * scale, 8 * scale);
    ctx.fillStyle = PALETTE.rock;
    ctx.fillRect(s.x + 8 * scale, s.y - 21 * scale, 10 * scale, 7 * scale);
  }

  function drawWolf(w, time) {
    const s = toScreen(w.x, w.y);
    const bob = Math.sin(time * 8 + w.x) * 1.5 * scale;
    const dir = Math.cos(w.angle) >= 0 ? 1 : -1;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(s.x, s.y + 10 * scale, 20 * scale, 6 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tail.
    ctx.strokeStyle = PALETTE.wolfDark;
    ctx.lineWidth = 5 * scale;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(s.x - dir * 18 * scale, s.y - 2 * scale + bob);
    ctx.quadraticCurveTo(s.x - dir * 30 * scale, s.y - 10 * scale + bob, s.x - dir * 26 * scale, s.y - 18 * scale + bob);
    ctx.stroke();
    // Body.
    ctx.fillStyle = PALETTE.wolf;
    ctx.beginPath();
    ctx.ellipse(s.x, s.y + bob, 20 * scale, 11 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    // Head.
    const hx = s.x + dir * 20 * scale;
    const hy = s.y - 6 * scale + bob;
    ctx.fillStyle = PALETTE.wolf;
    ctx.beginPath();
    ctx.arc(hx, hy, 10 * scale, 0, Math.PI * 2);
    ctx.fill();
    // Ears.
    ctx.fillStyle = PALETTE.wolfDark;
    ctx.beginPath();
    ctx.moveTo(hx - 6 * scale, hy - 6 * scale);
    ctx.lineTo(hx - 9 * scale, hy - 15 * scale);
    ctx.lineTo(hx - 1 * scale, hy - 9 * scale);
    ctx.closePath();
    ctx.moveTo(hx + 2 * scale, hy - 8 * scale);
    ctx.lineTo(hx + 5 * scale, hy - 16 * scale);
    ctx.lineTo(hx + 9 * scale, hy - 7 * scale);
    ctx.closePath();
    ctx.fill();
    // Snout.
    ctx.fillStyle = PALETTE.wolfDark;
    ctx.beginPath();
    ctx.ellipse(hx + dir * 8 * scale, hy + 3 * scale, 6 * scale, 4 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    // Eye: amber, glowing at night.
    ctx.fillStyle = PALETTE.wolfEye;
    ctx.beginPath();
    ctx.arc(hx + dir * 3 * scale, hy - 2 * scale, 2.4 * scale, 0, Math.PI * 2);
    ctx.fill();
    // Legs.
    ctx.strokeStyle = PALETTE.wolfDark;
    ctx.lineWidth = 3.5 * scale;
    const run = Math.sin(time * 12 + w.x) * 4 * scale;
    ctx.beginPath();
    ctx.moveTo(s.x - 10 * scale, s.y + 6 * scale + bob);
    ctx.lineTo(s.x - 10 * scale + run, s.y + 12 * scale);
    ctx.moveTo(s.x + 10 * scale, s.y + 6 * scale + bob);
    ctx.lineTo(s.x + 10 * scale - run, s.y + 12 * scale);
    ctx.stroke();
    if (w.hp < WOLF.hp) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(s.x - 14 * scale, s.y - 26 * scale, 28 * scale, 4 * scale);
      ctx.fillStyle = '#e5534b';
      ctx.fillRect(s.x - 14 * scale, s.y - 26 * scale, 28 * scale * (w.hp / WOLF.hp), 4 * scale);
    }
  }

  function drawPlayer(p, time) {
    const s = toScreen(p.x, p.y);
    const bob = p.moving ? Math.sin(time * 12) * 2 * scale : 0;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(s.x, s.y + 12 * scale, 16 * scale, 6 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    // Axe swing arc.
    if (p.swinging > 0) {
      const prog = 1 - p.swinging / 0.22;
      const a0 = p.facing - 1.1 + prog * 2.2;
      ctx.strokeStyle = 'rgba(255,240,200,0.85)';
      ctx.lineWidth = 4 * scale;
      ctx.beginPath();
      ctx.arc(s.x, s.y - 4 * scale + bob, 34 * scale, a0 - 0.5, a0 + 0.5);
      ctx.stroke();
    }
    // Cloak body.
    ctx.fillStyle = PALETTE.playerCloak;
    ctx.beginPath();
    ctx.moveTo(s.x - 13 * scale, s.y + 12 * scale);
    ctx.quadraticCurveTo(s.x - 15 * scale, s.y - 8 * scale, s.x, s.y - 12 * scale + bob);
    ctx.quadraticCurveTo(s.x + 15 * scale, s.y - 8 * scale, s.x + 13 * scale, s.y + 12 * scale);
    ctx.closePath();
    ctx.fill();
    // Belt.
    ctx.fillStyle = '#5d3d1e';
    ctx.fillRect(s.x - 12 * scale, s.y + 2 * scale + bob, 24 * scale, 3 * scale);
    // Head + hood.
    ctx.fillStyle = PALETTE.playerSkin;
    ctx.beginPath();
    ctx.arc(s.x, s.y - 16 * scale + bob, 9 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.playerCloak;
    ctx.beginPath();
    ctx.arc(s.x, s.y - 18 * scale + bob, 10.5 * scale, Math.PI, 0);
    ctx.fill();
    // Axe in hand.
    const ax = s.x + Math.cos(p.facing) * 18 * scale;
    const ay = s.y - 2 * scale + bob + Math.sin(p.facing) * 12 * scale;
    ctx.strokeStyle = '#7a5230';
    ctx.lineWidth = 3.5 * scale;
    ctx.beginPath();
    ctx.moveTo(s.x + Math.cos(p.facing) * 8 * scale, s.y + bob);
    ctx.lineTo(ax, ay);
    ctx.stroke();
    ctx.fillStyle = '#c8ccd4';
    ctx.beginPath();
    ctx.arc(ax, ay, 6 * scale, 0, Math.PI * 2);
    ctx.fill();
    // Torch glow in hand when selected.
    if (SLOTS[p.selected] === 'torch') {
      ctx.fillStyle = 'rgba(255,190,90,0.9)';
      ctx.beginPath();
      ctx.arc(s.x - Math.cos(p.facing) * 14 * scale, s.y - 6 * scale + bob, 4 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawMessages(state) {
    ctx.textAlign = 'center';
    ctx.font = `bold ${15 * scale}px ${FONT}`;
    for (const m of state.messages) {
      const s = toScreen(m.x, m.y - m.t * 22);
      ctx.globalAlpha = Math.max(0, 1 - m.t / 2.2);
      ctx.fillStyle = m.color;
      ctx.fillText(m.text, s.x, s.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawSky(state) {
    const frac = (state.time % DAY_LENGTH) / DAY_LENGTH;
    const dark = darknessOf(state.time);
    // Stars at night.
    if (dark > 0.3) {
      ctx.globalAlpha = (dark - 0.3) * 1.2;
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 60; i += 1) {
        const sx = hash(i, 7) * VIEW.width * scale;
        const sy = hash(i, 13) * VIEW.height * 0.45 * scale;
        const tw = 0.5 + 0.5 * Math.sin(state.time * 2 + i);
        ctx.globalAlpha = (dark - 0.3) * tw;
        ctx.fillRect(sx, sy, 2 * scale, 2 * scale);
      }
      ctx.globalAlpha = 1;
    }
    // Sun by day, moon by night, arcing across the top, clear of the HUD panels.
    const t = frac < 0.66 ? frac / 0.66 : (frac - 0.66) / 0.34;
    const sx = (0.42 + t * 0.5) * VIEW.width * scale;
    const sy = (0.15 - Math.sin(t * Math.PI) * 0.09) * VIEW.height * scale;
    if (frac < 0.66) {
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath();
      ctx.arc(sx, sy, 22 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,217,77,0.5)';
      ctx.lineWidth = 3 * scale;
      ctx.beginPath();
      ctx.arc(sx, sy, 30 * scale, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#e8e4d0';
      ctx.beginPath();
      ctx.arc(sx, sy, 18 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(180,180,160,0.6)';
      ctx.beginPath();
      ctx.arc(sx - 5 * scale, sy - 3 * scale, 4 * scale, 0, Math.PI * 2);
      ctx.arc(sx + 6 * scale, sy + 5 * scale, 3 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawNight(state) {
    const dark = darknessOf(state.time);
    if (dark <= 0.01) return;
    darkCtx.clearRect(0, 0, VIEW.width, VIEW.height);
    darkCtx.fillStyle = `rgba(6, 10, 30, ${dark * 0.82})`;
    darkCtx.fillRect(0, 0, VIEW.width, VIEW.height);
    darkCtx.globalCompositeOperation = 'destination-out';
    function hole(wx, wy, radius) {
      // darkLayer is VIEW-sized (logical units); draw the hole in the same space.
      const x = wx - cam.x;
      const y = wy - cam.y;
      const g = darkCtx.createRadialGradient(x, y, radius * 0.15, x, y, radius);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.7, 'rgba(0,0,0,0.55)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      darkCtx.fillStyle = g;
      darkCtx.beginPath();
      darkCtx.arc(x, y, radius, 0, Math.PI * 2);
      darkCtx.fill();
    }
    const p = state.player;
    hole(p.x, p.y, 130);
    if (SLOTS[p.selected] === 'torch') hole(p.x, p.y, TORCH_LIGHT + 60);
    for (const b of state.buildings) {
      if (b.kind === 'fire') hole(b.x, b.y, FIRE_LIGHT);
    }
    darkCtx.globalCompositeOperation = 'source-over';
    ctx.drawImage(darkLayer, 0, 0, VIEW.width * scale, VIEW.height * scale);
  }

  function bar(x, y, w, h, frac, color, label) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(x, y, w, h, 5 * scale);
    ctx.fill();
    ctx.fillStyle = color;
    if (frac > 0) {
      roundRect(x + 2 * scale, y + 2 * scale, (w - 4 * scale) * Math.max(0, Math.min(1, frac)), h - 4 * scale, 3 * scale);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold ${13 * scale}px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 6 * scale, y + h - 6 * scale);
  }

  /** Small drawn icons for the hotbar (no emoji font needed). x, y is the slot centre. */
  function drawSlotIcon(item, x, y) {
    const u = scale;
    if (item === 'wood') {
      ctx.fillStyle = '#8a5a2e';
      roundRect(x - 13 * u, y - 6 * u, 26 * u, 12 * u, 6 * u);
      ctx.fill();
      ctx.strokeStyle = '#5d3d1e';
      ctx.lineWidth = 1.5 * u;
      ctx.beginPath();
      ctx.arc(x + 11 * u, y, 4 * u, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.moveTo(x - 8 * u, y - 3 * u);
      ctx.lineTo(x + 6 * u, y - 3 * u);
      ctx.stroke();
    } else if (item === 'stone') {
      ctx.fillStyle = PALETTE.rock;
      ctx.beginPath();
      ctx.moveTo(x - 12 * u, y + 8 * u);
      ctx.lineTo(x - 8 * u, y - 9 * u);
      ctx.lineTo(x + 6 * u, y - 11 * u);
      ctx.lineTo(x + 12 * u, y + 2 * u);
      ctx.lineTo(x + 8 * u, y + 9 * u);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.rockDark;
      ctx.beginPath();
      ctx.moveTo(x - 2 * u, y - 8 * u);
      ctx.lineTo(x + 6 * u, y - 11 * u);
      ctx.lineTo(x + 9 * u, y, 0);
      ctx.lineTo(x, y - 1 * u);
      ctx.closePath();
      ctx.fill();
    } else if (item === 'berries') {
      ctx.fillStyle = '#3f8542';
      ctx.beginPath();
      ctx.ellipse(x, y - 10 * u, 7 * u, 3.5 * u, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.berry;
      for (const [dx, dy] of [[-7, 2], [6, 0], [0, 7]]) {
        ctx.beginPath();
        ctx.arc(x + dx * u, y + dy * u, 5 * u, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.arc(x - 8 * u, y + 1 * u, 1.5 * u, 0, Math.PI * 2);
      ctx.fill();
    } else if (item === 'fibre') {
      ctx.strokeStyle = '#4d7a38';
      ctx.lineWidth = 2.5 * u;
      ctx.lineCap = 'round';
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.moveTo(x + i * 7 * u, y + 10 * u);
        ctx.quadraticCurveTo(x + i * 9 * u, y, x + i * 12 * u, y - 10 * u);
        ctx.stroke();
      }
    } else if (item === 'meat') {
      ctx.fillStyle = '#b8452e';
      ctx.beginPath();
      ctx.ellipse(x - 2 * u, y + 1 * u, 11 * u, 8 * u, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f4ead2';
      ctx.lineWidth = 3 * u;
      ctx.beginPath();
      ctx.moveTo(x + 7 * u, y - 5 * u);
      ctx.lineTo(x + 13 * u, y - 10 * u);
      ctx.stroke();
      ctx.fillStyle = '#f4ead2';
      ctx.beginPath();
      ctx.arc(x + 13 * u, y - 10 * u, 3 * u, 0, Math.PI * 2);
      ctx.fill();
    } else if (item === 'torch') {
      ctx.strokeStyle = '#7a5230';
      ctx.lineWidth = 3.5 * u;
      ctx.beginPath();
      ctx.moveTo(x, y + 11 * u);
      ctx.lineTo(x, y - 2 * u);
      ctx.stroke();
      ctx.fillStyle = PALETTE.fireEdge;
      ctx.beginPath();
      ctx.moveTo(x - 6 * u, y - 2 * u);
      ctx.quadraticCurveTo(x - 7 * u, y - 12 * u, x, y - 16 * u);
      ctx.quadraticCurveTo(x + 7 * u, y - 12 * u, x + 6 * u, y - 2 * u);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.fireCore;
      ctx.beginPath();
      ctx.arc(x, y - 5 * u, 3.5 * u, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawHUD(state, screen, buildOpen, buildKind, best) {
    const p = state.player;
    const pad = 14 * scale;
    // Top-left status panel.
    ctx.fillStyle = PALETTE.hudPanel;
    roundRect(pad, pad, 300 * scale, 108 * scale, 10 * scale);
    ctx.fill();
    const phase = state.won ? 'Victory' : (darknessOf(state.time) > 0.5 ? 'Night' : darknessOf(state.time) > 0.05 ? 'Dusk' : 'Day');
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold ${19 * scale}px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(`Day ${Math.min(state.day, WIN_DAYS)} / ${WIN_DAYS}  ·  ${phase}`, pad + 12 * scale, pad + 26 * scale);
    // Day progress.
    const frac = (state.time % DAY_LENGTH) / DAY_LENGTH;
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(pad + 12 * scale, pad + 34 * scale, 276 * scale, 6 * scale, 3 * scale);
    ctx.fill();
    ctx.fillStyle = frac < 0.66 ? '#ffd94d' : '#8fa3d9';
    roundRect(pad + 12 * scale, pad + 34 * scale, 276 * scale * frac, 6 * scale, 3 * scale);
    ctx.fill();
    bar(pad + 12 * scale, pad + 48 * scale, 276 * scale, 20 * scale, p.health / 100, PALETTE.health, `♥ Health ${Math.ceil(p.health)}`);
    bar(pad + 12 * scale, pad + 74 * scale, 276 * scale, 20 * scale, p.hunger / 100, PALETTE.hunger, `Hunger ${Math.ceil(p.hunger)}`);
    // Top-right tally.
    ctx.fillStyle = PALETTE.hudPanel;
    roundRect(VIEW.width * scale - 214 * scale, pad, 200 * scale, 78 * scale, 10 * scale);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `${15 * scale}px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(`Gathered: ${state.stats.gathered}`, VIEW.width * scale - 200 * scale, pad + 24 * scale);
    ctx.fillText(`Built: ${state.stats.built}   Wolves felled: ${state.stats.kills}`, VIEW.width * scale - 200 * scale, pad + 48 * scale);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.fillText(`Best: ${best} day${best === 1 ? '' : 's'} survived`, VIEW.width * scale - 200 * scale, pad + 68 * scale);
    // Objective line.
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `${14 * scale}px ${FONT}`;
    ctx.textAlign = 'center';
    const goal = state.day === 1 && state.stats.built === 0
      ? 'Gather wood & stone — build a campfire before nightfall (B)'
      : state.won ? '' : `Survive until dawn of day ${WIN_DAYS + 1} — wolves hunt at night`;
    if (goal) ctx.fillText(goal, VIEW.width * scale / 2, pad + 20 * scale);

    // Hotbar.
    const slotW = 64 * scale;
    const slotH = 64 * scale;
    const totalW = 6 * slotW + 5 * 8 * scale;
    const hx = (VIEW.width * scale - totalW) / 2;
    const hy = VIEW.height * scale - slotH - 12 * scale;
    for (let i = 0; i < 6; i += 1) {
      const item = SLOTS[i];
      const x = hx + i * (slotW + 8 * scale);
      ctx.fillStyle = i === p.selected ? 'rgba(255,217,77,0.28)' : PALETTE.hudPanel;
      roundRect(x, hy, slotW, slotH, 8 * scale);
      ctx.fill();
      ctx.strokeStyle = i === p.selected ? '#ffd94d' : 'rgba(255,255,255,0.25)';
      ctx.lineWidth = (i === p.selected ? 2.5 : 1.5) * scale;
      roundRect(x, hy, slotW, slotH, 8 * scale);
      ctx.stroke();
      drawSlotIcon(item, x + slotW / 2, hy + 22 * scale);
      ctx.fillStyle = PALETTE.hudText;
      ctx.font = `bold ${14 * scale}px ${FONT}`;
      const count = item === 'torch' ? '∞' : String(p.inv[item]);
      ctx.fillText(count, x + slotW / 2, hy + 52 * scale);
      ctx.fillStyle = PALETTE.hudMuted;
      ctx.font = `${10 * scale}px ${FONT}`;
      ctx.fillText(`${i + 1} · ${SLOT_LABEL[item]}`, x + slotW / 2, hy + slotH - 6 * scale);
    }
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `${12 * scale}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('WASD move · E gather · Click gather / attack · Space swing · Q eat · B build', VIEW.width * scale / 2, hy - 8 * scale);

    // Build menu.
    if (buildOpen) {
      const mw = 430 * scale;
      const mh = 168 * scale;
      const mx = (VIEW.width * scale - mw) / 2;
      const my = (VIEW.height * scale - mh) / 2 - 40 * scale;
      ctx.fillStyle = 'rgba(12,16,10,0.88)';
      roundRect(mx, my, mw, mh, 12 * scale);
      ctx.fill();
      ctx.strokeStyle = '#ffd94d';
      ctx.lineWidth = 2 * scale;
      roundRect(mx, my, mw, mh, 12 * scale);
      ctx.stroke();
      ctx.fillStyle = PALETTE.hudText;
      ctx.font = `bold ${18 * scale}px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText('Build  (click a spot near you to place)', mx + 16 * scale, my + 28 * scale);
      const rows = [
        ['1', 'Campfire', '5 wood · 3 stone', 'fire', 'Light keeps wolves away'],
        ['2', 'Wooden wall', '4 wood', 'wall', 'Blocks wolves & the wind'],
        ['3', 'Workbench', '6 wood · 4 stone · 2 fibre', 'bench', 'A home worth defending'],
      ];
      rows.forEach(([key, name, cost, kind, note], i) => {
        const ry = my + 48 * scale + i * 36 * scale;
        const afford = kind === 'fire' ? (p.inv.wood >= 5 && p.inv.stone >= 3)
          : kind === 'wall' ? p.inv.wood >= 4
          : (p.inv.wood >= 6 && p.inv.stone >= 4 && p.inv.fibre >= 2);
        ctx.fillStyle = buildKind === kind ? 'rgba(255,217,77,0.25)' : 'transparent';
        roundRect(mx + 10 * scale, ry - 20 * scale, mw - 20 * scale, 32 * scale, 6 * scale);
        ctx.fill();
        ctx.fillStyle = afford ? PALETTE.hudText : '#8a7f66';
        ctx.font = `bold ${15 * scale}px ${FONT}`;
        ctx.fillText(`${key}  ${name}`, mx + 20 * scale, ry + 2 * scale);
        ctx.font = `${13 * scale}px ${FONT}`;
        ctx.fillStyle = PALETTE.hudMuted;
        ctx.fillText(`${cost} — ${note}`, mx + 150 * scale, ry + 2 * scale);
      });
    }

    // Bite flash.
    if (state.biteFlash > 0) {
      ctx.fillStyle = `rgba(229,83,75,${state.biteFlash * 0.5})`;
      ctx.fillRect(0, 0, VIEW.width * scale, VIEW.height * scale);
    }
    void screen;
  }

  function overlay(title, lines, accent) {
    ctx.fillStyle = 'rgba(8, 12, 8, 0.66)';
    ctx.fillRect(0, 0, VIEW.width * scale, VIEW.height * scale);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold ${44 * scale}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(title, VIEW.width * scale / 2, VIEW.height * scale / 2 - 60 * scale);
    ctx.fillStyle = accent || PALETTE.hudMuted;
    ctx.font = `${19 * scale}px ${FONT}`;
    lines.forEach((line, i) => {
      ctx.fillText(line, VIEW.width * scale / 2, VIEW.height * scale / 2 - 16 * scale + i * 30 * scale);
    });
  }

  function draw(state, screen, best, buildOpen, buildKind) {
    // Everything is drawn in device pixels: toScreen() already maps world -> device,
    // and the HUD works in VIEW units times the same scale. Identity transform throughout.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#10140e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const p = state.player;
    cam.x = Math.max(0, Math.min(WORLD.width - VIEW.width, p.x - VIEW.width / 2));
    cam.y = Math.max(0, Math.min(WORLD.height - VIEW.height, p.y - VIEW.height / 2));
    drawGround(state);
    const drawables = [];
    for (const r of state.resources) drawables.push({ y: r.y, fn: () => {
      if (r.kind === 'tree') drawTree(r, state.time);
      else if (r.kind === 'rock') drawRock(r);
      else if (r.kind === 'bush') drawBush(r);
      else drawGrassTuft(r, state.time);
    } });
    for (const b of state.buildings) drawables.push({ y: b.y, fn: () => {
      if (b.kind === 'fire') drawFire(b, state.time);
      else if (b.kind === 'wall') drawWall(b);
      else drawBench(b);
    } });
    for (const w of state.wolves) drawables.push({ y: w.y, fn: () => drawWolf(w, state.time) });
    drawables.push({ y: p.y, fn: () => drawPlayer(p, state.time) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.fn();
    drawMessages(state);
    drawNight(state);
    drawSky(state);
    drawHUD(state, screen, buildOpen, buildKind, best);
    if (screen === SCREEN_TITLE) {
      overlay('EMBERWOOD', [
        'A survival game — gather, build, and outlast the wolves.',
        'Survive 3 days and nights. Keep your health and hunger up.',
        'WASD move · E gather · Click to gather, attack & build · B build menu',
        'Press Space or click to begin',
      ], '#ffd94d');
    } else if (screen === SCREEN_PAUSED) {
      overlay('PAUSED', ['Press P or Space to keep playing'], '#f4ead2');
    } else if (screen === SCREEN_OVER) {
      overlay('YOU DID NOT SURVIVE', [
        `You lasted ${state.day} day${state.day === 1 ? '' : 's'} — gathered ${state.stats.gathered}, built ${state.stats.built}, felled ${state.stats.kills} wolves.`,
        'Press Space or click to try again',
      ], '#ff6a5a');
    } else if (screen === SCREEN_WIN) {
      overlay('YOU SURVIVED!', [
        `Three days and nights in Emberwood — gathered ${state.stats.gathered}, built ${state.stats.built}, felled ${state.stats.kills} wolves.`,
        'The dawn of day 4 is yours. Press Space or click to play again',
      ], '#ffd94d');
    }
  }

  return {
    draw,
    /** Screen pixel -> world point, for clicks. */
    toWorld(sx, sy) {
      return { x: cam.x + sx / scale, y: cam.y + sy / scale };
    },
  };
}
