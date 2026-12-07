// Headless smoke tests for the world rules (no browser): kickoff, clock,
// goal detection, golden goal, full time, tackle/pass/switch, the role AI,
// the shootout loop, and the attract mode scoring. Run: node tests/smoke.mjs

import { createWorld, EVENT_GOAL, EVENT_OVER } from '../game/src/world.js';
import { createRandom } from '../game/src/random.js';
import { MATCH_SECONDS, PITCH, STEP } from '../game/src/config.js';

let passed = 0;
let failed = 0;

function check(name, cond) {
  if (cond) {
    passed += 1;
    console.log(`  ok  ${name}`);
  } else {
    failed += 1;
    console.log(`FAIL  ${name}`);
  }
}

function newWorld(seed = 20261207) {
  return createWorld(createRandom(seed));
}

const IDLE = { mx: 0, my: 0, a: false, b: false };

function stepSeconds(world, seconds, p1 = IDLE, p2 = null) {
  let events = 0;
  const n = Math.floor(seconds / STEP);
  for (let i = 0; i < n; i += 1) events |= world.step(STEP, p1, p2);
  return events;
}

// --- Kickoff + clock -------------------------------------------------------
console.log('kickoff + clock');
{
  const world = newWorld();
  world.resetMatch('quick');
  check('starts in kickoff with 90s', world.state.phase === 'kickoff' && world.state.timeLeft === MATCH_SECONDS);
  check('kickoff team has the ball', world.state.ball.carrier === 0);
  check('CORAL #9 is controlled', world.state.players[0].controlled);
  stepSeconds(world, 1);
  check('kickoff ends into play', world.state.phase === 'play');
  const t0 = world.state.timeLeft;
  stepSeconds(world, 2);
  check('clock runs while playing', world.state.timeLeft < t0 - 1.9);
}

// --- Goal detection ---------------------------------------------------------
console.log('goal detection');
{
  const world = newWorld();
  world.resetMatch('quick');
  stepSeconds(world, 1);
  const ball = world.state.ball;
  ball.carrier = -1;
  ball.x = PITCH.x + PITCH.width - 30;
  ball.y = PITCH.y + PITCH.height / 2;
  ball.vx = 500;
  ball.vy = 0;
  let events = 0;
  for (let i = 0; i < 60 && !(events & EVENT_GOAL); i += 1) events |= world.step(STEP, IDLE, null);
  check('ball in the net scores for CORAL', (events & EVENT_GOAL) !== 0 && world.state.score.CORAL === 1);
  check('phase is goal with a celebration', world.state.phase === 'goal' && world.state.goalTimer > 0);
  check('scorer recorded', world.state.scorers.length === 1 && world.state.scorers[0].team === 'CORAL');
  stepSeconds(world, 4);
  check('kickoff resumes for the conceding side', world.state.phase === 'play' && world.state.kickoffTeam === 'AZUR');
}

// --- Full time + golden goal --------------------------------------------------
console.log('full time + golden goal');
{
  const world = newWorld();
  world.resetMatch('quick');
  world.forceGoal('CORAL', 'Raka');
  stepSeconds(world, 4);
  // Golden goal can extend the match past the clock, so allow 300s of play.
  for (let i = 0; i < Math.floor(300 / STEP) && world.state.phase !== 'over'; i += 1) {
    world.step(STEP, IDLE, null);
  }
  check('leading at 0:00 ends the match', world.state.phase === 'over' && world.state.result === 'win');
  check('final score kept', world.state.score.CORAL === 1 && world.state.score.AZUR === 0);
}
{
  const world = newWorld();
  world.resetMatch('quick');
  for (let i = 0; i < Math.floor(100 / STEP) && !world.state.goldenGoal; i += 1) {
    world.step(STEP, IDLE, null);
  }
  check('a draw at 0:00 goes to golden goal', world.state.goldenGoal && world.state.phase === 'play');
  world.forceGoal('AZUR', 'Arka');
  check('golden goal ends it at once', world.state.phase === 'over' && world.state.result === 'lose');
}

