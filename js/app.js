/** Connects the saved data to the views and the forms. */
import { deleteMonth, setPaid } from './actions.js';
import { AppLock } from './app-lock.js';
import { MAX_BACKUP_BYTES, readBackup, toBackup } from './backup.js';
import { groupName, summarize } from './budget.js';
import { formatMonth, today } from './dates.js';
import {
  canInstall, install, lastBackup, protectStorage, rememberBackup, saveFile, startOfflineSupport, watchInstallPrompt,
} from './device.js';
import { byId, h, keepFocus, showStickyToast, showToast } from './dom.js';
import { UserError, messageFor } from './errors.js';
import { toCsv } from './export.js';
import { deleteWithUndo, openEntryForm } from './forms/entry-form.js';
import { createMonthForm } from './forms/month-form.js';
import { openPaydayForm, openSplitForm, openTagForm } from './forms/setup-forms.js';
import { ask } from './forms/sheet.js';
import { endIntro, finishIntro, startIntro } from './intro.js';
import { log, trackUncaughtErrors } from './log.js';
import { moveRows } from './motion/flip.js';
import { buzz } from './motion/motion.js';
import { moveToScreen } from './motion/screens.js';
import { Scene } from './scene/scene.js';
import { currentMonth, isLatest, latestMonth, neighbourMonth, state } from './state.js';
import { Store } from './store.js';
import { renderCompare } from './views/compare.js';
import { renderHome, renderHomeHeader, renderScreenHeader } from './views/home.js';
import { renderAdded, renderFixed } from './views/lists.js';
import { renderSetup } from './views/setup.js';

const TITLES = { fixed: 'Fixed', added: 'Added', compare: 'Compare', setup: 'Setup' };
const ADD_LINK = /^#add(?:-([\w-]+))?$/; // "#add" or "#add-food", used by the Home screen shortcuts.

let stopWatchingEntries = null;
let watchedMonthId = null;
let stopWatchingAll = null;
let appLock = null;
let scene = null;
let drawnScreen = null; // The month and view that are on screen now.

function showNotice(text) {
  byId('notice').textContent = text;
  byId('notice').hidden = !text;
}

/** Runs a change started by a tap, and reports a failure to the person. */
async function attempt(event, change) {
  try {
    await change();
  } catch (error) {
    log.error(event, error);
    showToast(messageFor(error));
    render(); // Puts any control that was tapped back to its saved value.
  }
}

function reportReadFailure() {
  endIntro();
  showNotice('Your saved data could not be opened. Close the app and open it again.');
}

/** Comparing needs every month's items, so they are read only while that view is open. */
function watchAllEntries(isNeeded) {
  if (isNeeded === Boolean(stopWatchingAll)) return;
  stopWatchingAll?.();
  stopWatchingAll = isNeeded ? state.store.watchEntries(null, (entries) => {
    state.allEntries = entries;
    render();
  }, reportReadFailure) : null;
}

function go(view) {
  moveToScreen(state.view, view, () => {
    state.view = view;
    watchAllEntries(view === 'compare');
    render();
    scrollTo(0, 0);
  });
}

/** Tapping a bubble shows what was taken from that group. */
function openGroup(groupId) {
  byId('added-search').value = groupName(groupId);
  go('added');
}

/** The bottom button always opens the whole list. */
function goFromNav(view) {
  byId('added-search').value = '';
  go(view);
}

/** Opens the add form when the app was started from a Home screen shortcut. */
function followAddLink() {
  const match = ADD_LINK.exec(location.hash);
  if (!match || !state.entriesReady || document.querySelector('dialog[open]')) return;
  history.replaceState(null, '', location.pathname); // So that the same shortcut works again.
  openEntryForm({ tagId: match[1] ?? null });
}

function showMonth(monthId) {
  state.monthId = monthId;
  if (watchedMonthId === monthId) return;
  stopWatchingEntries?.();
  watchedMonthId = monthId;
  state.entries = [];
  state.entriesReady = false;
  stopWatchingEntries = monthId && state.store.watchEntries(monthId, (entries) => {
    state.entries = entries;
    state.entriesReady = true;
    render();
    followAddLink();
  }, reportReadFailure);
}

