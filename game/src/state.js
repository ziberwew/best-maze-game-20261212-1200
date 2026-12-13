// state.js — the whole run as data: 9 floors in 3 regions, keys and a locked exit,
// patrolling wardens, relics, lantern shards, rune traps, chalk marks, stamina,
// hearts, score, and a clock that never stops while you think. Pure logic, no DOM:
// the browser shell, the staging screenshots and the node self-test all drive this.

import {
  DIRS, bfsDistances, bfsPath, canMove, deadEnds, dirByName,
  farthestCell, generateMaze, makeRng, openDirs,
} from './maze.js';

// Each region changes the routing, not just the palette: Verdant restocks chalk,
// Ember rune traps bite harder, Tide dims the lantern but widens the flash.
export const REGIONS = [
  { name: 'Verdant Halls', trait: 'chalk restocked +2 each floor', wall: '#14532d', wallTop: '#1d7a43', floor: '#f7ead0', fog: '#d9e8cf', accent: '#16a34a' },
  { name: 'Ember Vaults', trait: 'rune traps cost +8s', wall: '#7c2d12', wallTop: '#c2410c', floor: '#fbeed3', fog: '#f3d9c8', accent: '#ea580c' },
  { name: 'Tide Catacombs', trait: 'dim lantern, flash reaches 4 cells', wall: '#0c3b4c', wallTop: '#0e7490', floor: '#e8f2ec', fog: '#cfe4e6', accent: '#0891b2' },
];

// size, keys, wardens, relics, shards, traps — every floor harder
// for a stated reason: bigger grid, more keys, faster and more numerous wardens.
export const FLOORS = [
  { w: 15, h: 11, keys: 1, wardens: 1, relics: 2, shards: 12, traps: 2 },
  { w: 17, h: 11, keys: 1, wardens: 1, relics: 2, shards: 14, traps: 3 },
  { w: 19, h: 13, keys: 2, wardens: 2, relics: 2, shards: 16, traps: 4 },
  { w: 21, h: 13, keys: 2, wardens: 2, relics: 2, shards: 18, traps: 5 },
  { w: 23, h: 15, keys: 2, wardens: 3, relics: 2, shards: 20, traps: 6 },
  { w: 25, h: 15, keys: 3, wardens: 3, relics: 2, shards: 22, traps: 7 },
  { w: 27, h: 17, keys: 3, wardens: 4, relics: 2, shards: 24, traps: 8 },
  { w: 29, h: 17, keys: 3, wardens: 4, relics: 2, shards: 26, traps: 9 },
  { w: 31, h: 19, keys: 3, wardens: 5, relics: 2, shards: 30, traps: 11 },
];

export const TOTALS = {
  floors: FLOORS.length,
  keys: FLOORS.reduce((s, f) => s + f.keys, 0),
  relics: FLOORS.reduce((s, f) => s + f.relics, 0),
  shards: FLOORS.reduce((s, f) => s + f.shards, 0),
  wardens: Math.max(...FLOORS.map((f) => f.wardens)),
};

export function createRun(seed) {
  const run = {
    seed,
    floorIndex: 0,
    phase: 'playing', // playing | floorClear | won | lost | paused
    hearts: 3,
    score: 0,
    steps: 0,
    totalTime: 0,
    keysHeld: 0,
    relicsHeld: 0,
    shardsHeld: 0,
    chalkLeft: 12,
    flashCharges: 3,
    stamina: 100,
    log: [],
    floorResults: [],
    message: '',
    messageUntil: 0,
    shake: 0,
  };
  loadFloor(run, 0);
  return run;
}

