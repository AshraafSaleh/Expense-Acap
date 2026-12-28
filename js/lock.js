/**
 * PIN rules for the app lock. Only a slow, salted hash of the PIN is kept, never the PIN.
 * The lock keeps out someone holding the unlocked phone. The saved data itself is not encrypted.
 */
import { UserError } from './errors.js';

export const PIN_LENGTH = 6;
const HASH_ITERATIONS = 600_000;
const FREE_ATTEMPTS = 5;
const FIRST_WAIT_MS = 30_000;
const LONGEST_WAIT_MS = 15 * 60_000;

async function hashPin(pin, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return new Uint8Array(bits);
}

const isSame = (a, b) => a.length === b.length && a.reduce((difference, byte, i) => difference | (byte ^ b[i]), 0) === 0;

/** Refuses the PINs that people try first: one digit repeated, or digits in a row. */
function requireStrongPin(pin) {
  const steps = [...pin].slice(1).map((digit, i) => Number(digit) - Number(pin[i]));
  const isPattern = [0, 1, -1].some((step) => steps.every((value) => value === step));
  if (isPattern) throw new UserError('That PIN is too easy to guess. Choose another.');
}

export async function createLock(pin, credentialId = null) {
  requireStrongPin(pin);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await hashPin(pin, salt, HASH_ITERATIONS);
  return { salt, hash, iterations: HASH_ITERATIONS, credentialId, failures: 0, waitUntil: 0 };
}

export const waitLeft = (lock, now = Date.now()) => Math.max(0, lock.waitUntil - now);

/** No wait for the first tries, then a wait that doubles with each wrong PIN. */
function waitAfter(failures) {
  if (failures < FREE_ATTEMPTS) return 0;
  return Math.min(LONGEST_WAIT_MS, FIRST_WAIT_MS * 2 ** (failures - FREE_ATTEMPTS));
}

/** Returns whether the PIN is right, and the lock to save with its count of wrong tries. */
export async function checkPin(lock, pin, now = Date.now()) {
  if (waitLeft(lock, now) > 0) return { isCorrect: false, lock };
  const isCorrect = isSame(await hashPin(pin, lock.salt, lock.iterations), lock.hash);
  const failures = isCorrect ? 0 : lock.failures + 1;
  const wait = waitAfter(failures);
  return { isCorrect, lock: { ...lock, failures, waitUntil: wait ? now + wait : 0 } };
}
