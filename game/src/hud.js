// hud.js — the interface around the maze: floor pips, stat cards, hearts,
// stamina, the filling minimap with corridor walls, the compass (nearest key
// until the exit unlocks, then the exit), objective, toast, banners and the
// results screen. World rendering lives in render.js; run logic in state.js.

import { bfsDistances } from './maze.js';
import { FLOORS, TOTALS, exitUnlocked, exploredShare, formatTime, rankFor } from './state.js';
import { MAZE_BOX, PANEL, SANS, SERIF, VIEW_H, VIEW_W, panel, roundRect, seen, text } from './render.js';

export function drawInterface(ctx, run, t) {
  drawHud(ctx, run, t);
  drawToast(ctx, run);
  if (run.phase === 'floorClear') drawBanner(ctx, run, `FLOOR ${run.floorIndex + 1} CLEARED`, 'Descending to the next depth…');
  if (run.phase === 'paused') drawBanner(ctx, run, 'PAUSED', 'Press P or click to keep exploring.');
  if (run.phase === 'won') drawResults(ctx, run, true);
  if (run.phase === 'lost') drawResults(ctx, run, false);
}

function statBox(ctx, x, y, w, label, value, accent = '#fbbf24') {
  roundRect(ctx, x, y, w, 58, 10);
  ctx.fillStyle = 'rgba(255,248,231,0.08)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,248,231,0.22)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + 15, 12, '#a8c3cc', 'center', SANS, 800);
  text(ctx, value, x + w / 2, y + 39, 24, accent, 'center', SANS, 900);
}

function drawHud(ctx, run, t) {
  const x = PANEL.x + 18;
  const w = PANEL.w - 36;
  let y = PANEL.y + 12;
  // Floor pips: nine depths, three regions.
  for (let i = 0; i < FLOORS.length; i++) {
    const px = x + i * (w / FLOORS.length);
    const done = i < run.floorIndex || run.phase === 'won';
    const here = i === run.floorIndex && run.phase !== 'won';
    roundRect(ctx, px + 2, y, w / FLOORS.length - 5, 26, 7);
    ctx.fillStyle = done ? '#16a34a' : here ? '#f59e0b' : 'rgba(255,248,231,0.14)';
    ctx.fill();
    text(ctx, String(i + 1), px + w / FLOORS.length / 2, y + 14, 15, done || here ? '#14313d' : '#a8c3cc', 'center', SANS, 900);
  }
  y += 40;
  const colW = (w - 16) / 3;
  statBox(ctx, x, y, colW, 'TOTAL TIME', formatTime(run.totalTime));
  statBox(ctx, x + colW + 8, y, colW, 'STEPS', String(run.steps), '#7dd3fc');
  statBox(ctx, x + (colW + 8) * 2, y, colW, 'SCORE', run.score.toLocaleString('en-US'), '#86efac');
  y += 68;
  statBox(ctx, x, y, colW, 'KEYS THIS FLOOR', `${run.keysThisFloor}/${run.spec.keys}`, '#fcd34d');
  statBox(ctx, x + colW + 8, y, colW, 'RELICS · S AT 12', `${run.relicsHeld}/${TOTALS.relics}`, '#d8b4fe');
  statBox(ctx, x + (colW + 8) * 2, y, colW, 'SHARDS', `${run.shardsHeld}/${TOTALS.shards}`, '#67e8f9');
  y += 68;
  // Hearts, chalk, explored.
  text(ctx, 'HEARTS', x, y + 8, 12, '#a8c3cc', 'left', SANS, 800);
  for (let i = 0; i < 3; i++) drawHeart(ctx, x + 66 + i * 30, y + 9, 11, i < run.hearts ? '#f87171' : 'rgba(255,248,231,0.18)');
  text(ctx, `CHALK ×${run.chalkLeft} · FLASH ×${run.flashCharges}`, x + w, y + 8, 16, '#fff8e7', 'right', SANS, 900);
  y += 26;
  text(ctx, 'STAMINA', x, y + 6, 13, '#a8c3cc', 'left', SANS, 800);
  roundRect(ctx, x + 92, y - 2, w - 92, 15, 7);
  ctx.fillStyle = 'rgba(255,248,231,0.14)';
  ctx.fill();
  roundRect(ctx, x + 92, y - 2, (w - 92) * (run.stamina / 100), 15, 7);
  ctx.fillStyle = run.stamina > 25 ? '#4ade80' : '#f87171';
  ctx.fill();
  y += 30;
  drawMinimap(ctx, run, x, y, w, 206, t);
  y += 216;
  drawCompass(ctx, run, x + 34, y + 30, t);
  const distFromPlayer = bfsDistances(run.maze, run.player.x, run.player.y);
  const keyDists = run.keys.filter((k) => !k.taken)
    .map((k) => distFromPlayer[k.y * run.maze.w + k.x]).filter((d) => d >= 0);
  const objective = exitUnlocked(run)
    ? `Exit OPEN — ${distFromPlayer[run.exit.y * run.maze.w + run.exit.x]} steps by corridor.`
    : `Next key ${Math.min(...keyDists)} steps by corridor (${run.spec.keys - run.keysThisFloor} to go).`;
  text(ctx, 'OBJECTIVE', x + 84, y + 12, 12, '#a8c3cc', 'left', SANS, 800);
  wrapText(ctx, objective, x + 84, y + 34, w - 84, 19, '#fff8e7');
  y += 98;
  text(ctx, 'WASD / arrows · click a cell to walk there', x + w / 2, y, 17, '#c7dde5', 'center');
  text(ctx, 'C chalk · Space flash · Shift sprint', x + w / 2, y + 24, 17, '#c7dde5', 'center');
}

