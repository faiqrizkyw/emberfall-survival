// The eye of the game: a raycasting first-person renderer on one canvas.
// Walls are textured slices of procedurally painted scrap metal; pines,
// rocks, bushes, scrap piles, campfires, barricades, snares and Rustjacks are
// billboarded sprites, all drawn in code — no image files, no network. The
// sky, sun, moon, stars and rain follow the world's day and night.
import { DAY_SECONDS, NIGHT_SECONDS } from './config.js';
import { TILE_BUSH, TILE_PINE, TILE_ROCK, TILE_SCRAP } from './world.js';
import { castRay } from './player.js';

export const FOV = (66 * Math.PI) / 180;

/** Make an offscreen canvas and paint it with `draw`. */
function makeCanvas(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  return canvas;
}

function hashNoise(x, y, seed) {
  const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Scrap-wall texture: rusted panels, rivets, seams and ember cracks. */
function wallTexture() {
  return makeCanvas(64, 64, (ctx) => {
    ctx.fillStyle = '#5d4128';
    ctx.fillRect(0, 0, 64, 64);
    for (let p = 0; p < 4; p += 1) {
      const y = p * 16;
      ctx.fillStyle = p % 2 ? '#6b4c2e' : '#54401f';
      ctx.fillRect(0, y, 64, 15);
      ctx.fillStyle = '#2e2113';
      ctx.fillRect(0, y + 15, 64, 1);
      for (let r = 0; r < 4; r += 1) {
        ctx.fillStyle = '#3a2a16';
        ctx.beginPath();
        ctx.arc(8 + r * 16, y + 7, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#8a6a42';
        ctx.beginPath();
        ctx.arc(8 + r * 16, y + 7, 1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Rust blotches and one faint ember crack.
    for (let i = 0; i < 26; i += 1) {
      const x = hashNoise(i, 3, 1) * 64;
      const y = hashNoise(i, 7, 2) * 64;
      ctx.fillStyle = `rgba(120, 60, 20, ${0.15 + hashNoise(i, 11, 3) * 0.3})`;
      ctx.beginPath();
      ctx.arc(x, y, 2 + hashNoise(i, 13, 4) * 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255, 122, 38, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(10, 52);
    ctx.lineTo(20, 44);
    ctx.lineTo(28, 50);
    ctx.lineTo(38, 40);
    ctx.stroke();
  });
}

/** An ember pine: dark conifer layers with glowing ember tips. */
function pineSprite() {
  return makeCanvas(128, 192, (ctx) => {
    ctx.fillStyle = '#4a2f1c';
    ctx.fillRect(58, 140, 12, 52);
    const layers = [
      { y: 30, w: 96, c: '#1d4a2e' },
      { y: 70, w: 112, c: '#1a4230' },
      { y: 110, w: 124, c: '#173a2a' },
    ];
    for (const layer of layers) {
      ctx.fillStyle = layer.c;
      ctx.beginPath();
      ctx.moveTo(64, layer.y - 26);
      ctx.lineTo(64 - layer.w / 2, layer.y + 42);
      ctx.lineTo(64 + layer.w / 2, layer.y + 42);
      ctx.closePath();
      ctx.fill();
    }
    for (let i = 0; i < 14; i += 1) {
      const x = 30 + hashNoise(i, 1, 5) * 68;
      const y = 30 + hashNoise(i, 2, 6) * 120;
      ctx.fillStyle = hashNoise(i, 3, 7) > 0.5 ? '#ff8c2e' : '#ffc46b';
      ctx.beginPath();
      ctx.arc(x, y, 1.6 + hashNoise(i, 4, 8) * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

function rockSprite() {
  return makeCanvas(96, 80, (ctx) => {
    ctx.fillStyle = '#5a5f66';
    ctx.beginPath();
    ctx.moveTo(10, 78);
    ctx.lineTo(22, 28);
    ctx.lineTo(52, 8);
    ctx.lineTo(84, 30);
    ctx.lineTo(90, 78);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#767c85';
    ctx.beginPath();
    ctx.moveTo(22, 28);
    ctx.lineTo(52, 8);
    ctx.lineTo(66, 34);
    ctx.lineTo(38, 52);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3c4046';
    ctx.beginPath();
    ctx.moveTo(52, 8);
    ctx.lineTo(84, 30);
    ctx.lineTo(66, 34);
    ctx.closePath();
    ctx.fill();
  });
}

function bushSprite() {
  return makeCanvas(96, 80, (ctx) => {
    const blobs = [[30, 55, 22], [55, 45, 26], [72, 58, 18], [44, 62, 20]];
    for (const [x, y, r] of blobs) {
      ctx.fillStyle = '#2c5a2e';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3a7a34';
      ctx.beginPath();
      ctx.arc(x - 5, y - 6, r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 9; i += 1) {
      const x = 18 + hashNoise(i, 5, 9) * 60;
      const y = 32 + hashNoise(i, 6, 10) * 36;
      ctx.fillStyle = '#ff4d5e';
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff9aa5';
      ctx.beginPath();
      ctx.arc(x - 1, y - 1, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

function scrapPileSprite() {
  return makeCanvas(96, 64, (ctx) => {
    // A low mound of junk: a dark base, jumbled plates, two orange glints.
    ctx.fillStyle = '#33302c';
    ctx.beginPath();
    ctx.ellipse(48, 52, 44, 12, 0, Math.PI, 0);
    ctx.fill();
    const parts = [
      ['#7a7f88', 22, 44, 30, 9, -0.15], ['#9aa0a8', 44, 38, 34, 10, 0.12],
      ['#c96a2e', 62, 46, 26, 8, -0.08], ['#5d6167', 34, 50, 36, 9, 0.08],
      ['#b8bcc2', 62, 30, 18, 7, 0.4], ['#8a5a2e', 74, 50, 18, 7, -0.3],
    ];
    for (const [color, x, y, w, h, rot] of parts) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.fillStyle = color;
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.restore();
    }
    ctx.fillStyle = '#ff8c2e';
    ctx.beginPath();
    ctx.arc(64, 26, 2.5, 0, Math.PI * 2);
    ctx.arc(40, 34, 2, 0, Math.PI * 2);
    ctx.fill();
  });
}

/**
 * A rival salvager for the duel, seen front-on: coat, scarf in their colour,
 * goggles, and a rifle held across the body. Rin wears ember red, Ash wears
 * storm blue.
 */
function rivalSprite(scarf) {
  return makeCanvas(96, 160, (ctx) => {
    // Legs and boots.
    ctx.fillStyle = '#2e2a24';
    ctx.fillRect(36, 118, 10, 30);
    ctx.fillRect(52, 118, 10, 30);
    ctx.fillStyle = '#1e1a14';
    ctx.fillRect(33, 144, 15, 8);
    ctx.fillRect(51, 144, 15, 8);
    // Coat.
    ctx.fillStyle = '#4a3a26';
    ctx.beginPath();
    ctx.moveTo(28, 66);
    ctx.lineTo(68, 66);
    ctx.lineTo(72, 122);
    ctx.lineTo(24, 122);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5d4a30';
    ctx.fillRect(44, 66, 8, 56);
    // Rifle held across the body.
    ctx.strokeStyle = '#2b2d33';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(14, 96);
    ctx.lineTo(84, 78);
    ctx.stroke();
    ctx.fillStyle = '#5d3a1e';
    ctx.fillRect(56, 82, 16, 7);
    // Arms.
    ctx.strokeStyle = '#4a3a26';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(30, 72);
    ctx.lineTo(52, 88);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(66, 72);
    ctx.lineTo(58, 84);
    ctx.stroke();
    // Head, goggles, scarf.
    ctx.fillStyle = '#d9a877';
    ctx.beginPath();
    ctx.arc(48, 48, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2b2d33';
    ctx.fillRect(32, 40, 32, 9);
    ctx.fillStyle = '#7db8e8';
    ctx.fillRect(35, 42, 11, 5);
    ctx.fillRect(50, 42, 11, 5);
    ctx.fillStyle = scarf;
    ctx.fillRect(32, 62, 32, 9);
    ctx.fillRect(38, 71, 9, 14);
    // Ember pin on the coat.
    ctx.fillStyle = '#ff8c2e';
    ctx.beginPath();
    ctx.arc(60, 76, 2.5, 0, Math.PI * 2);
    ctx.fill();
  });
}

function barricadeSprite() {
  return makeCanvas(96, 96, (ctx) => {
    ctx.fillStyle = '#6b4a26';
    ctx.fillRect(10, 30, 76, 10);
    ctx.fillRect(10, 52, 76, 10);
    ctx.fillStyle = '#7d5a30';
    ctx.save();
    ctx.translate(48, 48);
    ctx.rotate(0.6);
    ctx.fillRect(-44, -5, 88, 10);
    ctx.restore();
    ctx.save();
    ctx.translate(48, 48);
    ctx.rotate(-0.6);
    ctx.fillRect(-44, -5, 88, 10);
    ctx.restore();
    ctx.fillStyle = '#3a2a16';
    for (const x of [18, 46, 74]) {
      ctx.beginPath();
      ctx.arc(x, 35, 2, 0, Math.PI * 2);
      ctx.arc(x, 57, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#8a6a3a';
    ctx.fillRect(8, 74, 80, 6);
  });
}

function snareSprite() {
  return makeCanvas(64, 48, (ctx) => {
    ctx.strokeStyle = '#b9bec6';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(32, 26, 18, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(32, 26, 18, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.fillStyle = '#7a7f88';
    ctx.fillRect(28, 22, 8, 8);
    ctx.strokeStyle = '#ff8c2e';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(14, 26);
    ctx.lineTo(50, 26);
    ctx.stroke();
  });
}

function dropSprite() {
  return makeCanvas(48, 48, (ctx) => {
    ctx.fillStyle = '#9aa0a8';
    ctx.beginPath();
    ctx.moveTo(8, 38);
    ctx.lineTo(20, 12);
    ctx.lineTo(38, 16);
    ctx.lineTo(42, 38);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff8c2e';
    ctx.beginPath();
    ctx.arc(30, 20, 3, 0, Math.PI * 2);
    ctx.fill();
  });
}

/**
 * A Rustjack, drawn side-on: a low quadruped of dented plate with a
 * scavenged jaw, a spiked tail and two ember eyes. Two walk frames, and an
 * alpha variant with crimson plates and a bigger jaw.
 */
function jackSprite(alpha, frame) {
  const plate = alpha ? '#8a2f24' : '#6e6a63';
  const plateLight = alpha ? '#b04a34' : '#8f8a80';
  const legSwing = frame === 0 ? 6 : -6;
  return makeCanvas(160, 110, (ctx) => {
    // Tail with a scrap spike.
    ctx.strokeStyle = plate;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(28, 52);
    ctx.quadraticCurveTo(6, 44, 4, 26);
    ctx.stroke();
    ctx.fillStyle = '#c9ced4';
    ctx.beginPath();
    ctx.moveTo(4, 26);
    ctx.lineTo(12, 18);
    ctx.lineTo(14, 30);
    ctx.closePath();
    ctx.fill();
    // Legs, swinging with the walk frame.
    ctx.strokeStyle = '#3c3a36';
    ctx.lineWidth = 8;
    for (const [lx, swing] of [[52, legSwing], [72, -legSwing], [98, -legSwing], [118, legSwing]]) {
      ctx.beginPath();
      ctx.moveTo(lx, 74);
      ctx.lineTo(lx + swing, 102);
      ctx.stroke();
    }
    // Body: dented plate slabs.
    ctx.fillStyle = plate;
    ctx.beginPath();
    ctx.ellipse(86, 56, 52, 24, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = plateLight;
    ctx.beginPath();
    ctx.ellipse(86, 48, 44, 14, -0.08, 0, Math.PI * 2);
    ctx.fill();
    // Back spikes.
    ctx.fillStyle = '#c9ced4';
    for (const x of [58, 78, 98]) {
      ctx.beginPath();
      ctx.moveTo(x - 6, 40);
      ctx.lineTo(x, 22);
      ctx.lineTo(x + 6, 40);
      ctx.closePath();
      ctx.fill();
    }
    // Head with a scavenged jaw and a horn.
    ctx.fillStyle = plate;
    ctx.beginPath();
    ctx.ellipse(136, 44, 22, 15, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2e2c28';
    ctx.beginPath();
    ctx.moveTo(150, 50);
    ctx.lineTo(158, 56);
    ctx.lineTo(148, 60);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#c9ced4';
    ctx.beginPath();
    ctx.moveTo(126, 32);
    ctx.lineTo(132, 16);
    ctx.lineTo(138, 32);
    ctx.closePath();
    ctx.fill();
    // Ember eyes.
    ctx.fillStyle = '#ff5a1e';
    ctx.beginPath();
    ctx.arc(140, 40, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.arc(140, 40, 1.4, 0, Math.PI * 2);
    ctx.fill();
    // Jaw teeth.
    ctx.fillStyle = '#e8e4da';
    for (let i = 0; i < 3; i += 1) ctx.fillRect(148 + i * 4, 52, 2, 5);
  });
}

/** Sky colours through the day: top, horizon, ground, and darkness 0..1. */
export function skyFor(state, progress) {
  if (state.phase === 'day') {
    if (progress < 0.75) return { top: '#7db8e8', horizon: '#cfe8f5', ground: '#4a5a3a', dark: 0 };
    const t = (progress - 0.75) / 0.25;
    return {
      top: mixColor('#7db8e8', '#3a2a5e', t),
      horizon: mixColor('#cfe8f5', '#ff8c4a', t),
      ground: mixColor('#4a5a3a', '#3a2f2a', t),
      dark: t * 0.35,
    };
  }
  if (progress < 0.12) {
    const t = progress / 0.12;
    return { top: mixColor('#3a2a5e', '#0a0e24', t), horizon: mixColor('#ff8c4a', '#1a2340', t), ground: '#241f1c', dark: 0.35 + t * 0.45 };
  }
  if (progress < 0.85) return { top: '#0a0e24', horizon: '#1a2340', ground: '#1c1a18', dark: 0.8 };
  const t = (progress - 0.85) / 0.15;
  return {
    top: mixColor('#0a0e24', '#7db8e8', t),
    horizon: mixColor('#1a2340', '#ffb36b', t),
    ground: mixColor('#1c1a18', '#4a5a3a', t),
    dark: 0.8 * (1 - t),
  };
}

function mixColor(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const out = pa.map((v, i) => Math.round(v + (pb[i] - v) * t));
  return `rgb(${out[0]}, ${out[1]}, ${out[2]})`;
}

/** The renderer: holds the painted textures and draws one frame. */
export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const wallTex = wallTexture();
  const sprites = {
    pine: pineSprite(),
    rock: rockSprite(),
    bush: bushSprite(),
    scrap: scrapPileSprite(),
    barricade: barricadeSprite(),
    snare: snareSprite(),
    drop: dropSprite(),
    jackA: jackSprite(false, 0),
    jackB: jackSprite(false, 1),
    alphaA: jackSprite(true, 0),
    alphaB: jackSprite(true, 1),
    rivalRin: rivalSprite('#8a2f24'),
    rivalAsh: rivalSprite('#2f4a8a'),
  };
  // Fixed stars for the night sky.
  const stars = [];
  for (let i = 0; i < 90; i += 1) {
    stars.push({ x: hashNoise(i, 21, 11), y: hashNoise(i, 22, 12) * 0.42, r: 0.5 + hashNoise(i, 23, 13) * 1.3 });
  }
  // Fixed rain streaks, recycled by frame.
  const rain = [];
  for (let i = 0; i < 130; i += 1) rain.push({ x: hashNoise(i, 31, 14), y: hashNoise(i, 32, 15), s: 0.7 + hashNoise(i, 33, 16) * 0.8 });

  function drawSky(state, progress, width, height, time) {
    const sky = skyFor(state, progress);
    const horizon = Math.floor(height * 0.52);
    const grad = ctx.createLinearGradient(0, 0, 0, horizon);
    grad.addColorStop(0, sky.top);
    grad.addColorStop(1, sky.horizon);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, horizon);
    // Sun by day, moon by night, sliding across the sky with the phase.
    const orbX = width * (0.15 + progress * 0.7);
    const orbY = horizon - Math.sin(progress * Math.PI) * height * 0.34 - 20;
    if (state.phase === 'day') {
      const glow = ctx.createRadialGradient(orbX, orbY, 4, orbX, orbY, 90);
      glow.addColorStop(0, 'rgba(255, 236, 170, 0.9)');
      glow.addColorStop(1, 'rgba(255, 236, 170, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(orbX - 90, orbY - 90, 180, 180);
      ctx.fillStyle = '#ffdf6b';
      ctx.beginPath();
      ctx.arc(orbX, orbY, 22, 0, Math.PI * 2);
      ctx.fill();
    } else {
      for (const star of stars) {
        const twinkle = 0.5 + 0.5 * Math.sin(time * 2 + star.x * 40);
        ctx.fillStyle = `rgba(255, 255, 240, ${0.35 + twinkle * 0.55})`;
        ctx.beginPath();
        ctx.arc(star.x * width, star.y * height, star.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#e8ecf5';
      ctx.beginPath();
      ctx.arc(orbX, orbY, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b9c2d4';
      ctx.beginPath();
      ctx.arc(orbX - 6, orbY - 4, 4, 0, Math.PI * 2);
      ctx.arc(orbX + 5, orbY + 6, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    const groundGrad = ctx.createLinearGradient(0, horizon, 0, height);
    groundGrad.addColorStop(0, sky.ground);
    groundGrad.addColorStop(1, '#141210');
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, horizon, width, height - horizon);
    return { sky, horizon };
  }

  /** Draw one campfire's flame at a screen position, flickering with time. */
  function drawFire(screenX, baseY, size, time, seed) {
    const flick = Math.sin(time * 11 + seed * 9) * 0.12 + Math.sin(time * 23 + seed * 5) * 0.08;
    const h = size * (0.85 + flick);
    const glow = ctx.createRadialGradient(screenX, baseY - size * 0.4, 4, screenX, baseY - size * 0.4, size * 1.6);
    glow.addColorStop(0, 'rgba(255, 170, 60, 0.5)');
    glow.addColorStop(1, 'rgba(255, 170, 60, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(screenX - size * 1.6, baseY - size * 2, size * 3.2, size * 2.4);
    ctx.fillStyle = '#ff7a26';
    ctx.beginPath();
    ctx.moveTo(screenX - size * 0.32, baseY);
    ctx.quadraticCurveTo(screenX - size * 0.3, baseY - h * 0.7, screenX, baseY - h);
    ctx.quadraticCurveTo(screenX + size * 0.3, baseY - h * 0.7, screenX + size * 0.32, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.moveTo(screenX - size * 0.16, baseY);
    ctx.quadraticCurveTo(screenX - size * 0.14, baseY - h * 0.45, screenX, baseY - h * 0.6);
    ctx.quadraticCurveTo(screenX + size * 0.14, baseY - h * 0.45, screenX + size * 0.16, baseY);
    ctx.closePath();
    ctx.fill();
    // Stone ring and logs.
    ctx.fillStyle = '#5a5f66';
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(screenX + Math.cos(a) * size * 0.34, baseY - size * 0.04 + Math.sin(a) * size * 0.05, size * 0.09, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /**
   * Draw the world from one viewpoint into the full canvas (or a clipped
   * half of it, for the duel). `view` is { x, y, angle, bob }. `extras` are
   * extra billboards (the duel's rival) as { x, y, img, worldH }.
   */
  function drawView(state, view, jacks, width, height, time, clip, extras = []) {
    ctx.save();
    if (clip) {
      ctx.beginPath();
      ctx.rect(clip.x, clip.y, clip.w, clip.h);
      ctx.clip();
      ctx.translate(clip.x, clip.y);
      width = clip.w;
      height = clip.h;
    }
    const progress = state.phase === 'day'
      ? state.phaseT / DAY_SECONDS
      : state.phaseT / NIGHT_SECONDS;
    const { sky, horizon } = drawSky(state, progress, width, height, time);
    const bobY = Math.sin(view.bob) * 3;
    const columns = Math.floor(width / 2);
    const colW = width / columns;
    const wallDist = new Float32Array(columns);
    // Walls, one ray per column.
    for (let col = 0; col < columns; col += 1) {
      const cameraX = (2 * col) / columns - 1;
      const rayAngle = view.angle + Math.atan(cameraX * Math.tan(FOV / 2));
      const hit = castRay(state, view.x, view.y, rayAngle);
      const corrected = (hit.dist === Infinity ? 60 : hit.dist) * Math.cos(rayAngle - view.angle);
      wallDist[col] = corrected;
      const lineH = height / Math.max(0.05, corrected);
      const top = horizon - lineH / 2 + bobY;
      let texX;
      if (hit.side === 0) texX = Math.floor(((view.y + hit.dist * Math.sin(rayAngle)) % 1 + 1) % 1 * 64);
      else texX = Math.floor(((view.x + hit.dist * Math.cos(rayAngle)) % 1 + 1) % 1 * 64);
      ctx.drawImage(wallTex, texX, 0, 1, 64, col * colW, top, colW + 0.5, lineH);
      // Distance + night shading on the slice.
      const shade = Math.min(0.72, corrected * 0.045 + sky.dark * 0.5);
      if (shade > 0.01) {
        ctx.fillStyle = `rgba(6, 8, 22, ${shade})`;
        ctx.fillRect(col * colW, top, colW + 0.5, lineH);
      }
    }
    // Sprites, far to near.
    const spritesList = [];
    for (const node of state.nodes) {
      if (!node.alive) continue;
      const img = node.kind === TILE_PINE ? sprites.pine : node.kind === TILE_ROCK ? sprites.rock : node.kind === TILE_BUSH ? sprites.bush : sprites.scrap;
      const worldH = node.kind === TILE_PINE ? 1.9 : node.kind === TILE_ROCK ? 0.9 : 0.8;
      spritesList.push({ x: node.x, y: node.y, img, worldH, kind: 'node' });
    }
    for (const b of state.buildables) {
      if (b.kind === 'barricade') spritesList.push({ x: b.tileX + 0.5, y: b.tileY + 0.5, img: sprites.barricade, worldH: 1.1, kind: 'barricade' });
      else if (b.kind === 'snare') spritesList.push({ x: b.tileX + 0.5, y: b.tileY + 0.5, img: sprites.snare, worldH: 0.5, kind: 'snare' });
      else spritesList.push({ x: b.tileX + 0.5, y: b.tileY + 0.5, img: null, worldH: 1, kind: 'fire', seed: b.tileX * 7 + b.tileY });
    }
    for (const drop of state.drops) {
      spritesList.push({ x: drop.x, y: drop.y, img: sprites.drop, worldH: 0.45, kind: 'drop' });
    }
    for (const jack of jacks) {
      const frame = Math.floor(jack.walkPhase / (Math.PI / 2)) % 2;
      const img = jack.alpha ? (frame === 0 ? sprites.alphaA : sprites.alphaB) : (frame === 0 ? sprites.jackA : sprites.jackB);
      spritesList.push({ x: jack.x, y: jack.y, img, worldH: jack.alpha ? 1.25 : 1.0, kind: 'jack', jack });
    }
    for (const extra of extras) {
      spritesList.push({ x: extra.x, y: extra.y, img: extra.img, worldH: extra.worldH, kind: 'rival', rival: extra });
    }
    for (const s of spritesList) {
      s.dist = Math.hypot(s.x - view.x, s.y - view.y);
    }
    spritesList.sort((a, b) => b.dist - a.dist);
    for (const s of spritesList) {
      const dx = s.x - view.x;
      const dy = s.y - view.y;
      const dist = s.dist || 0.001;
      let diff = Math.atan2(dy, dx) - view.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) > FOV / 2 + 0.25) continue;
      const screenX = (0.5 + diff / FOV) * width;
      const col = Math.max(0, Math.min(columns - 1, Math.floor(screenX / colW)));
      if (dist > wallDist[col] + 0.15) continue;
      const corrected = dist * Math.cos(diff);
      const h = (height / Math.max(0.05, corrected)) * s.worldH;
      const w = h * (s.img ? s.img.width / s.img.height : 1);
      const baseY = horizon + (height / Math.max(0.05, corrected)) * 0.5 + bobY;
      if (s.kind === 'fire') {
        drawFire(screenX, baseY, h * 0.55, time, s.seed);
        continue;
      }
      // Lunge: a jack mid-bite leaps toward the camera.
      let drawH = h;
      let drawY = baseY - h;
      if (s.jack && s.jack.lunge > 0) {
        drawH = h * 1.15;
        drawY = baseY - drawH;
      }
      ctx.drawImage(s.img, screenX - w / 2, drawY, w, drawH);
      if (s.kind === 'rival' && s.rival.hp < 100) {
        // Health bar over a wounded rival.
        const bw = Math.min(60, w * 0.5);
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(screenX - bw / 2, drawY - 10, bw, 5);
        ctx.fillStyle = '#ff8c2e';
        ctx.fillRect(screenX - bw / 2, drawY - 10, bw * (s.rival.hp / 100), 5);
      }
      if (s.jack) {
        // Health bar over a wounded jack.
        if (s.jack.hp < s.jack.maxHp) {
          const bw = Math.min(70, w * 0.6);
          ctx.fillStyle = 'rgba(0,0,0,0.55)';
          ctx.fillRect(screenX - bw / 2, drawY - 10, bw, 5);
          ctx.fillStyle = s.jack.alpha ? '#ff4d3e' : '#ff8c2e';
          ctx.fillRect(screenX - bw / 2, drawY - 10, bw * (s.jack.hp / s.jack.maxHp), 5);
        }
        // Ember eyes glow in the dark.
        if (sky.dark > 0.4) {
          ctx.fillStyle = 'rgba(255, 90, 30, 0.85)';
          ctx.beginPath();
          ctx.arc(screenX + w * 0.28, drawY + drawH * 0.36, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (s.kind === 'node' && dist < 2.2) {
        ctx.fillStyle = 'rgba(255, 220, 140, 0.9)';
        ctx.font = `bold ${Math.max(11, Math.floor(h * 0.09))}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('E — gather', screenX, drawY - 8);
      }
    }
    // Night darkness over everything, then rain.
    if (sky.dark > 0.02) {
      ctx.fillStyle = `rgba(8, 10, 30, ${sky.dark * 0.5})`;
      ctx.fillRect(0, 0, width, height);
    }
    if (state.raining) {
      ctx.strokeStyle = 'rgba(180, 200, 230, 0.4)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const drop of rain) {
        const rx = ((drop.x + time * 0.12 * drop.s) % 1) * width;
        const ry = ((drop.y + time * 0.9 * drop.s) % 1) * height;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 3, ry + 12 * drop.s);
      }
      ctx.stroke();
    }
    ctx.restore();
    return { sky, horizon };
  }

  /** The rifle and Rin's gloved hands, swaying with the walk, kicking on a shot. `oy` shifts the whole weapon down (the duel's lower half). */
  function drawWeapon(player, width, height, time, oy = 0) {
    const sway = Math.sin(time * 2.2) * 4;
    const kick = player.muzzleT > 0 ? player.muzzleT * 260 : 0;
    const cx = width / 2 + sway;
    const baseY = oy + height - 6 + kick;
    const tipX = cx + 62;
    const tipY = baseY - 218;
    ctx.save();
    // Muzzle flash: a small star at the barrel tip.
    if (player.muzzleT > 0) {
      const flash = ctx.createRadialGradient(tipX, tipY, 2, tipX, tipY, 38);
      flash.addColorStop(0, 'rgba(255, 230, 150, 0.95)');
      flash.addColorStop(0.4, 'rgba(255, 140, 40, 0.55)');
      flash.addColorStop(1, 'rgba(255, 140, 40, 0)');
      ctx.fillStyle = flash;
      ctx.fillRect(tipX - 38, tipY - 38, 76, 76);
      ctx.fillStyle = 'rgba(255, 240, 190, 0.9)';
      ctx.beginPath();
      ctx.moveTo(tipX, tipY - 16);
      ctx.lineTo(tipX + 4, tipY - 4);
      ctx.lineTo(tipX + 16, tipY);
      ctx.lineTo(tipX + 4, tipY + 4);
      ctx.lineTo(tipX, tipY + 16);
      ctx.lineTo(tipX - 4, tipY + 4);
      ctx.lineTo(tipX - 16, tipY);
      ctx.lineTo(tipX - 4, tipY - 4);
      ctx.closePath();
      ctx.fill();
    }
    // Wooden stock, low and chunky at the bottom centre.
    ctx.fillStyle = '#5d3a1e';
    ctx.beginPath();
    ctx.moveTo(cx - 52, baseY + 4);
    ctx.lineTo(cx - 18, baseY - 52);
    ctx.lineTo(cx + 6, baseY - 44);
    ctx.lineTo(cx - 6, baseY + 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6b4423';
    ctx.beginPath();
    ctx.moveTo(cx - 18, baseY - 52);
    ctx.lineTo(cx + 2, baseY - 78);
    ctx.lineTo(cx + 14, baseY - 66);
    ctx.lineTo(cx + 6, baseY - 44);
    ctx.closePath();
    ctx.fill();
    // Receiver: the dark steel box the bolt rides in.
    ctx.fillStyle = '#2b2d33';
    ctx.fillRect(cx - 10, baseY - 118, 34, 46);
    ctx.fillStyle = '#3a3d44';
    ctx.fillRect(cx - 10, baseY - 118, 34, 8);
    // Barrel: a thick steel line up to the front sight.
    ctx.strokeStyle = '#23252a';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(cx + 8, baseY - 112);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
    ctx.strokeStyle = '#4a4d55';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx + 8, baseY - 112);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
    // Front sight post and rear sight notch.
    ctx.fillStyle = '#1e2024';
    ctx.fillRect(tipX - 3, tipY - 12, 5, 12);
    ctx.fillRect(cx + 2, baseY - 128, 12, 8);
    // Gloved hands: one on the stock, one forward on the barrel.
    ctx.fillStyle = '#7a5a34';
    ctx.beginPath();
    ctx.ellipse(cx - 14, baseY - 58, 16, 12, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + 30, baseY - 152, 13, 10, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5d4423';
    ctx.fillRect(cx - 22, baseY - 66, 16, 5);
    ctx.fillRect(cx + 22, baseY - 158, 14, 4);
    ctx.restore();
  }

  /** A red vignette when hurt, and a pulsing one at low health. */
  function drawVignette(player, width, height, time) {
    const low = player.hp < 30 ? 0.25 + 0.12 * Math.sin(time * 5) : 0;
    const hurt = Math.max(low, player.hurtT * 1.6);
    if (hurt <= 0.01) return;
    const grad = ctx.createRadialGradient(width / 2, height / 2, height * 0.32, width / 2, height / 2, height * 0.75);
    grad.addColorStop(0, 'rgba(160, 10, 10, 0)');
    grad.addColorStop(1, `rgba(160, 10, 10, ${Math.min(0.75, hurt)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  return { drawView, drawWeapon, drawVignette, skyFor, rivalImages: { rin: sprites.rivalRin, ash: sprites.rivalAsh } };
}
