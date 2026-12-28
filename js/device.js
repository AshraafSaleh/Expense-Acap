/** Everything the app asks of the phone: installing, files, updates and storage protection. */
import { log } from './log.js';

const LAST_BACKUP_KEY = 'duit.lastBackup';
let installPrompt = null;

export const canInstall = () => installPrompt !== null;

export function watchInstallPrompt(onChange) {
  addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installPrompt = event;
    onChange();
  });
  addEventListener('appinstalled', () => {
    installPrompt = null;
    log.info('app_installed');
    onChange();
  });
}

export async function install() {
  const prompt = installPrompt;
  installPrompt = null; // A prompt can be shown only once.
  await prompt.prompt();
}

/** Asks the browser not to clear the data when the phone runs low on space, and returns its answer. */
export async function protectStorage() {
  const isProtected = (await navigator.storage?.persist?.()) ?? false;
  log.info('storage_checked', { isProtected });
  return isProtected;
}

export function saveFile(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function rememberBackup(isoDay) {
  try {
    localStorage.setItem(LAST_BACKUP_KEY, isoDay);
  } catch (error) {
    log.error('backup_date_not_kept', error);
  }
}

export function lastBackup() {
  try {
    return localStorage.getItem(LAST_BACKUP_KEY);
  } catch {
    return null;
  }
}

/** Installs the offline copy, and calls onUpdate(apply) when a newer version is ready. */
export async function startOfflineSupport(onUpdate) {
  if (!('serviceWorker' in navigator)) return;
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) location.reload();
  });
  try {
    const registration = await navigator.serviceWorker.register('./sw.js');
    const offer = (worker) => {
      if (worker?.state === 'installed' && navigator.serviceWorker.controller) {
        onUpdate(() => worker.postMessage('activate'));
      }
    };
    const follow = (worker) => worker?.addEventListener('statechange', () => offer(worker));
    offer(registration.waiting);
    follow(registration.installing); // An update can start before this line runs.
    registration.addEventListener('updatefound', () => follow(registration.installing));

    const checkForUpdate = () => registration.update().catch(() => {}); // Fails when offline, which is fine.
    checkForUpdate();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') checkForUpdate();
    });
  } catch (error) {
    log.error('offline_support_failed', error);
  }
}
