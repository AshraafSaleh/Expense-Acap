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

const TOAST_MS = 6000;
let toastTimer;

export function showToast(message, action = null) {
  const toast = byId('toast');
  const button = action && h('button', {
    type: 'button',
    onclick: () => {
      toast.hidden = true;
      action.run();
    },
  }, action.label);
  toast.replaceChildren(h('span', {}, message), ...(button ? [button] : []));
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, TOAST_MS);
}
