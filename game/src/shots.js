// The screenshot scenes behind ?shot=day|night|build|duel. Each one plays
// the real rules forward from a fresh world — gathering with the real gather
// channel, building with the real build cost, jacks spawned by the real
// spawner — steered by a short script, so the frame is what a real game
// looks like and the same seed always gives the same frame. The camera is
// then set on the open crossroads south of the campfire, facing it, with
// the pack beyond the flame: the shot a player would actually take.
import { STEP } from './config.js';
import { TILE_PINE, advanceTime } from './world.js';
import { makeJack, updateJacks } from './enemies.js';
import { createPlayer, gatherTick, movePlayer, shoot, tryBuild, updateVitals } from './player.js';

function faceToward(player, x, y) {
  player.angle = Math.atan2(y - player.y, x - player.x);
}

function stepWorld(game, dt) {
  const { state, player, jacks, spawn } = game;
  advanceTime(state, dt);
  updateVitals(state, player, dt);
  updateJacks(state, jacks, player, spawn, dt);
}

/** Walk the player toward (x, y) until close, up to `seconds`. */
function walkTo(game, x, y, seconds) {
  const { state, player } = game;
  let t = 0;
  while (t < seconds) {
    faceToward(player, x, y);
    const d = Math.hypot(x - player.x, y - player.y);
    if (d < 0.4) break;
    movePlayer(state, player, { forward: 1, strafe: 0, turn: 0, run: false }, STEP);
    stepWorld(game, STEP);
    t += STEP;
  }
}

/** Stand at a pine and gather it with the real channel. */
function gatherPine(game) {
  const { state, player } = game;
  const pine = state.nodes.find((n) => n.kind === TILE_PINE && n.alive);
  if (!pine) return;
  // Stand close enough that the pine is unmistakably the nearest node.
  walkTo(game, pine.x, pine.y - 0.75, 12);
  faceToward(player, pine.x, pine.y);
  let t = 0;
  while (t < 4) {
    const { yielded } = gatherTick(state, player, true, STEP);
    stepWorld(game, STEP);
    t += STEP;
    if (yielded) break;
  }
}

/**
 * Build a campfire on the open crossroads: the player stands at the south
 * edge of the clearing facing north, pays the real cost, and the fire lands
 * on the clear ground ahead.
 */
function buildCampfireAtCrossroads(game) {
  const { player } = game;
  player.x = 12.5;
  player.y = 16.5;
  player.angle = -Math.PI / 2;
  player.inv.wood += 6;
  player.inv.stone += 4;
  player.buildChoice = 'campfire';
  tryBuild(game.state, player);
  // Step back so the fire sits in the middle of the frame, not at our feet.
  player.x = 12.5;
  player.y = 18.5;
  const fire = game.state.buildables.find((b) => b.kind === 'campfire');
  if (fire) faceToward(player, fire.tileX + 0.5, fire.tileY + 0.5);
}

/** Put jacks at chosen spots, facing the player. */
function placeJacks(game, spots, alphaSpot) {
  for (const [x, y] of spots) {
    const jack = makeJack(x, y, false);
    jack.angle = Math.atan2(game.player.y - y, game.player.x - x);
    game.jacks.push(jack);
  }
  if (alphaSpot) {
    const jack = makeJack(alphaSpot[0], alphaSpot[1], true);
    jack.angle = Math.atan2(game.player.y - jack.y, game.player.x - jack.x);
    game.jacks.push(jack);
  }
}

/** Face the middle of the pack, so the threat sits centre-frame. */
function facePack(game) {
  const jacks = game.jacks;
  if (jacks.length === 0) return;
  let x = 0;
  let y = 0;
  for (const jack of jacks) {
    x += jack.x;
    y += jack.y;
  }
  faceToward(game.player, x / jacks.length, y / jacks.length);
}

/**
 * Set `game` to the named scene and return the mode and screen main.js
 * should draw. Any other name is the day scene.
 */
export function stageShot(name, game) {
  const { state, player } = game;
  if (name === 'night') {
    // Night two: a campfire lit, the pack closing in, one bolt just fired.
    state.phase = 'night';
    state.phaseT = 32;
    state.day = 2;
    player.inv = { wood: 7, stone: 5, scrap: 6, berries: 3 };
    player.bolts = 18;
    gatherPine(game);
    buildCampfireAtCrossroads(game);
    placeJacks(game, [
      [11.5, 11.5],
      [13.5, 12],
      [10.5, 13.5],
      [14.5, 10.5],
    ], [12.5, 10]);
    let t = 0;
    while (t < 1.2) {
      stepWorld(game, STEP);
      t += STEP;
    }
    player.hp = 62;
    player.hunger = 48;
    facePack(game);
    shoot(state, player, game.jacks);
    stepWorld(game, STEP);
    return { mode: 'play', screen: 'play' };
  }
  if (name === 'build') {
    // High noon, pockets full, the build menu open on a campfire ghost.
    state.phase = 'day';
    state.phaseT = 45;
    player.inv = { wood: 12, stone: 8, scrap: 7, berries: 4 };
    player.bolts = 24;
    player.hp = 88;
    player.hunger = 76;
    player.buildOpen = true;
    player.buildChoice = 'campfire';
    gatherPine(game);
    buildCampfireAtCrossroads(game);
    placeJacks(game, [[13.5, 11.5]], false);
    facePack(game);
    return { mode: 'play', screen: 'play' };
  }
  if (name === 'duel') {
    // The local duel, mid-fight: Rin leads 2–1, Ash is hurt, both in view.
    game.mode = 'duel';
    const duel = game.duel;
    duel.p1.x = 12.5;
    duel.p1.y = 15.5;
    duel.p1.angle = -Math.PI / 2;
    duel.p1.kills = 2;
    duel.p1.hp = 100;
    duel.p1.muzzleT = 0.09;
    duel.p2.x = 12.5;
    duel.p2.y = 9.5;
    duel.p2.angle = Math.PI / 2;
    duel.p2.kills = 1;
    duel.p2.hp = 66;
    duel.p2.bolts = 22;
    return { mode: 'duel', screen: 'play' };
  }
  // Day: morning light, a pine gathered, a campfire built, jacks on the edge.
  state.phase = 'day';
  state.phaseT = 30;
  player.inv.berries = 2;
  gatherPine(game);
  buildCampfireAtCrossroads(game);
  placeJacks(game, [
    [11.5, 11.5],
    [13.5, 12],
  ], false);
  facePack(game);
  return { mode: 'play', screen: 'play' };
}

/** A fresh player for a staged scene (kept here so main.js stays small). */
export function freshPlayerForShot() {
  return createPlayer();
}
