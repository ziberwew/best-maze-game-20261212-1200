// render.js — the world on one 1280x720 canvas: backdrop, header, and the fogged
// maze with its lantern glow, wardens, keys, relics and exit. Bright parchment +
// deep region walls so the exit stays findable even shrunk to a thumbnail.
// The HUD, minimap, compass and results screen live in hud.js.

import { exitUnlocked, formatTime } from './state.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const MAZE_BOX = { x: 22, y: 86, w: 806, h: 536 }; // toast strip reserved below
export const PANEL = { x: 846, y: 86, w: 412, h: 584 };

export const SERIF = 'Georgia, "Times New Roman", serif';
export const SANS = '"Segoe UI", system-ui, -apple-system, sans-serif';

export function mazeGeometry(run) {
  const cell = Math.floor(Math.min(MAZE_BOX.w / run.maze.w, MAZE_BOX.h / run.maze.h));
  const w = cell * run.maze.w;
  const h = cell * run.maze.h;
  return {
    cell,
    ox: MAZE_BOX.x + Math.floor((MAZE_BOX.w - w) / 2),
    oy: MAZE_BOX.y + Math.floor((MAZE_BOX.h - h) / 2),
    w,
    h,
  };
}

export function cellFromPoint(run, px, py) {
  const g = mazeGeometry(run);
  const x = Math.floor((px - g.ox) / g.cell);
  const y = Math.floor((py - g.oy) / g.cell);
  if (x < 0 || y < 0 || x >= run.maze.w || y >= run.maze.h) return null;
  return { x, y };
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function panel(ctx, x, y, w, h, fill) {
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,40,10,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

export function text(ctx, str, x, y, size, color, align = 'left', font = SANS, weight = 700) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

export function drawWorld(ctx, run, t) {
  drawBackdrop(ctx, run);
  drawHeader(ctx, run);
  ctx.save();
  if (run.shake > 0) {
    const s = run.shake * 10;
    ctx.translate(Math.sin(t * 70) * s, Math.cos(t * 63) * s * 0.6);
  }
  drawMaze(ctx, run, t);
  ctx.restore();
}

function drawBackdrop(ctx, run) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#f8ecd2');
  grad.addColorStop(1, '#ecd9ae');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = 'rgba(120,85,30,0.10)';
  for (let x = 14; x < VIEW_W; x += 46) {
    for (let y = 14; y < VIEW_H; y += 46) {
      ctx.beginPath();
      ctx.arc(x + ((y / 46) % 2) * 20, y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  panel(ctx, MAZE_BOX.x - 8, MAZE_BOX.y - 8, MAZE_BOX.w + 16, MAZE_BOX.h + 64, '#fff8e7');
  panel(ctx, PANEL.x, PANEL.y - 8, PANEL.w, PANEL.h + 16, '#14313d');
  void run;
}

function drawHeader(ctx, run) {
  text(ctx, 'LANTERN DEPTHS', 26, 34, 40, '#14313d', 'left', SERIF, 900);
  text(ctx, '9 floors · 20 keys · 18 relics · fog-of-war minimap · timed & counted', 28, 64, 17, '#6b5320');
  const right = `FLOOR ${run.floorIndex + 1}/9 — ${run.region.name.toUpperCase()}`;
  text(ctx, right, VIEW_W - 26, 32, 24, run.region.wallTop, 'right', SERIF, 900);
  text(ctx, `seed ${run.seed.toString(36).toUpperCase()} · floor par ${formatTime(run.par)} · ${run.region.trait}`, VIEW_W - 26, 62, 16, '#6b5320', 'right');
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function drawMaze(ctx, run, t) {
  const g = mazeGeometry(run);
  const { maze } = run;
  // Cell floors: lit where explored, pale blueprint fog where not yet walked.
  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) {
      const explored = run.explored[y * maze.w + x];
      ctx.fillStyle = explored ? ((x + y) % 2 ? run.region.floor : '#fff3d9') : run.region.fog;
      ctx.fillRect(g.ox + x * g.cell, g.oy + y * g.cell, g.cell, g.cell);
      if (!explored) {
        // Subtle tile grid so fog reads as hidden maze, not empty board.
        ctx.strokeStyle = 'rgba(20,49,61,0.14)';
        ctx.lineWidth = 1;
        ctx.strokeRect(g.ox + x * g.cell + 0.5, g.oy + y * g.cell + 0.5, g.cell - 1, g.cell - 1);
        ctx.fillStyle = 'rgba(20,49,61,0.18)';
        ctx.beginPath();
        ctx.arc(g.ox + (x + 0.5) * g.cell, g.oy + (y + 0.5) * g.cell, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  drawTrail(ctx, run, g);
  drawExit(ctx, run, g, t);
  for (const s of run.shards) if (!s.taken && seen(run, s)) drawShard(ctx, g, s, t);
  for (const tr of run.traps) if (seen(run, tr)) drawTrap(ctx, g, tr);
  for (const mark of run.chalk) {
    const [x, y] = mark.split(',').map(Number);
    drawChalk(ctx, g, x, y);
  }
  drawWalls(ctx, run, g);
  // Objectives render in the foreground, never buried under wall edges.
  for (const r of run.relics) if (!r.taken && seen(run, r)) drawRelic(ctx, g, r, t);
  for (const k of run.keys) if (!k.taken && seen(run, k)) drawKey(ctx, g, k, t);
  drawExitLabel(ctx, run, g);
  for (const w of run.wardens) if (seen(run, w) || w.hunting) drawWarden(ctx, g, w, t);
  drawPlayer(ctx, run, g, t);
}

export const seen = (run, c) => run.explored[c.y * run.maze.w + c.x] === 1;

function drawTrail(ctx, run, g) {
  ctx.fillStyle = 'rgba(234,88,12,0.20)';
  for (let y = 0; y < run.maze.h; y++) {
    for (let x = 0; x < run.maze.w; x++) {
      if (!run.explored[y * run.maze.w + x]) continue;
      ctx.beginPath();
      ctx.arc(g.ox + (x + 0.5) * g.cell, g.oy + (y + 0.5) * g.cell, Math.max(2, g.cell * 0.09), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawWalls(ctx, run, g) {
  const thick = Math.max(4, Math.round(g.cell * 0.24));
  for (let y = 0; y < run.maze.h; y++) {
    for (let x = 0; x < run.maze.w; x++) {
      const walls = run.maze.cells[y * run.maze.w + x];
      const explored = run.explored[y * run.maze.w + x];
      if (!explored) continue; // fog is opaque: no leaked corridor geometry
      const px = g.ox + x * g.cell;
      const py = g.oy + y * g.cell;
      ctx.fillStyle = run.region.wall;
      if (walls & 1) ctx.fillRect(px, py, g.cell, thick);
      if (walls & 4) ctx.fillRect(px, py + g.cell - thick, g.cell, thick);
      if (walls & 8) ctx.fillRect(px, py, thick, g.cell);
      if (walls & 2) ctx.fillRect(px + g.cell - thick, py, thick, g.cell);
      if (explored) {
        ctx.fillStyle = run.region.wallTop;
        if (walls & 1) ctx.fillRect(px, py, g.cell, Math.max(2, thick * 0.38));
        if (walls & 8) ctx.fillRect(px, py, Math.max(2, thick * 0.38), g.cell);
      }
    }
  }
  ctx.strokeStyle = run.region.wall;
  ctx.lineWidth = 4;
  ctx.strokeRect(g.ox, g.oy, g.w, g.h);
}

function center(g, c) {
  return { x: g.ox + (c.x + 0.5) * g.cell, y: g.oy + (c.y + 0.5) * g.cell };
}

function drawExit(ctx, run, g, t) {
  const { x, y } = center(g, run.exit);
  const unlocked = exitUnlocked(run);
  const pulse = 1 + Math.sin(t * 4) * 0.08;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(pulse, pulse);
  ctx.strokeStyle = unlocked ? '#16a34a' : '#65a30d';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(0, 0, g.cell * 0.52, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = unlocked ? '#16a34a' : '#334155';
  roundRect(ctx, -g.cell * 0.34, -g.cell * 0.42, g.cell * 0.68, g.cell * 0.84, g.cell * 0.3);
  ctx.fill();
  ctx.fillStyle = unlocked ? '#bbf7d0' : '#fbbf24';
  roundRect(ctx, -g.cell * 0.22, -g.cell * 0.3, g.cell * 0.44, g.cell * 0.66, g.cell * 0.2);
  ctx.fill();
  ctx.fillStyle = unlocked ? '#14532d' : '#44403c';
  ctx.beginPath();
  ctx.arc(g.cell * 0.12, 0, Math.max(2, g.cell * 0.07), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawExitLabel(ctx, run, g) {
  const { x, y } = center(g, run.exit);
  const unlocked = exitUnlocked(run);
  const label = unlocked ? 'EXIT OPEN' : `EXIT ${run.keysThisFloor}/${run.spec.keys}`;
  const size = Math.max(11, Math.min(14, g.cell * 0.42));
  ctx.font = `900 ${size}px ${SANS}`;
  const w = ctx.measureText(label).width + 14;
  const ly = Math.max(g.oy + 11, y - g.cell * 0.72);
  roundRect(ctx, x - w / 2, ly - 10, w, 20, 10);
  ctx.fillStyle = unlocked ? '#15803d' : 'rgba(20,49,61,0.92)';
  ctx.fill();
  text(ctx, label, x, ly + 1, size, '#ffffff', 'center', SANS, 900);
}

function drawKey(ctx, g, k, t) {
  const { x, y } = center(g, k);
  const bob = Math.sin(t * 3 + k.x) * 2;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.scale(1.35, 1.35);
  ctx.translate(-x, -(y + bob));
  glow(ctx, x, y + bob, g.cell * 0.62, 'rgba(245,158,11,0.45)');
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(x, y + bob, g.cell * 0.46, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fbbf24';
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = Math.max(2.5, g.cell * 0.1);
  ctx.beginPath();
  ctx.arc(x - g.cell * 0.16, y + bob, g.cell * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fff7ed';
  ctx.beginPath();
  ctx.arc(x - g.cell * 0.16, y + bob, g.cell * 0.09, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = Math.max(3.5, g.cell * 0.16);
  ctx.beginPath();
  ctx.moveTo(x, y + bob);
  ctx.lineTo(x + g.cell * 0.34, y + bob);
  ctx.lineTo(x + g.cell * 0.34, y + bob + g.cell * 0.18);
  ctx.moveTo(x + g.cell * 0.18, y + bob);
  ctx.lineTo(x + g.cell * 0.18, y + bob + g.cell * 0.14);
  ctx.stroke();
  ctx.restore();
}

function drawRelic(ctx, g, r, t) {
  const { x, y } = center(g, r);
  const s = g.cell * (0.34 + Math.sin(t * 3.4) * 0.04);
  glow(ctx, x, y, g.cell * 0.7, 'rgba(147,51,234,0.32)');
  ctx.fillStyle = '#9333ea';
  ctx.beginPath();
  ctx.moveTo(x, y - s);
  ctx.lineTo(x + s * 0.72, y);
  ctx.lineTo(x, y + s);
  ctx.lineTo(x - s * 0.72, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e9d5ff';
  ctx.beginPath();
  ctx.moveTo(x, y - s * 0.55);
  ctx.lineTo(x + s * 0.36, y);
  ctx.lineTo(x, y + s * 0.55);
  ctx.lineTo(x - s * 0.36, y);
  ctx.closePath();
  ctx.fill();
}

function drawShard(ctx, g, s, t) {
  const { x, y } = center(g, s);
  ctx.fillStyle = '#0891b2';
  ctx.beginPath();
  ctx.arc(x, y + Math.sin(t * 4 + s.x * 2) * 1.5, Math.max(4.5, g.cell * 0.17), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#cffafe';
  ctx.beginPath();
  ctx.arc(x - 1.5, y - 1.5, Math.max(1.4, g.cell * 0.06), 0, Math.PI * 2);
  ctx.fill();
}

function drawTrap(ctx, g, tr) {
  const { x, y } = center(g, tr);
  ctx.fillStyle = tr.sprung ? 'rgba(120,113,108,0.5)' : '#dc2626';
  const s = Math.max(11, g.cell * 0.34);
  ctx.beginPath();
  ctx.moveTo(x, y - s);
  ctx.lineTo(x + s, y + s * 0.8);
  ctx.lineTo(x - s, y + s * 0.8);
  ctx.closePath();
  ctx.fill();
  text(ctx, '!', x, y + s * 0.18, Math.max(10, g.cell * 0.4), '#fff', 'center', SANS, 900);
}

function drawChalk(ctx, g, x, y) {
  const cx = g.ox + (x + 0.5) * g.cell;
  const cy = g.oy + (y + 0.5) * g.cell;
  const s = g.cell * 0.26;
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = Math.max(3, g.cell * 0.12);
  ctx.beginPath();
  ctx.moveTo(cx - s, cy - s);
  ctx.lineTo(cx + s, cy + s);
  ctx.moveTo(cx + s, cy - s);
  ctx.lineTo(cx - s, cy + s);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(20,49,61,0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function glow(ctx, x, y, r, color) {
  const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawWarden(ctx, g, w, t) {
  const x = g.ox + (lerp(w.fromX, w.x, w.moveT) + 0.5) * g.cell;
  const y = g.oy + (lerp(w.fromY, w.y, w.moveT) + 0.5) * g.cell;
  const s = g.cell * 0.4;
  if (w.blind > 0) {
    text(ctx, '✦ ✦ ✦', x, y - s * 1.5, Math.max(12, g.cell * 0.45), '#f59e0b', 'center', SANS, 900);
    glow(ctx, x, y, g.cell * 0.9, 'rgba(251,191,36,0.45)');
  }
  if (w.hunting) {
    ctx.strokeStyle = `rgba(220,38,38,${0.55 + Math.sin(t * 8) * 0.3})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, s * 1.35, 0, Math.PI * 2);
    ctx.stroke();
    text(ctx, '!', x + s * 0.9, y - s * 1.05, Math.max(13, g.cell * 0.55), '#dc2626', 'center', SANS, 900);
  }
  ctx.fillStyle = '#991b1b';
  ctx.beginPath();
  ctx.moveTo(x, y - s * 1.15);
  ctx.quadraticCurveTo(x + s, y - s * 0.4, x + s * 0.82, y + s);
  ctx.lineTo(x - s * 0.82, y + s);
  ctx.quadraticCurveTo(x - s, y - s * 0.4, x, y - s * 1.15);
  ctx.fill();
  ctx.fillStyle = '#fee2e2';
  ctx.beginPath();
  ctx.arc(x, y - s * 0.25, s * 0.52, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7f1d1d';
  for (const dx of [-0.2, 0.2]) {
    ctx.beginPath();
    ctx.arc(x + dx * s, y - s * 0.3, Math.max(2, s * 0.11), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#7f1d1d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y + s * 0.08, s * 0.22, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
}

function drawPlayer(ctx, run, g, t) {
  const p = run.player;
  const x = g.ox + (lerp(p.fromX, p.x, p.moveT) + 0.5) * g.cell;
  const y = g.oy + (lerp(p.fromY, p.y, p.moveT) + 0.5) * g.cell;
  const s = g.cell * 0.5;
  glow(ctx, x, y, g.cell * 3.4, 'rgba(251,191,36,0.34)');
  ctx.strokeStyle = '#431407';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(x, y, s * 1.18, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(x, y, s * 1.18, 0, Math.PI * 2);
  ctx.stroke();
  if (p.invuln > 0 && Math.floor(t * 8) % 2 === 0) ctx.globalAlpha = 0.45;
  ctx.fillStyle = '#ea580c';
  ctx.beginPath();
  ctx.moveTo(x, y - s * 1.2);
  ctx.quadraticCurveTo(x + s, y - s * 0.3, x + s * 0.85, y + s);
  ctx.lineTo(x - s * 0.85, y + s);
  ctx.quadraticCurveTo(x - s, y - s * 0.3, x, y - s * 1.2);
  ctx.fill();
  ctx.fillStyle = '#ffedd5';
  ctx.beginPath();
  ctx.arc(x, y - s * 0.28, s * 0.54, 0, Math.PI * 2);
  ctx.fill();
  const look = { north: [0, -2], south: [0, 2], east: [2.5, 0], west: [-2.5, 0] }[p.facing] || [0, 0];
  ctx.fillStyle = '#431407';
  for (const dx of [-0.2, 0.2]) {
    ctx.beginPath();
    ctx.arc(x + dx * s + look[0], y - s * 0.32 + look[1], Math.max(2, s * 0.11), 0, Math.PI * 2);
    ctx.fill();
  }
  // The lantern itself, held out front.
  const lx = x + s * 0.95;
  const ly = y + s * 0.25 + Math.sin(t * 5) * 1.6;
  glow(ctx, lx, ly, g.cell * 0.9, 'rgba(251,191,36,0.55)');
  ctx.fillStyle = '#78350f';
  roundRect(ctx, lx - s * 0.22, ly - s * 0.3, s * 0.44, s * 0.6, 3);
  ctx.fill();
  ctx.fillStyle = '#fde68a';
  roundRect(ctx, lx - s * 0.14, ly - s * 0.2, s * 0.28, s * 0.4, 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  const nearExit = Math.abs(p.x - run.exit.x) + Math.abs(p.y - run.exit.y) <= 1;
  if (!nearExit) {
    text(ctx, 'YOU', x, y - s * 1.55, Math.max(10, g.cell * 0.38), '#9a3412', 'center', SANS, 900);
  }
}
