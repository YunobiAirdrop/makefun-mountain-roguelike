// rng.js — deterministic seeded random: same seed, same pass, every time.
// A tiny mulberry32 generator plus string-seed hashing, so a seed typed as
// "FALCON-7" and a seed typed as 12345 both reproduce exactly.

export function hashSeed(text) {
  let h = 2166136261 >>> 0;
  const s = String(text);
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function makeRng(seedText) {
  let state = hashSeed(seedText) || 1;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    // A fresh human-readable seed for the N key, e.g. "MTN-4831".
    label: () => `MTN-${1000 + Math.floor(next() * 9000)}`,
    chance: (p) => next() < p,
  };
}
