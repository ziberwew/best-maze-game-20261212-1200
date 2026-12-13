// main.js — browser shell for Lantern Depths: canvas sizing, keyboard / mouse /
// touch input, the frame loop, and deterministic staging (?shot=cover|play|deep|win)
// that drives the real autopilot through the real simulation so screenshots are
// honest renders of actual run states, never mocked-up screens.

import { bfsPath, dailySeed, hashSeed } from './maze.js';
import { autopilotStep, createRun, dropChalk, exitUnlocked, lanternFlash, loadFloor, say, stepPlayer, tick } from './state.js';
import { VIEW_H, VIEW_W, cellFromPoint, drawWorld } from './render.js';
import { drawInterface } from './hud.js';

function draw(ctx, run, nowMs) {
  const t = nowMs / 1000;
  drawWorld(ctx, run, t);
  drawInterface(ctx, run, t);
}
import { playSound, toggleMute, unlockAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');
const baseSeed = seedParam ? hashSeed(seedParam) : dailySeed();
let run = createRun(baseSeed);

const held = new Set();
let clickPath = [];
let stepCooldown = 0;
let lastMs = performance.now();

const KEY_DIRS = {
  ArrowUp: 'north', KeyW: 'north',
  ArrowRight: 'east', KeyD: 'east',
  ArrowDown: 'south', KeyS: 'south',
  ArrowLeft: 'west', KeyA: 'west',
};

function announce() {
  status.textContent = `Floor ${run.floorIndex + 1} of 9, ${run.region.name}. `
    + `Keys ${run.keysThisFloor} of ${run.spec.keys}. Hearts ${run.hearts}. Score ${run.score}. ${run.message}`;
}

function act(event) {
  if (event) playSound(event);
  announce();
}

function restartFloor() {
  const keep = {
    hearts: run.hearts, score: run.score, steps: run.steps, totalTime: run.totalTime,
    keysHeld: run.keysHeld - run.keysThisFloor, relicsHeld: run.relicsHeld,
    shardsHeld: run.shardsHeld, chalkLeft: run.chalkLeft, floorResults: run.floorResults,
  };
  loadFloor(run, run.floorIndex);
  Object.assign(run, keep);
  run.totalTime += 10;
  say(run, 'Floor restarted (+10s). The wardens remember you.');
  clickPath = [];
}

function newRun(seed) {
  run = createRun(seed);
  clickPath = [];
  held.clear();
  announce();
}

window.addEventListener('keydown', (ev) => {
  unlockAudio();
  if (KEY_DIRS[ev.code]) {
    held.add(KEY_DIRS[ev.code]);
    clickPath = [];
    ev.preventDefault();
    return;
  }
  if (ev.code === 'KeyC') act(dropChalk(run));
  else if (ev.code === 'Space' || ev.code === 'KeyF') {
    act(lanternFlash(run));
    ev.preventDefault();
  }
  else if (ev.code === 'KeyP') {
    if (run.phase === 'playing') run.phase = 'paused';
    else if (run.phase === 'paused') run.phase = 'playing';
    announce();
  } else if (ev.code === 'KeyR' && run.phase === 'playing') restartFloor();
  else if (ev.code === 'KeyM') say(run, toggleMute() ? 'Sound off.' : 'Sound on.');
  else if (ev.code === 'KeyN') newRun((Math.random() * 0xffffffff) >>> 0);
  else if (ev.code === 'Enter' && (run.phase === 'won' || run.phase === 'lost')) newRun(dailySeed());
});

window.addEventListener('keyup', (ev) => {
  if (KEY_DIRS[ev.code]) held.delete(KEY_DIRS[ev.code]);
});

function canvasPoint(ev) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((ev.clientX - rect.left) / rect.width) * VIEW_W,
    y: ((ev.clientY - rect.top) / rect.height) * VIEW_H,
  };
}

