import { h } from '../dom.js';
import { makeSwipeable } from '../motion/swipe.js';

export const block = (title, side, ...children) => h('section', { class: 'block' },
  h('header', {}, h('h2', {}, title), side && h('p', {}, side)), ...children);

/**
 * key lets the row get the focus back, and find its new place, after the screen is drawn again.
 * swipe is { label, direction, leaves, onSwipe }, for rows that can also be swiped.
 */
export function row({ key, title, detail, amount, onOpen, before = null, swipe = null }) {
  const front = h('div', { class: 'front' },
    before,
    h('button', { type: 'button', class: 'open', 'data-key': key, onclick: onOpen },
      h('span', { class: 'text' }, title, detail && h('small', {}, detail)),
      h('span', { class: 'amount' }, amount)));
  if (!swipe) return h('li', { class: 'row', 'data-flip': key }, front);
  const side = swipe.direction > 0 ? 'to-right' : 'to-left';
  const item = h('li', { class: `row can-swipe ${side}`, 'data-flip': key },
    h('span', { class: 'under', 'aria-hidden': 'true' }, swipe.label), front);
  makeSwipeable(item, front, swipe);
  return item;
}

/** A bar that is wide enough to hold its own words. */
export function meter({ title, value, detail, spent, budget }) {
  const isOver = spent > budget;
  const share = budget > 0 ? Math.min(1, Math.max(0, spent / budget)) : Number(isOver);
  return h('div', { class: isOver ? 'meter is-over' : 'meter' },
    h('i', { style: { '--share': share } }),
    h('p', {}, h('span', {}, title), h('b', {}, value)),
    detail && h('small', {}, detail));
}
