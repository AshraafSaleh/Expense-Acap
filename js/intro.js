/** The opening: a moon grows from nothing, flies to its place, and the tide uncovers the app from below. */
import { byId } from './dom.js';
import { EASE_OUT, prefersStill } from './motion/motion.js';

const FLY = { duration: 780, easing: 'cubic-bezier(.6, 0, .1, 1)', fill: 'forwards' };
const TIDE = { duration: 780, easing: 'cubic-bezier(.65, 0, .2, 1)', fill: 'forwards' };
const FADE = { duration: 320, easing: EASE_OUT };

const overlay = byId('intro');
const seed = overlay.querySelector('.seed');
const curtain = overlay.querySelector('.curtain');
let ending = null;

export function endIntro() {
  overlay.remove();
  document.body.classList.remove('is-opening');
}

const seedGrown = () => Promise.all(seed.getAnimations().map((animation) => animation.finished));

function flyTo(target) {
  const from = seed.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  const x = to.left + to.width / 2 - (from.left + from.width / 2);
  const y = to.top + to.height / 2 - (from.top + from.height / 2);
  return seed.animate({ transform: ['none', `translate(${x}px, ${y}px) scale(${to.width / from.width})`] }, FLY).finished;
}

async function finish() {
  if (!overlay.isConnected) return;
  await seedGrown();
  curtain.animate({ clipPath: ['inset(0 0 0% 0)', 'inset(0 0 100% 0)'] }, TIDE);
  await flyTo(byId('moon'));
  if (!overlay.isConnected) return; // A tap ended it early.
  endIntro();
  byId('moon').querySelectorAll('text').forEach((text) => text.animate({ opacity: [0, 1] }, FADE));
}

/** Call once the first screen is drawn. Resolves when the app can be seen, however often it is called. */
export function finishIntro() {
  ending ??= finish();
  return ending;
}

/** A shortcut that opens the add form should not wait for an animation. */
export function startIntro() {
  if (prefersStill() || location.hash.startsWith('#add')) endIntro();
  else overlay.addEventListener('click', endIntro);
}
