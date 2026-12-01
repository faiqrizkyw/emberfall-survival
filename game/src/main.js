// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps, and the renderer paints what is there. The game moves
// between title, play, paused, duel, game over and victory screens.
// ?seed=N fixes the vale. ?shot=day|night|build|duel (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, DUEL, NIGHTS_TO_WIN, STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import {
  EVENT_DAWN, EVENT_DUSK, EVENT_RAIN_START, EVENT_WIN, createWorld, phaseProgress,
} from './world.js';
import {
  JACK_EVENT_ATTACK, JACK_EVENT_BARRICADE_DOWN, JACK_EVENT_DOWN, JACK_EVENT_SNARE, JACK_EVENT_SPAWN,
  makeSpawnQueue, spawnJack, updateJacks,
} from './enemies.js';
import {
  PLAYER_EVENT_BUILT, PLAYER_EVENT_CRAFT, PLAYER_EVENT_EAT, PLAYER_EVENT_GATHERED,
  PLAYER_EVENT_KILL, PLAYER_EVENT_PICKUP, PLAYER_EVENT_SHOT, aimCell, craftBolts, createPlayer,
  eatBerry, gatherTick, movePlayer, pickupDrops, shoot, tryBuild, updateVitals,
} from './player.js';
import { createRenderer } from './render.js';
import { createHud, drawMinimap, paintPortrait } from './hud.js';
import {
  ACTION_BUILD_TOGGLE, ACTION_CONFIRM, ACTION_CRAFT, ACTION_DUEL, ACTION_EAT, ACTION_MUTE,
  ACTION_PAUSE, createInput,
} from './input.js';
import { createDuel, updateDuel } from './pvp.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const minimap = document.getElementById('minimap');
const portrait = document.getElementById('portrait');

const random = createRandom(seed);
const state = createWorld(random);
const player = createPlayer();
const jacks = [];
const spawn = { remaining: 0, alphaRemaining: 0, timer: 0 };
const duel = createDuel();
const renderer = createRenderer(canvas);
const audio = createAudio();
const input = createInput(canvas);

const dom = {
  healthFill: document.getElementById('health-fill'),
  healthNum: document.getElementById('health-num'),
  hungerFill: document.getElementById('hunger-fill'),
  hungerNum: document.getElementById('hunger-num'),
  dayLabel: document.getElementById('day-label'),
  clockLabel: document.getElementById('clock-label'),
  timeFill: document.getElementById('time-fill'),
  invWood: document.getElementById('inv-wood'),
  invStone: document.getElementById('inv-stone'),
  invScrap: document.getElementById('inv-scrap'),
  invBerries: document.getElementById('inv-berries'),
  invBolts: document.getElementById('inv-bolts'),
  threatLabel: document.getElementById('threat'),
  objective: document.getElementById('objective'),
  buildBar: document.getElementById('buildbar'),
  buildSlots: {
    campfire: document.getElementById('build-campfire'),
    barricade: document.getElementById('build-barricade'),
    snare: document.getElementById('build-snare'),
  },
  gatherWrap: document.getElementById('gather-wrap'),
  gatherFill: document.getElementById('gather-fill'),
  buildError: document.getElementById('build-error'),
  toasts: document.getElementById('toasts'),
  banner: document.getElementById('banner'),
  hud: document.getElementById('hud'),
  title: document.getElementById('title'),
  pause: document.getElementById('pause'),
  over: document.getElementById('over'),
  win: document.getElementById('win'),
  duelbar: document.getElementById('duelbar'),
  duelScore: document.getElementById('duel-score'),
  overStats: document.getElementById('over-stats'),
  winStats: document.getElementById('win-stats'),
  bestLabel: document.getElementById('best-label'),
};
const hud = createHud(dom);
paintPortrait(portrait);

let mode = 'title';
let screen = 'title';
let bobPhase = 0;
let time = 0;
let prevHp = player.hp;
let bannerTimer = 0;
let best = readBest();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best then lasts this visit only.
  }
}

function toast(message) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  dom.toasts.appendChild(el);
  while (dom.toasts.children.length > 3) dom.toasts.removeChild(dom.toasts.firstChild);
  window.setTimeout(() => el.classList.add('fade'), 3000);
  window.setTimeout(() => el.remove(), 3600);
}

function banner(message, seconds = 3) {
  dom.banner.textContent = message;
  dom.banner.classList.add('show');
  bannerTimer = seconds;
}

function announce(message) {
  status.textContent = message;
}

function showOnly(id) {
  for (const key of ['title', 'pause', 'over', 'win']) {
    dom[key].classList.toggle('hidden', key !== id);
  }
  dom.hud.classList.toggle('hidden', !(id === null && screen === 'play' && mode !== 'duel'));
  dom.duelbar.classList.toggle('hidden', mode !== 'duel');
}

