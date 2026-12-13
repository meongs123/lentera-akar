# The Burrow Mouse and the Live Roots

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/meongs123/lentera-akar/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/meongs123/lentera-akar/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Every live-root sting costs +3 seconds.** Guide one small mouse — big
ears, long tail, teal scarf — through a living underground burrow:
dark soil-strata walls, pale packed-sand tunnels, glowing mushrooms,
crystals, and a crowd of ambient burrow dwellers (worms, beetles, ant
trails carrying cheese crumbs, glowcap folk, moles, snails and other
mice peeking from their holes). Slip past the thorny live roots glowing
orange-red, light the glowcap checkpoints, and reach the daylight hole
marked EXIT. Fast is easy; fast and clean is the game. Five handcrafted
levels, a fog-of-war burrow map that fills as you go, arc-root gates
that hum before they strike, mud-coat cheese hidden in dead ends, and
every run timed to a tenth of a second against par.

## Run it

```sh
# play: open game/index.html in a desktop browser (offline, no network)
# hand in: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## How it plays

- **One inertia physics, two fair inputs.** Hold-click and pull with the
  mouse (cursor distance on the floor is target speed, with a deadzone),
  or steer with WASD/arrows. Same max speed, acceleration, damping and
  brake either way. Shift is precision (~45%), Space brakes, E spends a
  mud-coat charge, Esc/P pauses, R (hold) restarts, M mutes.
- **Tiered punishment, never a full restart.** A slow brush with a live
  root stings: +3.0s, a small bounce, the clean-run bonus gone, 0.9s of
  mercy. A fast hit or a live arc-root gate crashes: +6.0s and respawn
  at the last lit checkpoint in under a second — fog, cheese and
  checkpoints stay.
- **Fog lives only on the minimap.** The main screen is always fully
  lit; a killing root is never hidden. The burrow map fills tile by
  tile as you explore and persists through respawns.
- **Arc-root gates** telegraph with glow and hum, strike, then rest —
  the safe window is always at least 1.2 seconds. **Mud coat** (E, 4s,
  max 3 charges, +1 from cheese wedges in dead ends) insulates you
  from roots and arcs while walls still collide.
- **Scoring:** total time (run + penalties) against par for
  gold/silver/bronze, plus a clean-run bonus, cheese bonuses and sting
  deductions. Best times and unlocks persist locally.
- The burrow dwellers are ambient life only — they sway, crawl and
  peek, but they never block a tunnel or change a rule.

## Architecture

Two worlds, one direction: `InputIntent -> Simulation -> Snapshot/Event
-> Renderer/HUD/Minimap/Audio`. The deterministic 2D simulation
(`game/src/sim.js`, 120 fixed ticks/sec, no wall clock, no unseeded
random) is the single truth for position, physics, collision, live
roots, arcs, checkpoints, tool, timer, score, fog and winning. The
Three.js renderer (`game/src/render.js`) only reads snapshots and
events — a 2.5D skin over the sim: soil-strata walls against pale
tunnel floors (the maze reads at thumbnail size), root tubes, thorny
orange-red live roots with a true collision-segment glow, a multi-part
mouse hero (layered fur texture, ears, whiskers, scarf, tail) with a
true hitbox ring and contact shadow on the floor, ~100 animated
ambient NPCs placed on wall tops and tunnel edges, pooled particles,
procedural canvas textures, one shadow light, DPR capped, auto quality
tiers. Levels are ASCII (`# . S E C o x G`) parsed and validated (BFS
solvable, checkpoint order, safe spawn, arc safe-window) before they
can ship; `tests/` proves determinism, collision, sting/crash rules,
tool insulation and arc phases.

All art, names and sound are original and procedural — WebAudio synth
only, no audio files, no external assets, no network at runtime.
Three.js is vendored minified under MIT (`game/vendor/THREE-LICENSE.txt`).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
