// A tiny seeded random generator (mulberry32), so a screenshot seed always
// grows the same vale and the same waves. The game uses Math.random for live
// play and this one for staged shots.
export function createRandom(seed) {
  let state = seed >>> 0;
  return function random() {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick an element of `items` with the seeded generator. */
export function pick(random, items) {
  return items[Math.floor(random() * items.length)];
}

/** An integer in [min, max] from the seeded generator. */
export function intBetween(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}
