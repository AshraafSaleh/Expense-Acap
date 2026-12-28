/** Lets a form be dragged down by its top edge to close it. Its Cancel button does the same. */
import { EASE_OUT, PointerSpeed, SPRING, prefersStill } from './motion.js';

const CLOSE_AT = 0.32; // Of the sheet's height.
const FLICK_SPEED = 0.6; // Pixels per millisecond.

export function makeDraggable(dialog, handle) {
  let startY = null;
  let offset = 0;
  let speed = null;

  const slide = (y, options) => dialog.animate({ transform: [`translateY(${offset}px)`, `translateY(${y}px)`] }, options);

  async function release(isClosing) {
    dialog.style.transform = '';
    if (!isClosing) {
      if (!prefersStill()) slide(0, { duration: 460, easing: SPRING });
      return;
    }
    if (!prefersStill()) await slide(dialog.offsetHeight, { duration: 240, easing: EASE_OUT }).finished;
    dialog.classList.add('is-gone'); // It has left already, so it skips its own closing animation.
    dialog.close();
    requestAnimationFrame(() => dialog.classList.remove('is-gone'));
  }

  handle.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.target.closest('button, input, label')) return;
    startY = event.clientY;
    offset = 0;
    speed = new PointerSpeed();
    handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener('pointermove', (event) => {
    if (startY === null) return;
    speed.add(event);
    const travelled = event.clientY - startY;
    offset = travelled > 0 ? travelled : travelled * 0.12;
    dialog.style.transform = `translateY(${offset}px)`;
  });
  const end = (event) => {
    if (startY === null) return;
    startY = null;
    const flick = speed.read(event.timeStamp).y;
    const isFar = offset > dialog.offsetHeight * CLOSE_AT;
    release(event.type === 'pointerup' && flick > -0.2 && (isFar || (flick > FLICK_SPEED && offset > 30)));
  };
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
}
