import { groupName, GROUPS } from '../budget.js';
import { formatDay } from '../dates.js';
import { h } from '../dom.js';
import { log } from '../log.js';
import { formatNumber } from '../money.js';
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

export function renderSetup(context) {
  const { month, bills, openSplit, openTag, startMonth, removeMonth, copyText } = context;
  const split = GROUPS.map((group) => `${group.name} ${month.split[group.id]}%`).join(', ');
  return [
    block('Budget month', null,
      h('div', { class: 'buttons' },
        button('Start a new month', startMonth),
        button('Delete this month', removeMonth, 'danger'))),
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
