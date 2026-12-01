// The player: Rin, a salvager of Emberfall Vale. This file moves them,
// drains their hunger, gathers from the vale's nodes, crafts bolts, eats
// berries, and builds campfires, barricades and snares — and fires the rifle.
// It knows the world and the jacks, but nothing about keys or drawing.
import { BUILD, GATHER, PLAYER, RIFLE } from './config.js';
import { TILE_BUSH, TILE_PINE, TILE_ROCK, TILE_SCRAP, buildableAt, hitsObstacle, isWallTile, nearCampfire, placeBuildable } from './world.js';

// Bit flags the player's actions return, for sounds and toasts.
export const PLAYER_EVENT_GATHERED = 1;
export const PLAYER_EVENT_BUILT = 2;
export const PLAYER_EVENT_SHOT = 4;
export const PLAYER_EVENT_KILL = 8;
export const PLAYER_EVENT_EAT = 16;
export const PLAYER_EVENT_CRAFT = 32;
export const PLAYER_EVENT_PICKUP = 64;
export const PLAYER_EVENT_STARVE = 128;

/** A fresh player at the spawn clearing, facing the vale. */
export function createPlayer() {
  return {
    x: 12.5,
    y: 19.5,
    angle: -Math.PI / 2,
    hp: PLAYER.maxHealth,
    hunger: PLAYER.maxHunger,
    bolts: RIFLE.startBolts,
    inv: { wood: 0, stone: 0, scrap: 0, berries: 2 },
    gatherT: 0,
    gatherNode: null,
    shootCd: 0,
    muzzleT: 0,
    hurtT: 0,
    buildOpen: false,
    buildChoice: 'campfire',
    buildError: '',
    buildErrorT: 0,
    dead: false,
  };
}

/**
 * Move with an input of { forward, strafe, turn }: forward/strafe are -1..1,
 * turn is radians per second. Walls and nodes block; axes slide separately
 * so the player glides along a wall instead of sticking to it.
 */
export function movePlayer(state, player, input, dt) {
  player.angle += input.turn * dt;
  const speed = input.run ? PLAYER.runSpeed : PLAYER.walkSpeed;
  const sin = Math.sin(player.angle);
  const cos = Math.cos(player.angle);
  const mx = cos * input.forward - sin * input.strafe;
  const my = sin * input.forward + cos * input.strafe;
  const len = Math.hypot(mx, my);
  if (len > 0) {
    const step = (speed * dt) / (len > 1 ? len : 1);
    const nx = player.x + mx * step;
    const ny = player.y + my * step;
    if (!hitsObstacle(state, nx, player.y, PLAYER.radius)) player.x = nx;
    if (!hitsObstacle(state, player.x, ny, PLAYER.radius)) player.y = ny;
  }
}

/** Hunger drains, starvation bites, campfire warmth heals. */
export function updateVitals(state, player, dt) {
  const drain = state.phase === 'night' ? PLAYER.hungerDrainNight : PLAYER.hungerDrainDay;
  player.hunger = Math.max(0, player.hunger - drain * dt);
  let events = 0;
  if (player.hunger <= 0) {
    player.hp -= PLAYER.starveDps * dt;
    events |= PLAYER_EVENT_STARVE;
  }
  if (nearCampfire(state, player.x, player.y, PLAYER.campfireRadius)) {
    player.hp = Math.min(PLAYER.maxHealth, player.hp + PLAYER.campfireHeal * dt);
  }
  player.hurtT = Math.max(0, player.hurtT - dt);
  player.muzzleT = Math.max(0, player.muzzleT - dt);
  player.shootCd = Math.max(0, player.shootCd - dt);
  player.buildErrorT = Math.max(0, player.buildErrorT - dt);
  if (player.hp <= 0) player.dead = true;
  return events;
}

/** The nearest living node within gathering reach, roughly in front of you. */
export function nearestNode(state, player) {
  let best = null;
  let bestD = GATHER.reach;
  for (const node of state.nodes) {
    if (!node.alive) continue;
    const dx = node.x - player.x;
    const dy = node.y - player.y;
    const d = Math.hypot(dx, dy);
    if (d > bestD) continue;
    const facing = Math.cos(player.angle) * dx + Math.sin(player.angle) * dy;
    if (facing < 0) continue;
    best = node;
    bestD = d;
  }
  return best;
}

/** Hold E near a node to gather it. Returns event flags and a yield label. */
export function gatherTick(state, player, holding, dt) {
  let events = 0;
  let yielded = null;
  const node = nearestNode(state, player);
  if (!holding || !node) {
    player.gatherT = 0;
    player.gatherNode = null;
    return { events, yielded };
  }
  player.gatherNode = node;
  player.gatherT += dt;
  if (player.gatherT < GATHER.seconds) return { events, yielded };
  player.gatherT = 0;
  player.gatherNode = null;
  node.alive = false;
  state.map[node.tileY][node.tileX] = 0;
  state.gatheredCount += 1;
  if (node.kind === TILE_PINE) { player.inv.wood += GATHER.pineWood; yielded = `+${GATHER.pineWood} Wood`; }
  else if (node.kind === TILE_ROCK) { player.inv.stone += GATHER.rockStone; yielded = `+${GATHER.rockStone} Stone`; }
  else if (node.kind === TILE_BUSH) { player.inv.berries += GATHER.bushBerries; yielded = `+${GATHER.bushBerries} Berries`; }
  else if (node.kind === TILE_SCRAP) { player.inv.scrap += GATHER.scrapPileScrap; yielded = `+${GATHER.scrapPileScrap} Scrap`; }
  events |= PLAYER_EVENT_GATHERED;
  return { events, yielded };
}

