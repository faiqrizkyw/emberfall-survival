// The duel: two salvagers, one keyboard, one vale. A local two-player
// arena on the same map — no network, no second screen. Player 1 moves with
// WASD, turns with the mouse and fires with a click; Player 2 moves and
// turns with the arrow keys and fires with /. First to five kills takes the
// duel. This file holds the duel's state and rules; the renderer draws each
// half of the split screen from one duellist's eyes.
import { DUEL, RIFLE } from './config.js';
import { castRay, movePlayer } from './player.js';

export function createDuel() {
  return {
    p1: makeDuelist(12.5, 19.5, -Math.PI / 2, 'Rin'),
    p2: makeDuelist(12.5, 4.5, Math.PI / 2, 'Ash'),
    winner: null,
    time: 0,
  };
}

function makeDuelist(x, y, angle, name) {
  return {
    x, y, angle, name,
    hp: DUEL.playerHealth,
    bolts: 30,
    kills: 0,
    deaths: 0,
    shootCd: 0,
    muzzleT: 0,
    hurtT: 0,
    respawnT: 0,
    dead: false,
    // Spawn point, for respawns.
    spawnX: x,
    spawnY: y,
    spawnAngle: angle,
  };
}

/** One duellist firing at the other: a hit needs line of sight and aim. */
function duelShoot(state, shooter, target) {
  if (shooter.shootCd > 0 || shooter.bolts <= 0 || shooter.dead) return false;
  shooter.shootCd = RIFLE.cooldown;
  shooter.muzzleT = 0.09;
  shooter.bolts -= 1;
  const wall = castRay(state, shooter.x, shooter.y, shooter.angle);
  const dx = target.x - shooter.x;
  const dy = target.y - shooter.y;
  const d = Math.hypot(dx, dy);
  if (target.dead || d > Math.min(wall.dist, RIFLE.range)) return false;
  const ang = Math.atan2(dy, dx);
  let diff = ang - shooter.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  if (Math.abs(diff) > 0.09) return false;
  target.hp -= RIFLE.damage;
  target.hurtT = 0.3;
  return true;
}

function respawn(duelist) {
  duelist.x = duelist.spawnX;
  duelist.y = duelist.spawnY;
  duelist.angle = duelist.spawnAngle;
  duelist.hp = DUEL.playerHealth;
  duelist.bolts = 30;
  duelist.dead = false;
  duelist.respawnT = 0;
}

/**
 * Advance the duel one step. Returns { p1Shot, p2Shot, p1Kill, p2Kill } so
 * the caller can play sounds and update the score.
 */
export function updateDuel(state, duel, input1, input2, dt) {
  const out = { p1Shot: false, p2Shot: false, p1Kill: false, p2Kill: false };
  if (duel.winner) return out;
  duel.time += dt;
  for (const duelist of [duel.p1, duel.p2]) {
    duelist.shootCd = Math.max(0, duelist.shootCd - dt);
    duelist.muzzleT = Math.max(0, duelist.muzzleT - dt);
    duelist.hurtT = Math.max(0, duelist.hurtT - dt);
    if (duelist.dead) {
      duelist.respawnT -= dt;
      if (duelist.respawnT <= 0) respawn(duelist);
    }
  }
  if (!duel.p1.dead) {
    movePlayer(state, duel.p1, input1, dt);
    if (input1.shoot) {
      out.p1Shot = true;
      if (duelShoot(state, duel.p1, duel.p2) && duel.p2.hp <= 0 && !duel.p2.dead) {
        duel.p2.dead = true;
        duel.p2.deaths += 1;
        duel.p2.respawnT = DUEL.respawnSeconds;
        duel.p1.kills += 1;
        out.p1Kill = true;
      }
    }
  }
  if (!duel.p2.dead) {
    movePlayer(state, duel.p2, input2, dt);
    if (input2.shoot) {
      out.p2Shot = true;
      if (duelShoot(state, duel.p2, duel.p1) && duel.p1.hp <= 0 && !duel.p1.dead) {
        duel.p1.dead = true;
        duel.p1.deaths += 1;
        duel.p1.respawnT = DUEL.respawnSeconds;
        duel.p2.kills += 1;
        out.p2Kill = true;
      }
    }
  }
  if (duel.p1.kills >= DUEL.killsToWin) duel.winner = duel.p1;
  else if (duel.p2.kills >= DUEL.killsToWin) duel.winner = duel.p2;
  return out;
}
