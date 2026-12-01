// Input: keyboard and mouse for the survival game, plus pointer lock so
// the mouse turns Rin's head. The game reads a fresh input snapshot every
// frame; edge-triggered actions (eat, craft, build, pause) are consumed once
// through takeActions(), so holding a key never repeats them.
import { PLAYER } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_EAT = 4;
export const ACTION_CRAFT = 8;
export const ACTION_BUILD_TOGGLE = 16;
export const ACTION_MUTE = 32;
export const ACTION_DUEL = 64;

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  let mouseDX = 0;
  let mouseDown = false;
  let clickQueued = false;
  let locked = false;

  function onKeyDown(event) {
    if (event.repeat) return;
    keys.add(event.code);
    pressed.add(event.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  }
  function onKeyUp(event) {
    keys.delete(event.code);
  }
  function onMouseMove(event) {
    if (locked) mouseDX += event.movementX;
  }
  function onMouseDown(event) {
    if (event.button === 0) {
      mouseDown = true;
      clickQueued = true;
    }
  }
  function onMouseUp(event) {
    if (event.button === 0) mouseDown = false;
  }
  function onLockChange() {
    locked = document.pointerLockElement === canvas;
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  document.addEventListener('pointerlockchange', onLockChange);

  /** Ask the browser for pointer lock (must come from a user gesture). */
  function lockPointer() {
    try {
      canvas.requestPointerLock();
    } catch {
      // Pointer lock can be refused (an iframe, a headless run): the game
      // still plays with the arrow keys to turn.
    }
  }

  function unlockPointer() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  /** Movement for one frame: forward/strafe -1..1, turn in radians/second. */
  function movement() {
    const forward = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
    const strafe = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    // Arrow keys turn when the mouse is not locked; the mouse turns otherwise.
    const keyTurn = ((keys.has('ArrowLeft') ? 1 : 0) - (keys.has('ArrowRight') ? 1 : 0)) * PLAYER.turnSpeed;
    let turn = keyTurn;
    if (locked) {
      turn += (mouseDX * 0.0022) / (1 / 60);
      mouseDX = 0;
    } else {
      mouseDX = 0;
    }
    return {
      forward,
      strafe,
      turn,
      run: keys.has('ShiftLeft') || keys.has('ShiftRight'),
      shoot: mouseDown,
      gather: keys.has('KeyE'),
    };
  }

  /** Movement for the duel's second player: arrows move and turn, / fires. */
  function duelMovement() {
    const forward = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0);
    const turn = ((keys.has('ArrowLeft') ? 1 : 0) - (keys.has('ArrowRight') ? 1 : 0)) * PLAYER.turnSpeed;
    return { forward, strafe: 0, turn, run: false, shoot: keys.has('Slash'), gather: false };
  }

  /** One-shot actions pressed since the last call; each is reported once. */
  function takeActions() {
    let actions = 0;
    if (pressed.has('Space') || pressed.has('Enter')) actions |= ACTION_CONFIRM;
    if (pressed.has('KeyP') || pressed.has('Escape')) actions |= ACTION_PAUSE;
    if (pressed.has('KeyF')) actions |= ACTION_EAT;
    if (pressed.has('KeyT')) actions |= ACTION_CRAFT;
    if (pressed.has('KeyB')) actions |= ACTION_BUILD_TOGGLE;
    if (pressed.has('KeyM')) actions |= ACTION_MUTE;
    if (pressed.has('Digit2')) actions |= ACTION_DUEL;
    pressed.clear();
    return actions;
  }

  /** The build choice keys 1/2/3, read from held keys each frame. */
  function buildChoice() {
    if (keys.has('Digit1')) return 'campfire';
    if (keys.has('Digit2')) return 'barricade';
    if (keys.has('Digit3')) return 'snare';
    return null;
  }

  /** True once per mouse press, then consumed. */
  function clicked() {
    const was = clickQueued;
    clickQueued = false;
    return was;
  }

  function consumePressed() {
    pressed.clear();
  }

  return {
    movement,
    duelMovement,
    takeActions,
    buildChoice,
    clicked,
    consumePressed,
    lockPointer,
    unlockPointer,
    get locked() {
      return locked;
    },
    get mouseDown() {
      return mouseDown;
    },
  };
}
