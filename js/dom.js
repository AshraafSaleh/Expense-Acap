export const byId = (id) => document.getElementById(id);

/**
 * Builds an element. Children are added as text nodes, never parsed as HTML,
 * so saved names cannot inject markup.
 */
export function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (name.startsWith('on')) element.addEventListener(name.slice(2), value);
    else if (name === 'style') for (const [key, css] of Object.entries(value)) element.style.setProperty(key, css);
    else element.setAttribute(name, value === true ? '' : value);
  }
  element.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return element;
}

export function svg(tag, attributes = {}, ...children) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.append(...children);
  return element;
}

export const icon = (path) => svg('svg', { viewBox: '0 0 24 24', class: 'icon', 'aria-hidden': 'true' }, svg('path', { d: path }));

/** Moves the focus to the element drawn with this data-key, if there is one. */
export function focusKey(key) {
  document.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
}

/** Drawing a screen again replaces its elements, so this gives the focus to the new copy. */
export function keepFocus(draw) {
  const key = document.activeElement?.dataset.key;
  draw();
  if (key) focusKey(key);
}

const TOAST_MS = 6000;
const ACTION_TOAST_MS = 10_000; // Longer, so there is time to reach the button.
let toastTimer;
let stickyToast = null;

function hideToast() {
  clearTimeout(toastTimer);
  byId('toast').hidePopover();
}

/** Shown as a popover, because only that can appear above an open form. */
function drawToast({ message, action }) {
  const run = () => {
    stickyToast = null;
    hideToast();
    action.run();
  };
  hideToast();
  byId('toast').replaceChildren(
    h('span', {}, message),
    ...(action ? [h('button', { type: 'button', onclick: run }, action.label)] : []),
  );
  byId('toast').showPopover();
}

export function showToast(message, action = null) {
  drawToast({ message, action });
  toastTimer = setTimeout(() => {
    if (stickyToast) drawToast(stickyToast);
    else hideToast();
  }, action ? ACTION_TOAST_MS : TOAST_MS);
}

/** Stays until its button is tapped. A passing message covers it only for a moment. */
export function showStickyToast(message, action) {
  stickyToast = { message, action };
  drawToast(stickyToast);
}
