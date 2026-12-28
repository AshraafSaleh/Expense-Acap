/** What the page currently shows. Only app.js changes it; views and forms read it. */
export const state = {
  store: null,
  months: [],
  bills: [],
  entries: [],
  monthsReady: false,
  entriesReady: false,
  monthId: null,
  view: 'home',
  allEntries: [], // Every month's items, filled only while months are compared.
  compareTagId: null,
  isProtected: false, // Whether the browser promised not to clear the data by itself.
};

const monthIndex = () => state.months.findIndex((month) => month.id === state.monthId);

export const currentMonth = () => state.months[monthIndex()] ?? null;
export const latestMonth = () => state.months.at(-1) ?? null;
export const isLatest = () => state.monthId === latestMonth()?.id;

/** offset -1 is the month before the one on screen, +1 the month after. */
export const neighbourMonth = (offset) => state.months[monthIndex() + offset] ?? null;

export const findEntry = (id) => state.entries.find((entry) => entry.id === id) ?? null;
export const findTag = (id) => currentMonth()?.tags.find((tag) => tag.id === id) ?? null;