const openMonthForm = createMonthForm((monthId) => {
  state.view = 'home';
  state.monthId = monthId;
  if (!currentMonth()) return; // The months listener shows it as soon as it is read.
  showMonth(monthId);
  render();
});

const copyText = (text) => attempt('copy_failed', async () => {
  await navigator.clipboard.writeText(text);
  showToast('Copied.');
});

const exportAll = () => attempt('export_failed', async () => {
  const { months, entries } = await state.store.readEverything();
  saveFile(`duit-bulan-${today()}.csv`, toCsv(months, entries), 'text/csv');
});

const saveBackup = () => attempt('backup_failed', async () => {
  saveFile(`duit-bulan-backup-${today()}.json`, toBackup(await state.store.readEverything()), 'application/json');
  rememberBackup(today());
  log.info('backup_saved');
  render();
});

const chooseBackup = () => byId('backup-file').click();

async function readBackupFile(file) {
  if (file.size > MAX_BACKUP_BYTES) throw new UserError('That file is too large to be a backup.');
  return readBackup(await file.text());
}

const restoreBackup = (file) => attempt('restore_failed', async () => {
  const data = await readBackupFile(file);
  const isEmpty = state.months.length === 0;
  const answer = isEmpty || await ask({
    title: 'Replace what is on this phone?',
    message: `The backup has ${data.months.length} months and ${data.entries.length} items. Everything in the app now is replaced.`,
    options: [{ label: 'Replace with the backup', value: true }],
  });
  if (!answer) return;
  await state.store.replaceEverything(data);
  log.info('backup_restored', { entries: data.entries.length });
  showToast(`Restored ${data.entries.length} items.`);
});

async function removeMonth() {
  const month = currentMonth();
  const answer = await ask({
    title: 'Delete this month?',
    message: `${formatMonth(month)} and its ${state.entries.length} items will be gone for good.`,
    options: [{ label: 'Delete month', value: 'delete' }],
  });
  if (answer) await attempt('month_delete_failed', () => deleteMonth(state.store, month, neighbourMonth(-1)));
}

const togglePaid = (entry, paid) => attempt('paid_failed', () => {
  buzz();
  return setPaid(state.store, currentMonth(), entry, paid);
});

const deleteAdded = (entry) => attempt('delete_failed', () => deleteWithUndo(entry));

function chooseCompareTag(tagId) {
  state.compareTagId = tagId;
  render();
}

const lockActions = {
  turnOn: () => attempt('lock_failed', () => appLock.turnOn()),
  turnOff: () => attempt('lock_failed', () => appLock.turnOff()),
  changePin: () => attempt('lock_failed', () => appLock.changePin()),
  addFingerprint: () => attempt('lock_failed', () => appLock.addFingerprint()),
};

const installApp = () => attempt('install_failed', async () => {
  await install();
  render();
});

function renderFirstRun() {
  document.body.dataset.screen = 'first';
  byId('month-name').textContent = 'No month yet';
  byId('summary').replaceChildren(
    h('h1', {}, 'Start with your salary'),
    h('p', {}, 'Fixed bills come off first, and you split the rest.'));
  byId('view-home').replaceChildren(h('div', { class: 'buttons' },
    h('button', { type: 'button', class: 'primary', onclick: () => openMonthForm() }, 'Start a month'),
    h('button', { type: 'button', onclick: chooseBackup }, 'Restore a backup'),
    canInstall() && h('button', { type: 'button', onclick: installApp }, 'Install app')));
}

