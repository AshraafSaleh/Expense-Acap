import { h } from '../dom.js';

export const block = (title, side, ...children) => h('section', { class: 'block' },
  h('header', {}, h('h2', {}, title), side && h('p', {}, side)), ...children);

/** key lets the row get the focus back after the screen is drawn again. */
export const row = ({ key, title, detail, amount, onOpen, before = null }) => h('li', { class: 'row' },
  before,
  h('button', { type: 'button', class: 'open', 'data-key': key, onclick: onOpen },
    h('span', { class: 'text' }, title, detail && h('small', {}, detail)),
    h('span', { class: 'amount' }, amount)));

export function meter({ title, value, detail, spent, budget }) {
  const isOver = spent > budget;
  const percent = budget > 0 ? Math.min(100, Math.max(0, spent / budget) * 100) : Number(isOver) * 100;
  return h('div', { class: 'meter' },
    h('p', {}, h('span', {}, title), h('b', { class: isOver && 'over' }, value)),
    h('div', { class: isOver ? 'track is-over' : 'track' }, h('i', { style: { '--width': `${percent}%` } })),
    detail && h('small', {}, detail));
}
