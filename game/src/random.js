// A small seeded random number generator (mulberry32): the same seed gives
// the same match, which is what makes the screenshot scenes repeatable.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A deterministic 0..1 wobble from an integer (crowd shimmer, grass). */
export function hash01(n) {
  const x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  const y = (x ^ (x >>> 13)) >>> 0;
  return ((Math.imul(y, 0xc2b2ae35) ^ (y >>> 16)) >>> 0) / 4294967296;
}
