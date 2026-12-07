// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens:
// title (with live attract-mode play behind it), play, paused, shootout
// and game over.
//
// ?seed=N fixes the match. ?shot=start|play|goal|complete (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_GOAL, EVENT_KICK, EVENT_OVER, EVENT_SAVE, EVENT_TACKLE, EVENT_TICK, EVENT_WHISTLE } from './world.js';
import { createAudio } from './audio.js';
import {
  ACTION_CONFIRM, ACTION_MODE_QUICK, ACTION_MODE_SHOOTOUT, ACTION_MODE_VERSUS,
  ACTION_MUTE, ACTION_PAUSE, createInput,
} from './input.js';
import {
  cardAt, createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY,
  SCREEN_SHOOTOUT, SCREEN_TITLE,
} from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();
const input = createInput(canvas);

// Debug handle for the tests (and anyone poking at the game): live state.
window.__game = { state: world.state, screen: SCREEN_TITLE };
window.__world = world;

function readBest() {
  try {
    return JSON.parse(window.localStorage.getItem(BEST_KEY) ?? '{"fastestWin":0,"bestGD":0}');
  } catch {
    return { fastestWin: 0, bestGD: 0 };
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  window.__game.screen = scene.screen;
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, { best: scene.best, muted: audio.muted, touchSeen: false });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let best = readBest();
  let hoverCard = null;
  let accumulator = 0;
  let last = performance.now();
  // True only while the current pause was caused by leaving the tab
  // (visibilitychange), as opposed to a pause the player chose with P /
  // Esc. An auto-pause resumes itself when the tab is visible again; a
  // manual pause stays paused until the player resumes it.
  let autoPaused = false;

  world.resetMatch('attract');
  window.__game.screen = screen;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function setScreen(next) {
    screen = next;
    window.__game.screen = next;
  }

  function startMode(mode) {
    audio.unlock();
    audio.click();
    if (mode === 'shootout') {
      world.startShootout();
      setScreen(SCREEN_SHOOTOUT);
      announce('Penalty Shootout. Aim, lock the power, score.');
    } else {
      world.resetMatch(mode);
      setScreen(SCREEN_PLAY);
      announce(mode === 'versus'
        ? '2-Player Versus. Player 1 WASD and Space, Player 2 arrows and Enter.'
        : 'Quick Match. 90 seconds, golden goal on a draw.');
    }
    accumulator = 0;
  }

  function backToTitle() {
    world.resetMatch('attract');
    setScreen(SCREEN_TITLE);
    announce('Sepak Kilat. Pick a mode.');
  }

  function handleEvents(events) {
    if (events & EVENT_GOAL) {
      audio.horn();
      audio.crowdSwell();
      const s = world.state.scorers[world.state.scorers.length - 1];
      if (s) announce(`Goal! ${s.name} scores for ${s.team}. ${world.state.score.CORAL} to ${world.state.score.AZUR}.`);
    }
    if (events & EVENT_KICK) audio.kick();
    if (events & EVENT_SAVE) audio.bounce();
    if (events & EVENT_TACKLE) audio.tackle();
    if (events & EVENT_WHISTLE) {
      audio.whistle(true);
      announce('Full time is up — golden goal, next goal wins.');
    }
    if (events & EVENT_TICK) audio.tick();
    if (events & EVENT_OVER) {
      audio.whistle(true);
      best = readBest();
      const r = world.state.result;
      announce(r === 'win' || r === 'shootout-win' || r === 'p1-win'
        ? `Full time. You win ${world.state.score.CORAL} to ${world.state.score.AZUR}.`
        : `Full time. ${world.state.score.CORAL} to ${world.state.score.AZUR}.`);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_MODE_QUICK) startMode('quick');
      else if (actions & ACTION_MODE_VERSUS) startMode('versus');
      else if (actions & ACTION_MODE_SHOOTOUT) startMode('shootout');
      else if (actions & ACTION_CONFIRM) startMode('quick');
    } else if (screen === SCREEN_OVER) {
      if (actions & ACTION_CONFIRM) {
        const mode = world.state.mode === 'shootout' ? 'shootout'
          : world.state.mode === 'versus' ? 'versus' : 'quick';
        startMode(mode);
      }
    } else if (screen === SCREEN_PLAY || screen === SCREEN_SHOOTOUT) {
      if (actions & ACTION_PAUSE) {
        autoPaused = false;
        setScreen(SCREEN_PAUSED);
        announce('Paused.');
      }
    } else if (screen === SCREEN_PAUSED) {
      if (actions & ACTION_PAUSE || actions & ACTION_CONFIRM) {
        autoPaused = false;
        setScreen(world.state.mode === 'shootout' ? SCREEN_SHOOTOUT : SCREEN_PLAY);
        announce('Playing.');
      }
    }
  }

  function step(in1, in2) {
    let events = 0;
    if (screen === SCREEN_TITLE) {
      events = world.step(STEP, null, null);
    } else if (screen === SCREEN_PLAY || screen === SCREEN_SHOOTOUT) {
      // In the shootout one human plays, so WASD and the arrows both drive
      // the aim, the power lock and the keeper's dive.
      if (screen === SCREEN_SHOOTOUT) {
        const merged = {
          mx: Math.max(-1, Math.min(1, in1.mx + in2.mx)),
          my: Math.max(-1, Math.min(1, in1.my + in2.my)),
          a: in1.a || in2.a,
          b: in1.b || in2.b,
        };
        events = world.step(STEP, merged, null);
      } else {
        events = world.step(STEP, in1, in2);
      }
    } else {
      return;
    }
    handleEvents(events);
    if (world.state.phase === 'over' && (screen === SCREEN_PLAY || screen === SCREEN_SHOOTOUT)) {
      setScreen(SCREEN_OVER);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    // Read the edge-triggered inputs BEFORE handleActions clears the shared
    // actions; the edges fire on the first sub-step only, movement repeats
    // on each one. The edges are consumed only after a sub-step has run
    // with them: on a frame whose accumulator holds less than one step no
    // sub-step runs, and clearing the edges there would silently drop the
    // press (a one-shot shootout-aim press stalls the shootout).
    const in1 = input.p1();
    const in2 = input.p2();
    handleActions();
    let first = true;
    let stepped = false;
    while (accumulator >= STEP) {
      const a1 = first ? in1 : { mx: in1.mx, my: in1.my, a: false, b: false };
      const a2 = first ? in2 : { mx: in2.mx, my: in2.my, a: false, b: false };
      step(a1, a2);
      stepped = true;
      first = false;
      accumulator -= STEP;
      if (screen === SCREEN_PAUSED || screen === SCREEN_OVER) {
        accumulator = 0;
        break;
      }
    }
    if (stepped) input.consumePlayerEdges();
    const ui = {
      best,
      muted: audio.muted,
      hoverCard,
      touchSeen: input.touchSeen,
      touch: input.touchState(),
    };
    renderer.draw(world.state, screen, ui);
  }

  // Title clicks: a card starts its mode; anywhere else starts Quick Match.
  canvas.addEventListener('click', (e) => {
    if (screen !== SCREEN_TITLE) return;
    const p = input.logicalPoint(e);
    const card = cardAt(p.x, p.y);
    if (card === 'quick') startMode('quick');
    else if (card === 'versus') startMode('versus');
    else if (card === 'shootout') startMode('shootout');
    else startMode('quick');
  });
  canvas.addEventListener('mousemove', (e) => {
    if (screen !== SCREEN_TITLE) {
      hoverCard = null;
      return;
    }
    const p = input.logicalPoint(e);
    hoverCard = cardAt(p.x, p.y);
  });
  canvas.addEventListener('pointerdown', () => audio.unlock(), { once: true });

  // Leaving the tab pauses a running game rather than letting the clock
  // run unseen. A pause from leaving the tab resumes itself when the tab
  // is visible again: without that, a tab that blinks hidden mid-shootout
  // traps the game on the paused screen — the world stops stepping, no
  // resume input arrives in the timer phases (result / dive / flight),
  // and the shootout never reaches a result. A pause the player chose
  // with P / Esc is never auto-resumed.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (screen === SCREEN_PLAY || screen === SCREEN_SHOOTOUT)) {
      autoPaused = true;
      setScreen(SCREEN_PAUSED);
      announce('Paused.');
    } else if (!document.hidden && screen === SCREEN_PAUSED && autoPaused) {
      autoPaused = false;
      setScreen(world.state.mode === 'shootout' ? SCREEN_SHOOTOUT : SCREEN_PLAY);
      announce('Playing.');
    }
  });

  // On phones the pitch rotates 90 degrees so portrait play uses the full screen.
  function fit() {
    const portrait = window.innerHeight > window.innerWidth;
    if (portrait) {
      canvas.style.width = `${window.innerHeight}px`;
      canvas.style.height = `${window.innerWidth}px`;
      canvas.style.left = '50%';
      canvas.style.top = '50%';
      canvas.style.transform = 'translate(-50%,-50%) rotate(90deg)';
    } else {
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      canvas.style.left = '0';
      canvas.style.top = '0';
      canvas.style.transform = 'none';
    }
  }
  window.addEventListener('resize', fit);
  fit();

  announce('Sepak Kilat. Pick a mode: Quick Match, 2-Player Versus, or Penalty Shootout.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