function renderViews(month) {
  const summary = summarize(month, state.entries);
  const context = {
    month,
    summary,
    entries: state.entries,
    bills: state.bills,
    isLatest: isLatest(),
    canInstall: canInstall(),
    lastBackup: lastBackup(),
    isProtected: state.isProtected,
    query: byId('added-search').value,
    openEntry: openEntryForm,
    openSplit: openSplitForm,
    openTag: openTagForm,
    openPayday: openPaydayForm,
    months: state.months,
    allEntries: state.allEntries,
    compareTagId: state.compareTagId,
    lockStatus: appLock.status,
    lockActions,
    chooseCompareTag,
    go,
    startMonth: () => openMonthForm(),
    install: installApp,
    togglePaid, deleteAdded, exportAll, saveBackup, chooseBackup, removeMonth, copyText,
  };
  byId('month-name').textContent = formatMonth(month);
  const isHome = state.view === 'home';
  document.body.dataset.screen = isHome ? 'home' : 'inner';
  byId('summary').replaceChildren(...(isHome ? renderHomeHeader(context) : renderScreenHeader(TITLES[state.view], summary)));
  scene.show(month, summary);
  byId('view-home').replaceChildren(...renderHome(context));
  byId('view-fixed').replaceChildren(...renderFixed(context));
  byId('added-list').replaceChildren(...renderAdded(context));
  byId('view-setup').replaceChildren(...renderSetup(context));
  if (state.view === 'compare') byId('view-compare').replaceChildren(...renderCompare(context));
}

function render() {
  if (!state.monthsReady) return;
  const month = currentMonth();
  const view = month ? state.view : 'home';
  const tab = view === 'compare' ? 'home' : view;
  document.querySelectorAll('[data-view]').forEach((section) => { section.hidden = section.dataset.view !== view; });
  document.querySelectorAll('[data-go]').forEach((button) => {
    button.disabled = !month;
    if (button.dataset.go === tab) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  document.querySelector('nav').dataset.tab = tab;
  byId('add').disabled = !state.entriesReady;
  byId('month-older').disabled = !neighbourMonth(-1);
  byId('month-newer').disabled = !month || !neighbourMonth(1);
  if (month && !state.entriesReady) return; // Drawn as soon as the items are read.
  const screen = month && `${month.id} ${view}`;
  document.querySelector('main').classList.toggle('is-fresh', screen !== drawnScreen); // Lets its bars grow once.
  if (month) moveRows(() => keepFocus(() => renderViews(month)), screen === drawnScreen);
  else renderFirstRun();
  drawnScreen = screen;
  finishIntro().then(() => scene.start());
}

function receiveMonths(months) {
  state.months = months;
  state.monthsReady = true;
  showMonth(currentMonth()?.id ?? latestMonth()?.id ?? null);
  render();
}

function bindControls() {
  document.querySelectorAll('[data-go]').forEach((button) => {
    button.addEventListener('click', () => goFromNav(button.dataset.go));
  });
  byId('add').addEventListener('click', () => openEntryForm());
  byId('added-search').addEventListener('input', render);
  addEventListener('hashchange', followAddLink);
  byId('backup-file').addEventListener('change', ({ target }) => {
    const [file] = target.files;
    target.value = ''; // So that choosing the same file again still counts as a change.
    if (file) restoreBackup(file);
  });
  for (const [id, offset] of [['month-older', -1], ['month-newer', 1]]) {
    byId(id).addEventListener('click', () => {
      showMonth(neighbourMonth(offset).id);
      render();
    });
  }
}

async function start() {
  trackUncaughtErrors();
  startIntro();
  scene = new Scene({ onOpenGroup: openGroup });
  bindControls();
  watchInstallPrompt(render);
  startOfflineSupport((apply) => showStickyToast('A new version is ready.', { label: 'Update', run: apply }));

  state.store = await Store.connect();
  appLock = new AppLock(state.store, () => {
    render();
    followAddLink();
  });
  await appLock.unlock(); // Nothing is read or drawn before this.
  state.store.watchBills((bills) => {
    state.bills = bills;
    render();
  }, reportReadFailure);
  state.store.watchMonths(receiveMonths, reportReadFailure);
  state.isProtected = await protectStorage();
  render();
}

start().catch((error) => {
  log.error('start_failed', error);
  reportReadFailure();
});
