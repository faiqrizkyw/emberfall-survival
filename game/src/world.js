// The vale itself: Emberfall's map, its day and night, its weather, the
// things that grow in it and the things the player builds on it. This file
// knows nothing about drawing or input; it holds state and advances time.
// Tiles are 1x1; the player and the Rustjacks move in tile units.
import { DAY_SECONDS, MAP_H, MAP_W, NIGHTS_TO_WIN, NIGHT_SECONDS, WORLD, BUILD } from './config.js';
import { intBetween } from './random.js';

export const TILE_EMPTY = 0;
export const TILE_WALL = 1;
export const TILE_PINE = 2;
export const TILE_ROCK = 3;
export const TILE_BUSH = 4;
export const TILE_SCRAP = 5;

// Bit flags step() returns, so the caller can play a sound or show a toast
// without this file knowing about either.
export const EVENT_DAWN = 1;
export const EVENT_DUSK = 2;
export const EVENT_WIN = 4;
export const EVENT_RAIN_START = 8;
export const EVENT_RAIN_STOP = 16;

const NODE_KINDS = [
  { tile: TILE_PINE, count: WORLD.pines },
  { tile: TILE_ROCK, count: WORLD.rocks },
  { tile: TILE_BUSH, count: WORLD.bushes },
  { tile: TILE_SCRAP, count: WORLD.scrapPiles },
];

/** A ruin wall: a short run of scrap-wall tiles, placed by the generator. */
function placeRuin(map, random) {
  const horizontal = random() < 0.5;
  const len = 2 + Math.floor(random() * 4);
  const x0 = 2 + Math.floor(random() * (MAP_W - 4 - len));
  const y0 = 2 + Math.floor(random() * (MAP_H - 4 - len));
  for (let i = 0; i < len; i += 1) {
    const x = horizontal ? x0 + i : x0;
    const y = horizontal ? y0 : y0 + i;
    // Keep the spawn clearing, the centre crossroads and the lane between
    // them open, so the player always has a road north.
    if (Math.abs(x - 12) <= 1 && Math.abs(y - 12) <= 1) continue;
    if (Math.abs(x - 12) <= 1 && Math.abs(y - 19) <= 1) continue;
    if (x >= 10 && x <= 14 && y >= 10 && y <= 19) continue;
    map[y][x] = TILE_WALL;
  }
}

function buildMap(random) {
  const map = [];
  for (let y = 0; y < MAP_H; y += 1) {
    const row = [];
    for (let x = 0; x < MAP_W; x += 1) {
      row.push(x === 0 || y === 0 || x === MAP_W - 1 || y === MAP_H - 1 ? TILE_WALL : TILE_EMPTY);
    }
    map.push(row);
  }
  for (let i = 0; i < 9; i += 1) placeRuin(map, random);
  return map;
}

function freeTile(map, random) {
  for (let tries = 0; tries < 400; tries += 1) {
    const x = 2 + Math.floor(random() * (MAP_W - 4));
    const y = 2 + Math.floor(random() * (MAP_H - 4));
    if (map[y][x] !== TILE_EMPTY) continue;
    if (Math.abs(x - 12) <= 1 && Math.abs(y - 19) <= 1) continue;
    // Keep the central lane open: the spawn clearing's road north.
    if (x >= 11 && x <= 13 && y >= 10 && y <= 19) continue;
    return { x, y };
  }
  return { x: 12, y: 10 };
}

/** The whole game state, created fresh for a new run. */
export function createWorld(random) {
  const map = buildMap(random);
  const nodes = [];
  for (const spec of NODE_KINDS) {
    for (let i = 0; i < spec.count; i += 1) {
      const spot = freeTile(map, random);
      map[spot.y][spot.x] = spec.tile;
      nodes.push({ x: spot.x + 0.5, y: spot.y + 0.5, tileX: spot.x, tileY: spot.y, kind: spec.tile, alive: true });
    }
  }
  const state = {
    random,
    map,
    nodes,
    // Built things: { tileX, tileY, kind, hp }. Campfires are lit at once.
    buildables: [],
    // Dropped scrap on the ground: { x, y, amount }.
    drops: [],
    day: 1,
    phase: 'day',
    phaseT: 0,
    elapsed: 0,
    raining: false,
    rainT: 0,
    rainIn: 30 + random() * 60,
    won: false,
    builtCount: 0,
    gatheredCount: 0,
  };
  return state;
}

/** Regrow a few nodes at dawn, on empty tiles, so gathering never runs dry. */
function regrowAtDawn(state) {
  let grown = 0;
  for (let i = 0; i < WORLD.dawnRegrow && grown < WORLD.dawnRegrow; i += 1) {
    const spec = NODE_KINDS[intBetween(state.random, 0, NODE_KINDS.length - 1)];
    const spot = freeTile(state.map, state.random);
    if (state.map[spot.y][spot.x] !== TILE_EMPTY) continue;
    state.map[spot.y][spot.x] = spec.tile;
    state.nodes.push({ x: spot.x + 0.5, y: spot.y + 0.5, tileX: spot.x, tileY: spot.y, kind: spec.tile, alive: true });
    grown += 1;
  }
}

