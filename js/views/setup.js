import { groupName, GROUPS } from '../budget.js';
import { formatDay, formatWeekday } from '../dates.js';
import { h } from '../dom.js';
import { log } from '../log.js';
import { formatNumber } from '../money.js';
import { paydayOf } from '../payday.js';
import { block, row } from './parts.js';

const button = (label, onclick, className = null) => h('button', {
  type: 'button', class: className, 'data-key': label, onclick,
}, label);

function activityLog(copyText) {
  return h('details', {},
    h('summary', {}, 'Activity log'),
    h('p', { class: 'hint' }, 'Errors and changes on this device. No names or amounts are kept here.'),
    h('pre', { tabindex: '0' }, log.asText() || 'Nothing logged yet.'),
    button('Copy log', () => copyText(log.asText())));
}

function backupBlock({ isProtected, lastBackup, saveBackup, chooseBackup, exportAll }) {
  const status = lastBackup ? `Last saved ${formatDay(lastBackup)}` : 'Not saved yet';
  return block('Backup', status,
    h('p', { class: 'hint' }, 'Your data is only on this phone. Clearing Chrome\u2019s data or losing the phone deletes it, so keep a backup in your Drive.'),
    h('p', { class: 'hint' }, isProtected
      ? 'Chrome will not delete it to free up space.'
      : 'Chrome may delete it if your phone runs very low on space.'),
    h('div', { class: 'buttons' },
      button('Save a backup', saveBackup, 'primary'),
      button('Restore a backup', chooseBackup),
      button('Download for Excel (.csv)', exportAll)));
}

function lockBlock({ lockStatus, lockActions }) {
  const { isOn, hasFingerprint } = lockStatus;
  if (!isOn) {
    return block('App lock', 'Off',
      h('p', { class: 'hint' }, 'Open the app with your fingerprint, or a PIN if that fails. It locks after a minute in the background.'),
      h('div', { class: 'buttons' }, button('Turn on app lock', lockActions.turnOn, 'primary')));
  }
  return block('App lock', hasFingerprint ? 'Fingerprint and PIN' : 'PIN only',
    h('p', { class: 'hint' }, 'It locks after a minute in the background. If you forget the PIN and the fingerprint fails, only a backup file brings your data back.'),
    h('div', { class: 'buttons' },
      !hasFingerprint && button('Add fingerprint', lockActions.addFingerprint, 'primary'),
      button('Change PIN', lockActions.changePin),
      button('Turn off app lock', lockActions.turnOff, 'danger')));
}

export function renderSetup(context) {
  const { month, bills, isLatest, openSplit, openTag, openPayday, startMonth, removeMonth, copyText } = context;
  const split = GROUPS.map((group) => `${group.name} ${month.split[group.id]}%`).join(', ');
  return [
    block('Budget month', null,
      isLatest && h('ul', {}, row({ key: 'payday', title: 'Next payday', amount: formatWeekday(paydayOf(month)), onOpen: () => openPayday() })),
      h('div', { class: 'buttons' },
        button('Start a new month', startMonth),
        button('Delete this month', removeMonth, 'danger'))),
    lockBlock(context),
    backupBlock(context),
    block('Split after fixed bills', null,
      h('ul', {}, row({ key: 'split', title: split, amount: 'Edit', onOpen: () => openSplit() }))),
    block('Categories', null,
      h('ul', {}, ...month.tags.map((tag) => row({
        key: tag.id,
        title: tag.name,
        detail: groupName(tag.group),
        amount: tag.limit === null ? 'No limit' : `Limit ${formatNumber(tag.limit)}`,
        onOpen: () => openTag({ tagId: tag.id }),
      }))),
      h('p', { class: 'empty' }, button('Add category', () => openTag()))),
    block('Repeating bills', `${bills.length}`,
      h('p', { class: 'hint' }, 'These fill in when you start a month. Change one by editing it under Fixed.')),
    activityLog(copyText),
  ];
}
