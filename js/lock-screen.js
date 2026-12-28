/** The screen that asks for a fingerprint or PIN, and the steps to set the lock up. */
import { byId, h, icon } from './dom.js';
import { UserError, messageFor } from './errors.js';
import { checkFingerprint } from './fingerprint.js';
import { ask } from './forms/sheet.js';
import { log } from './log.js';
import { PIN_LENGTH, checkPin, createLock, waitLeft } from './lock.js';
import { EASE_OUT, buzz, prefersStill } from './motion/motion.js';
import { litOutline } from './scene/moon-shape.js';

const FORGOT = {
  title: 'Forgot your PIN?',
  message: 'A PIN cannot be recovered. You can erase everything in the app, then restore your last backup file.',
  options: [{ label: 'Erase everything', value: 'erase' }],
};

export class LockScreen {
  #store;
  #dialog = byId('lock');
  #isOpen = false;
  #canCancel = false;
  #pin = '';
  #isPadBlocked = () => false;
  #countdown;
  #answer = null; // Resolves the input the current step waits for.

  constructor(store) {
    this.#store = store;
    this.#buildKeys();
    this.#dialog.addEventListener('keydown', ({ key }) => {
      if (/^\d$/.test(key)) this.#type(key);
      if (key === 'Backspace') this.#erase();
    });
    this.#dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      if (this.#canCancel) this.#give({ type: 'cancel' });
    });
    // The phone's back button can close a dialog even when "cancel" is refused.
    this.#dialog.addEventListener('close', () => { if (this.#isOpen) this.#dialog.showModal(); });
    for (const type of ['fingerprint', 'pin-instead', 'cancel', 'forgot']) {
      byId(`lock-${type}`).addEventListener('click', () => this.#give({ type }));
    }
  }

  /** Asks for the fingerprint first, then the PIN. Resolves to false only if it was cancelled. */
  async unlock({ canCancel = false } = {}) {
    let lock = await this.#store.readSetting('lock');
    if (!lock) return true;
    this.#open(canCancel);
    let usesFingerprint = lock.credentialId !== null;
    let message = '';
    try {
      for (;;) {
        if (usesFingerprint) {
          const { isOwner, input } = await this.#askFingerprint(lock.credentialId);
          if (isOwner) return true;
          if (input?.type === 'cancel') return false;
          message = input ? '' : 'Fingerprint not confirmed. Try again or type your PIN.';
        }
        this.#showPad({ title: 'Type your PIN', message, lock });
        const input = await this.#nextInput();
        usesFingerprint = input.type === 'fingerprint';
        message = '';
        if (input.type === 'cancel') return false;
        if (input.type === 'forgot') await this.#offerErase();
        if (input.type !== 'pin') continue;

        const result = await checkPin(lock, input.pin);
        lock = result.lock;
        await this.#store.saveSetting('lock', lock);
        if (result.isCorrect) return true;
        log.warn('wrong_pin', { failures: lock.failures });
        message = 'Wrong PIN. Try again.';
        this.#shake();
      }
    } finally {
      this.#close();
    }
  }

  /** Asks for a new PIN twice. Resolves to the new lock, or null if cancelled. */
  async chooseLock(credentialId = null) {
    this.#open(true);
    let message = '';
    try {
      for (;;) {
        this.#showPad({ title: `Choose a ${PIN_LENGTH}-digit PIN`, message });
        const first = await this.#nextInput();
        if (first.type === 'cancel') return null;
        this.#showPad({ title: 'Type it again' });
        const second = await this.#nextInput();
        if (second.type === 'cancel') return null;
        try {
          if (first.pin !== second.pin) throw new UserError('Those two did not match. Start again.');
          return await createLock(first.pin, credentialId);
        } catch (error) {
          message = messageFor(error);
        }
      }
    } finally {
      this.#close();
    }
  }

  /** Stops a step that can be cancelled, so that the app can lock itself over it. */
  interrupt() {
    if (this.#isOpen && this.#canCancel) this.#give({ type: 'cancel' });
  }

  /** Resolves with isOwner once the phone answers, or with the input if the person tapped something first. */
  async #askFingerprint(credentialId) {
    this.#dialog.classList.remove('is-pad');
    const stop = new AbortController();
    const skipped = this.#nextInput().then((input) => {
      stop.abort();
      return { isOwner: false, input };
    });
    const checked = checkFingerprint(credentialId, stop.signal).then((isOwner) => ({ isOwner }));
    return Promise.race([checked, skipped]);
  }

  async #offerErase() {
    if (await ask(FORGOT) !== 'erase') return;
    await this.#store.eraseEverything();
    location.reload();
  }

  #open(canCancel) {
    this.#canCancel = canCancel;
    this.#isOpen = true;
    byId('lock-cancel').hidden = !canCancel;
    this.#dialog.showModal();
  }

  #close() {
    clearTimeout(this.#countdown);
    this.#isOpen = false;
    this.#pin = '';
    this.#dialog.close();
  }

  /** lock is given when a saved PIN is asked for, and left out while choosing a new one. */
  #showPad({ title, message = '', lock = null }) {
    this.#pin = '';
    this.#isPadBlocked = () => lock !== null && waitLeft(lock) > 0;
    this.#dialog.classList.add('is-pad');
    byId('lock-title').textContent = title;
    byId('lock-title').focus(); // The button that had the focus may be gone now.
    byId('lock-fingerprint').hidden = !lock?.credentialId;
    byId('lock-forgot').hidden = !lock;
    this.#drawDots();
    this.#drawMessage(message, lock);
  }

  #drawMessage(message, lock) {
    clearTimeout(this.#countdown);
    const seconds = lock ? Math.ceil(waitLeft(lock) / 1000) : 0;
    byId('lock-message').textContent = seconds > 0 ? `Too many wrong PINs. Wait ${seconds} seconds.` : message;
    if (seconds > 0) this.#countdown = setTimeout(() => this.#drawMessage('', lock), 1000);
  }

  #drawDots() {
    byId('lock-dots').setAttribute('aria-label', `${this.#pin.length} of ${PIN_LENGTH} digits`);
    byId('lock-moon').setAttribute('d', litOutline(this.#pin.length / PIN_LENGTH));
    byId('lock-dots').replaceChildren(
      ...Array.from({ length: PIN_LENGTH }, (_, i) => h('i', { class: i < this.#pin.length && 'is-filled' })),
    );
  }

  #shake() {
    buzz([30, 50, 30]);
    if (prefersStill()) return;
    const steps = ['none', 'translateX(-14px)', 'translateX(11px)', 'translateX(-7px)', 'translateX(4px)', 'none'];
    byId('lock-dots').animate({ transform: steps }, { duration: 420, easing: EASE_OUT });
  }

  #buildKeys() {
    const digit = (value) => h('button', { type: 'button', onclick: () => this.#type(value) }, value);
    byId('lock-keys').replaceChildren(
      ...'123456789'.split('').map(digit),
      h('span'),
      digit('0'),
      h('button', { type: 'button', 'aria-label': 'Erase the last digit', onclick: () => this.#erase() }, icon('M8 5h12v14H8l-5-7zM11 9l5 6M16 9l-5 6')),
    );
  }

  #type(value) {
    if (!this.#dialog.classList.contains('is-pad') || this.#pin.length >= PIN_LENGTH || this.#isPadBlocked()) return;
    this.#pin += value;
    buzz(8);
    this.#drawDots();
    if (this.#pin.length === PIN_LENGTH) this.#give({ type: 'pin', pin: this.#pin });
  }

  #erase() {
    if (this.#pin.length >= PIN_LENGTH) return; // Being checked.
    this.#pin = this.#pin.slice(0, -1);
    this.#drawDots();
  }

  #nextInput() {
    return new Promise((resolve) => { this.#answer = resolve; });
  }

  #give(input) {
    this.#answer?.(input);
    this.#answer = null;
  }
}
