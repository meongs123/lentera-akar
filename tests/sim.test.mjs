/* Lentera Akar sim tests — run: node tests/sim.test.mjs */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const sandbox = { window: {}, console };
vm.createContext(sandbox);
for (const f of ['levels.js', 'sim.js']) {
  vm.runInContext(fs.readFileSync(path.join(here, '..', 'game', 'src', f), 'utf8'), sandbox, { filename: f });
}
const LA = sandbox.window.LA;

let passed = 0, failed = 0;
function ok(cond, name, extra = '') {
  if (cond) { passed++; console.log('  ok  ' + name); }
  else { failed++; console.log('FAIL  ' + name + (extra ? ' — ' + extra : '')); }
}
const idle = { mx: 0, my: 0 };

/* 1. All 5 levels valid */
console.log('levels:');
ok(LA.LEVELS.length === 5, '5 levels');
LA.LEVELS.forEach((lv, i) => {
  const v = LA.validateLevel(lv);
  console.log(`  L${i + 1} ${lv.name} par=${lv.par}s pathLen=${v.stats.pathLen} minClearance=${v.stats.minClearance}`);
  ok(v.ok, `L${i + 1} valid`, v.errors.join('; '));
  ok(v.stats.pathLen > 20, `L${i + 1} pathLen sane`);
});

/* 2. Determinism: same intents, 600 ticks, identical position */
{
  const script = [];
  for (let t = 0; t < 600; t++) {
    const phase = Math.floor(t / 90) % 4;
    script.push([
      { mx: 1, my: 0 }, { mx: 0.6, my: 0.8 }, { mx: -0.3, my: 1, precision: true },
      { mx: 0, my: 0, brake: true }
    ][phase]);
  }
  const run = () => {
    const s = LA.createSim(2);
    for (const intent of script) s.step(intent);
    return s;
  };
  const a = run(), b = run();
  ok(a.pos.x === b.pos.x && a.pos.y === b.pos.y && a.tick === b.tick && a.penalty === b.penalty,
    'determinism 600 ticks exact', `${a.pos.x},${a.pos.y} vs ${b.pos.x},${b.pos.y}`);
}

/* 3. Wall collision at max speed: drive east into the border wall, never inside it */
{
  const s = LA.createSim(0);
  let maxX = 0, insideWall = false;
  for (let t = 0; t < 1200; t++) {
    s.step({ mx: 1, my: 0 });
    maxX = Math.max(maxX, s.pos.x);
    if (s.parsed.walls.has(Math.floor(s.pos.x) + ',' + Math.floor(s.pos.y))) insideWall = true;
  }
  /* Pillar at (11,1) stops the lantern at x <= 11 - radius. */
  ok(!insideWall, 'never inside a wall tile at max speed');
  ok(maxX <= 11 - LA.CONST.radius + 1e-9, 'stopped by pillar, no tunneling', 'maxX=' + maxX);
  ok(maxX > 10, 'actually travelled to the pillar', 'maxX=' + maxX);
}

/* 4. Soft zap: slow contact +3s exactly once thanks to immunity */
{
  const s = LA.createSim(0);
  /* Rail segment (6.5,2.5)-(8.5,2.5). Approach slowly from above. */
  s.pos.x = 7.5; s.pos.y = 1.9; s.vel.x = 0; s.vel.y = 0;
  s.started = true;
  for (let t = 0; t < 240 && s.zaps === 0; t++) s.step({ mx: 0, my: 0.25, precision: true });
  ok(s.zaps === 1, 'soft zap happened', 'zaps=' + s.zaps);
  ok(s.penalty === 3, 'zap penalty exactly +3s', 'penalty=' + s.penalty);
  ok(s.clean === false, 'clean bonus lost');
  ok(s.events.some(e => e.type === 'zap'), 'zap event emitted');
  /* Keep pushing into the rail during immunity: no second zap. */
  for (let t = 0; t < 60; t++) s.step({ mx: 0, my: 0.25, precision: true });
  ok(s.zaps === 1, 'immunity prevents repeat zap', 'zaps=' + s.zaps);
}

