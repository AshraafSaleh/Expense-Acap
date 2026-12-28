/** Decides when the app is locked, and changes the lock's settings. */
import { byId } from './dom.js';
import { UserError } from './errors.js';
import { hasFingerprintReader, linkFingerprint } from './fingerprint.js';
import { ask } from './forms/sheet.js';
import { LockScreen } from './lock-screen.js';
import { log } from './log.js';

const LOCK_AFTER_MS = 60_000; // Time in the background, long enough to pick a file or answer a message.

const USE_FINGERPRINT = {
  title: 'Unlock with your fingerprint?',
  message: 'Your phone checks the finger. The PIN stays as the backup.',
  options: [{ label: 'Use fingerprint', value: true, style: 'primary' }],
  cancelLabel: 'PIN only',
};

export class AppLock {
  #store;
  #screen;
  #onChange;
  #hiddenSince = null;
  #isUnlocking = false;
  status = { isOn: false, hasFingerprint: false };

  constructor(store, onChange) {
    this.#store = store;
    this.#screen = new LockScreen(store);
    this.#onChange = onChange;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.#leave();
      else this.#comeBack();
    });
  }

  async unlock() {
    await this.#readStatus();
    if (!this.status.isOn || this.#isUnlocking) return;
    this.#isUnlocking = true;
    this.#conceal(true);
    try {
      byId('confirm-sheet').close();
      this.#screen.interrupt();
      await this.#screen.unlock();
    } finally {
      this.#isUnlocking = false;
    }
    this.#conceal(false);
  }

  async turnOn() {
    const lock = await this.#screen.chooseLock();
    if (!lock) return;
    await this.#save(lock);
    log.info('lock_turned_on');
    if (await hasFingerprintReader() && await ask(USE_FINGERPRINT)) await this.#link();
  }

  async changePin() {
    if (!await this.#screen.unlock({ canCancel: true })) return;
    const { credentialId } = await this.#store.readSetting('lock');
    const lock = await this.#screen.chooseLock(credentialId);
    if (lock) await this.#save(lock);
  }

  async addFingerprint() {
    if (!await hasFingerprintReader()) {
      throw new UserError('Your phone has no fingerprint set up. Add one in Android settings first.');
    }
    await this.#link();
  }

  async turnOff() {
    if (!await this.#screen.unlock({ canCancel: true })) return;
    await this.#save(null);
    log.info('lock_turned_off');
  }

  async #link() {
    let credentialId;
    try {
      credentialId = await linkFingerprint();
    } catch (error) {
      log.error('fingerprint_link_failed', error);
      throw new UserError('Fingerprint was not added. Your PIN still works. Try again in Setup.');
    }
    await this.#save({ ...await this.#store.readSetting('lock'), credentialId });
  }

  async #save(lock) {
    await this.#store.saveSetting('lock', lock);
    await this.#readStatus();
    this.#onChange();
  }

  async #readStatus() {
    const lock = await this.#store.readSetting('lock');
    this.status = { isOn: Boolean(lock), hasFingerprint: Boolean(lock?.credentialId) };
  }

  /** Hides everything, so nothing shows for a moment when the app comes back. */
  #conceal(isConcealed) {
    document.body.classList.toggle('is-concealed', isConcealed);
  }

  #leave() {
    if (!this.status.isOn || this.#isUnlocking) return;
    this.#hiddenSince = Date.now();
    this.#conceal(true);
  }

  async #comeBack() {
    if (this.#hiddenSince === null) return;
    const wasAwayLong = Date.now() - this.#hiddenSince > LOCK_AFTER_MS;
    this.#hiddenSince = null;
    if (wasAwayLong) {
      await this.unlock();
      this.#onChange();
    } else {
      this.#conceal(false);
    }
  }
}