export function loadFloor(run, floorIndex) {
  const spec = FLOORS[floorIndex];
  const seed = (run.seed ^ Math.imul(floorIndex + 1, 0x9e3779b1)) >>> 0;
  const maze = generateMaze(spec.w, spec.h, seed);
  const rng = makeRng(seed ^ 0x51ab);
  const start = { x: 0, y: spec.h - 1 };
  const exitCell = farthestCell(maze, start.x, start.y);
  const dist = bfsDistances(maze, start.x, start.y);
  const distAt = (x, y) => dist[y * spec.w + x];

  // Keys and relics hide in the farthest dead ends: detours are the game.
  const ends = deadEnds(maze)
    .filter((c) => !(c.x === start.x && c.y === start.y) && !(c.x === exitCell.x && c.y === exitCell.y))
    .sort((a, b) => distAt(b.x, b.y) - distAt(a.x, a.y));
  const taken = new Set([`${start.x},${start.y}`, `${exitCell.x},${exitCell.y}`]);
  const place = (count, pool) => {
    const out = [];
    for (const c of pool) {
      if (out.length >= count) break;
      const key = `${c.x},${c.y}`;
      if (taken.has(key)) continue;
      taken.add(key);
      out.push({ x: c.x, y: c.y, taken: false });
    }
    return out;
  };
  const keys = place(spec.keys, ends);
  const relics = place(spec.relics, ends.slice(spec.keys));

  const open = [];
  for (let y = 0; y < spec.h; y++) {
    for (let x = 0; x < spec.w; x++) {
      if (distAt(x, y) >= 4) open.push({ x, y });
    }
  }
  shuffle(open, rng);
  const shards = place(spec.shards, open);
  const traps = place(spec.traps, open).map((t) => ({ ...t, sprung: false }));

  const far = open.filter((c) => distAt(c.x, c.y) >= Math.floor(exitCell.dist * 0.55));
  shuffle(far, rng);
  const wardens = place(spec.wardens, far).map((c, i) => ({
    x: c.x, y: c.y, fromX: c.x, fromY: c.y, moveT: 1,
    homeX: c.x, homeY: c.y, patrol: null, speed: 0.74 - floorIndex * 0.02 - i * 0.012,
    timer: 0.3 + i * 0.17, hunting: false, blind: 0,
  }));

  run.floorIndex = floorIndex;
  run.spec = spec;
  run.regionIndex = Math.floor(floorIndex / 3);
  run.region = REGIONS[run.regionIndex];
  run.lanternRadius = run.regionIndex === 2 ? 2 : 3;
  if (run.regionIndex === 0 && floorIndex > 0) {
    run.chalkLeft = Math.min(20, run.chalkLeft + 2);
  }
  // Par from the actual generated route: exit distance plus key detours,
  // at a human exploring pace — not a fixed guess per floor size.
  const keyRoute = keys.reduce((sum, k) => sum + Math.max(0, distAt(k.x, k.y)), 0);
  run.par = Math.max(35, Math.round((exitCell.dist + keyRoute * 0.7) * 0.16) + 12);
  run.maze = maze;
  run.start = start;
  run.exit = { x: exitCell.x, y: exitCell.y, dist: exitCell.dist };
  run.keys = keys;
  run.relics = relics;
  // Wardens patrol plain dead ends, never camp a key or relic cell.
  run.patrolPoints = ends.filter((c) => !taken.has(`${c.x},${c.y}`));
  run.shards = shards;
  run.traps = traps;
  run.wardens = wardens;
  run.keysThisFloor = 0;
  run.floorTime = 0;
  run.floorSteps = 0;
  run.explored = new Uint8Array(spec.w * spec.h);
  run.chalk = new Set();
  run.player = {
    x: start.x, y: start.y, fromX: start.x, fromY: start.y, moveT: 1,
    facing: 'east', invuln: 0,
  };
  run.phase = 'playing';
  revealAround(run, run.lanternRadius);
  say(run, `Floor ${floorIndex + 1} — ${run.region.name}. Find ${spec.keys} key${spec.keys > 1 ? 's' : ''}, reach the green exit.`);
  return run;
}

function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export function say(run, text, seconds = 4) {
  run.message = text;
  run.messageUntil = run.totalTime + seconds;
  run.log.unshift(text);
  run.log = run.log.slice(0, 5);
}

export function revealAround(run, radius) {
  const { x, y } = run.player;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (Math.abs(dx) + Math.abs(dy) > radius + 1) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < run.maze.w && ny < run.maze.h) {
        run.explored[ny * run.maze.w + nx] = 1;
      }
    }
  }
}

export function exploredShare(run) {
  let n = 0;
  for (const v of run.explored) n += v;
  return n / run.explored.length;
}

export function exitUnlocked(run) {
  return run.keysThisFloor >= run.spec.keys;
}

