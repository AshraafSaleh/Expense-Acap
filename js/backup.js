/** Backup files: writing them, and checking one before it replaces anything. */
import { GROUPS, KIND } from './budget.js';
import { isIsoDay } from './dates.js';
import { UserError } from './errors.js';

const APP = 'duit-bulan';
const FORMAT = 1;
export const MAX_BACKUP_BYTES = 20_000_000;

const GROUP_IDS = GROUPS.map((group) => group.id);
const KINDS = Object.values(KIND);

const isText = (value) => typeof value === 'string' && value.length > 0 && value.length <= 200;
const isOptionalText = (value) => value === null || isText(value);
const isOptionalDay = (value) => value === undefined || value === null || isIsoDay(value);
const isAmount = (value) => Number.isSafeInteger(value) && value >= 0;
const isPercent = (value) => Number.isInteger(value) && value >= 0 && value <= 100;

const isTag = (tag) => isText(tag?.id) && isText(tag.name) && GROUP_IDS.includes(tag.group)
  && (tag.limit === null || isAmount(tag.limit));

const isValid = {
  months: (month) => isText(month?.id) && isIsoDay(month.start) && (month.end === null || isIsoDay(month.end))
    && isOptionalDay(month.nextPayday)
    && GROUP_IDS.every((id) => isPercent(month.split?.[id])) && Array.isArray(month.tags)
    && month.tags.length > 0 && month.tags.every(isTag),
  bills: (bill) => isText(bill?.id) && isText(bill.name) && isAmount(bill.amount),
  entries: (entry) => isText(entry?.id) && isText(entry.monthId) && KINDS.includes(entry.kind)
    && isText(entry.name) && isAmount(entry.amount) && isIsoDay(entry.date) && typeof entry.paid === 'boolean'
    && isOptionalText(entry.tagId) && isOptionalText(entry.billId)
    && (entry.group === null || GROUP_IDS.includes(entry.group)),
};

/** Copies only the known fields, so nothing else in a file reaches the database. */
const pick = {
  months: ({ id, start, end, nextPayday = null, split, tags }) => ({
    id, start, end, nextPayday,
    split: { need: split.need, want: split.want, save: split.save },
    tags: tags.map(({ id: tagId, name, group, limit }) => ({ id: tagId, name, group, limit })),
  }),
  bills: ({ id, name, amount }) => ({ id, name, amount }),
  entries: ({ id, monthId, kind, name, amount, date, paid, group, tagId, billId, createdAt }) => ({
    id, monthId, kind, name, amount, date, paid, group, tagId, billId, createdAt: Number(createdAt) || 0,
  }),
};

export const toBackup = (data, now = new Date()) => JSON.stringify({
  app: APP, format: FORMAT, savedAt: now.toISOString(), ...data,
}, null, 1);

function parse(text) {
  try {
    return JSON.parse(text);
  } catch {
    throw new UserError('That file is not a Duit bulan backup.');
  }
}

export function readBackup(text) {
  const file = parse(text);
  if (file?.app !== APP) throw new UserError('That file is not a Duit bulan backup.');
  if (file.format !== FORMAT) throw new UserError('That backup is from a newer version of the app.');

  const data = {};
  for (const [collection, check] of Object.entries(isValid)) {
    const records = file[collection];
    if (!Array.isArray(records) || !records.every(check)) {
      throw new UserError('That backup is damaged. Nothing was changed.');
    }
    data[collection] = records.map(pick[collection]);
  }
  const monthIds = new Set(data.months.map((month) => month.id));
  if (!data.entries.every((entry) => monthIds.has(entry.monthId))) {
    throw new UserError('That backup is damaged. Nothing was changed.');
  }
  return data;
}
