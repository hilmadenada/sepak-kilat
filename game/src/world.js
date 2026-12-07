// SEPAK KILAT — the match: 3v3 on a walled pitch, 90-second clock, golden
// goal on a draw. Fixed 1/60 s steps. Role-based AI (chase / support /
// defend) runs both squads; the CPU runs at ~94% of the player's speed.
// Penalty Shootout is a separate loop (AIM / POWER / DIVE) in the same file.

import {
  AI, BALL, BEST_KEY, GOAL, GOAL_CELEBRATION, GOAL_Y0, GOAL_Y1, HIT_STOP,
  MATCH_SECONDS, PITCH, PLAYER, SHOOTOUT, STEP,
} from './config.js';
import { createRandom } from './random.js';

export const EVENT_GOAL = 1;
export const EVENT_OVER = 2;
export const EVENT_SAVE = 4;
export const EVENT_KICK = 8;
export const EVENT_TACKLE = 16;
export const EVENT_WHISTLE = 32;
export const EVENT_TICK = 64;

const NAMES = {
  CORAL: ['Raka', 'Bimo', 'Danu'],
  AZUR: ['Arka', 'Fajar', 'Sena'],
};
const NUMBERS = { CORAL: [9, 7, 4], AZUR: [10, 8, 2] };

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}
/** Distance from a point to the segment a-b (for the shot-lane check). */
function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len2;
  t = clamp(t, 0, 1);
  return dist(px, py, ax + dx * t, ay + dy * t);
}

