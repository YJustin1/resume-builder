// Dates as the printed resume shows them (SPEC §3.6 "Dates"). Shared by the
// theme and the UI, so the Library shows the same text the PDF prints. Pure:
// no clock and no locale APIs (the theme contract forbids both). It lives in
// src/client because the UI dev server serves only src/client and
// node_modules (served.ts); the theme imports it from here.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** `YYYY` → `YYYY`; `YYYY-MM` and `YYYY-MM-DD` → `Mon YYYY` (the day is not printed). */
export function formatDate(date: string): string {
  const m = /^(\d{4})(?:-(\d{2})(?:-\d{2})?)?$/.exec(date);
  if (!m) return date; // the schema subset (D16) never gets here; print as stored rather than drop
  return m[2] === undefined ? m[1]! : `${MONTHS[Number(m[2]) - 1] ?? m[2]} ${m[1]}`;
}

/** `start – end`, `start – Present`, `end`, or null (U+2013 with single spaces). */
export function formatRange(start?: string, end?: string): string | null {
  if (start !== undefined) return `${formatDate(start)} – ${end !== undefined ? formatDate(end) : 'Present'}`;
  return end !== undefined ? formatDate(end) : null;
}
