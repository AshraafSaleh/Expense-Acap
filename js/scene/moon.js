/** The moon: its lit part is the share of the month's money that is left. */
import { formatNumber } from '../money.js';
import { prefersStill } from '../motion/motion.js';
import { svg } from '../dom.js';
import { MIDDLE, RADIUS, litOutline } from './moon-shape.js';

const TEXT_WIDTH = 158; // Of the 200 units the drawing is wide.
const LARGEST_TEXT = 46;
const CHANGE_MS = 1100;
const CRATERS = [[62, 48, 15], [150, 74, 9], [44, 138, 10], [128, 158, 17], [104, 30, 6]];

const easeOut = (progress) => 1 - (1 - progress) ** 4;
const mix = (from, to, amount) => from + (to - from) * amount;

const words = (className) => svg('g', { class: className },
  svg('text', { class: 'moon-amount', x: MIDDLE, y: 108 }),
  svg('text', { class: 'moon-label', x: MIDDLE, y: 134 }));

export class Moon {
  #lit = svg('path', { d: litOutline(1) });
  #drawing;
  #shown = null; // What is on screen now: { left, share }.
  #frame = 0;

  /** The words are drawn twice, dark over the lit part and light over the rest, so both stay readable. */
  constructor(element) {
    this.#drawing = svg('svg', { viewBox: '0 0 200 200' },
      svg('clipPath', { id: 'moon-lit' }, this.#lit),
      svg('circle', { class: 'moon-dark', cx: MIDDLE, cy: MIDDLE, r: RADIUS }),
      words('moon-on-dark'),
      svg('g', { 'clip-path': 'url(#moon-lit)' },
        svg('circle', { class: 'moon-bright', cx: MIDDLE, cy: MIDDLE, r: RADIUS + 2 }),
        ...CRATERS.map(([cx, cy, r]) => svg('circle', { class: 'moon-crater', cx, cy, r })),
        words('moon-on-bright')));
    element.append(this.#drawing);
    document.fonts.ready.then(() => { if (this.#shown) this.#fitText(this.#shown.left); });
  }

  show(next) {
    cancelAnimationFrame(this.#frame);
    this.#fitText(next.left);
    const from = this.#shown;
    if (!from || prefersStill()) {
      this.#draw(next);
      return;
    }
    const start = performance.now();
    const tick = (now) => {
      const amount = easeOut(Math.min(1, Math.max(0, now - start) / CHANGE_MS));
      this.#draw({ left: Math.round(mix(from.left, next.left, amount)), share: mix(from.share, next.share, amount) });
      if (amount < 1) this.#frame = requestAnimationFrame(tick);
    };
    this.#frame = requestAnimationFrame(tick);
  }

  #draw({ left, share }) {
    this.#shown = { left, share };
    this.#lit.setAttribute('d', litOutline(share));
    this.#setText('.moon-amount', formatNumber(Math.abs(left)));
    this.#setText('.moon-label', left < 0 ? 'RM over' : 'RM left');
  }

  #setText(selector, text) {
    for (const element of this.#drawing.querySelectorAll(selector)) element.textContent = text;
  }

  /** Makes the amount as large as the moon allows. */
  #fitText(left) {
    const amounts = [...this.#drawing.querySelectorAll('.moon-amount')];
    const [sample] = amounts;
    const before = sample.textContent;
    sample.textContent = formatNumber(Math.abs(left));
    sample.style.fontSize = `${LARGEST_TEXT}px`;
    const width = sample.getComputedTextLength();
    sample.textContent = before;
    const size = width > TEXT_WIDTH ? (LARGEST_TEXT * TEXT_WIDTH) / width : LARGEST_TEXT;
    for (const amount of amounts) amount.style.fontSize = `${size}px`;
  }
}
