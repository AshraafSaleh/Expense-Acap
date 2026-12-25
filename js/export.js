import { groupName } from './budget.js';

const HEADER = ['Month start', 'Date', 'Type', 'Category', 'Group', 'Name', 'Amount (RM)', 'Paid'];
const LOOKS_LIKE_FORMULA = /^[=+\-@\t\r]/;

/** Quotes a cell, and stops a spreadsheet from running a typed name as a formula. */
function cell(value) {
  const text = String(value);
  const safe = LOOKS_LIKE_FORMULA.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function toCsv(months, entries) {
  const tagNames = new Map(
    months.flatMap((month) => month.tags.map((tag) => [`${month.id}/${tag.id}`, tag.name])),
  );
  const rows = [...entries]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((entry) => [
      entry.monthId,
      entry.date,
      entry.kind,
      tagNames.get(`${entry.monthId}/${entry.tagId}`) ?? '',
      groupName(entry.group),
      entry.name,
      (entry.amount / 100).toFixed(2),
      entry.paid ? 'yes' : 'no',
    ]);
  const byteOrderMark = '\uFEFF'; // Lets Excel read accented letters correctly.
  return byteOrderMark + [HEADER, ...rows].map((row) => row.map(cell).join(',')).join('\r\n');
}
