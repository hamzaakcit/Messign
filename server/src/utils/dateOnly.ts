/**
 * A DATE column as `YYYY-MM-DD`. node-pg returns a DATE as a JS Date at local midnight, and `String()` of that is a long
 * locale string ("Fri Nov 27 2026 00:00:00 GMT+0300 (...)") that no screen can match to a calendar day, show as a date or
 * put in a date input. The local parts of that Date are the stored date, whatever the server's time zone.
 *
 * Originally lived only in dal/marketing/content.ts (re-exported from there for existing callers); moved here so
 * other modules (server/src/engage/website/eventsStats.ts) can use it without importing the marketing DAL, which
 * pulls in the legacy DB pool at module scope — a problem specifically for the engage integration test suite,
 * which needs tight control over when that pool first resolves its connection string.
 */
export function toDateOnly(value: unknown): string | null {
  if (value == null || value === '') return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    const pad = (n: number): string => String(n).padStart(2, '0');
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  }
  const text = String(value);
  const iso = /^(\d{4}-\d{2}-\d{2})/.exec(text);
  return iso ? iso[1] : text;
}
