import assert from 'node:assert/strict';
import test from 'node:test';
import { checkPin, createLock, waitLeft } from '../js/lock.js';

const NOW = 1_000_000;

test('only the right PIN opens the lock, and the PIN is not kept', async () => {
  const lock = await createLock('280194');
  assert.equal((await checkPin(lock, '280194', NOW)).isCorrect, true);
  assert.equal((await checkPin(lock, '280195', NOW)).isCorrect, false);
  assert.equal(JSON.stringify(lock).includes('280194'), false);
});

test('easy PINs are refused', async () => {
  for (const pin of ['111111', '123456', '987654']) await assert.rejects(createLock(pin), { name: 'UserError' }, pin);
});

test('five wrong PINs start a wait that doubles, and even the right PIN waits', async () => {
  let lock = await createLock('280194');
  for (let i = 0; i < 5; i += 1) ({ lock } = await checkPin(lock, '000001', NOW));
  assert.equal(waitLeft(lock, NOW), 30_000);
  assert.equal((await checkPin(lock, '280194', NOW)).isCorrect, false);
  ({ lock } = await checkPin(lock, '000001', NOW + 30_000));
  assert.equal(waitLeft(lock, NOW + 30_000), 60_000);
  const opened = await checkPin(lock, '280194', NOW + 90_000);
  assert.deepEqual([opened.isCorrect, opened.lock.failures], [true, 0]);
});
