/**
 * Salary comes on the 25th, or on the last working day before it when the 25th is not one.
 * Christmas is the only national holiday with a fixed date there. Other holidays move every year,
 * and banks differ, so the person can also choose the date of any month.
 */
import { addDays, dayOfWeek } from './dates.js';

const USUAL_DAY = 25;
const CHRISTMAS = '12-25';
const SUNDAY = 0;
const SATURDAY = 6;

/** A payday this soon after a month started is for the salary that started it, paid early. */
const SAME_SALARY_DAYS = 10;

const isWorkingDay = (isoDay) => ![SUNDAY, SATURDAY].includes(dayOfWeek(isoDay)) && !isoDay.endsWith(CHRISTMAS);

/** month is "YYYY-MM". */
function paydayIn(month) {
  let day = `${month}-${USUAL_DAY}`;
  while (!isWorkingDay(day)) day = addDays(day, -1);
  return day;
}

/** The payday that ends a budget month which started on this day. */
export function usualPayday(start) {
  const earliest = addDays(start, SAME_SALARY_DAYS);
  const thisMonth = paydayIn(earliest.slice(0, 7));
  if (thisMonth > earliest) return thisMonth;
  const inNextMonth = addDays(`${earliest.slice(0, 7)}-28`, 4);
  return paydayIn(inNextMonth.slice(0, 7));
}

/** The date chosen for this month, or else the usual one. */
export const paydayOf = (month) => month.nextPayday ?? usualPayday(month.start);