let touchStart = null;
canvas.addEventListener('pointerdown', (ev) => {
  unlockAudio();
  touchStart = canvasPoint(ev);
  if (run.phase === 'paused') {
    run.phase = 'playing';
    return;
  }
  if (run.phase !== 'playing') return;
  const cell = cellFromPoint(run, touchStart.x, touchStart.y);
  if (!cell) return;
  if (cell.x === run.player.x && cell.y === run.player.y) {
    act(dropChalk(run));
    return;
  }
  const path = bfsPath(run.maze, run.player.x, run.player.y, cell.x, cell.y);
  if (path) clickPath = path;
});
canvas.addEventListener('pointerup', (ev) => {
  if (!touchStart) return;
  const end = canvasPoint(ev);
  const dx = end.x - touchStart.x;
  const dy = end.y - touchStart.y;
  touchStart = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 36 || run.phase !== 'playing') return;
  clickPath = [];
  const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'east' : 'west') : (dy > 0 ? 'south' : 'north');
  act(stepPlayer(run, dir));
});

function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - lastMs) / 1000);
  lastMs = nowMs;
  stepCooldown -= dt;
  if (run.phase === 'playing' && stepCooldown <= 0) {
    const sprinting = (held.has('shift') || window.__shiftHeld) && run.stamina > 2;
    let dir = null;
    for (const d of held) if (d !== 'shift') dir = d;
    if (!dir && clickPath.length) dir = clickPath.shift();
    if (dir) {
      const event = stepPlayer(run, dir, sprinting);
      if (event === 'bump') clickPath = [];
      act(event);
      stepCooldown = sprinting ? 0.085 : 0.14;
    }
  }
  act(tick(run, dt));
  draw(ctx, run, nowMs);
  requestAnimationFrame(frame);
}

window.addEventListener('keydown', (ev) => {
  if (ev.code === 'ShiftLeft' || ev.code === 'ShiftRight') window.__shiftHeld = true;
});
window.addEventListener('keyup', (ev) => {
  if (ev.code === 'ShiftLeft' || ev.code === 'ShiftRight') window.__shiftHeld = false;
});

// ---- staging: real autopilot runs, frozen at photogenic moments ----
function simulateSteps(count, dtPerStep = 0.12) {
  for (let i = 0; i < count && run.phase !== 'won' && run.phase !== 'lost'; i++) {
    autopilotStep(run);
    tick(run, dtPerStep);
  }
}

function simulateUntilFloor(floorIndex, extraSteps) {
  let guard = 0;
  while (run.floorIndex < floorIndex && run.phase !== 'won' && run.phase !== 'lost' && guard++ < 9000) {
    autopilotStep(run);
    tick(run, 0.12);
  }
  simulateSteps(extraSteps);
}

function stage(name) {
  if (name === 'play') {
    simulateSteps(100);
  } else if (name === 'cover') {
    simulateUntilFloor(4, 160);
  } else if (name === 'deep') {
    simulateUntilFloor(7, 160);
  } else if (name === 'win') {
    let guard = 0;
    while (run.phase !== 'won' && run.phase !== 'lost' && guard++ < 14000) {
      autopilotStep(run);
      tick(run, 0.12);
    }
  }
  // Settle animation so the screenshot shows crisp positions, message fresh.
  run.player.moveT = 1;
  for (const w of run.wardens) w.moveT = 1;
  if (run.phase === 'playing') {
    const hunting = run.wardens.filter((w) => w.hunting).length;
    say(run, hunting
      ? 'A warden is hunting you — Space to flash, Shift to sprint!'
      : exitUnlocked(run)
        ? 'Every key held — the exit gate is open. Run for it!'
        : `${run.region.name} — ${run.region.trait}.`);
  }
  run.messageUntil = run.totalTime + 60;
}

const shot = params.get('shot');
if (shot) stage(shot);
announce();
draw(ctx, run, performance.now());
window.__lantern = { get run() { return run; }, newRun };
if (!shot) requestAnimationFrame(frame);
else {
  // One gentle animation loop so glows pulse, but no clock advance: frozen state.
  const frozen = (nowMs) => {
    draw(ctx, run, nowMs);
    requestAnimationFrame(frozen);
  };
  requestAnimationFrame(frozen);
}
