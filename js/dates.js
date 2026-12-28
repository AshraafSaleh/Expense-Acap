/** Dates are local calendar days, held as "YYYY-MM-DD" so they sort and compare as text. */
const MS_PER_DAY = 86_400_000;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

const dayMonth = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const weekdayDayMonth = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

function toDate(isoDay) {
  const [year, month, day] = isoDay.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function toIsoDay(date) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export const today = () => toIsoDay(new Date());

export const isIsoDay = (text) => ISO_DAY.test(text) && toIsoDay(toDate(text)) === text;

export function addDays(isoDay, days) {
  const date = toDate(isoDay);
  date.setDate(date.getDate() + days);
  return toIsoDay(date);
}

/** The same day a month later, or that month's last day if it is shorter. */
export function addMonth(isoDay) {
  const date = toDate(isoDay);
  const day = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + 2, 0); // Day 0 is the last day of the month before.
  date.setDate(Math.min(day, date.getDate()));
  return toIsoDay(date);
}

/** The chosen next payday, or a month after the last one. */
export const paydayOf = (month) => month.nextPayday ?? addMonth(month.start);

export const daysBetween = (from, to) => Math.round((toDate(to) - toDate(from)) / MS_PER_DAY);

export const formatDay = (isoDay) => dayMonth.format(toDate(isoDay));

export const formatWeekday = (isoDay) => weekdayDayMonth.format(toDate(isoDay));

export function formatMonth({ start, end }) {
  const year = toDate(end ?? start).getFullYear();
  return end ? `${formatDay(start)} to ${formatDay(end)} ${year}` : `From ${formatDay(start)} ${year}`;
}

/** The nearest day to isoDay that falls inside the budget month. */
export function clampToMonth(isoDay, { start, end }) {
  if (isoDay < start) return start;
  return end && isoDay > end ? end : isoDay;
}