// One grid step. Returns an event string the shell turns into sound/flash, or null.
export function stepPlayer(run, dirName, sprinting = false) {
  if (run.phase !== 'playing') return null;
  const dir = dirByName(dirName);
  const p = run.player;
  p.facing = dirName;
  if (!canMove(run.maze, p.x, p.y, dir)) return 'bump';
  p.fromX = p.x;
  p.fromY = p.y;
  p.x += dir.dx;
  p.y += dir.dy;
  p.moveT = 0;
  run.steps++;
  run.floorSteps++;
  if (sprinting) run.stamina = Math.max(0, run.stamina - 2.2);
  revealAround(run, run.lanternRadius);
  return collectAt(run);
}

function collectAt(run) {
  const p = run.player;
  for (const k of run.keys) {
    if (!k.taken && k.x === p.x && k.y === p.y) {
      k.taken = true;
      run.keysThisFloor++;
      run.keysHeld++;
      run.score += 150;
      say(run, exitUnlocked(run)
        ? 'Last key! The exit gate swings open — follow the compass.'
        : `Key ${run.keysThisFloor}/${run.spec.keys}. The exit is still locked.`);
      return 'key';
    }
  }
  for (const r of run.relics) {
    if (!r.taken && r.x === p.x && r.y === p.y) {
      r.taken = true;
      run.relicsHeld++;
      run.score += 300;
      run.chalkLeft = Math.min(20, run.chalkLeft + 2);
      run.flashCharges = Math.min(9, run.flashCharges + 1);
      say(run, `Relic claimed (+300, +2 chalk, +1 flash). Relics ${run.relicsHeld}/${TOTALS.relics}.`);
      return 'relic';
    }
  }
  for (const s of run.shards) {
    if (!s.taken && s.x === p.x && s.y === p.y) {
      s.taken = true;
      run.shardsHeld++;
      run.score += 25;
      return 'shard';
    }
  }
  for (const t of run.traps) {
    if (!t.sprung && t.x === p.x && t.y === p.y) {
      t.sprung = true;
      const penalty = run.regionIndex === 1 ? 8 : 5;
      run.totalTime += penalty;
      run.floorTime += penalty;
      run.shake = 0.35;
      say(run, `Rune trap! +${penalty} seconds on the clock.`);
      return 'trap';
    }
  }
  if (p.x === run.exit.x && p.y === run.exit.y) {
    if (!exitUnlocked(run)) {
      say(run, `Locked. ${run.spec.keys - run.keysThisFloor} key(s) still hidden in the dead ends.`);
      return 'locked';
    }
    return clearFloor(run);
  }
  return 'step';
}

function clearFloor(run) {
  const parBonus = Math.max(0, Math.round((run.par - run.floorTime) * 4));
  const floorScore = 500 + parBonus;
  run.score += floorScore;
  run.floorResults.push({
    floor: run.floorIndex + 1,
    time: run.floorTime,
    steps: run.floorSteps,
    par: run.par,
    bonus: floorScore,
  });
  if (run.floorIndex >= FLOORS.length - 1) {
    run.phase = 'won';
    say(run, 'You escaped the Lantern Depths!');
    return 'won';
  }
  run.flashCharges = Math.min(9, run.flashCharges + 1);
  run.hearts = Math.min(3, run.hearts + 1); // stairwell rest between floors
  run.phase = 'floorClear';
  run.clearTimer = 1.6;
  say(run, `Floor ${run.floorIndex + 1} cleared (+${floorScore}). Descending…`);
  return 'clear';
}

// Lantern flash: blind every warden within 3 cells for 3 seconds. The escape
// tool for dead ends — charges are scarce (start 3, +1 per relic and per floor).
export function lanternFlash(run) {
  if (run.phase !== 'playing') return null;
  if (run.flashCharges <= 0) {
    say(run, 'No flash charges left. Relics and cleared floors grant +1.');
    return null;
  }
  run.flashCharges--;
  let blinded = 0;
  for (const w of run.wardens) {
    const d = bfsDistances(run.maze, run.player.x, run.player.y)[w.y * run.maze.w + w.x];
    if (d >= 0 && d <= (run.regionIndex === 2 ? 4 : 3)) {
      w.blind = 3;
      w.hunting = false;
      blinded++;
    }
  }
  say(run, blinded ? `Flash! ${blinded} warden(s) blinded for 3s.` : 'Flash — no warden in range.');
  return 'flash';
}

