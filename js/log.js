/** Small event log for tracing failures. Never pass amounts or item names to it. */
const STORAGE_KEY = 'duit.log';
const MAX_LINES = 100;

function readStored() {
  try {
    const lines = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(lines) ? lines : [];
  } catch {
    return []; // Storage can be blocked; logging must never break the app.
  }
}

const lines = readStored();

function write(level, event, detail = {}) {
  const line = { at: new Date().toISOString(), level, event, ...detail };
  lines.push(line);
  lines.splice(0, Math.max(0, lines.length - MAX_LINES));
  console[level](`[duit] ${event}`, detail);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
  } catch {
    // Kept in memory only.
  }
}

const describe = (error) => ({
  code: error?.code ?? error?.name ?? 'unknown',
  message: String(error?.message ?? error).slice(0, 200),
});

export const log = {
  info: (event, detail) => write('info', event, detail),
  warn: (event, detail) => write('warn', event, detail),
  error: (event, error, detail) => write('error', event, { ...describe(error), ...detail }),
  asText: () => lines.map((line) => JSON.stringify(line)).join('\n'),
};

export function trackUncaughtErrors() {
  addEventListener('error', (event) => log.error('uncaught_error', event.error ?? event));
  addEventListener('unhandledrejection', (event) => log.error('unhandled_rejection', event.reason));
}