/** Start a fresh survival run. */
function startGame() {
  const fresh = createWorld(createRandom(Math.floor(Math.random() * 4294967296)));
  Object.assign(state, fresh);
  state.random = fresh.random;
  const p = createPlayer();
  Object.assign(player, p);
  jacks.length = 0;
  spawn.remaining = 0;
  spawn.alphaRemaining = 0;
  spawn.timer = 0;
  mode = 'play';
  screen = 'play';
  showOnly(null);
  audio.unlock();
  input.lockPointer();
  banner('Day 1 — gather before dark', 3.5);
  announce('Playing. Gather wood, stone and scrap before night falls.');
}

/** Start a fresh local duel. */
function startDuel() {
  const d = createDuel();
  Object.assign(duel, d);
  mode = 'duel';
  screen = 'play';
  showOnly(null);
  audio.unlock();
  input.lockPointer();
  banner('Duel — first to 5 kills', 3);
  announce('Duel. Player 1: WASD and mouse. Player 2: arrow keys and slash to shoot.');
}

function endGame(won) {
  const nights = won ? NIGHTS_TO_WIN : state.day - 1;
  if (nights > best) {
    best = nights;
    saveBest(best);
  }
  screen = won ? 'win' : 'over';
  mode = 'title';
  input.unlockPointer();
  const stats = `Nights survived: ${nights} · Rustjacks down: ${state.kills ?? 0} · Gathered: ${state.gatheredCount} · Built: ${state.builtCount}`;
  if (won) {
    dom.winStats.textContent = stats;
    audio.sounds.win();
    announce(`You survived all five nights. ${stats}`);
  } else {
    dom.overStats.textContent = stats;
    audio.sounds.death();
    announce(`You died on day ${state.day}. ${stats}`);
  }
  dom.bestLabel.textContent = `Best: ${best} night${best === 1 ? '' : 's'} survived`;
  showOnly(won ? 'win' : 'over');
}

/** One fixed survival step: time, vitals, jacks, gathering, shooting. */
function stepSurvival(dt, move) {
  const timeEvents = advanceTime(state, dt);
  if (timeEvents & EVENT_DUSK) {
    const queue = makeSpawnQueue(state.day);
    spawn.remaining = queue.remaining;
    spawn.alphaRemaining = queue.alphaRemaining;
    spawn.timer = queue.timer;
    banner(`Night ${state.day} — the pack is coming`, 3.5);
    audio.sounds.dusk();
    announce(`Night ${state.day}. Rustjacks are hunting.`);
  }
  if (timeEvents & EVENT_DAWN) {
    banner(`Dawn of day ${state.day} — you lived`, 3.5);
    audio.sounds.dawn();
    if (state.day >= 2) {
      spawnJack(state, jacks, false);
      toast('A stray Rustjack prowls the vale.');
    }
  }
  if (timeEvents & EVENT_RAIN_START) toast('Rain rolls in — the fire burns lower, the jacks keep coming.');
  if (timeEvents & EVENT_WIN) {
    endGame(true);
    return;
  }

  // Movement and the walk bob that sways the rifle.
  movePlayer(state, player, move, dt);
  if (move.forward !== 0 || move.strafe !== 0) bobPhase += dt * 9;

  const vitals = updateVitals(state, player, dt);
  if (vitals & 128) toast('You are starving — eat berries (F).');

  // Gathering.
  const { events: gatherEvents, yielded } = gatherTick(state, player, move.gather, dt);
  if (gatherEvents & PLAYER_EVENT_GATHERED) {
    audio.sounds.gather();
    toast(`${yielded} gathered.`);
  }

  // Shooting, or placing a buildable when the build menu is open.
  if (player.buildOpen) {
    if (input.clicked()) {
      if (tryBuild(state, player)) {
        audio.sounds.build();
        toast(`${player.buildChoice === 'campfire' ? 'Campfire' : player.buildChoice === 'barricade' ? 'Barricade' : 'Snare'} built.`);
      }
    }
  } else if (move.shoot) {
    const { events: shotEvents, hit } = shoot(state, player, jacks);
    if (shotEvents & PLAYER_EVENT_SHOT) {
      audio.sounds.shoot();
      if (hit) audio.sounds.hit();
      // The kill itself is counted once, when updateJacks clears the body.
      if (shotEvents & PLAYER_EVENT_KILL) {
        audio.sounds.jackDown();
        toast('Rustjack down — scrap on the ground.');
      }
    }
  }

  // Pickups.
  const { events: pickupEvents, picked } = pickupDrops(state, player);
  if (pickupEvents & PLAYER_EVENT_PICKUP) {
    audio.sounds.gather();
    toast(`+${picked} Scrap picked up.`);
  }

  // Jacks.
  const jackEvents = updateJacks(state, jacks, player, spawn, dt);
  if (jackEvents & JACK_EVENT_SPAWN) audio.sounds.growl();
  if (jackEvents & JACK_EVENT_ATTACK) {
    audio.sounds.hurt();
    player.hurtT = 0.35;
  }
  if (jackEvents & JACK_EVENT_DOWN) {
    state.kills = (state.kills ?? 0) + 1;
    audio.sounds.jackDown();
  }
  if (jackEvents & JACK_EVENT_SNARE) {
    audio.sounds.snare();
    toast('A snare snapped shut!');
  }
  if (jackEvents & JACK_EVENT_BARRICADE_DOWN) toast('A barricade was smashed!');

  // Hurt feedback and death.
  if (player.hp < prevHp) player.hurtT = Math.max(player.hurtT, 0.3);
  prevHp = player.hp;
  if (player.dead) {
    endGame(false);
    return;
  }

  // Campfire crackle when one is near.
  const nearFire = state.buildables.some((b) => b.kind === 'campfire' && Math.hypot(b.tileX + 0.5 - player.x, b.tileY + 0.5 - player.y) < 5);
  if (nearFire) audio.startCrackle();
  else audio.stopCrackle();
}