export function dropChalk(run) {
  const key = `${run.player.x},${run.player.y}`;
  if (run.chalk.has(key)) {
    run.chalk.delete(key);
    run.chalkLeft++;
    return 'chalkUp';
  }
  if (run.chalkLeft <= 0) {
    say(run, 'No chalk left. Relics grant +2 chalk.');
    return null;
  }
  run.chalk.add(key);
  run.chalkLeft--;
  return 'chalk';
}

// Advance clocks, wardens and animation. dt in seconds.
export function tick(run, dt) {
  if (run.phase === 'paused' || run.phase === 'won' || run.phase === 'lost') return null;
  // Stairwell transitions are free: total time is exactly the sum of floor times.
  if (run.phase !== 'floorClear') {
    run.totalTime += dt;
    run.floorTime += dt;
  }
  run.stamina = Math.min(100, run.stamina + dt * 18);
  run.shake = Math.max(0, run.shake - dt);
  const p = run.player;
  p.moveT = Math.min(1, p.moveT + dt * 7.5);
  p.invuln = Math.max(0, p.invuln - dt);
  if (run.phase === 'floorClear') {
    run.clearTimer -= dt;
    if (run.clearTimer <= 0) loadFloor(run, run.floorIndex + 1);
    return null;
  }
  let event = null;
  for (const w of run.wardens) {
    if (w.x === p.x && w.y === p.y && p.invuln <= 0 && w.blind <= 0) event = catchPlayer(run) || event;
    if (run.phase !== 'playing') return event;
    w.moveT = Math.min(1, w.moveT + dt * 3.2);
    w.blind = Math.max(0, w.blind - dt);
    w.timer -= dt;
    if (w.timer > 0 || w.blind > 0) continue;
    w.timer = w.speed;
    moveWarden(run, w);
    if (w.x === p.x && w.y === p.y && p.invuln <= 0 && w.blind <= 0) event = catchPlayer(run) || event;
  }
  return event;
}

function moveWarden(run, w) {
  const p = run.player;
  const distToPlayer = bfsDistances(run.maze, w.x, w.y)[p.y * run.maze.w + p.x];
  w.hunting = distToPlayer >= 0 && distToPlayer <= 5;
  let path = null;
  if (w.hunting) {
    path = bfsPath(run.maze, w.x, w.y, p.x, p.y);
  } else {
    if (!w.patrol || (w.x === w.patrol.x && w.y === w.patrol.y)) {
      const ends = run.patrolPoints && run.patrolPoints.length ? run.patrolPoints : deadEnds(run.maze);
      w.patrol = ends[(w.homeX * 7 + w.homeY * 13 + run.floorSteps) % ends.length] || { x: w.homeX, y: w.homeY };
    }
    path = bfsPath(run.maze, w.x, w.y, w.patrol.x, w.patrol.y);
  }
  if (!path || !path.length) return;
  const dir = dirByName(path[0]);
  w.fromX = w.x;
  w.fromY = w.y;
  w.x += dir.dx;
  w.y += dir.dy;
  w.moveT = 0;
}

function catchPlayer(run) {
  run.hearts--;
  run.shake = 0.6;
  if (run.hearts <= 0) {
    run.phase = 'lost';
    say(run, 'The wardens snuffed your lantern.');
    return 'lost';
  }
  run.totalTime += 15;
  run.floorTime += 15;
  const p = run.player;
  p.x = run.start.x;
  p.y = run.start.y;
  p.fromX = p.x;
  p.fromY = p.y;
  p.moveT = 1;
  p.invuln = 2.5;
  revealAround(run, run.lanternRadius);
  say(run, `Caught! −1 heart, +15s, back to the stair. Hearts left: ${run.hearts}.`);
  return 'caught';
}