/** Eat one berry: hunger back, a little health. */
export function eatBerry(player) {
  if (player.inv.berries <= 0) return false;
  player.inv.berries -= 1;
  player.hunger = Math.min(PLAYER.maxHunger, player.hunger + PLAYER.berryHunger);
  player.hp = Math.min(PLAYER.maxHealth, player.hp + PLAYER.berryHealth);
  return true;
}

/** Craft bolts from scrap: one scrap makes six bolts. */
export function craftBolts(player) {
  if (player.inv.scrap <= 0) return false;
  player.inv.scrap -= 1;
  player.bolts += RIFLE.boltsPerScrap;
  return true;
}

/** The floor tile the player is aiming at for building, within reach. */
export function aimCell(state, player) {
  const cos = Math.cos(player.angle);
  const sin = Math.sin(player.angle);
  // Start a little out, so a build lands ahead of you, not at your feet.
  for (let d = 1.25; d <= BUILD.maxPlaceDistance; d += 0.25) {
    const tx = Math.floor(player.x + cos * d);
    const ty = Math.floor(player.y + sin * d);
    if (isWallTile(state, tx, ty)) return null;
    if (state.map[ty][tx] !== 0) continue;
    if (buildableAt(state, tx, ty)) continue;
    return { tileX: tx, tileY: ty };
  }
  return null;
}

/** Spend the cost and place the chosen buildable at the aimed cell. */
export function tryBuild(state, player) {
  const cost = BUILD[player.buildChoice];
  const inv = player.inv;
  if (inv.wood < cost.wood || inv.stone < cost.stone || inv.scrap < cost.scrap) {
    player.buildError = `Need ${cost.wood} wood, ${cost.stone} stone, ${cost.scrap} scrap.`;
    player.buildErrorT = 2;
    return false;
  }
  const cell = aimCell(state, player);
  if (!cell) {
    player.buildError = 'No clear ground in front of you.';
    player.buildErrorT = 2;
    return false;
  }
  const error = placeBuildable(state, player.buildChoice, cell.tileX, cell.tileY);
  if (error) {
    player.buildError = error;
    player.buildErrorT = 2;
    return false;
  }
  inv.wood -= cost.wood;
  inv.stone -= cost.stone;
  inv.scrap -= cost.scrap;
  return true;
}

/**
 * Cast a ray through the grid (DDA) and return the distance to the first wall,
 * or Infinity past the rifle's range. Shared by shooting and the renderer.
 */
export function castRay(state, ox, oy, angle) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let mapX = Math.floor(ox);
  let mapY = Math.floor(oy);
  const deltaX = dx === 0 ? 1e30 : Math.abs(1 / dx);
  const deltaY = dy === 0 ? 1e30 : Math.abs(1 / dy);
  let stepX;
  let stepY;
  let sideX;
  let sideY;
  if (dx < 0) { stepX = -1; sideX = (ox - mapX) * deltaX; } else { stepX = 1; sideX = (mapX + 1 - ox) * deltaX; }
  if (dy < 0) { stepY = -1; sideY = (oy - mapY) * deltaY; } else { stepY = 1; sideY = (mapY + 1 - oy) * deltaY; }
  let side = 0;
  let dist = 0;
  for (let i = 0; i < 64; i += 1) {
    if (sideX < sideY) { sideX += deltaX; mapX += stepX; side = 0; }
    else { sideY += deltaY; mapY += stepY; side = 1; }
    dist = side === 0 ? sideX - deltaX : sideY - deltaY;
    if (dist > RIFLE.range) return { dist: Infinity, side, mapX, mapY };
    if (isWallTile(state, mapX, mapY)) return { dist, side, mapX, mapY };
  }
  return { dist: Infinity, side, mapX, mapY };
}

/**
 * Fire the rifle: the nearest jack inside the crosshair cone and in front of
 * the wall takes the hit. Returns event flags and the jack hit, if any.
 */
export function shoot(state, player, jacks) {
  if (player.shootCd > 0 || player.bolts <= 0) return { events: 0, hit: null, wallDist: Infinity };
  player.shootCd = RIFLE.cooldown;
  player.muzzleT = 0.09;
  player.bolts -= 1;
  let events = PLAYER_EVENT_SHOT;
  const wall = castRay(state, player.x, player.y, player.angle);
  let best = null;
  let bestD = Math.min(wall.dist, RIFLE.range);
  for (const jack of jacks) {
    const dx = jack.x - player.x;
    const dy = jack.y - player.y;
    const d = Math.hypot(dx, dy);
    if (d > bestD) continue;
    const ang = Math.atan2(dy, dx);
    let diff = ang - player.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) > RUSTJACK_SPREAD) continue;
    best = jack;
    bestD = d;
  }
  if (best) {
    best.hp -= RIFLE.damage;
    best.lunge = 0.15;
    // The kill's scrap drops when updateJacks clears the body, so a jack
    // shot down never pays twice.
    if (best.hp <= 0) events |= PLAYER_EVENT_KILL;
    return { events, hit: best, wallDist: wall.dist };
  }
  return { events, hit: null, wallDist: wall.dist };
}

// The crosshair cone, in radians off the aim line.
const RUSTJACK_SPREAD = 0.06;

/** Walk over dropped scrap to pick it up. */
export function pickupDrops(state, player) {
  let events = 0;
  let picked = 0;
  for (let i = state.drops.length - 1; i >= 0; i -= 1) {
    const drop = state.drops[i];
    if (Math.hypot(drop.x - player.x, drop.y - player.y) < 0.6) {
      player.inv.scrap += drop.amount;
      picked += drop.amount;
      state.drops.splice(i, 1);
      events |= PLAYER_EVENT_PICKUP;
    }
  }
  return { events, picked };
}
