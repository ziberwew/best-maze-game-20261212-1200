// maze.js — seeded maze generation and grid pathfinding for Lantern Depths.
// A maze is a grid of cells; each cell stores a wall bitmask (N=1, E=2, S=4, W=8).
// Generation is an iterative recursive-backtracker, then "braiding" knocks out a
// share of dead-end walls so the maze has loops: a wrong turn costs time and steps,
// never a full backtrack. Everything here is pure and deterministic per seed, so the
// daily seed, the staging screenshots and the logic self-test all agree.

export const DIRS = [
  { name: 'north', dx: 0, dy: -1, bit: 1, opposite: 4 },
  { name: 'east', dx: 1, dy: 0, bit: 2, opposite: 8 },
  { name: 'south', dx: 0, dy: 1, bit: 4, opposite: 1 },
  { name: 'west', dx: -1, dy: 0, bit: 8, opposite: 2 },
];

export function dirByName(name) {
  return DIRS.find((d) => d.name === name) || null;
}

// mulberry32: small, fast, seedable PRNG. Same seed -> same maze, every machine.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function dailySeed(date = new Date()) {
  const key = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
  return hashSeed(`lantern-depths:${key}`);
}

const idx = (maze, x, y) => y * maze.w + x;
export const inBounds = (maze, x, y) => x >= 0 && y >= 0 && x < maze.w && y < maze.h;
export const cellAt = (maze, x, y) => maze.cells[idx(maze, x, y)];

export function generateMaze(w, h, seed, braidShare = 0.14) {
  const rng = makeRng(seed);
  const maze = { w, h, cells: new Uint8Array(w * h).fill(15) };
  const visited = new Uint8Array(w * h);
  const stack = [{ x: 0, y: h - 1 }];
  visited[idx(maze, 0, h - 1)] = 1;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS.filter((d) => {
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      return inBounds(maze, nx, ny) && !visited[idx(maze, nx, ny)];
    });
    if (!options.length) {
      stack.pop();
      continue;
    }
    const d = options[Math.floor(rng() * options.length)];
    const nx = cur.x + d.dx;
    const ny = cur.y + d.dy;
    maze.cells[idx(maze, cur.x, cur.y)] &= ~d.bit;
    maze.cells[idx(maze, nx, ny)] &= ~d.opposite;
    visited[idx(maze, nx, ny)] = 1;
    stack.push({ x: nx, y: ny });
  }
  braidDeadEnds(maze, rng, braidShare);
  return maze;
}

// Knock a wall out of some dead ends so routes loop instead of forcing backtracks.
function braidDeadEnds(maze, rng, share) {
  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) {
      if (openDirs(maze, x, y).length !== 1 || rng() > share) continue;
      const closed = DIRS.filter((d) => {
        const nx = x + d.dx;
        const ny = y + d.dy;
        return inBounds(maze, nx, ny) && (cellAt(maze, x, y) & d.bit);
      });
      if (!closed.length) continue;
      const d = closed[Math.floor(rng() * closed.length)];
      maze.cells[idx(maze, x, y)] &= ~d.bit;
      maze.cells[idx(maze, x + d.dx, y + d.dy)] &= ~d.opposite;
    }
  }
}

export function openDirs(maze, x, y) {
  const walls = cellAt(maze, x, y);
  return DIRS.filter((d) => !(walls & d.bit) && inBounds(maze, x + d.dx, y + d.dy));
}

export function canMove(maze, x, y, dir) {
  return !(cellAt(maze, x, y) & dir.bit) && inBounds(maze, x + dir.dx, y + dir.dy);
}

// Breadth-first distances from one cell to every reachable cell (-1 = unreachable).
export function bfsDistances(maze, sx, sy) {
  const dist = new Int32Array(maze.w * maze.h).fill(-1);
  const queue = [{ x: sx, y: sy }];
  dist[idx(maze, sx, sy)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const d of openDirs(maze, cur.x, cur.y)) {
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      if (dist[idx(maze, nx, ny)] === -1) {
        dist[idx(maze, nx, ny)] = dist[idx(maze, cur.x, cur.y)] + 1;
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return dist;
}

// Shortest path as a list of direction names, or null when unreachable.
export function bfsPath(maze, sx, sy, tx, ty) {
  if (sx === tx && sy === ty) return [];
  const prev = new Map();
  const seen = new Set([`${sx},${sy}`]);
  const queue = [{ x: sx, y: sy }];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const d of openDirs(maze, cur.x, cur.y)) {
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      const key = `${nx},${ny}`;
      if (seen.has(key)) continue;
      seen.add(key);
      prev.set(key, { from: `${cur.x},${cur.y}`, dir: d.name });
      if (nx === tx && ny === ty) {
        const path = [];
        let k = key;
        while (prev.has(k)) {
          path.unshift(prev.get(k).dir);
          k = prev.get(k).from;
        }
        return path;
      }
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

export function deadEnds(maze) {
  const ends = [];
  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) {
      if (openDirs(maze, x, y).length === 1) ends.push({ x, y });
    }
  }
  return ends;
}

export function farthestCell(maze, sx, sy) {
  const dist = bfsDistances(maze, sx, sy);
  let best = { x: sx, y: sy, dist: 0 };
  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) {
      const d = dist[idx(maze, x, y)];
      if (d > best.dist) best = { x, y, dist: d };
    }
  }
  return best;
}