export function rankFor(run) {
  const parTotal = run.floorResults.reduce((s, r) => s + r.par, 0) || 1;
  const ratio = run.totalTime / parTotal;
  if (run.phase === 'won' && ratio <= 0.75 && run.relicsHeld >= 12) return 'S';
  if (run.phase === 'won' && ratio <= 1) return 'A';
  if (run.phase === 'won' && ratio <= 1.35) return 'B';
  if (run.phase === 'won') return 'C';
  return '—';
}

// Autopilot used by staging screenshots and the self-test: nearest key first,
// then the exit; grabs a relic or shard when it lies within a short detour.
export function autopilotStep(run) {
  if (run.phase === 'floorClear') {
    tick(run, 2);
    return 'descend';
  }
  if (run.phase !== 'playing') return null;
  const p = run.player;
  // Chalk-mark dead ends and much-revisited junctions, exactly what C is for.
  run.autopilotVisits = run.autopilotVisits || new Map();
  const hereKey = `${run.floorIndex}:${p.x},${p.y}`;
  const hereVisits = (run.autopilotVisits.get(hereKey) || 0) + 1;
  run.autopilotVisits.set(hereKey, hereVisits);
  if ((openDirs(run.maze, p.x, p.y).length === 1 || hereVisits === 4)
    && !(p.x === run.start.x && p.y === run.start.y)
    && !run.chalk.has(`${p.x},${p.y}`) && run.chalkLeft > 3) {
    dropChalk(run);
  }
  const targets = [];
  for (const k of run.keys) if (!k.taken) targets.push({ x: k.x, y: k.y, bias: 0 });
  if (!targets.length) targets.push({ x: run.exit.x, y: run.exit.y, bias: 0 });
  for (const r of run.relics) if (!r.taken) targets.push({ x: r.x, y: r.y, bias: 8 });
  let best = null;
  for (const t of targets) {
    const path = bfsPath(run.maze, p.x, p.y, t.x, t.y);
    if (!path) continue;
    const cost = path.length + t.bias;
    if (!best || cost < best.cost) best = { path, cost };
  }
  if (!best || !best.path.length) return null;
  // When a warden is close, score every open corridor by safety vs progress:
  // distance from the nearest warden (BFS, capped) outweighs one step of detour.
  // A blinded warden is scenery: ignore its distance so we walk straight past.
  const wardenDist = run.wardens.map((w) => (w.blind > 0
    ? new Int32Array(run.maze.w * run.maze.h).fill(99)
    : bfsDistances(run.maze, w.x, w.y)));
  const nearestHere = Math.min(...wardenDist.map((d) => d[p.y * run.maze.w + p.x]));
  // Reserve the flash for true traps: a warden adjacent, or every corridor unsafe.
  const openSafeties = DIRS.filter((d) => canMove(run.maze, p.x, p.y, d)).map((d) =>
    Math.min(...wardenDist.map((dist) => dist[(p.y + d.dy) * run.maze.w + (p.x + d.dx)])));
  if (run.flashCharges > 0 && (nearestHere <= 1 || (openSafeties.length && Math.max(...openSafeties) <= 1))) {
    lanternFlash(run);
  }
  if (nearestHere <= 5) {
    const target = targets[0];
    const targetDist = bfsDistances(run.maze, target.x, target.y);
    let choice = null;
    for (const d of DIRS) {
      if (!canMove(run.maze, p.x, p.y, d)) continue;
      const nx = p.x + d.dx;
      const ny = p.y + d.dy;
      const safety = Math.min(8, Math.min(...wardenDist.map((dist) => dist[ny * run.maze.w + nx])));
      const progress = targetDist[ny * run.maze.w + nx];
      run.autopilotVisits = run.autopilotVisits || new Map();
      const visits = run.autopilotVisits.get(`${run.floorIndex}:${nx},${ny}`) || 0;
      const score = Math.min(safety, 5) * 2.2 - progress - visits * visits * 0.9;
      if (!choice || score > choice.score) choice = { dir: d.name, score };
    }
    if (choice) {
      const d = dirByName(choice.dir);
      const key = `${run.floorIndex}:${p.x + d.dx},${p.y + d.dy}`;
      run.autopilotVisits.set(key, (run.autopilotVisits.get(key) || 0) + 1);
      return stepPlayer(run, choice.dir, true);
    }
  }
  return stepPlayer(run, best.path[0], run.stamina > 30);
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
