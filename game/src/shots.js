// The screenshot scenes behind ?shot=start|play|goal|complete. Each one
// plays the real rules forward from a fresh world, steered by a simple
// autopilot (chase the ball, shoot inside range), so every frame is a state
// a real playthrough reaches and the same seed always gives the same frame.
// A forced goal (through the world's own goal path) is only the fallback
// when the autopilot has not scored by the time budget.

import { GOAL_CELEBRATION, MATCH_SECONDS, PITCH, STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_SHOOTOUT, SCREEN_TITLE } from './render.js';

const SIM_LIMIT = 80;
const CELEBRATE_STEPS = 30;

/** Input for the controlled player: chase the ball, shoot inside range. */
function driveInput(world, shoot) {
  const state = world.state;
  const idx = state.controlled.CORAL;
  if (idx < 0) return { mx: 0, my: 0, a: false, b: false };
  const p = state.players[idx];
  const ball = state.ball;
  const goal = { x: PITCH.x + PITCH.width, y: PITCH.y + PITCH.height / 2 };
  const out = { mx: 0, my: 0, a: false, b: false };
  const carrier = ball.carrier >= 0 ? state.players[ball.carrier] : null;
  const steer = (tx, ty) => {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 6) return;
    out.mx = dx / d;
    out.my = dy / d;
  };
  if (carrier === p) {
    if (shoot && Math.hypot(goal.x - p.x, goal.y - p.y) < 300) {
      out.a = true;
      return out;
    }
    steer(goal.x, goal.y);
    return out;
  }
  steer(ball.x + ball.vx * 0.2, ball.y + ball.vy * 0.2);
  if (carrier && carrier.team !== p.team
    && Math.hypot(carrier.x - p.x, carrier.y - p.y) < 40 && p.tackleCd <= 0) {
    out.a = true;
  }
  return out;
}

/** Step the world while the autopilot drives CORAL; stop at the first goal. */
function driveUntilGoal(world, seconds, shoot) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const before = world.state.score.CORAL + world.state.score.AZUR;
    world.step(STEP, driveInput(world, shoot), null);
    const after = world.state.score.CORAL + world.state.score.AZUR;
    if (after > before) return true;
    if (world.state.phase === 'over') return false;
  }
  return false;
}

/** Step past the hit-stop into mid-celebration (banner + confetti flying). */
function celebrate(world) {
  world.state.hitStop = 0;
  for (let i = 0; i < CELEBRATE_STEPS; i += 1) world.step(STEP, null, null);
}

/** Step until the match is back in open play after a goal. */
function resumeAfterGoal(world) {
  let guard = 0;
  while (world.state.phase !== 'play' && guard < Math.floor(6 / STEP)) {
    world.step(STEP, null, null);
    guard += 1;
  }
}

function stageStart(world) {
  world.resetMatch('quick');
  if (!driveUntilGoal(world, SIM_LIMIT, true)) world.forceGoal('CORAL', 'Raka');
  celebrate(world);
  return { screen: SCREEN_PLAY, best: world.best };
}

const SO_IDLE = { mx: 0, my: 0, a: false, b: false };

/** Wait out the current shootout phase (flight or result), stepping idle. */
function waitShootoutPhase(world, phase, seconds) {
  let guard = 0;
  while (world.state.shootout.phase === phase && guard < Math.floor(seconds / STEP)) {
    world.step(STEP, SO_IDLE, null);
    guard += 1;
  }
}

/**
 * Steer a CORAL kick to its aim and power, then stop — the frame the
 * staged shot holds. The kick itself is NOT taken here.
 */
