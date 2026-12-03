const SHORT_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

/**
 * Formats an ISO timestamp into a concise month/day label (e.g. "Nov 20").
 */
export function formatShortDate(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return SHORT_DATE_FORMATTER.format(date);
}

/**
 * Formats a count with singular/plural noun labels.
 */
export function pluralize(count, singular, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

/**
 * Formats an integer day count: 0 -> "today"/"Today", 1 -> "1 day", else "N days".
 */
export function formatDays(count, { capitalize = false } = {}) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  if (n === 0) {
    return capitalize ? 'Today' : 'today';
  }
  return pluralize(n, 'day');
}
