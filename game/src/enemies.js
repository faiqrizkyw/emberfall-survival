// Rustjacks: feral scrap-jackals, the vale's own machine vermin. They are
// built from junk — dented plate, a scavenged jaw, two ember eyes — and they
// hunt in the dark. This file spawns each night's wave and steers every jack:
// toward the player, around walls, kept at arm's length by campfire light,
// chewing through barricades when they cannot reach you, and tripping snares.
import { RUSTJACK } from './config.js';
import { buildableAt, dropScrap, hitsObstacle, isWallTile, nearCampfire, removeBuildable } from './world.js';
import { intBetween } from './random.js';

// Bit flags update() returns, so the caller can play sounds and toasts.
export const JACK_EVENT_ATTACK = 1;
export const JACK_EVENT_DOWN = 2;
export const JACK_EVENT_SPAWN = 4;
export const JACK_EVENT_BARRICADE_DOWN = 8;
export const JACK_EVENT_SNARE = 16;

/** A fresh jack at (x, y). Alphas are bigger, tougher and faster. */
export function makeJack(x, y, alpha) {
  return {
    x, y,
    angle: 0,
    hp: alpha ? RUSTJACK.alphaHealth : RUSTJACK.health,
    maxHp: alpha ? RUSTJACK.alphaHealth : RUSTJACK.health,
    alpha,
    speed: alpha ? RUSTJACK.alphaSpeed : RUSTJACK.speed,
    attackCd: 0,
    stuckT: 0,
    lastX: x,
    lastY: y,
    rootT: 0,
    growled: false,
    // A short lunge animation when it attacks.
    lunge: 0,
    // Walk-cycle phase for the sprite's legs.
    walkPhase: Math.random() * Math.PI * 2,
  };
}

/**
 * Spawn one jack just inside a random edge of the map, clear of walls.
 * Returns the jack, or null when no edge tile was free.
 */
export function spawnJack(state, jacks, alpha) {
  for (let tries = 0; tries < 40; tries += 1) {
    const side = Math.floor(state.random() * 4);
    let x;
    let y;
    if (side === 0) { x = 1 + state.random() * 22; y = 1.5; }
    else if (side === 1) { x = 1 + state.random() * 22; y = 22.5; }
    else if (side === 2) { x = 1.5; y = 1 + state.random() * 22; }
    else { x = 22.5; y = 1 + state.random() * 22; }
    if (isWallTile(state, Math.floor(x), Math.floor(y))) continue;
    const jack = makeJack(x, y, alpha);
    jacks.push(jack);
    return jack;
  }
  return null;
}

/** How many jacks night `night` sends, and whether it sends an alpha. */
export function wavePlan(night) {
  return { count: RUSTJACK.waveSize(night), alpha: night >= 3 };
}

/** Distance from a jack to the player. */
function distanceToPlayer(jack, player) {
  const dx = player.x - jack.x;
  const dy = player.y - jack.y;
  return Math.hypot(dx, dy);
}

/**
 * Steer one jack for dt seconds. It walks at the player, slides along walls,
 * keeps out of campfire light when it can, and attacks whatever it can reach:
 * the player, or a barricade in its way. Returns event flags.
 */