function drawHeart(ctx, x, y, s, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.9);
  ctx.bezierCurveTo(x - s * 1.5, y - s * 0.2, x - s * 0.7, y - s * 1.25, x, y - s * 0.45);
  ctx.bezierCurveTo(x + s * 0.7, y - s * 1.25, x + s * 1.5, y - s * 0.2, x, y + s * 0.9);
  ctx.fill();
}

function wrapText(ctx, str, x, y, maxW, size, color) {
  ctx.font = `700 ${size}px ${SANS}`;
  const words = str.split(' ');
  let line = '';
  let ly = y;
  for (const word of words) {
    if (ctx.measureText(`${line} ${word}`).width > maxW && line) {
      text(ctx, line, x, ly, size, color);
      line = word;
      ly += size + 4;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) text(ctx, line, x, ly, size, color);
}

function drawMinimap(ctx, run, x, y, w, h, t) {
  roundRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = '#0b222c';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,248,231,0.25)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text(ctx, 'MAP — FILLS AS YOU WALK', x + 12, y + 16, 13, '#a8c3cc', 'left', SANS, 800);
  text(ctx, `${Math.round(exploredShare(run) * 100)}% EXPLORED`, x + w - 12, y + 16, 13, '#86efac', 'right', SANS, 900);
  const cell = Math.min((w - 20) / run.maze.w, (h - 40) / run.maze.h);
  const ox = x + (w - cell * run.maze.w) / 2;
  const oy = y + 30 + (h - 40 - cell * run.maze.h) / 2;
  for (let cy = 0; cy < run.maze.h; cy++) {
    for (let cx = 0; cx < run.maze.w; cx++) {
      if (!run.explored[cy * run.maze.w + cx]) continue;
      ctx.fillStyle = run.region.accent;
      ctx.globalAlpha = 0.75;
      ctx.fillRect(ox + cx * cell, oy + cy * cell, Math.max(1.5, cell - 0.7), Math.max(1.5, cell - 0.7));
      ctx.globalAlpha = 1;
      // Corridor walls on the minimap, so a discovered key is routable.
      const walls = run.maze.cells[cy * run.maze.w + cx];
      ctx.fillStyle = '#0b222c';
      const px = ox + cx * cell;
      const py = oy + cy * cell;
      if (walls & 1) ctx.fillRect(px, py, cell, 1.6);
      if (walls & 4) ctx.fillRect(px, py + cell - 1.6, cell, 1.6);
      if (walls & 8) ctx.fillRect(px, py, 1.6, cell);
      if (walls & 2) ctx.fillRect(px + cell - 1.6, py, 1.6, cell);
    }
  }
  const dot = (c, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ox + (c.x + 0.5) * cell, oy + (c.y + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const mark of run.chalk) {
    const [mx, my] = mark.split(',').map(Number);
    dot({ x: mx, y: my }, '#ffffff', 2.6);
  }
  for (const k of run.keys) if (!k.taken && seen(run, k)) dot(k, '#fbbf24', 5.5);
  for (const r of run.relics) if (!r.taken && seen(run, r)) dot(r, '#c084fc', 5.5);
  // Exit is a diamond on the minimap, distinct from every round marker.
  const ex = ox + (run.exit.x + 0.5) * cell;
  const ey = oy + (run.exit.y + 0.5) * cell;
  const es = 8 + Math.sin(t * 4) * 1.2;
  ctx.fillStyle = exitUnlocked(run) ? '#4ade80' : '#e2e8f0';
  ctx.strokeStyle = '#14532d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(ex, ey - es);
  ctx.lineTo(ex + es, ey);
  ctx.lineTo(ex, ey + es);
  ctx.lineTo(ex - es, ey);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  dot(run.player, '#fb923c', 6.5);
  ctx.strokeStyle = '#fff8e7';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(ox + (run.player.x + 0.5) * cell, oy + (run.player.y + 0.5) * cell, 9.5, 0, Math.PI * 2);
  ctx.stroke();
}

function drawCompass(ctx, run, cx, cy, t) {
  ctx.fillStyle = '#fff8e7';
  ctx.beginPath();
  ctx.arc(cx, cy, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 3;
  ctx.stroke();
  // The needle hunts the nearest uncollected key; once the exit unlocks it
  // swings to the exit. Distance is true corridor distance, not crow-flies.
  const distFromPlayer = bfsDistances(run.maze, run.player.x, run.player.y);
  let target = run.exit;
  let targetLabel = 'EXIT';
  if (!exitUnlocked(run)) {
    let bestDist = Infinity;
    for (const k of run.keys) {
      if (k.taken) continue;
      const d = distFromPlayer[k.y * run.maze.w + k.x];
      if (d >= 0 && d < bestDist) {
        bestDist = d;
        target = k;
        targetLabel = 'KEY';
      }
    }
  }
  const dx = target.x - run.player.x;
  const dy = target.y - run.player.y;
  const angle = Math.atan2(dy, dx) + Math.sin(t * 2.2) * 0.05;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = targetLabel === 'EXIT' ? '#16a34a' : '#d97706';
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.lineTo(-6, -8);
  ctx.lineTo(-6, 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#14313d';
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, targetLabel, cx, cy + 42, 13, '#a8c3cc', 'center', SANS, 800);
}

function drawToast(ctx, run) {
  if (!run.message || run.totalTime > run.messageUntil) return;
  const w = 760;
  const x = MAZE_BOX.x + (MAZE_BOX.w - w) / 2;
  const y = MAZE_BOX.y + MAZE_BOX.h + 10;
  roundRect(ctx, x, y, w, 38, 19);
  ctx.fillStyle = 'rgba(20,49,61,0.92)';
  ctx.fill();
  text(ctx, run.message, x + w / 2, y + 20, 17, '#fff8e7', 'center');
}

function drawBanner(ctx, run, title, sub) {
  ctx.fillStyle = 'rgba(20,49,61,0.45)';
  ctx.fillRect(MAZE_BOX.x, MAZE_BOX.y, MAZE_BOX.w, MAZE_BOX.h);
  const cx = MAZE_BOX.x + MAZE_BOX.w / 2;
  const cy = MAZE_BOX.y + MAZE_BOX.h / 2;
  panel(ctx, cx - 300, cy - 84, 600, 168, '#fff8e7');
  text(ctx, title, cx, cy - 34, 42, run.region.wall, 'center', SERIF, 900);
  text(ctx, sub, cx, cy + 16, 19, '#6b5320', 'center');
  text(ctx, `time ${formatTime(run.totalTime)} · steps ${run.steps} · score ${run.score.toLocaleString('en-US')}`, cx, cy + 50, 18, '#14313d', 'center', SANS, 900);
}

function drawResults(ctx, run, won) {
  ctx.fillStyle = 'rgba(20,49,61,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const cx = VIEW_W / 2;
  panel(ctx, cx - 430, 86, 860, 548, '#fff8e7');
  text(ctx, won ? 'YOU ESCAPED THE DEPTHS!' : 'THE LANTERN WENT OUT', cx - 30, 138, 44, won ? '#15803d' : '#b91c1c', 'center', SERIF, 900);
  if (won) {
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx + 352, 140, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    text(ctx, rankFor(run), cx + 352, 134, 44, '#451a03', 'center', SERIF, 900);
    text(ctx, 'RANK', cx + 352, 164, 13, '#451a03', 'center', SANS, 900);
  }
  text(ctx, won
    ? `All 9 floors cleared · rank ${rankFor(run)} · score ${run.score.toLocaleString('en-US')}`
    : `Reached floor ${run.floorIndex + 1} of 9 · score ${run.score.toLocaleString('en-US')}`,
  cx, 178, 21, '#14313d', 'center', SANS, 900);
  const stats = [
    ['TIME', formatTime(run.floorResults.reduce((s, r) => s + Math.floor(r.time), 0))],
    ['STEPS', String(run.steps)],
    ['KEYS', `${run.keysHeld}/${TOTALS.keys}`],
    ['RELICS', `${run.relicsHeld}/${TOTALS.relics}`],
    ['SHARDS', `${run.shardsHeld}/${TOTALS.shards}`],
    ['HEARTS', String(Math.max(0, run.hearts))],
  ];
  stats.forEach(([label, value], i) => {
    const x = cx - 390 + i * 132;
    roundRect(ctx, x, 206, 120, 66, 10);
    ctx.fillStyle = '#f3e5c3';
    ctx.fill();
    text(ctx, label, x + 60, 224, 13, '#6b5320', 'center', SANS, 800);
    text(ctx, value, x + 60, 250, 26, '#14313d', 'center', SANS, 900);
  });
  text(ctx, 'FLOOR-BY-FLOOR — time vs par, steps, clear bonus', cx, 304, 16, '#6b5320', 'center', SANS, 800);
  run.floorResults.forEach((r, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = cx - 390 + col * 268;
    const y = 336 + row * 62;
    roundRect(ctx, x, y, 252, 52, 9);
    ctx.fillStyle = r.time <= r.par ? '#dcfce7' : '#fef3c7';
    ctx.fill();
    text(ctx, `Floor ${r.floor} — ${formatTime(r.time)} / par ${formatTime(r.par)}`, x + 16, y + 17, 19, '#14313d', 'left', SANS, 900);
    text(ctx, `${r.steps} steps · bonus +${r.bonus}`, x + 16, y + 39, 17, '#57534e', 'left');
  });
  const parTotal = run.floorResults.reduce((s, r) => s + r.par, 0) || 1;
  const parPct = Math.round((run.totalTime / parTotal) * 100);
  const relicsShort = Math.max(0, 12 - run.relicsHeld);
  text(ctx, won
    ? `You used ${parPct}% of total par${relicsShort ? ` · ${relicsShort} more relics needed for S` : ''} · S needs ≤75% par + 12 relics`
    : 'Rank S needs total time ≤ 75% of par and at least 12 relics',
  cx, 552, 16, '#6b5320', 'center');
  text(ctx, 'Press Enter for a new run on today’s seed · N for a fresh random seed', cx, 586, 19, '#14313d', 'center', SANS, 900);
}
