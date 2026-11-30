// Keyboard and mouse, read once per frame into a plain action object the world consumes.
// WASD / arrows move, E gathers, Space or left click swings the axe (or gathers what is
// clicked), Q eats the selected food, B opens the build menu, 1-6 pick a hotbar slot.
// Clicking empty ground sets a move target; clicking a building spot places it.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

export function createInput(canvas, toWorld) {
  const keys = new Set();
  let actions = 0;
  let clicked = null;
  let mouse = { x: 0, y: 0 };

  function onKeyDown(event) {
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Space' || event.code === 'Enter') {
      actions |= ACTION_CONFIRM;
      event.preventDefault();
    }
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
  }
  function onKeyUp(event) {
    keys.delete(event.code);
  }
  function onMouseDown(event) {
    const rect = canvas.getBoundingClientRect();
    mouse = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    clicked = { x: mouse.x, y: mouse.y, button: event.button };
  }
  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }
  function onBlur() {
    keys.clear();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('mousemove', onMouseMove);

  /** Edge-triggered keys, consumed once per frame. */
  function pressed(code) {
    if (!keys.has(code)) return false;
    keys.delete(code);
    return true;
  }

  return {
    /** WASD/arrows movement vector, normalised. */
    direction() {
      let x = 0;
      let y = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
      const len = Math.hypot(x, y);
      return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    takeClick() {
      const c = clicked;
      clicked = null;
      return c;
    },
    mouse() {
      return mouse;
    },
    /** World-space point under the mouse (needs the camera's toWorld). */
    mouseWorld() {
      return toWorld ? toWorld(mouse.x, mouse.y) : null;
    },
    gatherPressed() { return pressed('KeyE'); },
    eatPressed() { return pressed('KeyQ'); },
    buildPressed() { return pressed('KeyB'); },
    swingPressed() { return pressed('Space'); },
    slotPressed() {
      for (let i = 0; i < 6; i += 1) {
        if (pressed(`Digit${i + 1}`) || pressed(`Numpad${i + 1}`)) return i;
      }
      return null;
    },
    buildKindPressed() {
      if (pressed('Digit1')) return 'fire';
      if (pressed('Digit2')) return 'wall';
      if (pressed('Digit3')) return 'bench';
      return null;
    },
  };
}
