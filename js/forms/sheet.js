/** Shared behaviour for the pop-up forms: opening, saving and errors. */
import { byId, focusKey, h } from '../dom.js';
import { UserError, messageFor } from '../errors.js';
import { log } from '../log.js';
import { makeDraggable } from '../motion/sheet-drag.js';

function showError(form, error) {
  const box = form.querySelector('.error');
  box.textContent = messageFor(error);
  box.hidden = false;
  const field = error instanceof UserError && error.field && form.elements.namedItem(error.field);
  if (field instanceof HTMLElement) {
    field.setAttribute('aria-invalid', 'true');
    field.focus();
  }
}

function clearErrors(form) {
  form.querySelector('.error').hidden = true;
  form.querySelectorAll('[aria-invalid]').forEach((field) => field.removeAttribute('aria-invalid'));
}

/**
 * fill(context) prepares the fields. submit(form, button) saves, and returns true to keep the sheet open.
 */
export function createSheet(name, { fill, submit }) {
  const dialog = byId(`${name}-sheet`);
  const form = dialog.querySelector('form');
  const close = () => dialog.close();
  makeDraggable(dialog, dialog.querySelector('.sheet-head'));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const buttons = form.querySelectorAll('.buttons button');
    clearErrors(form);
    buttons.forEach((button) => { button.disabled = true; });
    try {
      const keepOpen = await submit(form, event.submitter?.value ?? 'save');
      if (!keepOpen) close();
    } catch (error) {
      if (!(error instanceof UserError)) log.error('form_failed', error, { form: name });
      showError(form, error);
    } finally {
      buttons.forEach((button) => { button.disabled = false; });
    }
  });
  form.querySelector('[data-close]').addEventListener('click', close);

  let openerKey = null;
  dialog.addEventListener('close', () => { if (openerKey) focusKey(openerKey); });

  return (context = {}) => {
    openerKey = document.activeElement?.dataset.key ?? null;
    form.reset();
    clearErrors(form);
    fill(context);
    dialog.showModal();
    dialog.scrollTop = 0;
  };
}

/** Asks a question and resolves to the chosen option's value, or null if cancelled. */
export function ask({ title, message, options, cancelLabel = 'Cancel' }) {
  const dialog = byId('confirm-sheet');
  byId('confirm-title').textContent = title;
  byId('confirm-message').textContent = message;
  return new Promise((resolve) => {
    let answer = null;
    const choose = (value) => () => {
      answer = value;
      dialog.close();
    };
    byId('confirm-options').replaceChildren(
      ...options.map((option) => h('button', { type: 'button', class: option.style ?? 'danger', onclick: choose(option.value) }, option.label)),
      h('button', { type: 'button', class: 'quiet', onclick: choose(null) }, cancelLabel),
    );
    dialog.addEventListener('close', () => resolve(answer), { once: true });
    dialog.showModal();
  });
}
