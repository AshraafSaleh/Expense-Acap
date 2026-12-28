import assert from 'node:assert/strict';
import test from 'node:test';
import { paydayOf, usualPayday } from '../js/payday.js';

test('salary comes on the 25th, or the last working day before it', () => {
  const expected = {
    '2026-12-25': '2027-01-25', // Monday
    '2027-03-25': '2027-04-23', // The 25th is a Sunday.
    '2027-08-25': '2027-09-24', // The 25th is a Saturday.
    '2027-11-25': '2027-12-24', // Christmas on a Saturday.
    '2028-11-24': '2028-12-22', // Christmas on a Monday, so back past the weekend.
  };
  for (const [start, payday] of Object.entries(expected)) assert.equal(usualPayday(start), payday, start);
});

test('a salary paid early or late does not end its own month', () => {
  assert.equal(usualPayday('2026-05-22'), '2026-06-25');
  assert.equal(usualPayday('2027-04-23'), '2027-05-25');
  assert.equal(usualPayday('2027-01-28'), '2027-02-25');
});

test('a month started between paydays ends on the next one', () => {
  assert.equal(usualPayday('2027-06-05'), '2027-06-25');
  assert.equal(usualPayday('2026-12-31'), '2027-01-25');
});

test('a date chosen for the month wins', () => {
  assert.equal(paydayOf({ start: '2026-12-25', nextPayday: '2027-01-22' }), '2027-01-22');
  assert.equal(paydayOf({ start: '2026-12-25', nextPayday: null }), '2027-01-25');
});
