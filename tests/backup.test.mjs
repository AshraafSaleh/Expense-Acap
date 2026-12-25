import assert from 'node:assert/strict';
import test from 'node:test';
import { readBackup, toBackup } from '../js/backup.js';
import { DEFAULT_SPLIT, DEFAULT_TAGS } from '../js/budget.js';

const data = {
  months: [{ id: '2030-01-05', start: '2030-01-05', end: null, split: { ...DEFAULT_SPLIT }, tags: DEFAULT_TAGS.map((tag) => ({ ...tag })) }],
  bills: [{ id: 'rent', name: 'Rent', amount: 50_000 }],
  entries: [{ id: 'e1', monthId: '2030-01-05', kind: 'fixed', name: 'Rent', amount: 50_000, date: '2030-01-05', paid: false, group: null, tagId: null, billId: 'rent', createdAt: 1 }],
};
const damaged = (change) => {
  const copy = JSON.parse(toBackup(data));
  change(copy);
  return JSON.stringify(copy);
};

test('a backup restores exactly what was saved', () => assert.deepEqual(readBackup(toBackup(data)), data));

test('a wrong or damaged file is refused', () => {
  const files = [
    'not json', '{}', 'null',
    damaged((file) => { file.format = 99; }),
    damaged((file) => { delete file.bills; }),
    damaged((file) => { file.entries[0].amount = -5; }),
    damaged((file) => { file.entries[0].monthId = 'missing'; }),
    damaged((file) => { file.months[0].tags = []; }),
  ];
  for (const file of files) assert.throws(() => readBackup(file), { name: 'UserError' });
});

test('unknown fields in a file are dropped', () => {
  const file = damaged((copy) => { copy.entries[0].extra = 'x'; });
  assert.equal('extra' in readBackup(file).entries[0], false);
});