/** One fixed duel step. */
function stepDuel(dt) {
  const out = updateDuel(state, duel, input.movement(), input.duelMovement(), dt);
  if (out.p1Shot || out.p2Shot) audio.sounds.shoot();
  if (out.p1Kill || out.p2Kill) {
    audio.sounds.jackDown();
    toast(`${out.p1Kill ? 'Rin' : 'Ash'} scores — ${duel.p1.kills} : ${duel.p2.kills}`);
  }
  if (duel.winner) {
    banner(`${duel.winner.name} takes the duel ${duel.p1.kills}–${duel.p2.kills}`, 4);
    audio.sounds.win();
    announce(`${duel.winner.name} won the duel. Press Space for a rematch.`);
  }
}

function handleActions() {
  const actions = input.takeActions();
  if (actions & ACTION_MUTE) {
    const muted = audio.toggleMute();
    toast(muted ? 'Sound off.' : 'Sound on.');
  }
  if (screen === 'title') {
    if (actions & ACTION_CONFIRM) startGame();
    else if (actions & ACTION_DUEL) startDuel();
    return;
  }
  if (screen === 'over' || screen === 'win') {
    if (actions & ACTION_CONFIRM) startGame();
    return;
  }
  if (mode === 'duel') {
    if (duel.winner && (actions & ACTION_CONFIRM)) startDuel();
    else if (actions & ACTION_PAUSE && screen === 'play') {
      screen = 'paused';
      showOnly('pause');
      input.unlockPointer();
    } else if (actions & ACTION_PAUSE && screen === 'paused') {
      screen = 'play';
      showOnly(null);
      input.lockPointer();
    }
    return;
  }
  if (actions & ACTION_PAUSE && screen === 'play') {
    screen = 'paused';
    showOnly('pause');
    input.unlockPointer();
    announce('Paused.');
  } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === 'paused') {
    screen = 'play';
    showOnly(null);
    input.lockPointer();
    announce('Playing.');
  }
  if (screen !== 'play') return;
  if (actions & ACTION_EAT) {
    if (eatBerry(player)) {
      audio.sounds.eat();
      toast('Ate a berry. Hunger up.');
    } else toast('No berries — gather from red bushes.');
  }
  if (actions & ACTION_CRAFT) {
    if (craftBolts(player)) {
      audio.sounds.craft();
      toast(`Crafted ${6} bolts from scrap.`);
    } else toast('No scrap — gather from scrap piles.');
  }
  if (actions & ACTION_BUILD_TOGGLE) {
    player.buildOpen = !player.buildOpen;
    audio.sounds.click();
  }
  const choice = input.buildChoice();
  if (choice && player.buildOpen) player.buildChoice = choice;
}

