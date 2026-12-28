/** The three groups as bubbles: real buttons that the world moves around, and that a finger can throw. */
import { leftShare } from '../budget.js';
import { h } from '../dom.js';
import { formatNumber, formatRM } from '../money.js';
import { PointerSpeed } from '../motion/motion.js';

const TAP_DISTANCE = 8; // Moving less than this is a tap.

const leftWords = ({ left }) => (left < 0 ? `${formatRM(-left)} over` : `${formatRM(left)} left`);

export class Bubble {
  #level = h('i');
  #name = h('span');
  #amount = h('b');
  #detail = h('small');
  #size = 0;

  constructor(id, onOpen) {
    this.id = id;
    this.element = h('button', { type: 'button', class: `bubble ${id}`, 'data-key': `group-${id}` },
      this.#level, this.#name, this.#amount, this.#detail);
    this.element.addEventListener('click', () => onOpen(id));
  }

  show(group) {
    this.#name.textContent = group.name;
    this.#amount.textContent = formatNumber(Math.abs(group.left));
    this.#detail.textContent = group.left < 0 ? 'over' : `of ${formatNumber(group.budget)}`;
    this.#level.style.setProperty('--left', leftShare(group));
    this.element.classList.toggle('is-over', group.left < 0);
    this.element.setAttribute('aria-label', `${group.name}, ${leftWords(group)} of ${formatRM(group.budget)}. Show its items.`);
  }

  place({ x, y, radius }) {
    if (Math.abs(radius - this.#size) > 0.2) {
      this.#size = radius;
      this.element.style.setProperty('--size', `${(radius * 2).toFixed(1)}px`);
    }
    this.element.style.transform = `translate(${(x - radius).toFixed(1)}px, ${(y - radius).toFixed(1)}px)`;
  }

  /** While a finger holds the bubble it follows the finger exactly. Letting go throws it. */
  makeThrowable(body, onGrab) {
    let start = null;
    let speed = null;
    const { element } = this;
    const ignoreClick = (event) => event.stopImmediatePropagation();

    element.addEventListener('pointerdown', (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      start = { x: event.clientX - body.x, y: event.clientY - body.y, clientX: event.clientX, clientY: event.clientY };
      speed = new PointerSpeed();
      element.setPointerCapture(event.pointerId);
    });
    element.addEventListener('pointermove', (event) => {
      if (!start) return;
      speed.add(event);
      const distance = Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY);
      if (!body.isHeld && distance < TAP_DISTANCE) return;
      body.isHeld = true;
      element.classList.add('is-held');
      Object.assign(body, { x: event.clientX - start.x, y: event.clientY - start.y, vx: 0, vy: 0 });
      onGrab();
    });
    const release = (event) => {
      if (!start) return;
      start = null;
      if (!body.isHeld) return;
      const { x, y } = event.type === 'pointerup' ? speed.read(event.timeStamp) : { x: 0, y: 0 };
      Object.assign(body, { isHeld: false, vx: x * 1000, vy: y * 1000 });
      element.classList.remove('is-held');
      window.addEventListener('click', ignoreClick, { capture: true });
      setTimeout(() => window.removeEventListener('click', ignoreClick, { capture: true }));
    };
    element.addEventListener('pointerup', release);
    element.addEventListener('pointercancel', release);
  }
}
