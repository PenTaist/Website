export const KEYMAP = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  Space: 'action',
  Enter: 'action',
  KeyX: 'alt',
  ShiftLeft: 'alt',
};

const ignored = (e) => {
  const target = e.target instanceof Element ? e.target : document.body;
  return Boolean(target.closest('input, textarea, select, [contenteditable]')) || e.altKey || e.ctrlKey || e.metaKey;
};

export const onKeys = (down, up) => {
  addEventListener('keydown', (e) => {
    const action = KEYMAP[e.code];
    if (!action || ignored(e)) return;
    e.preventDefault();
    down(action, e);
  });
  if (up) {
    addEventListener('keyup', (e) => {
      const action = KEYMAP[e.code];
      if (action) up(action, e);
    });
  }
};

export const onSwipe = (target, callback, threshold = 24) => {
  let start = null;
  target.addEventListener('pointerdown', (e) => {
    start = { x: e.clientX, y: e.clientY };
  });
  target.addEventListener('pointerup', (e) => {
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    start = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < threshold) return;
    callback(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
  });
};
