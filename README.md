# The Firefly and the Live Rails

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/meongs123/lentera-akar/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/meongs123/lentera-akar/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Every rail zap costs +3 seconds.** Guide a firefly lantern (Lentera
Akar) through mossy root channels without brushing the live brass
rails, light the stone checkpoints, and open the dawn gate. Fast is easy; fast and
clean is the game. Five handcrafted levels, a fog-of-war root map that
fills as you go, arc gates that hum before they strike, Getah Pelindung
sap-shields hidden in dead ends, and every run timed to a tenth of a
second against par.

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
  Getah Pelindung charge, Esc/P pauses, R (hold) restarts, M mutes.
- **Tiered punishment, never a full restart.** A slow brush with a rail
  zaps: +3.0s, a small bounce, the clean-run bonus gone, 0.9s of mercy.
  A fast hit or a live arc gate crashes: +6.0s and respawn at the last
  lit checkpoint in under a second — fog, pods and checkpoints stay.
- **Fog lives only on the minimap.** The main screen is always fully lit;
  a killing rail is never hidden. The root map fills tile by tile as you
  explore and persists through respawns.
- **Arc gates** telegraph with glow and hum, strike, then rest — the safe
  window is always at least 1.2 seconds. **Getah Pelindung** (E, 4s, max
  3 charges, +1 from amber pods in dead ends) insulates you from rails
  and arcs while walls still collide.
- **Scoring:** total time (run + penalties) against par for gold/silver/
  bronze, plus a clean-run bonus, pod bonuses and zap deductions. Best
  times and unlocks persist locally.

## Architecture

Two worlds, one direction: `InputIntent -> Simulation -> Snapshot/Event
-> Renderer/HUD/Minimap/Audio`. The deterministic 2D simulation
(`game/src/sim.js`, 120 fixed ticks/sec, no wall clock, no unseeded
random) is the single truth for position, physics, collision, rails,
arcs, checkpoints, tool, timer, score, fog and winning. The Three.js
renderer (`game/src/render.js`) only reads snapshots and events — a 2.5D
skin over the sim: mossy stone channels, root tubes, brass rails with
ceramic insulators, a multi-part firefly lantern with a true hitbox ring
and contact shadow on the floor, pooled particles, procedural canvas
textures, one shadow light, DPR capped, auto quality tiers. Levels are
ASCII (`# . S E C o x G`) parsed and validated (BFS solvable, checkpoint
order, safe spawn, arc safe-window) before they can ship; `tests/`
proves determinism, collision, zap/crash rules, tool insulation and arc
phases.

All art, names and sound are original and procedural — WebAudio synth
only, no audio files, no external assets, no network at runtime.
Three.js is vendored minified under MIT (`game/vendor/THREE-LICENSE.txt`).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
