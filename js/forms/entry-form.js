import { deleteEntry, requireDateIn, requireName, saveEntry, setPaid } from '../actions.js';
import { KIND, findSameBill } from '../budget.js';
import { clampToMonth, today } from '../dates.js';
import { byId, h, showToast } from '../dom.js';
import { UserError, messageFor } from '../errors.js';
import { formatRM, parseAmount, toInputText } from '../money.js';
import { currentMonth, findEntry, findTag, isLatest, state } from '../state.js';
import { buzz } from '../motion/motion.js';
import { ask, createSheet } from './sheet.js';

const MAX_SUGGESTIONS = 6;
const SHARED = 'shared'; // Money in that is split between all three groups.
const NO_TAG = 'none';
const TITLES = { [KIND.ADDED]: 'expense', [KIND.FIXED]: 'fixed expense', [KIND.INCOME]: 'money in' };

const sheet = byId('entry-sheet');
const form = sheet.querySelector('form');
let editing = null;
let newEntryId = null; // Kept until the save succeeds, so trying again cannot add a duplicate.

function renderChips(fieldset, field, choices, selectedId) {
  const chips = choices.map(({ id, name }) => h('label', {},
    h('input', { type: 'radio', name: field, id: `entry-${field}-${id}`, value: id, checked: id === selectedId }),
    h('span', {}, name)));
  fieldset.replaceChildren(fieldset.querySelector('legend'), ...chips);
}

/** Offers the categories of the chosen group that a repayment can lower. */
function renderPaidBackTags(selectedId = NO_TAG) {
  const group = form.elements.incomeGroup.value;
  const tags = currentMonth().tags.filter((tag) => tag.group === group || tag.id === selectedId);
  renderChips(byId('entry-paid-back'), 'paidBackTag', [{ id: NO_TAG, name: 'None' }, ...tags], selectedId);
  byId('entry-paid-back').hidden = group === SHARED || tags.length === 0;
}

/** Offers names already used in the chosen category, most used first. */
function renderSuggestions() {
  const counts = new Map();
  for (const { kind, tagId, name } of state.entries) {
    if (kind === KIND.ADDED && tagId === form.elements.tag?.value) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const names = [...counts].sort((a, b) => b[1] - a[1]).slice(0, MAX_SUGGESTIONS).map(([name]) => name);
  byId('entry-suggestions').replaceChildren(...names.map((name) => h('button', {
    type: 'button',
    onclick: () => { form.elements.name.value = name; },
  }, name)));
}

/** The amount is as large as its length allows. */
function sizeAmount() {
  const { amount } = form.elements;
  amount.style.setProperty('--length', Math.max(4, amount.value.length));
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
  renderChips(byId('entry-tags'), 'tag', month.tags, tagId);

  const fields = form.elements;
  fields.kind.value = editing?.kind ?? kind;
  fields.group.value = editing?.group ?? findTag(tagId)?.group ?? 'need';
  fields.incomeGroup.value = editing?.group ?? SHARED;
  renderPaidBackTags(editing?.kind === KIND.INCOME ? editing.tagId ?? NO_TAG : NO_TAG);
  fields.amount.value = editing ? toInputText(editing.amount) : '';
  sizeAmount();
  sheet.classList.toggle('is-new', !editing); // A new item opens out of the + button.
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

/** The category an expense counts in, or that a repayment lowers. */
function readTag({ kind, tag, incomeGroup, paidBackTag }) {
  if (kind.value === KIND.INCOME && incomeGroup.value !== SHARED) return findTag(paidBackTag.value);
  if (kind.value !== KIND.ADDED) return null;
  const chosen = findTag(tag?.value);
  if (!chosen) throw new UserError('Choose a category.');
  return chosen;
}

function readEntry() {
  const { kind, amount, name, date, paid } = form.elements;
  const chosenTag = readTag(form.elements);

  return {
    id: editing?.id ?? newEntryId,
    monthId: currentMonth().id,
    kind: kind.value,
    amount: parseAmount(amount.value),
    name: requireName(name.value || (kind.value === KIND.ADDED ? chosenTag.name : '')),
    date: requireDateIn(currentMonth(), date.value),
    tagId: chosenTag?.id ?? null,
    group: readGroup(form.elements),
    paid: kind.value === KIND.FIXED ? paid.checked : true,
    billId: editing?.billId ?? null,
    createdAt: editing?.createdAt ?? Date.now(),
  };
}

function prepareNext() {
  newEntryId = state.store.newId();
  form.elements.amount.value = '';
  sizeAmount();
  form.elements.name.value = '';
  form.elements.amount.focus();
}

/** Asks before a bill is counted twice. Resolves to "add", "paid" or null to go back to the form. */
function askAboutSameBill(bill, entry) {
  const canMarkPaid = entry.kind === KIND.ADDED && !bill.paid;
  return ask({
    title: `Is this your ${bill.name} bill?`,
    message: `${bill.name} (${formatRM(bill.amount)}) is already under Fixed this month. If you add it again, it counts twice.`,
    options: [
      ...(canMarkPaid ? [{ label: 'Yes, mark the bill as paid', value: 'paid', style: 'primary' }] : []),
      { label: 'No, add this too', value: 'add', style: '' },
    ],
    cancelLabel: 'Go back',
  });
}

function offerUndo(entry) {
  const undo = () => saveEntry(state.store, entry).catch((error) => showToast(messageFor(error)));
  showToast(`Deleted ${entry.name}.`, { label: 'Undo', run: undo });
}

export async function deleteWithUndo(entry) {
  await deleteEntry(state.store, entry);
  offerUndo(entry);
}

/** Returns true when the person cancelled, which keeps the form open. */
async function removeEditing() {
  const entry = editing;
  if (!entry.billId || !isLatest()) {
    await deleteWithUndo(entry);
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
  const sameBill = editing || entry.kind === KIND.INCOME ? null : findSameBill(entry.name, state.entries);
  const choice = sameBill ? await askAboutSameBill(sameBill, entry) : 'add';
  if (!choice) return true;

  if (choice === 'paid') await setPaid(state.store, currentMonth(), sameBill, true);
  else await saveEntry(state.store, entry, isLatest() ? form.elements.repeats.checked : null);
  buzz();
  const isAddingMore = button === 'again';
  if (isAddingMore) prepareNext();
  if (choice === 'paid') showToast(`${sameBill.name} is marked as paid.`);
  else if (isAddingMore) showToast(`Saved ${entry.name}.`);
  return isAddingMore;
}

form.elements.amount.addEventListener('input', sizeAmount);

form.addEventListener('change', ({ target }) => {
  if (target.name === 'kind') showFieldsForKind();
  if (target.name === 'incomeGroup') renderPaidBackTags();
  if (target.name === 'tag') {
    form.elements.group.value = findTag(target.value).group;
    renderSuggestions();
  }
});

byId('entry-plus').addEventListener('click', () => {
  const { amount } = form.elements;
  if (amount.value.trim() && !amount.value.trim().endsWith('+')) amount.value = `${amount.value.trim()} + `;
  sizeAmount();
  amount.focus();
});

export const openEntryForm = createSheet('entry', { fill, submit });