function stageKickerAim(world, aimTarget, powerTarget) {
  let guard = 0;
  while (Math.abs(world.state.shootout.aim - aimTarget) > 0.04 && guard < 120) {
    const dir = Math.sign(aimTarget - world.state.shootout.aim) || 1;
    world.step(STEP, { mx: dir, my: 0, a: false, b: false }, null);
    guard += 1;
  }
  world.step(STEP, { mx: 0, my: 0, a: true, b: false }, null); // aim -> power
  guard = 0;
  while (world.state.shootout.power < powerTarget && guard < 120) {
    world.step(STEP, SO_IDLE, null);
    guard += 1;
  }
}

/** Play one CORAL kick (kicker) through to the next kick. */
function playKickerKick(world, aimTarget, powerTarget) {
  stageKickerAim(world, aimTarget, powerTarget);
  world.step(STEP, { mx: 0, my: 0, a: true, b: false }, null); // power -> flight
  waitShootoutPhase(world, 'flight', 5);
  waitShootoutPhase(world, 'result', 5);
}

/** Play one AZUR kick (the player is the keeper) through to the next kick. */
function playKeeperKick(world, diveDir) {
  let guard = 0;
  while (world.state.shootout.phase === 'dive' && guard < 120) {
    world.step(STEP, { mx: diveDir, my: 0, a: false, b: false }, null);
    guard += 1;
  }
  waitShootoutPhase(world, 'flight', 5);
  waitShootoutPhase(world, 'result', 5);
}

function stageShootout(world) {
  // Two full rounds through the real loop, so the tally dots and the score
  // already read before the staged kick — then hold CORAL's third kick
  // mid-power: kicker aiming, power bar filling, keeper on the line.
  // (In the real loop the keeper only dives once the kick is struck, when
  // the power bar is gone, so no reachable frame shows both at once.)
  world.startShootout();
  playKickerKick(world, 0.55, 62);
  playKeeperKick(world, -0.8);
  playKickerKick(world, -0.45, 68);
  playKeeperKick(world, 0.8);
  stageKickerAim(world, -0.55, 62);
  return { screen: SCREEN_SHOOTOUT, best: world.best };
}

function stageComplete(world) {
  // A full 3–1 win, staged on the real clock: the autopilot chases but
  // never shoots, and the four goals arrive through the real goal path at
  // set moments of the match.
  world.resetMatch('quick');
  const marks = [
    { at: 70, team: 'CORAL', name: 'Raka' },
    { at: 50, team: 'CORAL', name: 'Bimo' },
    { at: 30, team: 'AZUR', name: 'Arka' },
    { at: 12, team: 'CORAL', name: 'Danu' },
  ];
  let fired = 0;
  let guard = 0;
  while (world.state.phase !== 'over' && guard < Math.floor(150 / STEP)) {
    world.step(STEP, driveInput(world, false), null);
    if (world.state.phase === 'play' && fired < marks.length
      && world.state.timeLeft <= marks[fired].at) {
      world.forceGoal(marks[fired].team, marks[fired].name);
      fired += 1;
    }
    guard += 1;
  }
  return { screen: SCREEN_OVER, best: world.best };
}

function stagePlay(world) {
  // The living title: attract-mode AI vs AI, played forward 45 seconds.
  // It must not be a 0–0 dead frame, so a goalless run gets one real goal
  // and the celebration is stepped through back to open play.
  world.resetMatch('attract');
  const steps = Math.floor(45 / STEP);
  for (let i = 0; i < steps; i += 1) world.step(STEP, null, null);
  if (world.state.score.CORAL + world.state.score.AZUR === 0) {
    world.forceGoal('CORAL', 'Raka');
    resumeAfterGoal(world);
  }
  return { screen: SCREEN_TITLE, best: world.best };
}

/**
 * Set `world` to the named scene (start, play, goal or complete; any other
 * name is start) and return the screen to draw over it and the best records
 * to show.
 */
export function stageShot(name, world) {
  if (name === 'play') return stagePlay(world);
  if (name === 'shootout') return stageShootout(world);
  if (name === 'complete') return stageComplete(world);
  return stageStart(world);
}

export { MATCH_SECONDS, SCREEN_SHOOTOUT };
