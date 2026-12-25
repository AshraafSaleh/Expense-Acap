/** The opening animation: the circle grows from nothing, then moves into its place on Home. */
import { byId } from './dom.js';

const MOVE = { duration: 650, easing: 'cubic-bezier(.5, 0, .15, 1)', fill: 'forwards' };
const FADE = { duration: 220, easing: 'ease-out', fill: 'forwards' };

const overlay = byId('intro');
let hasStartedEnding = false;

export function endIntro() {
  overlay.remove();
  document.body.classList.remove('is-opening');
}

/** Waits until the circle is fully drawn. The overlay's own animation is only its safety timeout. */
function circleDrawn() {
  const drawing = overlay.getAnimations({ subtree: true }).filter((animation) => animation.effect.target !== overlay);
  return Promise.all(drawing.map((animation) => animation.finished));
}

/** Moves the circle onto the one on Home, while it takes on that one's real amounts. */
async function moveOnto(target) {
  const moving = overlay.querySelector('.circle');
  const from = moving.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  const x = to.left + to.width / 2 - (from.left + from.width / 2);
  const y = to.top + to.height / 2 - (from.top + from.height / 2);

  const real = target.querySelector('svg').cloneNode(true);
  real.classList.add('real');
  moving.append(real);
  real.animate({ opacity: [0, 1] }, MOVE);
  overlay.animate({ backgroundColor: ['#157c7a', '#157c7a00'] }, MOVE);
  await moving.animate({ transform: ['none', `translate(${x}px, ${y}px) scale(${to.width / from.width})`] }, MOVE).finished;
}

/** Call once the first screen is drawn. Without a circle on it, the overlay only fades. */
export async function finishIntro() {
  if (hasStartedEnding || !overlay.isConnected) return;
  hasStartedEnding = true;
  await circleDrawn();
  const findTarget = () => document.querySelector('.overview .circle');
  if (findTarget()) await moveOnto(findTarget());
  else await overlay.animate({ opacity: [1, 0] }, FADE).finished;
  endIntro();
  findTarget()?.querySelector('h1').animate({ opacity: [0, 1] }, FADE);
}

/** A shortcut that opens the add form should not wait for an animation. */
export function startIntro() {
  const prefersStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersStill || location.hash.startsWith('#add')) endIntro();
  else overlay.addEventListener('click', endIntro);
}
