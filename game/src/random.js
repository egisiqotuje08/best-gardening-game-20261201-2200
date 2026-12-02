// random.js — a tiny seeded generator (mulberry32) so a year of weather and
// market orders is the same every time the same seed is played. The
// screenshot staging and the full-year simulation both depend on that
// determinism: same seed, same year, same earned total.

export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickWeighted(rng, entries) {
  let total = 0;
  for (const e of entries) total += e.weight;
  let roll = rng() * total;
  for (const e of entries) {
    roll -= e.weight;
    if (roll <= 0) return e.value;
  }
  return entries[entries.length - 1].value;
}

export function randInt(rng, lo, hi) {
  return lo + Math.floor(rng() * (hi - lo + 1));
}

export function pickIndex(rng, length) {
  return Math.floor(rng() * length);
}

// True with probability p: the readable form of the market's seasonal lean.
export function chance(rng, p) {
  return rng() < p;
}