// --- Tackle pops the ball loose ------------------------------------------------
console.log('tackle + switch + pass');
{
  const world = newWorld();
  world.resetMatch('quick');
  stepSeconds(world, 1);
  // Put an AZUR tackler mid-lunge on top of the CORAL carrier.
  const carrier = world.state.players[0];
  const tackler = world.state.players[3];
  tackler.x = carrier.x + 24;
  tackler.y = carrier.y;
  tackler.fx = -1;
  tackler.fy = 0;
  tackler.lunge = 0.2;
  tackler.tackleCd = 0;
  check('carrier holds the ball before the tackle', world.state.ball.carrier === 0);
  world.step(STEP, IDLE, null);
  check('the lunge pops the ball loose', world.state.ball.carrier === -1);
  check('the loose ball flies away from the tackler', Math.abs(world.state.ball.vx) > 100);
}
{
  // Switch hands control to the teammate nearest the ball.
  const world = newWorld();
  world.resetMatch('quick');
  stepSeconds(world, 1);
  world.state.ball.carrier = -1;
  world.state.ball.x = world.state.players[2].x + 5;
  world.state.ball.y = world.state.players[2].y;
  world.state.ball.vx = 0;
  world.state.ball.vy = 0;
  world.step(STEP, { mx: 0, my: 0, a: false, b: true }, null);
  check('switch moves control to another CORAL player', world.state.controlled.CORAL !== 0);
}

// --- Role AI -------------------------------------------------------------------
console.log('role ai');
{
  const world = newWorld();
  world.resetMatch('quick');
  stepSeconds(world, 3);
  const roles = new Set(world.state.players.filter((p) => p.team === 'AZUR').map((p) => p.role));
  check('AI assigns all three roles', roles.has('chase') && roles.has('support') && roles.has('defend'));
  const moved = world.state.players.some((p) => Math.abs(p.vx) > 1 || Math.abs(p.vy) > 1);
  check('AI players move', moved);
}

// --- Attract mode scores (the living title must not be a 0-0 dead frame) --------
console.log('attract mode');
{
  const world = newWorld(7);
  world.resetMatch('attract');
  let goals = 0;
  for (let i = 0; i < Math.floor(90 / STEP); i += 1) {
    const before = world.state.score.CORAL + world.state.score.AZUR;
    world.step(STEP, null, null);
    const after = world.state.score.CORAL + world.state.score.AZUR;
    if (after > before) goals += 1;
    if (world.state.phase === 'over') break;
  }
  check(`attract AI scores within 90s (goals: ${goals})`, goals >= 1);
}

// --- Penalty Shootout ------------------------------------------------------------
console.log('shootout');
{
  const world = newWorld(11);
  world.startShootout();
  check('shootout starts in aim phase, CORAL kicks', world.state.shootout.phase === 'aim' && world.state.shootout.turn === 'CORAL');
  let guard = 0;
  while (!world.state.shootout.done && guard < 6000) {
    const s = world.state.shootout;
    let input = IDLE;
    if (s.phase === 'aim') input = { mx: 0.4, my: 0, a: true, b: false };
    else if (s.phase === 'power') input = { mx: 0, my: 0, a: guard % 23 === 0, b: false };
    else if (s.phase === 'dive') input = { mx: -0.8, my: 0, a: false, b: false };
    world.step(STEP, input, null);
    guard += 1;
  }
  check('shootout finishes with a result', world.state.shootout.done && world.state.phase === 'over');
  // A shootout can be decided early (3–0 after three rounds), so the kick
  // counts need not reach five each — but both sides took the same rounds.
  check('both sides took the same rounds',
    world.state.shootout.kicks.CORAL.length === world.state.shootout.kicks.AZUR.length
    && world.state.shootout.kicks.CORAL.length >= 3);
  check('shootout result is a win or a loss', world.state.result === 'shootout-win' || world.state.result === 'shootout-lose');
}

// --- Ball physics ------------------------------------------------------------------
console.log('ball physics');
{
  const world = newWorld();
  world.resetMatch('quick');
  stepSeconds(world, 1);
  const ball = world.state.ball;
  ball.carrier = -1;
  ball.x = PITCH.x + 100;
  ball.y = PITCH.y + 60;
  ball.vx = -400;
  ball.vy = 0;
  const x0 = ball.x;
  world.step(STEP, IDLE, null);
  check('ball rolls and slows with friction', ball.x < x0 && Math.abs(ball.vx) < 400);
  // Wall bounce on the top edge.
  ball.y = PITCH.y + 12;
  ball.vy = -300;
  world.step(STEP, IDLE, null);
  check('ball bounces off the top wall', ball.vy > 0);
}

console.log(`\nsmoke: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
