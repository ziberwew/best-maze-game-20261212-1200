# best-maze-game-20261212-1200

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/ziberwew/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/ziberwew/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Lantern Depths — 9-floor fog-of-war maze: 20 keys, 18 relics, 5 BFS wardens, chalk-marked dead ends, timed & counted.**

Descend 9 floors through 3 regions, from a 15×11 maze to a 31×19 one: Verdant
Halls restock your chalk, Ember Vaults rune traps cost +8s, and in the Tide
Catacombs your lantern dims while its flash reaches farther. Every floor hides
its keys in the farthest dead ends and locks the green exit until you hold them
all. The minimap fills in as you walk (corridor walls and chalk marks included),
the compass needle hunts the nearest key and then the open exit, and the run is
timed and step-counted against a par computed from each generated route.

Tools that change the route: chalk marks for dead ends you have already tried
(C), a lantern flash that blinds wardens for 3 seconds (Space), and a stamina
sprint (Shift). Wardens patrol the dead ends and hunt by shortest path when you
come within 5 cells; rune traps add 5 seconds, a catch costs a heart and 15
seconds. Collect 182 lantern shards and 18 relics, clear all 9 floors, and earn
an S/A/B/C rank on the results screen. A fresh daily seed every day, fully
offline, no network requests.

Controls: WASD / arrow keys, or click a cell to walk there; swipe on touch.
C chalk · Space flash · Shift sprint · P pause · R restart floor · M mute ·
N new seed.

Source layout: `game/src/maze.js` (seeded generation + BFS), `state.js` (the
whole run as pure logic), `render.js` (the fogged maze world), `hud.js` (stat
cards, minimap, compass, results), `audio.js` (WebAudio synth, no audio
files), `main.js` (input, loop, screenshot staging).

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
# then serve game/ statically, e.g. python3 -m http.server -d game 8080
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
