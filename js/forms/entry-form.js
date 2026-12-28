import { deleteEntry, requireDateIn, requireName, saveEntry } from '../actions.js';
import { KIND } from '../budget.js';
import { clampToMonth, today } from '../dates.js';
import { byId, h, showToast } from '../dom.js';
import { UserError, messageFor } from '../errors.js';
import { parseAmount, toInputText } from '../money.js';
import { currentMonth, findEntry, findTag, isLatest, state } from '../state.js';
import { ask, createSheet } from './sheet.js';

const MAX_SUGGESTIONS = 6;
const SHARED = 'shared'; // Money in that is split between all three groups.
const TITLES = { [KIND.ADDED]: 'expense', [KIND.FIXED]: 'fixed expense', [KIND.INCOME]: 'money in' };

const sheet = byId('entry-sheet');
const form = sheet.querySelector('form');
let editing = null;
let newEntryId = null; // Kept until the save succeeds, so trying again cannot add a duplicate.

function renderTags(selectedId) {
  const chips = currentMonth().tags.map((tag) => h('label', {},
    h('input', { type: 'radio', name: 'tag', id: `entry-tag-${tag.id}`, value: tag.id, checked: tag.id === selectedId }),
    h('span', {}, tag.name)));
  byId('entry-tags').replaceChildren(byId('entry-tags').querySelector('legend'), ...chips);
}

/** Offers names already used in the chosen category, most used first. */
function renderSuggestions() {
  const counts = new Map();
  for (const { tagId, name } of state.entries) {
    if (tagId === form.elements.tag?.value) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const names = [...counts].sort((a, b) => b[1] - a[1]).slice(0, MAX_SUGGESTIONS).map(([name]) => name);
  byId('entry-suggestions').replaceChildren(...names.map((name) => h('button', {
    type: 'button',
    onclick: () => { form.elements.name.value = name; },
  }, name)));
}

function showFieldsForKind() {
  const kind = form.elements.kind.value;
  form.querySelectorAll('[data-for]').forEach((part) => { part.hidden = part.dataset.for !== kind; });
  byId('entry-title').textContent = `${editing ? 'Edit' : 'Add'} ${TITLES[kind]}`;
  byId('entry-name-label').textContent = kind === KIND.ADDED ? 'Name, optional' : 'Name';
  byId('entry-repeats-row').hidden = !isLatest();
}

/** tagId chooses the category of a new expense, as when a Home screen shortcut opens the form. */
function fill({ entryId = null, kind = KIND.ADDED, tagId: requestedTagId = null }) {
  const month = currentMonth();
  editing = findEntry(entryId);
  newEntryId = state.store.newId();
  const tagId = editing?.tagId ?? findTag(requestedTagId)?.id ?? month.tags[0].id;
  renderTags(tagId);

  const fields = form.elements;
  fields.kind.value = editing?.kind ?? kind;
  fields.group.value = editing?.group ?? findTag(tagId)?.group ?? 'need';
  fields.incomeGroup.value = editing?.group ?? SHARED;
  fields.amount.value = editing ? toInputText(editing.amount) : '';
  fields.name.value = editing?.name ?? '';
  fields.date.value = editing?.date ?? clampToMonth(today(), month);
  fields.paid.checked = editing?.kind === KIND.FIXED && editing.paid;
  fields.repeats.checked = editing ? Boolean(editing.billId) : true;

  byId('entry-kinds').hidden = Boolean(editing);
  byId('entry-again').hidden = Boolean(editing);
  byId('entry-delete').hidden = !editing;
  showFieldsForKind();
  renderSuggestions();
}

/** The group an entry belongs to. Fixed bills and shared money in have none. */
function readGroup({ kind, group, incomeGroup }) {
  if (kind.value === KIND.ADDED) return group.value;
  if (kind.value === KIND.INCOME && incomeGroup.value !== SHARED) return incomeGroup.value;
  return null;
}

function readEntry() {
  const { kind, amount, tag, name, date, paid } = form.elements;
  const isAdded = kind.value === KIND.ADDED;
  const chosenTag = isAdded ? findTag(tag?.value) : null;
  if (isAdded && !chosenTag) throw new UserError('Choose a category.');

  return {
    id: editing?.id ?? newEntryId,
    monthId: currentMonth().id,
    kind: kind.value,
    amount: parseAmount(amount.value),
    name: requireName(name.value || (chosenTag?.name ?? '')),
    date: requireDateIn(currentMonth(), date.value),
    tagId: chosenTag?.id ?? null,
    group: readGroup(form.elements),
    paid: kind.value === KIND.FIXED ? paid.checked : true,
    billId: editing?.billId ?? null,
    createdAt: editing?.createdAt ?? Date.now(),
  };
}

function prepareNext(saved) {
  newEntryId = state.store.newId();
  form.elements.amount.value = '';
  form.elements.name.value = '';
  form.elements.amount.focus();
  showToast(`Saved ${saved.name}.`);
}

function offerUndo(entry) {
  const undo = () => saveEntry(state.store, entry).catch((error) => showToast(messageFor(error)));
  showToast(`Deleted ${entry.name}.`, { label: 'Undo', run: undo });
}

/** Returns true when the person cancelled, which keeps the form open. */
async function removeEditing() {
  const entry = editing;
  if (!entry.billId || !isLatest()) {
    await deleteEntry(state.store, entry);
    offerUndo(entry);
    return false;
  }
  const choice = await ask({
    title: `Delete ${entry.name}?`,
    message: 'This bill repeats every month.',
    options: [
      { label: 'Delete from this month only', value: 'once' },
      { label: 'Delete and stop repeating', value: 'always' },
    ],
  });
  if (!choice) return true;
  await deleteEntry(state.store, entry, { stopRepeating: choice === 'always' });
  return false;
}

async function submit(_form, button) {
  if (button === 'delete') return removeEditing();
  const entry = readEntry();
  await saveEntry(state.store, entry, isLatest() ? form.elements.repeats.checked : null);
  if (button !== 'again') return false;
  prepareNext(entry);
  return true;
}

form.addEventListener('change', ({ target }) => {
  if (target.name === 'kind') showFieldsForKind();
  if (target.name === 'tag') {
    form.elements.group.value = findTag(target.value).group;
    renderSuggestions();
  }
});

byId('entry-plus').addEventListener('click', () => {
  const { amount } = form.elements;
  if (amount.value.trim() && !amount.value.trim().endsWith('+')) amount.value = `${amount.value.trim()} + `;
  amount.focus();
});

export const openEntryForm = createSheet('entry', { fill, submit });
