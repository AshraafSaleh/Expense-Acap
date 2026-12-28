import { requireName } from '../actions.js';
import { GROUPS } from '../budget.js';
import { formatWeekday, isIsoDay } from '../dates.js';
import { byId } from '../dom.js';
import { UserError } from '../errors.js';
import { parseAmount, toInputText } from '../money.js';
import { paydayOf, usualPayday } from '../payday.js';
import { currentMonth, findTag, state } from '../state.js';
import { put } from '../store.js';
import { createSheet } from './sheet.js';

const saveMonth = (changes) => state.store.apply([put('months', { ...currentMonth(), ...changes })]);

function readPercent(field) {
  const text = field.value.trim();
  if (!/^\d{1,3}$/.test(text)) throw new UserError('Use whole numbers from 0 to 100.', field.name);
  return Number(text);
}

export const openSplitForm = createSheet('split', {
  fill() {
    for (const { id } of GROUPS) byId(`split-${id}`).value = currentMonth().split[id];
  },
  async submit(form) {
    const split = Object.fromEntries(GROUPS.map(({ id }) => [id, readPercent(form.elements[id])]));
    const total = Object.values(split).reduce((sum, percent) => sum + percent, 0);
    if (total !== 100) throw new UserError(`These add up to ${total}%, not 100%.`, 'need');
    await saveMonth({ split });
  },
});

export const openPaydayForm = createSheet('payday', {
  fill() {
    const month = currentMonth();
    byId('payday-date').value = paydayOf(month);
    byId('payday-usual').textContent = `Use the usual date, ${formatWeekday(usualPayday(month.start))}`;
    byId('payday-usual').hidden = month.nextPayday === null || month.nextPayday === undefined;
  },
  async submit(form, button) {
    if (button === 'usual') return saveMonth({ nextPayday: null });
    const nextPayday = form.elements.date.value;
    if (!isIsoDay(nextPayday)) throw new UserError('Choose a date.', 'date');
    if (nextPayday <= currentMonth().start) throw new UserError('Choose a date after this month started.', 'date');
    return saveMonth({ nextPayday });
  },
});

let editingTag = null;

async function deleteTag() {
  if (state.entries.some((entry) => entry.tagId === editingTag.id)) {
    throw new UserError('Items this month use this category. Move them to another category first.');
  }
  const tags = currentMonth().tags.filter((tag) => tag.id !== editingTag.id);
  if (tags.length === 0) throw new UserError('Keep at least one category.');
  await saveMonth({ tags });
}

function readTag({ name, group, limit }) {
  const tag = {
    id: editingTag?.id ?? state.store.newId(),
    name: requireName(name.value),
    group: group.value,
    limit: limit.value.trim() ? parseAmount(limit.value) : null,
  };
  const isTaken = currentMonth().tags.some(
    (other) => other.id !== tag.id && other.name.toLowerCase() === tag.name.toLowerCase(),
  );
  if (isTaken) throw new UserError('You already have a category with that name.', 'name');
  return tag;
}

export const openTagForm = createSheet('tag', {
  fill({ tagId = null }) {
    editingTag = findTag(tagId);
    const { name, group, limit } = byId('tag-sheet').querySelector('form').elements;
    byId('tag-title').textContent = editingTag ? 'Edit category' : 'Add category';
    byId('tag-delete').hidden = !editingTag;
    name.value = editingTag?.name ?? '';
    group.value = editingTag?.group ?? 'need';
    limit.value = editingTag?.limit ? toInputText(editingTag.limit) : '';
  },
  async submit(form, button) {
    if (button === 'delete') return deleteTag();
    const tag = readTag(form.elements);
    const { tags } = currentMonth();
    await saveMonth({ tags: editingTag ? tags.map((other) => (other.id === tag.id ? tag : other)) : [...tags, tag] });
    return false;
  },
});