/**
 * Advance the clock by dt seconds. Handles day/night flips, the dawn regrow,
 * the win at the end of the last night, and the rain coming and going.
 * Returns event flags for the caller.
 */
export function advanceTime(state, dt) {
  let events = 0;
  state.elapsed += dt;
  state.phaseT += dt;
  const phaseLen = state.phase === 'day' ? DAY_SECONDS : NIGHT_SECONDS;
  if (state.phaseT >= phaseLen) {
    state.phaseT = 0;
    if (state.phase === 'day') {
      state.phase = 'night';
      events |= EVENT_DUSK;
    } else {
      state.day += 1;
      state.phase = 'day';
      events |= EVENT_DAWN;
      regrowAtDawn(state);
      if (state.day > NIGHTS_TO_WIN) {
        state.won = true;
        events |= EVENT_WIN;
      }
    }
  }
  // Rain: a slow random timer, on for a while, then off.
  if (!state.raining) {
    state.rainIn -= dt;
    if (state.rainIn <= 0) {
      state.raining = true;
      state.rainT = WORLD.rainSeconds;
      events |= EVENT_RAIN_START;
    }
  } else {
    state.rainT -= dt;
    if (state.rainT <= 0) {
      state.raining = false;
      state.rainIn = 45 + state.random() * 90;
      events |= EVENT_RAIN_STOP;
    }
  }
  return events;
}

/** 0..1 through the current phase: 0 at its start, 1 at its end. */
export function phaseProgress(state) {
  const len = state.phase === 'day' ? DAY_SECONDS : NIGHT_SECONDS;
  return Math.min(1, state.phaseT / len);
}

/** True when the tile at (tx, ty) blocks walking and sight. */
export function isWallTile(state, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return true;
  if (state.map[ty][tx] === TILE_WALL) return true;
  for (const b of state.buildables) {
    if (b.kind === 'barricade' && b.tileX === tx && b.tileY === ty) return true;
  }
  return false;
}

/** The buildable on a tile, if any. */
export function buildableAt(state, tx, ty) {
  for (const b of state.buildables) {
    if (b.tileX === tx && b.tileY === ty) return b;
  }
  return null;
}

/** True when a circle of radius r at (x, y) touches a wall or a node. */
export function hitsObstacle(state, x, y, r) {
  const minX = Math.floor(x - r);
  const maxX = Math.floor(x + r);
  const minY = Math.floor(y - r);
  const maxY = Math.floor(y + r);
  for (let ty = minY; ty <= maxY; ty += 1) {
    for (let tx = minX; tx <= maxX; tx += 1) {
      if (isWallTile(state, tx, ty)) {
        const cx = Math.max(tx, Math.min(x, tx + 1));
        const cy = Math.max(ty, Math.min(y, ty + 1));
        if ((x - cx) * (x - cx) + (y - cy) * (y - cy) < r * r) return true;
      }
      const tile = tx >= 0 && ty >= 0 && tx < MAP_W && ty < MAP_H ? state.map[ty][tx] : TILE_EMPTY;
      if (tile >= TILE_PINE && tile <= TILE_SCRAP) {
        const cx = tx + 0.5;
        const cy = ty + 0.5;
        if ((x - cx) * (x - cx) + (y - cy) * (y - cy) < (r + 0.3) * (r + 0.3)) return true;
      }
    }
  }
  return false;
}

/** The nearest lit campfire within radius of (x, y), or null. */
export function nearCampfire(state, x, y, radius) {
  for (const b of state.buildables) {
    if (b.kind !== 'campfire') continue;
    const dx = b.tileX + 0.5 - x;
    const dy = b.tileY + 0.5 - y;
    if (dx * dx + dy * dy < radius * radius) return b;
  }
  return null;
}

/** Try to place a buildable. Returns an error string, or null on success. */
export function placeBuildable(state, kind, tileX, tileY) {
  if (tileX < 1 || tileY < 1 || tileX >= MAP_W - 1 || tileY >= MAP_H - 1) return 'Too close to the edge.';
  if (state.map[tileY][tileX] !== TILE_EMPTY) return 'Something is already there.';
  if (buildableAt(state, tileX, tileY)) return 'Something is already there.';
  const hp = kind === 'barricade' ? BUILD.barricadeHealth : 0;
  state.buildables.push({ tileX, tileY, kind, hp });
  state.builtCount += 1;
  return null;
}

/** Remove a buildable (a barricade smashed, a snare spent). */
export function removeBuildable(state, target) {
  const index = state.buildables.indexOf(target);
  if (index >= 0) state.buildables.splice(index, 1);
}

/** Drop scrap on the ground where something died. */
export function dropScrap(state, x, y, amount) {
  state.drops.push({ x, y, amount });
}
