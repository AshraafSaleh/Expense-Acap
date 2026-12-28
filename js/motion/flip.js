/** After a list is drawn again, slides each row from where it was, and grows in the new ones. */
import { EASE_OUT, SPRING, prefersStill } from './motion.js';

const MOVE = { duration: 420, easing: EASE_OUT };
const ARRIVE = { duration: 620, easing: SPRING };

const visibleRows = () => [...document.querySelectorAll('[data-flip]')].filter((row) => row.checkVisibility());

/** draw() replaces the rows. isSameScreen is false when another screen comes up, which has its own animation. */
export function moveRows(draw, isSameScreen) {
  if (!isSameScreen || prefersStill()) {
    draw();
    return;
  }
  const before = new Map(visibleRows().map((row) => [row.dataset.flip, row.getBoundingClientRect()]));
  draw();
  if (before.size === 0) return;
  for (const row of visibleRows()) {
    const from = before.get(row.dataset.flip);
    const to = row.getBoundingClientRect();
    if (!from) row.animate({ opacity: [0, 1], transform: ['scale(.8)', 'none'] }, ARRIVE);
    else if (from.top !== to.top) row.animate({ transform: [`translateY(${from.top - to.top}px)`, 'none'] }, MOVE);
  }
}
