/** Moves from one screen to the next. The moon travels between its two places by itself, by its name in the CSS. */
import { prefersStill } from './motion.js';

const ORDER = ['home', 'compare', 'fixed', 'added', 'setup'];

/** change() must draw the next screen before it returns. */
export function moveToScreen(from, to, change) {
  if (from === to || prefersStill() || !document.startViewTransition) {
    change();
    return;
  }
  const isForward = ORDER.indexOf(to) > ORDER.indexOf(from);
  document.documentElement.dataset.moving = isForward ? 'forward' : 'back';
  const transition = document.startViewTransition(change);
  transition.ready.catch(() => {}); // Skipped, as when the next one starts first. The screen itself still changes.
}