/* 5. Hard crash: fast rail contact -> +6s, respawn at checkpoint, fog kept */
{
  const s = LA.createSim(0);
  /* Light the checkpoint at (3,7) by standing on it, then explore fog. */
  s.pos.x = 3.5; s.pos.y = 7.5; s.step(idle);
  ok(s.checkpointIndex === 1, 'checkpoint lit', 'idx=' + s.checkpointIndex);
  const fogBefore = s.fog.size;
  ok(fogBefore > 10, 'fog revealed', 'fog=' + fogBefore);
  /* Slam into the rail at (6.5..8.5, 2.5) at full speed. */
  s.pos.x = 7.5; s.pos.y = 1.6; s.vel.x = 0; s.vel.y = 4.6; s.started = true;
  for (let t = 0; t < 60 && s.crashes === 0; t++) s.step({ mx: 0, my: 1 });
  ok(s.crashes === 1 && s.state === 'respawning', 'hard crash -> respawning', s.state);
  ok(s.penalty === 6, 'crash penalty exactly +6s', 'penalty=' + s.penalty);
  for (let t = 0; t < 120 && s.state === 'respawning'; t++) s.step(idle);
  ok(s.state !== 'respawning', 'respawn completed <1s');
  ok(Math.abs(s.pos.x - 3.5) < 1e-9 && Math.abs(s.pos.y - 7.5) < 1e-9,
    'respawned at checkpoint', `${s.pos.x},${s.pos.y}`);
  ok(s.fog.size >= fogBefore, 'fog intact after respawn', `${s.fog.size} >= ${fogBefore}`);
  ok(s.events.some(e => e.type === 'crash') && s.events.some(e => e.type === 'respawn'),
    'crash+respawn events emitted');
}

/* 6. Resin tool protects from rails (and consumes a charge, edge-triggered) */
{
  const s = LA.createSim(0);
  s.pos.x = 7.5; s.pos.y = 1.9; s.started = true;
  s.step({ mx: 0, my: 0, tool: true });
  ok(s.charges === 0 && s.protectedT > 3.9, 'tool consumed charge, shield up',
    `charges=${s.charges} protectedT=${s.protectedT}`);
  for (let t = 0; t < 240; t++) s.step({ mx: 0, my: 0.5, tool: true }); // held, must not retrigger
  ok(s.zaps === 0 && s.crashes === 0 && s.penalty === 0, 'shielded rail contact unpunished');
  ok(s.pos.y > 2.5, 'crossed the rail line while shielded', 'y=' + s.pos.y);
}

/* 7. Arc phase cycle per tick: on -> off -> warn -> on */
{
  const s = LA.createSim(0);
  const arc = s.parsed.arcs[0]; // period 4.6, offset 0
  const seen = [];
  for (let t = 0; t <= Math.ceil(arc.period * LA.TICK); t++) {
    const ph = s.arcPhase(arc);
    if (seen[seen.length - 1] !== ph) seen.push(ph);
    s.tick++;
  }
  ok(JSON.stringify(seen) === JSON.stringify(['on', 'off', 'warn', 'on']),
    'arc phase order on->off->warn->on', seen.join('>'));
  /* Live arc contact = hard crash even at low speed. */
  const s2 = LA.createSim(0);
  s2.pos.x = 16.5; s2.pos.y = 9.5; s2.started = true; // on the arc segment, tick 0 = on
  s2.step(idle);
  ok(s2.crashes === 1, 'live arc contact crashes at any speed');
}

/* 8. Pod, finish, medal, score */
{
  const s = LA.createSim(0);
  const pod = s.parsed.pods[0];
  s.pos.x = pod.x + 0.5; s.pos.y = pod.y + 0.5; s.step(idle);
  ok(s.takenPods.size === 1 && s.charges === 2, 'pod grants +1 charge');
  s.pos.x = s.parsed.exit.x + 0.5; s.pos.y = s.parsed.exit.y + 0.5;
  s.started = true; s.time = 20; // under par 30
  s.step(idle);
  ok(s.finished && s.state === 'finished', 'finish at dawn gate');
  ok(s.medal() === 'emas', 'gold medal under par', s.medal());
  ok(s.score() > 0, 'score positive', 'score=' + s.score());
  ok(s.events.some(e => e.type === 'finish'), 'finish event emitted');
  const slow = LA.createSim(0);
  slow.pos.x = slow.parsed.exit.x + 0.5; slow.pos.y = slow.parsed.exit.y + 0.5;
  slow.started = true; slow.time = 100;
  slow.step(idle);
  ok(slow.medal() === 'selesai', 'slow finish still completes', slow.medal());
}

/* 9. Timer starts on first input; precision caps speed */
{
  const s = LA.createSim(0);
  for (let t = 0; t < 120; t++) s.step(idle);
  ok(s.time === 0 && !s.started, 'timer idle before first input');
  for (let t = 0; t < 240; t++) s.step({ mx: 1, my: 0, precision: true });
  const sp = Math.hypot(s.vel.x, s.vel.y);
  ok(s.time > 1.9, 'timer runs after input', 'time=' + s.time);
  ok(sp <= LA.CONST.maxSpeed * LA.CONST.precisionFactor + 1e-9,
    'precision speed cap', 'speed=' + sp);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
