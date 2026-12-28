/** Swipe a row sideways to act on it. Every swipe has a button that does the same. */
import { EASE_OUT, PointerSpeed, SPRING, buzz, prefersStill } from './motion.js';

const START_AFTER = 10; // Pixels, so that a tap or a scroll is not taken for a swipe.
const COMMIT_AT = 104;
const FLICK_SPEED = 0.55; // Pixels per millisecond.
const FLICK_AT = 44;
const SCREEN_EDGE = 22; // Android's own back gesture starts here.

const ignoreClick = (click) => {
  click.preventDefault();
  click.stopPropagation();
};

/**
 * direction is 1 for right and -1 for left. The front slides over a label that is already in the row.
 * With leaves, the row slides off the screen before onSwipe runs.
 */
export function makeSwipeable(row, front, { direction, leaves = false, onSwipe }) {
  let start = null;
  let offset = 0;
  let speed = null;

  const slideTo = (x, options) => front.animate({ transform: [`translateX(${offset}px)`, `translateX(${x}px)`] }, options);

  function release(isCommitted) {
    front.style.transform = '';
    row.classList.remove('is-swiping', 'is-ready');
    if (isCommitted && leaves && !prefersStill()) {
      const leaving = slideTo(direction * innerWidth, { duration: 220, easing: EASE_OUT, fill: 'forwards' });
      leaving.finished.then(onSwipe);
      return;
    }
    if (!prefersStill()) slideTo(0, { duration: 520, easing: SPRING });
    if (isCommitted) onSwipe();
  }

  front.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    if (event.clientX < SCREEN_EDGE || event.clientX > innerWidth - SCREEN_EDGE) return;
    start = { x: event.clientX, y: event.clientY };
    offset = 0;
    speed = new PointerSpeed();
  });

  front.addEventListener('pointermove', (event) => {
    if (!start) return;
    const across = event.clientX - start.x;
    if (!row.classList.contains('is-swiping')) {
      const isSideways = Math.abs(across) > START_AFTER && Math.abs(across) > Math.abs(event.clientY - start.y) * 1.5;
      if (!isSideways) return;
      row.classList.add('is-swiping');
      front.setPointerCapture(event.pointerId);
    }
    speed.add(event);
    const travelled = across * direction;
    offset = direction * (travelled > 0 ? travelled : travelled * 0.15); // The wrong way only gives a little.
    front.style.transform = `translateX(${offset}px)`;
    const isReady = travelled > COMMIT_AT;
    if (isReady && !row.classList.contains('is-ready')) buzz();
    row.classList.toggle('is-ready', isReady);
  });

  const end = (event) => {
    if (!start) return;
    start = null;
    if (!row.classList.contains('is-swiping')) return;
    const travelled = offset * direction;
    const flick = speed.read(event.timeStamp).x * direction;
    const isCommitted = event.type === 'pointerup' && flick > -0.2
      && (travelled > COMMIT_AT || (flick > FLICK_SPEED && travelled > FLICK_AT));
    front.addEventListener('click', ignoreClick, { capture: true });
    setTimeout(() => { // After the click that ends the swipe.
      front.removeEventListener('click', ignoreClick, { capture: true });
      release(isCommitted);
    });
  };
  front.addEventListener('pointerup', end);
  front.addEventListener('pointercancel', end);
}
