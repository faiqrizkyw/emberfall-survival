// The HUD: health and hunger bars, the day/night dial, the inventory, the
// build bar, the minimap and Rin's portrait — all DOM and small canvases
// layered over the raycast view, in the same ember-and-scrap art as the
// world. updateHud writes only what changed, once a frame.
import { BUILD, DAY_SECONDS, NIGHT_SECONDS } from './config.js';
import { TILE_WALL, phaseProgress } from './world.js';

const BUILD_ORDER = ['campfire', 'barricade', 'snare'];

/** Paint Rin's portrait once: goggles up, scarf, ember pin. */
export function paintPortrait(canvas) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = '#2c3a2e';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#3a2f22';
  ctx.beginPath();
  ctx.arc(w / 2, h * 0.42, w * 0.3, 0, Math.PI * 2);
  ctx.fill();
  // Face.
  ctx.fillStyle = '#d9a877';
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.46, w * 0.22, h * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
  // Goggles pushed up on the forehead.
  ctx.fillStyle = '#2b2d33';
  ctx.fillRect(w * 0.26, h * 0.26, w * 0.48, h * 0.1);
  ctx.fillStyle = '#7db8e8';
  ctx.fillRect(w * 0.3, h * 0.28, w * 0.16, h * 0.06);
  ctx.fillRect(w * 0.54, h * 0.28, w * 0.16, h * 0.06);
  // Eyes, a determined line of a mouth.
  ctx.fillStyle = '#1e1a14';
  ctx.beginPath();
  ctx.arc(w * 0.4, h * 0.48, w * 0.025, 0, Math.PI * 2);
  ctx.arc(w * 0.6, h * 0.48, w * 0.025, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1e1a14';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w * 0.44, h * 0.6);
  ctx.lineTo(w * 0.56, h * 0.6);
  ctx.stroke();
  // Scarf and ember pin.
  ctx.fillStyle = '#8a2f24';
  ctx.fillRect(w * 0.2, h * 0.72, w * 0.6, h * 0.28);
  ctx.fillStyle = '#ff8c2e';
  ctx.beginPath();
  ctx.arc(w * 0.62, h * 0.8, w * 0.05, 0, Math.PI * 2);
  ctx.fill();
}