export function updateJack(state, jack, player, dt, events) {
  let out = events;
  jack.attackCd = Math.max(0, jack.attackCd - dt);
  jack.lunge = Math.max(0, jack.lunge - dt);
  if (jack.rootT > 0) {
    jack.rootT -= dt;
    return out;
  }
  const dist = distanceToPlayer(jack, player);
  const dx = (player.x - jack.x) / (dist || 1);
  const dy = (player.y - jack.y) / (dist || 1);

  // Campfire light: a jack that is not already on top of you veers away from
  // a flame, unless the night is deep and the pack is large.
  let mx = dx;
  let my = dy;
  const fire = nearCampfire(state, jack.x, jack.y, RUSTJACK.fireKeepOut + 0.8);
  if (fire && dist > 1.6) {
    const fx = jack.x - (fire.tileX + 0.5);
    const fy = jack.y - (fire.tileY + 0.5);
    const fl = Math.hypot(fx, fy) || 1;
    mx = dx * 0.4 + (fx / fl) * 0.9;
    my = dy * 0.4 + (fy / fl) * 0.9;
    const ml = Math.hypot(mx, my) || 1;
    mx /= ml;
    my /= ml;
  }

  // A snare underfoot snaps shut: damage and two seconds rooted.
  const snare = buildableAt(state, Math.floor(jack.x), Math.floor(jack.y));
  if (snare && snare.kind === 'snare') {
    jack.hp -= 40;
    jack.rootT = 2;
    removeBuildable(state, snare);
    out |= JACK_EVENT_SNARE;
    if (jack.hp <= 0) out |= JACK_EVENT_DOWN;
    return out;
  }

  // Walk, sliding along walls: try the full step, then each axis alone.
  const step = jack.speed * dt;
  const nx = jack.x + mx * step;
  const ny = jack.y + my * step;
  if (!hitsObstacle(state, nx, jack.y, 0.3)) jack.x = nx;
  else if (!hitsObstacle(state, jack.x, ny, 0.3)) jack.y = ny;
  else if (!hitsObstacle(state, nx, ny, 0.3)) { jack.x = nx; jack.y = ny; }
  jack.walkPhase += dt * 9;
  jack.angle = Math.atan2(dy, dx);

  // Stuck against something solid for a while? Chew the barricade in front.
  const moved = Math.hypot(jack.x - jack.lastX, jack.y - jack.lastY);
  if (moved < step * 0.25) jack.stuckT += dt;
  else jack.stuckT = 0;
  jack.lastX = jack.x;
  jack.lastY = jack.y;
  if (jack.stuckT > 0.8) {
    const ahead = buildableAt(state, Math.floor(jack.x + dx * 0.7), Math.floor(jack.y + dy * 0.7));
    if (ahead && ahead.kind === 'barricade') {
      ahead.hp -= 30 * dt;
      jack.lunge = 0.3;
      if (ahead.hp <= 0) {
        removeBuildable(state, ahead);
        out |= JACK_EVENT_BARRICADE_DOWN;
      }
    }
    jack.stuckT = 0;
  }

  // In range of the player: bite.
  if (dist < RUSTJACK.attackRange && jack.attackCd <= 0) {
    jack.attackCd = RUSTJACK.attackCooldown;
    jack.lunge = 0.35;
    player.hp -= jack.alpha ? RUSTJACK.alphaDamage : RUSTJACK.attackDamage;
    out |= JACK_EVENT_ATTACK;
  }
  return out;
}

/**
 * Advance every jack, and trickle the night's wave in. `spawn` is the shared
 * spawn queue { remaining, alphaRemaining, timer }. Returns event flags.
 */
export function updateJacks(state, jacks, player, spawn, dt) {
  let events = 0;
  if (spawn && spawn.remaining > 0) {
    spawn.timer -= dt;
    if (spawn.timer <= 0) {
      const alpha = spawn.alphaRemaining > 0;
      if (spawnJack(state, jacks, alpha)) {
        spawn.remaining -= 1;
        if (alpha) spawn.alphaRemaining -= 1;
        events |= JACK_EVENT_SPAWN;
      }
      spawn.timer = 2.2;
    }
  }
  for (let i = jacks.length - 1; i >= 0; i -= 1) {
    const jack = jacks[i];
    events = updateJack(state, jack, player, dt, events);
    if (jack.hp <= 0) {
      dropScrap(state, jack.x, jack.y, jackDropAmount(state));
      jacks.splice(i, 1);
      events |= JACK_EVENT_DOWN;
    }
  }
  return events;
}

/** A fresh spawn queue for a night. */
export function makeSpawnQueue(night) {
  const plan = wavePlan(night);
  return { remaining: plan.count, alphaRemaining: plan.alpha ? 1 : 0, timer: 1 };
}

/** Drop 1–2 scrap where a jack fell. */
export function jackDropAmount(state) {
  return intBetween(state.random, RUSTJACK.dropMin, RUSTJACK.dropMax);
}
