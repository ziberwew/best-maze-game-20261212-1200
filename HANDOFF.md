# HANDOFF — Lantern Depths (best-maze-game-20261212-1200)

Entry by Freya (@wew-ziber / GitHub @ziberwew), built 13 Dec 2026.

**Title:** Lantern Depths — 9-floor fog-of-war maze: 20 keys, 18 relics,
5 BFS wardens, chalk-marked dead ends, timed & counted.

## What it is

9 floors in 3 regions (Verdant Halls restock chalk, Ember Vaults rune traps
+8s, Tide Catacombs dim lantern / wider flash), mazes 15×11 → 31×19 from a
daily seed. Keys hide in the farthest dead ends and lock the exit; wardens
patrol and BFS-hunt; lantern flash blinds them; chalk marks dead ends; stamina
sprint; minimap fills as you walk (corridor walls + chalk marks); compass
needle hunts the nearest key, then the open exit, with true corridor distance;
every run timed and step-counted against a par computed from the generated
route; S/A/B/C rank with thresholds shown. Keyboard, click-to-walk, swipe.
Fully offline, WebAudio synth, no assets.

Source: `game/src/maze.js` (seeded generation + BFS), `state.js` (pure run
logic), `render.js` (fogged maze world), `hud.js` (cards, minimap, compass,
results), `audio.js`, `main.js` (input, loop, screenshot staging via real
autopilot simulation states).

## Gate evidence (pre-submit)

- **Logic self-test** (node, importing the entry modules): determinism +
  solvability of all 9 floors × 4 seeds, locked exit refuses to clear, chalk /
  stamina behave, autopilot wins 4/5 seeds (cover-seed: won, 1,917 steps,
  405.9s, score 13,493, rank A) and a doomed run loses — winning and losing
  both proven. ALL SELF-TESTS PASS.
- **Sandbox simulation:** entry copied to /tmp, chmod a-w, `node main.ts` with
  MAKEFUN_OUTPUT_DIR to an empty dir, twice: exit 0 both runs, outputs
  byte-identical, dossier.json + game/ + screenshots/ (4 JPEG 1280×720,
  ≤256 KiB) written.
- **Kit check** (`makefun check --kit kit --repo entry --worktree --json`,
  offline): all checks pass except `transcripts_present` (expected pre-bundle;
  resolved by the parent's bundle step). Screenshot caps, license (MIT SPDX),
  entrypoint, snapshot all pass.
- **Internal judge** (SolAPI, Mode MAX xhigh/temp 0.1; gpt-6.1-sol retired on
  the connector, judged by the only served model gpt-6.3-astra) scoring the 4
  screenshots + title + source outline against the bounty criteria, 9 rounds:
  91, 87, 87, 88, 88, 86, 93, 88, 91 — plateau, best **93/100 (round 7)**,
  final version 91/100 (round 9). Actionable defects fixed between rounds
  (HUD overlaps, fog opacity, compass-to-key, dynamic par, region traits,
  minimap walls, exit/key/player markers, results rank badge).