export function createWorld(random) {
  const rng = random || createRandom(1);
  const state = {
    mode: 'attract',
    phase: 'play',
    time: 0,
    frame: 0,
    timeLeft: MATCH_SECONDS,
    goldenGoal: false,
    score: { CORAL: 0, AZUR: 0 },
    scorers: [],
    players: [],
    ball: { x: 0, y: 0, vx: 0, vy: 0, carrier: -1, lastTouch: 'CORAL', grace: 0, shot: false },
    trail: [],
    controlled: { CORAL: 0, AZUR: -1 },
    kickoffTeam: 'CORAL',
    goalTimer: 0,
    goalTeam: null,
    hitStop: 0,
    kickoffTimer: 0,
    shake: 0,
    flash: 0,
    crowdJump: 0,
    confetti: [],
    chips: [],
    dive: null,
    shootout: null,
    result: null,
    lastTickSecond: -1,
    best: { fastestWin: 0, bestGD: 0 },
    stats: { shots: 0, saves: 0, tackles: 0 },
  };

  function readBest() {
    try {
      const raw = window.localStorage.getItem(BEST_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        state.best.fastestWin = parsed.fastestWin || 0;
        state.best.bestGD = parsed.bestGD || 0;
      }
    } catch {
      // Storage can be off: records then last this visit only.
    }
  }
  function saveBest() {
    try {
      window.localStorage.setItem(BEST_KEY, JSON.stringify(state.best));
    } catch {
      // Storage can be off.
    }
  }
  readBest();

  function makePlayers() {
    const players = [];
    for (let i = 0; i < 3; i += 1) {
      players.push({
        team: 'CORAL', idx: i, num: NUMBERS.CORAL[i], name: NAMES.CORAL[i],
        x: 0, y: 0, vx: 0, vy: 0, fx: 1, fy: 0,
        controlled: false, role: 'support', tackleCd: 0, lunge: 0, speed: PLAYER.speed,
      });
    }
    for (let i = 0; i < 3; i += 1) {
      players.push({
        team: 'AZUR', idx: i, num: NUMBERS.AZUR[i], name: NAMES.AZUR[i],
        x: 0, y: 0, vx: 0, vy: 0, fx: -1, fy: 0,
        controlled: false, role: 'support', tackleCd: 0, lunge: 0, speed: PLAYER.speed * PLAYER.cpuSpeed,
      });
    }
    return players;
  }

  function formation(team, kickoff) {
    const cx = PITCH.x + PITCH.width / 2;
    const cy = PITCH.y + PITCH.height / 2;
    const dir = team === 'CORAL' ? 1 : -1;
    const spots = [
      { x: cx - dir * 70, y: cy },
      { x: cx - dir * 210, y: cy - 130 },
      { x: cx - dir * 210, y: cy + 130 },
    ];
    if (!kickoff) {
      spots[0] = { x: cx - dir * 260, y: cy - 40 };
      spots[1] = { x: cx - dir * 330, y: cy - 150 };
      spots[2] = { x: cx - dir * 330, y: cy + 150 };
    }
    return spots;
  }

  function resetPositions(kickoffTeam) {
    const cf = formation('CORAL', kickoffTeam === 'CORAL');
    const af = formation('AZUR', kickoffTeam === 'AZUR');
    for (let i = 0; i < 3; i += 1) {
      const p = state.players[i];
      p.x = cf[i].x; p.y = cf[i].y; p.vx = 0; p.vy = 0; p.lunge = 0; p.tackleCd = 0;
      p.fx = 1; p.fy = 0;
    }
    for (let i = 0; i < 3; i += 1) {
      const p = state.players[3 + i];
      p.x = af[i].x; p.y = af[i].y; p.vx = 0; p.vy = 0; p.lunge = 0; p.tackleCd = 0;
      p.fx = -1; p.fy = 0;
    }
    state.ball.x = PITCH.x + PITCH.width / 2;
    state.ball.y = PITCH.y + PITCH.height / 2;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.carrier = -1;
    state.ball.grace = 0;
    state.trail.length = 0;
  }

  function startKickoff(team) {
    state.kickoffTeam = team;
    resetPositions(team);
    state.phase = 'kickoff';
    state.kickoffTimer = 0.7;
    state.goalTeam = null;
    const carrier = state.players[team === 'CORAL' ? 0 : 3];
    state.ball.carrier = carrier.team === 'CORAL' ? 0 : 3;
    state.ball.lastTouch = team;
  }

  function resetMatch(mode) {
    state.mode = mode;
    state.phase = 'play';
    state.time = 0;
    state.timeLeft = MATCH_SECONDS;
    state.goldenGoal = false;
    state.score = { CORAL: 0, AZUR: 0 };
    state.scorers = [];
    state.confetti.length = 0;
    state.chips.length = 0;
    state.shake = 0;
    state.flash = 0;
    state.crowdJump = 0;
    state.hitStop = 0;
    state.shootout = null;
    state.result = null;
    state.lastTickSecond = -1;
    state.stats = { shots: 0, saves: 0, tackles: 0 };
    state.players = makePlayers();
    state.controlled = {
      CORAL: mode === 'attract' ? -1 : 0,
      AZUR: mode === 'versus' ? 3 : -1,
    };
    for (const p of state.players) p.controlled = false;
    if (state.controlled.CORAL >= 0) state.players[state.controlled.CORAL].controlled = true;
    if (state.controlled.AZUR >= 0) state.players[state.controlled.AZUR].controlled = true;
    startKickoff('CORAL');
  }

  function startShootout() {
    resetMatch('shootout');
    state.shootout = {
      round: 1,
      turn: 'CORAL',
      phase: 'aim',
      aim: 0,
      power: 0,
      powerDir: 1,
      keeperDive: 0,
      kicks: { CORAL: [], AZUR: [] },
      flight: 0,
      flightFrom: { x: 0, y: 0 },
      flightTo: { x: 0, y: 0 },
      result: null,
      done: false,
      message: '',
    };
    setupShootoutKick();
  }

  /** Place kicker + keeper for the current shootout turn. */
  function setupShootoutKick() {
    const s = state.shootout;
    const gx = PITCH.x + PITCH.width;
    const cy = PITCH.y + PITCH.height / 2;
    // Kicker at the spot, keeper on the line; the other four watch from midfield.
    const kickTeam = s.turn;
    const keepTeam = s.turn === 'CORAL' ? 'AZUR' : 'CORAL';
    for (const p of state.players) {
      if (p.team === kickTeam && p.idx === 0) {
        p.x = gx - 260; p.y = cy; p.vx = 0; p.vy = 0;
      } else if (p.team === keepTeam && p.idx === 2) {
        p.x = gx - 30; p.y = cy; p.vx = 0; p.vy = 0;
      } else if (p.team === kickTeam) {
        p.x = PITCH.x + PITCH.width / 2 - 120 + p.idx * 40; p.y = PITCH.y + 90 + p.idx * 120;
      } else {
        p.x = PITCH.x + PITCH.width / 2 + 120 - p.idx * 40; p.y = PITCH.y + 90 + p.idx * 120;
      }
      p.vx = 0; p.vy = 0; p.lunge = 0;
    }
    const kicker = state.players[kickTeam === 'CORAL' ? 0 : 3];
    state.ball.x = kicker.x + 26;
    state.ball.y = kicker.y;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.carrier = -1;
    s.phase = 'aim';
    s.aim = 0;
    s.power = 0;
    s.powerDir = 1;
    s.keeperDive = 0;
    s.flight = 0;
    s.result = null;
    s.message = s.turn === 'CORAL'
      ? 'TENDANGANMU — arahkan, kunci power, cetak gol!'
      : 'KIPER — baca arahnya, terjun dan selamatkan!';
  }

  function goalMouth(team) {
    return team === 'CORAL'
      ? { x: PITCH.x + PITCH.width, y: PITCH.y + PITCH.height / 2 }
      : { x: PITCH.x, y: PITCH.y + PITCH.height / 2 };
  }

  function ownGoal(team) {
    return team === 'CORAL'
      ? { x: PITCH.x, y: PITCH.y + PITCH.height / 2 }
      : { x: PITCH.x + PITCH.width, y: PITCH.y + PITCH.height / 2 };
  }

  function spawnConfetti(team) {
    const gx = team === 'CORAL' ? PITCH.x + PITCH.width - 10 : PITCH.x + 10;
    const gy = PITCH.y + PITCH.height / 2;
    const colours = team === 'CORAL'
      ? ['#ff5a4e', '#ffc93c', '#fff3e8']
      : ['#2f7bff', '#ffc93c', '#eaf2ff'];
    for (let i = 0; i < 90; i += 1) {
      state.confetti.push({
        x: gx + (rng() - 0.5) * 60,
        y: gy + (rng() - 0.5) * 160,
        vx: (rng() - 0.5) * 420 + (team === 'CORAL' ? -140 : 140),
        vy: -120 - rng() * 320,
        colour: colours[i % colours.length],
        size: 4 + rng() * 6,
        life: 1.6 + rng() * 0.9,
        spin: (rng() - 0.5) * 12,
      });
    }
  }

  function spawnChips(x, y) {
    for (let i = 0; i < 12; i += 1) {
      state.chips.push({
        x, y,
        vx: (rng() - 0.5) * 260, vy: -40 - rng() * 160,
        life: 0.5 + rng() * 0.4, size: 2 + rng() * 3,
      });
    }
  }

  /** The real goal path: score, celebrate, then kick off (or end the match). */
  function doGoal(team, scorerName) {
    if (state.phase === 'over') return EVENT_OVER;
    state.score[team] += 1;
    const minute = Math.floor((MATCH_SECONDS - Math.max(0, state.timeLeft)) / 10) + 1;
    state.scorers.push({
      team, name: scorerName || NAMES[team][Math.floor(rng() * 3)], at: minute,
    });
    state.goalTeam = team;
    state.phase = 'goal';
    state.goalTimer = GOAL_CELEBRATION;
    state.hitStop = HIT_STOP;
    state.shake = 14;
    state.flash = 1;
    state.crowdJump = 1;
    spawnConfetti(team);
    state.ball.vx *= 0.15;
    state.ball.vy *= 0.15;
    state.ball.carrier = -1;
    if (state.goldenGoal) {
      endMatch();
      return EVENT_GOAL | EVENT_OVER;
    }
    return EVENT_GOAL;
  }

  /** Staging / test hook: run the real goal path for `team`. */
  function forceGoal(team, scorerName) {
    const gx = team === 'CORAL' ? PITCH.x + PITCH.width - 6 : PITCH.x + 6;
    state.ball.x = gx;
    state.ball.y = PITCH.y + PITCH.height / 2;
    state.ball.vx = team === 'CORAL' ? 300 : -300;
    state.ball.vy = 0;
    return doGoal(team, scorerName);
  }

  function endMatch() {
    state.phase = 'over';
    state.goalTimer = 0;
    const c = state.score.CORAL;
    const a = state.score.AZUR;
    if (state.mode === 'shootout' && state.shootout) {
      state.result = c > a ? 'shootout-win' : 'shootout-lose';
    } else if (state.mode === 'versus') {
      state.result = c > a ? 'p1-win' : c < a ? 'p2-win' : 'draw';
    } else {
      state.result = c > a ? 'win' : c < a ? 'lose' : 'draw';
    }
    if (state.mode === 'quick' && state.result === 'win') {
      const elapsed = MATCH_SECONDS - Math.max(0, state.timeLeft);
      if (state.best.fastestWin === 0 || elapsed < state.best.fastestWin) state.best.fastestWin = elapsed;
      const gd = c - a;
      if (gd > state.best.bestGD) state.best.bestGD = gd;
      saveBest();
    }
    return EVENT_OVER;
  }

  // ---- AI ---------------------------------------------------------------

  function teamPlayers(team) {
    return state.players.filter((p) => p.team === team);
  }
  function opponentsOf(team) {
    return state.players.filter((p) => p.team !== team);
  }
  function carrierPlayer() {
    return state.ball.carrier >= 0 ? state.players[state.ball.carrier] : null;
  }

  /** Re-assign the three roles per team, continuously. The defender is a
   * fixed man (the deepest shirt, #4 / #2) — the keeper stays home. The
   * other two split chase / support by proximity to the ball. */
  function assignRoles() {
    for (const team of ['CORAL', 'AZUR']) {
      const mates = teamPlayers(team);
      const ball = state.ball;
      const keeper = mates.find((p) => p.idx === 2);
      keeper.role = 'defend';
      const rest = mates.filter((p) => p !== keeper)
        .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
      rest[0].role = 'chase';
      rest[1].role = 'support';
    }
  }

  function laneOpen(fromX, fromY, toX, toY, team, margin = AI.shootLaneClear) {
    for (const opp of opponentsOf(team)) {
      if (distToSegment(opp.x, opp.y, fromX, fromY, toX, toY) < margin) return false;
    }
    return true;
  }

  function bestPassTarget(carrier) {
    const mates = teamPlayers(carrier.team).filter((p) => p !== carrier);
    const goal = goalMouth(carrier.team);
    let best = null;
    let bestScore = -Infinity;
    for (const mate of mates) {
      const d = dist(carrier.x, carrier.y, mate.x, mate.y);
      if (d > AI.passRange) continue;
      const forward = carrier.team === 'CORAL' ? mate.x - carrier.x : carrier.x - mate.x;
      const open = laneOpen(carrier.x, carrier.y, mate.x, mate.y, carrier.team) ? 60 : 0;
      const score = forward * 0.6 + open - d * 0.25;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  /** One AI brain: returns the input {mx, my, a, b} for an AI player. */
  function aiInput(p) {
    const ball = state.ball;
    const goal = goalMouth(p.team);
    const own = ownGoal(p.team);
    const carrier = carrierPlayer();
    const out = { mx: 0, my: 0, a: false, b: false };
    const steer = (tx, ty, strength = 1) => {
      const dx = tx - p.x;
      const dy = ty - p.y;
      const d = Math.hypot(dx, dy);
      if (d < 6) return;
      out.mx = (dx / d) * strength;
      out.my = (dy / d) * strength;
    };

    if (carrier === p) {
      // With the ball: shoot from the corridor in front of the goal (the
      // keeper's dive decides it — a far-corner shot beats a centred
      // keeper), offload under pressure, otherwise dribble into the
      // corridor.
      const dGoal = dist(p.x, p.y, goal.x, goal.y);
      const cy = PITCH.y + PITCH.height / 2;
      const nearestOpp = opponentsOf(p.team).reduce((best, o) => {
        const d = dist(p.x, p.y, o.x, o.y);
        return !best || d < best.d ? { o, d } : best;
      }, null);
      if (dGoal < AI.shootRange && Math.abs(p.y - cy) < 150) {
        out.a = true;
        return out;
      }
      if (nearestOpp && nearestOpp.d < AI.pressureRange) {
        const target = bestPassTarget(p);
        if (target) {
          out.b = true;
          return out;
        }
      }
      const dir = p.team === 'CORAL' ? 1 : -1;
      let tx = goal.x - dir * 130;
      let ty = cy;
      if (nearestOpp && nearestOpp.d < 110) {
        // Curve around the pressure: push perpendicular away from the man.
        const px = -(nearestOpp.o.y - p.y);
        const py = nearestOpp.o.x - p.x;
        const pl = Math.hypot(px, py) || 1;
        tx += (px / pl) * 130;
        ty += (py / pl) * 130;
      }
      steer(tx, ty);
      return out;
    }

    if (p.role === 'chase') {
      // Cut off the dribble: run to a point ahead of the carrier, between
      // the carrier and the goal — a chase from behind at equal pace never
      // catches a carrier running away. Tackle when close.
      const px = ball.x + ball.vx * 0.22;
      const py = ball.y + ball.vy * 0.22;
      if (carrier && carrier.team !== p.team) {
        const dir = p.team === 'CORAL' ? 1 : -1;
        // Stay goal-side of the carrier, a tackle's reach away, with a
        // small lead on his run — close enough to press, not so close
        // that every touch is swallowed.
        steer(carrier.x + carrier.vx * 0.25 + dir * 30, carrier.y + carrier.vy * 0.25, 1.0);
      } else {
        steer(px, py, 1.0);
      }
      if (carrier && carrier.team !== p.team && dist(p.x, p.y, carrier.x, carrier.y) < 40 && p.tackleCd <= 0) {
        out.a = true;
      }
      return out;
    }
    if (p.role === 'defend') {
      // The deepest man is the keeper: he guards the goal near the line,
      // biased a third of the way toward the ball's side, and dives at the
      // ball's projected crossing point when a shot is flying.
      const cy = PITCH.y + PITCH.height / 2;
      if (state.dive && state.dive.team === p.team) {
        steer(own.x + (p.team === 'CORAL' ? 46 : -46), state.dive.y, 0.95);
      } else {
        steer(own.x + (p.team === 'CORAL' ? 70 : -70), cy + (ball.y - cy) * 0.3, 0.9);
      }
      return out;
    }
    // Support: ahead of the ball for a pass when we have it; a goal-side
    // screen halfway to our own goal when the opponent has it.
    const dir = p.team === 'CORAL' ? 1 : -1;
    if (carrier && carrier.team !== p.team) {
      steer((ball.x + own.x) / 2, (ball.y + own.y) / 2, 0.9);
    } else {
      steer(
        clamp(ball.x + dir * 150, PITCH.x + 70, PITCH.x + PITCH.width - 70),
        clamp(ball.y + (p.idx === 1 ? -110 : 110), PITCH.y + 70, PITCH.y + PITCH.height - 70),
        0.9,
      );
    }
    return out;
  }

  // ---- Actions ------------------------------------------------------------

  function shotTargetY(p) {
    // The corner farthest from the keeper (the opponent nearest the goal).
    const goal = goalMouth(p.team);
    const cy = PITCH.y + PITCH.height / 2;
    const keeper = opponentsOf(p.team).reduce((best, o) => {
      const d = dist(o.x, o.y, goal.x, goal.y);
      return !best || d < best.d ? { o, d } : best;
    }, null);
    return keeper && keeper.o.y > cy ? GOAL_Y0 + 28 : GOAL_Y1 - 28;
  }

  function shoot(p, heldX, heldY) {
    const goal = goalMouth(p.team);
    const cy = PITCH.y + PITCH.height / 2;
    // Aim at the mouth, not its centre: the AI picks the corner farthest
    // from the keeper; a human bends the shot with the held direction.
    let targetY = shotTargetY(p);
    let ax = goal.x - state.ball.x;
    let ay = targetY - state.ball.y;
    const al = Math.hypot(ax, ay) || 1;
    ax /= al;
    ay /= al;
    // Shots bend with the held direction: near-post / far-post is a choice.
    if (heldX !== 0 || heldY !== 0) {
      const hl = Math.hypot(heldX, heldY) || 1;
      ax = (ax + (heldX / hl) * 0.45) / 1.45;
      ay = (ay + (heldY / hl) * 0.45) / 1.45;
      const l2 = Math.hypot(ax, ay) || 1;
      ax /= l2;
      ay /= l2;
    }
    const err = (p.controlled ? 0.05 : 0.14) * (rng() - 0.5);
    const cos = Math.cos(err);
    const sin = Math.sin(err);
    const vx = (ax * cos - ay * sin) * BALL.shootSpeed;
    const vy = (ax * sin + ay * cos) * BALL.shootSpeed;
    state.ball.vx = vx;
    state.ball.vy = vy;
    state.ball.carrier = -1;
    state.ball.lastTouch = p.team;
    state.ball.grace = 0.12;
    // A shot flies through everyone but the keeper's dive at the line.
    state.ball.shot = true;
    state.stats.shots += 1;
    return EVENT_KICK;
  }

  function pass(p) {
    const target = bestPassTarget(p) || teamPlayers(p.team).filter((q) => q !== p)
      .sort((a, b) => dist(p.x, p.y, a.x, a.y) - dist(p.x, p.y, b.x, b.y))[0];
    if (!target) return 0;
    const lead = 0.25;
    const tx = target.x + target.vx * lead;
    const ty = target.y + target.vy * lead;
    const dx = tx - state.ball.x;
    const dy = ty - state.ball.y;
    const d = Math.hypot(dx, dy) || 1;
    state.ball.vx = (dx / d) * BALL.passSpeed;
    state.ball.vy = (dy / d) * BALL.passSpeed;
    state.ball.carrier = -1;
    state.ball.lastTouch = p.team;
    state.ball.grace = 0.12;
    state.ball.shot = false;
    return EVENT_KICK;
  }

  function tackle(p) {
    if (p.tackleCd > 0 || p.lunge > 0) return 0;
    p.lunge = PLAYER.tackleTime;
    p.tackleCd = PLAYER.tackleCooldown;
    state.stats.tackles += 1;
    spawnChips(p.x, p.y);
    return EVENT_TACKLE;
  }

  function switchControl(team) {
    const idx = state.controlled[team];
    if (idx < 0) return;
    const mates = teamPlayers(team).filter((p) => p.idx !== state.players[idx].idx);
    const ball = state.ball;
    mates.sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
    const next = mates[0];
    state.players[idx].controlled = false;
    state.controlled[team] = next.team === 'CORAL' ? next.idx : 3 + next.idx;
    next.controlled = true;
  }

  function applyAction(p, input) {
    if (!input) return 0;
    const carrier = carrierPlayer();
    if (input.a) {
      if (carrier === p) return shoot(p, input.mx, input.my);
      return tackle(p);
    }
    if (input.b) {
      if (carrier === p) return pass(p);
      switchControl(p.team);
    }
    return 0;
  }

  function movePlayer(p, input, dt) {
    const speed = p.lunge > 0 ? PLAYER.tackleLunge : p.speed;
    let mx = input ? input.mx : 0;
    let my = input ? input.my : 0;
    if (p.lunge > 0) {
      mx = p.fx;
      my = p.fy;
    }
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    p.vx = mx * speed;
    p.vy = my * speed;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (len > 0.05) {
      p.fx = mx / (len || 1);
      p.fy = my / (len || 1);
    }
    p.x = clamp(p.x, PITCH.x + PLAYER.radius, PITCH.x + PITCH.width - PLAYER.radius);
    p.y = clamp(p.y, PITCH.y + PLAYER.radius, PITCH.y + PITCH.height - PLAYER.radius);
    if (p.tackleCd > 0) p.tackleCd -= dt;
    if (p.lunge > 0) p.lunge -= dt;
  }

  /** The keeper's dive: when a fast ball flies at a goal, project where it
   * crosses the line; the keeper dives there, and saves it only if he is
   * already close when it arrives. */
  function updateDive() {
    const ball = state.ball;
    const speed = Math.hypot(ball.vx, ball.vy);
    state.dive = null;
    if (ball.carrier >= 0 || speed < 150) return;
    const right = ball.vx > 0;
    const lineX = right ? PITCH.x + PITCH.width : PITCH.x;
    const distToLine = Math.abs(lineX - ball.x);
    if (distToLine > 200) return;
    const t = (lineX - ball.x) / (ball.vx || 1);
    if (t < 0 || t > 0.6) return;
    const crossY = ball.y + ball.vy * t;
    if (crossY < GOAL_Y0 - 20 || crossY > GOAL_Y1 + 20) return;
    state.dive = { team: right ? 'AZUR' : 'CORAL', y: clamp(crossY, GOAL_Y0 + 10, GOAL_Y1 - 10) };
  }

  /** At the goal line: the keeper saves it if he got to the crossing point. */
  function keeperSave(team) {
    const defender = teamPlayers(team).find((p) => p.role === 'defend');
    if (!defender) return false;
    return Math.abs(defender.y - state.ball.y) < 28;
  }

  function updateBall(dt) {
    const ball = state.ball;
    if (ball.grace > 0) ball.grace -= dt;
    if (ball.carrier >= 0) {
      const c = state.players[ball.carrier];
      ball.x = c.x + c.fx * 26;
      ball.y = c.y + c.fy * 26;
      ball.vx = c.vx;
      ball.vy = c.vy;
      return 0;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    const damp = Math.max(0, 1 - BALL.friction * dt);
    ball.vx *= damp;
    ball.vy *= damp;
    if (Math.hypot(ball.vx, ball.vy) < BALL.stopSpeed) {
      ball.vx = 0;
      ball.vy = 0;
    }
    if (ball.shot && Math.hypot(ball.vx, ball.vy) < 300) ball.shot = false;
    // Trail for the renderer.
    state.trail.push({ x: ball.x, y: ball.y });
    if (state.trail.length > 14) state.trail.shift();

    // Goal or wall on the left/right ends: inside the mouth the ball runs
    // into the net and the goal is scored when its centre crosses the line
    // — unless the keeper got to the crossing point first.
    const inMouth = ball.y > GOAL_Y0 && ball.y < GOAL_Y1;
    if (ball.x - BALL.radius < PITCH.x) {
      if (inMouth && ball.vx < 0) {
        if (ball.x <= PITCH.x && state.phase === 'play') {
          if (keeperSave('CORAL')) {
            ball.x = PITCH.x + BALL.radius;
            ball.vx = Math.abs(ball.vx) * 0.3;
            ball.vy += (rng() - 0.5) * 260;
            state.stats.saves += 1;
            state.dive = null;
            return EVENT_SAVE;
          }
          return doGoal('AZUR');
        }
        if (ball.x < PITCH.x - GOAL.depth) {
          ball.x = PITCH.x - GOAL.depth;
          ball.vx = 0;
        }
        return 0;
      }
      ball.x = PITCH.x + BALL.radius;
      ball.vx = Math.abs(ball.vx) * 0.72;
      return 0;
    }
    if (ball.x + BALL.radius > PITCH.x + PITCH.width) {
      if (inMouth && ball.vx > 0) {
        if (ball.x >= PITCH.x + PITCH.width && state.phase === 'play') {
          if (keeperSave('AZUR')) {
            ball.x = PITCH.x + PITCH.width - BALL.radius;
            ball.vx = -Math.abs(ball.vx) * 0.3;
            ball.vy += (rng() - 0.5) * 260;
            state.stats.saves += 1;
            state.dive = null;
            return EVENT_SAVE;
          }
          return doGoal('CORAL');
        }
        if (ball.x > PITCH.x + PITCH.width + GOAL.depth) {
          ball.x = PITCH.x + PITCH.width + GOAL.depth;
          ball.vx = 0;
        }
        return 0;
      }
      ball.x = PITCH.x + PITCH.width - BALL.radius;
      ball.vx = -Math.abs(ball.vx) * 0.72;
      return 0;
    }
    if (ball.y - BALL.radius < PITCH.y) {
      ball.y = PITCH.y + BALL.radius;
      ball.vy = Math.abs(ball.vy) * 0.72;
    }
    if (ball.y + BALL.radius > PITCH.y + PITCH.height) {
      ball.y = PITCH.y + PITCH.height - BALL.radius;
      ball.vy = -Math.abs(ball.vy) * 0.72;
    }
    return 0;
  }

  function updatePossession() {
    const ball = state.ball;
    if (ball.carrier >= 0) return 0;
    // A shot flies through everyone: only the keeper's dive at the line
    // can stop it. A pass can still be intercepted.
    if (ball.shot) return 0;
    // Just released: the ball is leaving the shooter's foot and nobody
    // can touch it yet — this is what stops the chaser swallowing a shot
    // at the point of release.
    if (ball.grace > 0) return 0;
    const speed = Math.hypot(ball.vx, ball.vy);
    for (const p of state.players) {
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d > PLAYER.radius + BALL.radius + 4) continue;
      // A teammate traps a fast ball (a pass finds its man); an opponent
      // can only block a pass.
      if (speed > 260 && p.team !== ball.lastTouch) {
        // A hard ball is blocked, not caught: it deflects and dies at the
        // blocker's feet, so the next touch traps it instead of ping-pong.
        const nx = (ball.x - p.x) / (d || 1);
        const ny = (ball.y - p.y) / (d || 1);
        const dot = ball.vx * nx + ball.vy * ny;
        ball.vx = (ball.vx - 2 * dot * nx) * 0.25;
        ball.vy = (ball.vy - 2 * dot * ny) * 0.25;
        ball.lastTouch = p.team;
        state.stats.saves += 1;
        return EVENT_SAVE;
      }
      // A soft ball is trapped: the player takes it, and control follows.
      ball.carrier = p.team === 'CORAL' ? p.idx : 3 + p.idx;
      ball.lastTouch = p.team;
      const ctrl = state.controlled[p.team];
      if (ctrl >= 0 && state.players[ctrl] !== p) {
        state.players[ctrl].controlled = false;
        state.controlled[p.team] = ball.carrier;
        p.controlled = true;
      }
      return 0;
    }
    return 0;
  }

  function updateTackles() {
    const carrier = carrierPlayer();
    if (!carrier) return 0;
    for (const p of state.players) {
      if (p.team === carrier.team || p.lunge <= 0) continue;
      if (dist(p.x, p.y, carrier.x, carrier.y) < PLAYER.radius + PLAYER.radius + 8) {
        // The ball pops loose away from the tackler.
        const ang = Math.atan2(carrier.y - p.y, carrier.x - p.x) + (rng() - 0.5) * 1.2;
        state.ball.vx = Math.cos(ang) * 320;
        state.ball.vy = Math.sin(ang) * 320;
        state.ball.carrier = -1;
        state.ball.lastTouch = p.team;
        state.shake = Math.max(state.shake, 6);
        return EVENT_TACKLE;
      }
    }
    return 0;
  }

  function updateParticles(dt) {
    for (const c of state.confetti) {
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy += 520 * dt;
      c.vx *= (1 - 0.6 * dt);
      c.life -= dt;
    }
    state.confetti = state.confetti.filter((c) => c.life > 0 && c.y < 720);
    for (const c of state.chips) {
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy += 500 * dt;
      c.life -= dt;
    }
    state.chips = state.chips.filter((c) => c.life > 0);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - 30 * dt);
    if (state.flash > 0) state.flash = Math.max(0, state.flash - 1.4 * dt);
    if (state.crowdJump > 0) state.crowdJump = Math.max(0, state.crowdJump - 0.5 * dt);
  }

  // ---- Penalty Shootout ---------------------------------------------------

  function shootoutStep(dt, p1) {
    const s = state.shootout;
    if (!s || s.done) return 0;
    let events = 0;
    if (s.phase === 'aim') {
      if (p1) {
        s.aim = clamp(s.aim + p1.mx * dt * 1.6, -1, 1);
        if (p1.a) {
          s.phase = 'power';
          s.power = 0;
          s.powerDir = 1;
        }
      }
      return 0;
    }
    if (s.phase === 'power') {
      s.power += s.powerDir * dt * 130;
      if (s.power >= 100) {
        s.power = 100;
        s.powerDir = -1;
      }
      if (s.power <= 0) {
        s.power = 0;
        s.powerDir = 1;
      }
      if (p1 && p1.a) {
        s.phase = 'flight';
        s.flight = 0;
        const gx = PITCH.x + PITCH.width;
        const cy = PITCH.y + PITCH.height / 2;
        const aimY = cy + s.aim * (GOAL.mouth / 2 - 14);
        s.flightFrom = { x: state.ball.x, y: state.ball.y };
        s.flightTo = { x: gx + 8, y: aimY };
        // The AI keeper reads the run-up: better at low power, fooled by pace.
        const read = s.power > 82 ? 0.3 : 0.62;
        const diveSign = rng() < read ? Math.sign(s.aim) || (rng() < 0.5 ? -1 : 1) : (rng() < 0.5 ? -1 : 1);
        s.keeperDive = diveSign;
        const keeper = state.players[s.turn === 'CORAL' ? 5 : 2];
        keeper.vy = diveSign * 420;
        events |= EVENT_KICK;
      }
      return events;
    }
    if (s.phase === 'dive') {
      // The player is the keeper: read the AI kicker's run-up, then dive.
      s.flight += dt;
      if (p1 && (p1.mx < -0.3 || p1.mx > 0.3)) {
        s.keeperDive = p1.mx < 0 ? -1 : 1;
      }
      if (s.flight > 0.9) {
        s.phase = 'flight';
        s.flight = 0;
        const gx = PITCH.x + PITCH.width;
        const cy = PITCH.y + PITCH.height / 2;
        const aim = (rng() * 2 - 1) * 0.92;
        const aimY = cy + aim * (GOAL.mouth / 2 - 14);
        s.aim = aim;
        s.power = 55 + rng() * 40;
        s.flightFrom = { x: state.ball.x, y: state.ball.y };
        s.flightTo = { x: gx + 8, y: aimY };
        const keeper = state.players[s.turn === 'CORAL' ? 5 : 2];
        keeper.vy = s.keeperDive * 420;
        events |= EVENT_KICK;
      }
      return events;
    }
    if (s.phase === 'flight') {
      s.flight += dt / SHOOTOUT.kickTime;
      const t = Math.min(1, s.flight);
      state.ball.x = s.flightFrom.x + (s.flightTo.x - s.flightFrom.x) * t;
      state.ball.y = s.flightFrom.y + (s.flightTo.y - s.flightFrom.y) * t;
      // The keeper dives toward (or away from) the shot.
      const keeper = state.players[s.turn === 'CORAL' ? 5 : 2];
      keeper.y += keeper.vy * dt;
      keeper.y = clamp(keeper.y, GOAL_Y0 - 10, GOAL_Y1 + 10);
      if (t >= 1) {
        const wide = Math.abs(s.aim) > 0.9 && rng() < 0.3;
        const diveMatches = Math.sign(s.keeperDive) === Math.sign(s.aim) && s.keeperDive !== 0;
        const tooFast = s.power > 88;
        let scored;
        if (wide) scored = false;
        else if (diveMatches && !tooFast && rng() < 0.8) scored = false;
        else scored = true;
        s.result = scored ? 'goal' : (wide ? 'miss' : 'save');
        s.kicks[s.turn].push(s.result);
        if (scored) {
          state.score[s.turn] += 1;
          state.goalTeam = s.turn;
          spawnConfetti(s.turn);
          state.shake = 10;
          state.flash = 0.8;
          state.crowdJump = 1;
          events |= EVENT_GOAL;
        } else {
          state.stats.saves += 1;
          events |= EVENT_SAVE;
        }
        s.message = scored ? 'GOOOL!' : (wide ? 'MELEBAR!' : 'DISELAMATKAN!');
        s.phase = 'result';
        s.flight = 0;
      }
      return events;
    }
    if (s.phase === 'result') {
      s.flight += dt;
      if (s.flight > 1.6) {
        // Next kick, or the shootout is decided.
        if (s.turn === 'CORAL') {
          s.turn = 'AZUR';
          s.phase = 'dive';
          s.flight = 0;
          setupShootoutKick();
          s.phase = 'dive';
        } else {
          s.turn = 'CORAL';
          s.round += 1;
          const c = s.kicks.CORAL.filter((k) => k === 'goal').length;
          const a = s.kicks.AZUR.filter((k) => k === 'goal').length;
          const roundsLeft = SHOOTOUT.rounds - s.round + 1;
          const decided = s.round > SHOOTOUT.rounds
            ? c !== a
            : (c - a > roundsLeft || a - c > roundsLeft);
          if (decided || s.round > SHOOTOUT.rounds + 3) {
            s.done = true;
            endMatch();
            return events | EVENT_OVER;
          }
          setupShootoutKick();
        }
      }
      return events;
    }
    return events;
  }

  // ---- Main step ----------------------------------------------------------

  function step(dt, p1, p2) {
    state.frame += 1;
    if (state.hitStop > 0) {
      state.hitStop -= dt;
      return 0;
    }
    let events = 0;
    updateParticles(dt);

    if (state.mode === 'shootout') {
      state.time += dt;
      events |= shootoutStep(dt, p1);
      if (state.phase === 'over') return events;
      return events;
    }

    if (state.phase === 'kickoff') {
      state.kickoffTimer -= dt;
      if (state.kickoffTimer <= 0) state.phase = 'play';
      return 0;
    }
    if (state.phase === 'goal') {
      state.goalTimer -= dt;
      if (state.goalTimer <= 0) {
        if (state.mode === 'attract') {
          startKickoff(state.goalTeam === 'CORAL' ? 'AZUR' : 'CORAL');
        } else if (state.goldenGoal) {
          endMatch();
          return events | EVENT_OVER;
        } else {
          startKickoff(state.goalTeam === 'CORAL' ? 'AZUR' : 'CORAL');
        }
      }
      return events;
    }
    if (state.phase === 'over') {
      if (state.mode === 'attract') resetMatch('attract');
      return 0;
    }

    // Phase 'play': the clock runs only while playing.
    state.time += dt;
    state.timeLeft -= dt;
    const second = Math.ceil(state.timeLeft);
    if (state.timeLeft <= 5 && state.timeLeft > 0 && second !== state.lastTickSecond) {
      state.lastTickSecond = second;
      events |= EVENT_TICK;
    }
    if (state.timeLeft <= 0) {
      if (state.score.CORAL === state.score.AZUR && !state.goldenGoal) {
        state.goldenGoal = true;
        state.timeLeft = 0;
        events |= EVENT_WHISTLE;
      } else if (!state.goldenGoal) {
        endMatch();
        return events | EVENT_OVER;
      }
    }

    assignRoles();
    updateDive();
    for (const p of state.players) {
      let input = null;
      if (p.controlled) {
        input = p.team === 'CORAL' ? p1 : p2;
      } else {
        input = aiInput(p);
      }
      events |= applyAction(p, input);
      movePlayer(p, input, dt);
    }
    events |= updateBall(dt);
    if (state.phase === 'play') {
      events |= updatePossession();
      events |= updateTackles();
    }
    return events;
  }

  return {
    state,
    step,
    resetMatch,
    startShootout,
    forceGoal,
    doGoal,
    get best() {
      return state.best;
    },
  };
}