/** The minimap: walls, nodes, fires, snares, jacks and the player arrow. */
export function drawMinimap(canvas, state, player, jacks) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const s = w / 24;
  ctx.fillStyle = 'rgba(12, 16, 12, 0.85)';
  ctx.fillRect(0, 0, w, h);
  for (let y = 0; y < 24; y += 1) {
    for (let x = 0; x < 24; x += 1) {
      if (state.map[y][x] === TILE_WALL) {
        ctx.fillStyle = '#8a6a42';
        ctx.fillRect(x * s, y * s, s, s);
      }
    }
  }
  for (const node of state.nodes) {
    if (!node.alive) continue;
    ctx.fillStyle = node.kind === 2 ? '#3a7a34' : node.kind === 3 ? '#8a8f96' : node.kind === 4 ? '#ff4d5e' : '#c9a227';
    ctx.beginPath();
    ctx.arc(node.x * s, node.y * s, s * 0.42, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const b of state.buildables) {
    ctx.fillStyle = b.kind === 'campfire' ? '#ff8c2e' : b.kind === 'barricade' ? '#b08a4a' : '#b9bec6';
    ctx.fillRect(b.tileX * s + 1, b.tileY * s + 1, s - 2, s - 2);
  }
  for (const jack of jacks) {
    ctx.fillStyle = jack.alpha ? '#ff2e1e' : '#ff5a1e';
    ctx.beginPath();
    ctx.arc(jack.x * s, jack.y * s, s * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  // The player: an arrow showing where Rin faces.
  ctx.save();
  ctx.translate(player.x * s, player.y * s);
  ctx.rotate(player.angle);
  ctx.fillStyle = '#ffe9b0';
  ctx.beginPath();
  ctx.moveTo(s * 0.9, 0);
  ctx.lineTo(-s * 0.6, -s * 0.55);
  ctx.lineTo(-s * 0.6, s * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Bind the HUD's DOM nodes once; updateHud then refreshes them each frame.
 * `dom` holds the elements by id, gathered in main.js.
 */
export function createHud(dom) {
  const last = {};
  function setText(el, key, value) {
    if (last[key] !== value) {
      el.textContent = value;
      last[key] = value;
    }
  }
  function setWidth(el, key, value) {
    if (last[key] !== value) {
      el.style.width = value;
      last[key] = value;
    }
  }
  function setClass(el, key, value) {
    if (last[key] !== value) {
      el.className = value;
      last[key] = value;
    }
  }

  return {
    update(state, player, jacks, spawn, mode) {
      // Vitals.
      setWidth(dom.healthFill, 'hp', `${Math.max(0, player.hp)}%`);
      setText(dom.healthNum, 'hpn', `${Math.ceil(Math.max(0, player.hp))}`);
      setWidth(dom.hungerFill, 'hu', `${Math.max(0, player.hunger)}%`);
      setText(dom.hungerNum, 'hun', `${Math.ceil(Math.max(0, player.hunger))}`);
      setClass(dom.healthFill, 'hpc', `fill health${player.hp < 30 ? ' low' : ''}`);
      setClass(dom.hungerFill, 'huc', `fill hunger${player.hunger < 30 ? ' low' : ''}`);
      // Day, phase, clock and weather.
      const phaseLen = state.phase === 'day' ? DAY_SECONDS : NIGHT_SECONDS;
      const p = phaseProgress(state);
      const icon = state.phase === 'day' ? (p > 0.75 ? '🌇' : '☀️') : (p > 0.85 ? '🌅' : '🌙');
      setText(dom.dayLabel, 'day', `Day ${Math.min(state.day, 5)} — ${state.phase === 'day' ? 'Daylight' : `Night ${state.day}`}`);
      setText(dom.clockLabel, 'clock', `${icon} ${state.raining ? '· rain' : ''}`);
      setWidth(dom.timeFill, 'time', `${Math.round(p * 100)}%`);
      setClass(dom.timeFill, 'timec', `fill time${state.phase === 'night' ? ' night' : ''}`);
      // Inventory.
      setText(dom.invWood, 'wood', String(player.inv.wood));
      setText(dom.invStone, 'stone', String(player.inv.stone));
      setText(dom.invScrap, 'scrap', String(player.inv.scrap));
      setText(dom.invBerries, 'berries', String(player.inv.berries));
      setText(dom.invBolts, 'bolts', String(player.bolts));
      // Threats and objective.
      const alive = jacks.length;
      const queued = spawn ? spawn.remaining : 0;
      setText(dom.threatLabel, 'threat', alive + queued > 0 ? `⚠ ${alive + queued} Rustjack${alive + queued > 1 ? 's' : ''} ${state.phase === 'night' ? 'hunting' : 'nearby'}` : '✓ Vale quiet — for now');
      setClass(dom.threatLabel, 'threatc', alive + queued > 0 ? 'threat danger' : 'threat calm');
      setText(dom.objective, 'obj', mode === 'duel' ? 'First to 5 kills wins the duel' : `Survive ${5 - Math.min(state.day - 1, 5)} more night${5 - (state.day - 1) === 1 ? '' : 's'} — gather by day, hold the fire by night`);
      // Build bar.
      setClass(dom.buildBar, 'bb', `buildbar${player.buildOpen ? ' open' : ''}`);
      for (const kind of BUILD_ORDER) {
        const slot = dom.buildSlots[kind];
        const cost = BUILD[kind];
        const afford = player.inv.wood >= cost.wood && player.inv.stone >= cost.stone && player.inv.scrap >= cost.scrap;
        setClass(slot, `bs-${kind}`, `buildslot${player.buildChoice === kind ? ' chosen' : ''}${afford ? '' : ' poor'}`);
        setText(slot.querySelector('.cost'), `bc-${kind}`, `${cost.wood}🪵 ${cost.stone}🪨 ${cost.scrap}⚙️`);
      }
      // Gather progress.
      if (player.gatherNode) {
        dom.gatherWrap.classList.add('show');
        setWidth(dom.gatherFill, 'gather', `${Math.round((player.gatherT / 0.9) * 100)}%`);
      } else {
        dom.gatherWrap.classList.remove('show');
      }
      // Build error toast.
      if (player.buildErrorT > 0) {
        dom.buildError.classList.add('show');
        setText(dom.buildError, 'berr', player.buildError);
      } else {
        dom.buildError.classList.remove('show');
      }
    },
  };
}
