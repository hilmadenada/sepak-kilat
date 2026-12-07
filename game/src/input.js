// Keyboard (two players on one shared keyboard) + touch (dynamic joystick
// on the left half, two context buttons on the right). Input is polled once
// per frame; actions (shoot, pass, tackle, switch) are edge-triggered, so a
// held key fires exactly once.
//
// P1: WASD move, Space shoot/tackle, K or X pass/switch.
// P2: Arrows move, Enter shoot/tackle, L pass/switch.
// Shared: P or Esc pause, M mute, Enter confirm/rematch, 1/2/3 pick a mode.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_MODE_QUICK = 8;
export const ACTION_MODE_VERSUS = 16;
export const ACTION_MODE_SHOOTOUT = 32;

const P1_KEYS = {
  KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
  Space: 'a', KeyK: 'b', KeyX: 'b',
};
const P2_KEYS = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  Enter: 'a', KeyL: 'b',
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const touch = {
    active: false,
    joyId: -1, joyOX: 0, joyOY: 0, joyX: 0, joyY: 0,
    aId: -1, bId: -1, aHeld: false, bHeld: false,
    aEdge: false, bEdge: false,
  };
  let touchSeen = false;

  function keyName(e) {
    return e.code;
  }

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (!e.repeat) pressed.add(keyName(e));
    held.add(keyName(e));
  });
  window.addEventListener('keyup', (e) => {
    held.delete(keyName(e));
  });
  window.addEventListener('blur', () => {
    held.clear();
  });

  function logicalPoint(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * 1280,
      y: ((e.clientY - rect.top) / rect.height) * 720,
    };
  }

  function buttonAt(p) {
    // Touch buttons: red (shoot/tackle) and cream (pass/switch), bottom right.
    const dxA = p.x - 1120;
    const dyA = p.y - 600;
    if (dxA * dxA + dyA * dyA < 62 * 62) return 'a';
    const dxB = p.x - 1000;
    const dyB = p.y - 640;
    if (dxB * dxB + dyB * dyB < 52 * 52) return 'b';
    return null;
  }

  canvas.addEventListener('pointerdown', (e) => {
    touchSeen = true;
    const p = logicalPoint(e);
    const btn = buttonAt(p);
    if (btn === 'a') {
      touch.aId = e.pointerId;
      touch.aHeld = true;
      touch.aEdge = true;
      return;
    }
    if (btn === 'b') {
      touch.bId = e.pointerId;
      touch.bHeld = true;
      touch.bEdge = true;
      return;
    }
    if (p.x < 640 && touch.joyId === -1) {
      touch.joyId = e.pointerId;
      touch.joyOX = p.x;
      touch.joyOY = p.y;
      touch.joyX = p.x;
      touch.joyY = p.y;
      touch.active = true;
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId === touch.joyId) {
      const p = logicalPoint(e);
      touch.joyX = p.x;
      touch.joyY = p.y;
    }
  });
  function endPointer(e) {
    if (e.pointerId === touch.joyId) {
      touch.joyId = -1;
      touch.active = false;
    }
    if (e.pointerId === touch.aId) {
      touch.aId = -1;
      touch.aHeld = false;
    }
    if (e.pointerId === touch.bId) {
      touch.bId = -1;
      touch.bHeld = false;
    }
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  function moveFrom(keys) {
    let x = 0;
    let y = 0;
    if (held.has(keys.left)) x -= 1;
    if (held.has(keys.right)) x += 1;
    if (held.has(keys.up)) y -= 1;
    if (held.has(keys.down)) y += 1;
    if (x !== 0 && y !== 0) {
      const inv = 1 / Math.hypot(x, y);
      x *= inv;
      y *= inv;
    }
    return { x, y };
  }

  const P1_MOVE_KEYS = { left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS' };
  const P2_MOVE_KEYS = { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown' };

  return {
    get touchSeen() {
      return touchSeen;
    },
    touchState() {
      return {
        active: touch.active,
        ox: touch.joyOX, oy: touch.joyOY, x: touch.joyX, y: touch.joyY,
        aHeld: touch.aHeld, bHeld: touch.bHeld,
      };
    },
    /** Edge-triggered shared actions. Clears only the keys it reports: the
     * player-action edges (Space, Enter, K/X, L) stay in `pressed` until a
     * fixed world sub-step has consumed them (see consumePlayerEdges).
     * Clearing them here drops a press that lands on a frame where the
     * accumulator holds less than one step — about 1 in 8 presses in
     * headless play — and a one-shot press (shootout aim) then stalls
     * the game with no way to recover. */
    takeActions() {
      let actions = 0;
      if (pressed.has('Enter') || pressed.has('Space')) actions |= ACTION_CONFIRM;
      if (pressed.has('KeyP') || pressed.has('Escape')) actions |= ACTION_PAUSE;
      if (pressed.has('KeyM')) actions |= ACTION_MUTE;
      if (pressed.has('Digit1')) actions |= ACTION_MODE_QUICK;
      if (pressed.has('Digit2')) actions |= ACTION_MODE_VERSUS;
      if (pressed.has('Digit3')) actions |= ACTION_MODE_SHOOTOUT;
      for (const k of [...pressed]) {
        if (k !== 'Space' && k !== 'Enter' && k !== 'KeyK' && k !== 'KeyX' && k !== 'KeyL') pressed.delete(k);
      }
      return actions;
    },
    /** Player 1 (or the only human in Quick Match / Shootout). */
    p1() {
      const move = moveFrom(P1_MOVE_KEYS);
      if (touch.active) {
        const dx = touch.joyX - touch.joyOX;
        const dy = touch.joyY - touch.joyOY;
        const len = Math.hypot(dx, dy);
        if (len > 14) {
          const cl = Math.min(len, 70);
          move.x = (dx / len) * (cl / 70);
          move.y = (dy / len) * (cl / 70);
        }
      }
      const a = pressed.has('Space') || touch.aEdge;
      const b = pressed.has('KeyK') || pressed.has('KeyX') || touch.bEdge;
      // The touch edges are NOT cleared here: like the key edges they must
      // survive until a fixed world sub-step consumes them (see
      // consumePlayerEdges), or a tap landing on a short frame is lost.
      return { mx: move.x, my: move.y, a, b };
    },
    /** Player 2 (2-Player Versus only). */
    p2() {
      const move = moveFrom(P2_MOVE_KEYS);
      return { mx: move.x, my: move.y, a: pressed.has('Enter'), b: pressed.has('KeyL') };
    },
    /** Consume the edge presses the p1/p2 readers just reported. Call this
     * only after a fixed world sub-step has actually run with those inputs:
     * an edge must stay pending across a frame that runs no sub-step, or
     * the press is silently lost (see takeActions). */
    consumePlayerEdges() {
      pressed.delete('Space');
      pressed.delete('KeyK');
      pressed.delete('KeyX');
      pressed.delete('Enter');
      pressed.delete('KeyL');
      touch.aEdge = false;
      touch.bEdge = false;
    },
    /** Is any movement key held (used to wake the audio on first input)? */
    anyKey() {
      return held.size > 0;
    },
    /** Translate a mouse click (client coords) to logical canvas coords. */
    logicalPoint,
  };
}

// Which logical key names the input module reads (for tests / docs).
export { P1_KEYS, P2_KEYS };
