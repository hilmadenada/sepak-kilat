// Procedural Web Audio: every sound is synthesized (kick thumps, whistle,
// crowd swells, a three-note goal horn). No audio files, no network. All
// calls are safe before any user gesture: the context is created lazily and
// every method no-ops when it is not running yet.

import { MUTE_KEY } from './config.js';

export function createAudio() {
  let ctx = null;
  let master = null;
  let crowdGain = null;
  let muted = false;
  try {
    muted = window.localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    muted = false;
  }

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx !== null;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
      // A looping crowd bed: filtered noise, quiet until a goal swells it.
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 480;
      filter.Q.value = 0.6;
      crowdGain = ctx.createGain();
      crowdGain.gain.value = 0.012;
      src.connect(filter);
      filter.connect(crowdGain);
      crowdGain.connect(master);
      src.start();
    } catch {
      ctx = null;
    }
    return ctx !== null;
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = 0) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo > 0) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol, freq, when = 0) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + when;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t0);
  }

  return {
    get muted() {
      return muted;
    },
    /** Call on the first gesture so later sounds are allowed to play. */
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      try {
        window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
      } catch {
        // Storage can be off: the mute then lasts this visit only.
      }
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    kick(power = 1) {
      tone(150, 0.09, 'sine', 0.5 * power, 0, 55);
      noise(0.06, 0.25 * power, 900);
    },
    tackle() {
      noise(0.14, 0.3, 1400);
    },
    bounce() {
      tone(220, 0.05, 'sine', 0.18, 0, 140);
    },
    click() {
      tone(880, 0.05, 'square', 0.12);
    },
    whistle(long = false) {
      tone(2350, long ? 0.7 : 0.28, 'square', 0.14);
      tone(2350, long ? 0.7 : 0.28, 'square', 0.14, long ? 0.85 : 0.36);
      if (long) tone(2350, 0.7, 'square', 0.14, 1.7);
    },
    horn() {
      // Three-note goal horn: C - E - G, swelling over the celebration.
      tone(392, 0.55, 'sawtooth', 0.22, 0);
      tone(523, 0.55, 'sawtooth', 0.22, 0.16);
      tone(659, 0.9, 'sawtooth', 0.26, 0.32);
      tone(784, 0.9, 'sawtooth', 0.16, 0.32);
    },
    crowdSwell() {
      if (!ensure() || !crowdGain) return;
      const t = ctx.currentTime;
      crowdGain.gain.cancelScheduledValues(t);
      crowdGain.gain.setValueAtTime(crowdGain.gain.value, t);
      crowdGain.gain.linearRampToValueAtTime(0.16, t + 0.15);
      crowdGain.gain.exponentialRampToValueAtTime(0.012, t + 2.6);
    },
    tick() {
      tone(1200, 0.04, 'square', 0.1);
    },
  };
}