function drawFrame() {
  const width = canvas.width;
  const height = canvas.height;
  if (mode === 'duel') {
    const half = Math.floor(height / 2);
    const rival1 = { x: duel.p2.x, y: duel.p2.y, img: renderer.rivalImages.ash, worldH: 1.7, hp: duel.p2.hp };
    const rival2 = { x: duel.p1.x, y: duel.p1.y, img: renderer.rivalImages.rin, worldH: 1.7, hp: duel.p1.hp };
    renderer.drawView(state, { x: duel.p1.x, y: duel.p1.y, angle: duel.p1.angle, bob: bobPhase }, [], width, half, time, { x: 0, y: 0, w: width, h: half }, [rival1]);
    renderer.drawWeapon(duel.p1, width, half, time, 0);
    renderer.drawVignette(duel.p1, width, half, time);
    renderer.drawView(state, { x: duel.p2.x, y: duel.p2.y, angle: duel.p2.angle, bob: bobPhase }, [], width, half, time, { x: 0, y: half, w: width, h: half }, [rival2]);
    renderer.drawWeapon(duel.p2, width, half, time, half);
    renderer.drawVignette(duel.p2, width, half, time);
    dom.duelScore.textContent = `Rin ${duel.p1.kills} — ${duel.p2.kills} Ash · first to ${DUEL.killsToWin}`;
    return;
  }
  renderer.drawView(state, { x: player.x, y: player.y, angle: player.angle, bob: bobPhase }, jacks, width, height, time, null);
  if (screen === 'play') {
    renderer.drawWeapon(player, width, height, time, 0);
    renderer.drawVignette(player, width, height, time);
    // The build ghost: a glowing outline on the aimed cell, projected like a sprite.
    if (player.buildOpen) {
      const cell = aimCell(state, player);
      if (cell) {
        const dx = cell.tileX + 0.5 - player.x;
        const dy = cell.tileY + 0.5 - player.y;
        const dist = Math.hypot(dx, dy);
        let diff = Math.atan2(dy, dx) - player.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const horizon = height * 0.52;
        const sx = (0.5 + diff / 1.15) * width;
        const h = (height / Math.max(0.05, dist)) * 0.9;
        const baseY = horizon + (height / Math.max(0.05, dist)) * 0.5;
        const ctx = canvas.getContext('2d');
        ctx.strokeStyle = 'rgba(255, 210, 110, 0.9)';
        ctx.lineWidth = 2;
        ctx.strokeRect(sx - h * 0.3, baseY - h * 0.5, h * 0.6, h * 0.5);
        ctx.fillStyle = 'rgba(255, 210, 110, 0.18)';
        ctx.fillRect(sx - h * 0.3, baseY - h * 0.5, h * 0.6, h * 0.5);
      }
    }
  }
  if (screen === 'play' || screen === 'paused') {
    hud.update(state, player, jacks, spawn, mode);
    drawMinimap(minimap, state, player, jacks);
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  time = now / 1000;
  const delta = Math.min((now - last) / 1000, MAX_FRAME);
  last = now;
  handleActions();
  if (bannerTimer > 0) {
    bannerTimer -= delta;
    if (bannerTimer <= 0) dom.banner.classList.remove('show');
  }
  if (screen === 'title') {
    // The title's backdrop: a slow pan across the vale at dawn.
    player.angle += delta * 0.05;
    drawFrame();
    return;
  }
  if (screen === 'play') {
    accumulator += delta;
    while (accumulator >= STEP && screen === 'play') {
      if (mode === 'duel') stepDuel(STEP);
      else stepSurvival(STEP, input.movement());
      accumulator -= STEP;
    }
  } else {
    accumulator = 0;
  }
  drawFrame();
}

let last = performance.now();
let accumulator = 0;

function runShot(name) {
  const game = { state, player, jacks, spawn, duel, mode: 'play' };
  const staged = stageShot(name, game);
  mode = staged.mode;
  screen = 'play';
  showOnly(null);
  if (mode === 'duel') {
    dom.duelScore.textContent = `Rin ${duel.p1.kills} — ${duel.p2.kills} Ash · first to ${DUEL.killsToWin}`;
  }
  hud.update(state, player, jacks, spawn, mode);
  drawMinimap(minimap, state, player, jacks);
  let painted = 0;
  function paint() {
    drawFrame();
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function sizeCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
}
window.addEventListener('resize', sizeCanvas);
sizeCanvas();

document.getElementById('btn-survive').addEventListener('click', () => {
  audio.unlock();
  audio.sounds.click();
  startGame();
});
document.getElementById('btn-duel').addEventListener('click', () => {
  audio.unlock();
  audio.sounds.click();
  startDuel();
});
document.getElementById('btn-again').addEventListener('click', () => {
  audio.sounds.click();
  startGame();
});
document.getElementById('btn-win-again').addEventListener('click', () => {
  audio.sounds.click();
  startGame();
});
document.getElementById('btn-title').addEventListener('click', () => {
  audio.sounds.click();
  mode = 'title';
  screen = 'title';
  showOnly('title');
});
canvas.addEventListener('click', () => {
  if (screen === 'play' && mode !== 'duel') input.lockPointer();
  else if (screen === 'play') input.lockPointer();
});

// Leaving the tab pauses a running game rather than letting jacks bite unseen.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && screen === 'play' && mode !== 'duel') {
    screen = 'paused';
    showOnly('pause');
    input.unlockPointer();
    announce('Paused.');
  }
});

dom.bestLabel.textContent = `Best: ${best} night${best === 1 ? '' : 's'} survived`;
announce('Emberfall. Press Space or click Survive to start.');

if (shot) runShot(shot);
else {
  showOnly('title');
  requestAnimationFrame(frame);
}
