// ─────────────────────────────────────────────────────────────
// formatters.ts — Display formatting utilities
// ─────────────────────────────────────────────────────────────
// Pure functions for rendering THB currency, percentages, and
// dates in both Gregorian (EN) and Buddhist Era (TH) formats.
// Every function is tree-shakable and has zero side-effects.
// ─────────────────────────────────────────────────────────────

/**
 * Formats a number as Thai Baht with comma separators.
 *
 * @example formatTHB(2002394)  → "฿2,002,394"
 * @example formatTHB(-50000)   → "-฿50,000"
 * @example formatTHB(0)        → "฿0"
 */
export function formatTHB(value: number): string {
  const isNegative = value < 0;
  const abs = Math.abs(Math.round(value));
  const formatted = abs.toLocaleString('en-US');
  return `${isNegative ? '-' : ''}฿${formatted}`;
}

/**
 * Formats a number as compact Thai Baht (฿1.23M, ฿234K).
 * Falls back to standard format for values under ฿1,000.
 *
 * @example formatTHBCompact(2002394)    → "฿2.00M"
 * @example formatTHBCompact(234000)     → "฿234K"
 * @example formatTHBCompact(6780394)    → "฿6.78M"
 * @example formatTHBCompact(100000000)  → "฿100M"
 * @example formatTHBCompact(500)        → "฿500"
 */
export function formatTHBCompact(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';

  if (abs >= 1_000_000_000) {
    // Billion
    const compact = (abs / 1_000_000_000).toFixed(2).replace(/\.?0+$/, '');
    return `${sign}฿${compact}B`;
  }

  if (abs >= 1_000_000) {
    // Million
    const compact = (abs / 1_000_000).toFixed(2).replace(/\.?0+$/, '');
    return `${sign}฿${compact}M`;
  }

  if (abs >= 1_000) {
    // Thousand
    const compact = (abs / 1_000).toFixed(1).replace(/\.?0+$/, '');
    return `${sign}฿${compact}K`;
  }

  return `${sign}฿${Math.round(abs).toLocaleString('en-US')}`;
}

/**
 * Formats a DECIMAL ratio as a percentage. This is the only percent formatter
 * the domain layer should be paired with, because the engine always returns decimals.
 *
 * @example formatPct(0.0315)  → "3.2%"
 * @example formatPct(null)    → "—"
 * @example formatPct(1.2345, 2) → "123.45%"
 */
export function formatPct(value: number | null | undefined, decimals: number = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${(value * 100).toFixed(decimals)}%`;
}

/** Formats a multiple such as DSCR or equity multiplier: 1.33 → "1.33x"; null → "—". */
export function formatMultiple(value: number | null | undefined, decimals: number = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${value.toFixed(decimals)}x`;
}

/** THB with an explicit sign: +฿7,000 / −฿21,500 / ฿0. */
export function formatTHBSigned(value: number): string {
  if (!Number.isFinite(value) || Math.round(value) === 0) return '฿0';
  return value > 0 ? `+${formatTHB(value)}` : `−${formatTHB(Math.abs(value))}`;
}

/** THB or an em-dash for missing values. */
export function formatTHBOrDash(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return formatTHB(value);
}

/* ───── Date Formatting ───── */

// Gregorian month abbreviations
const MONTHS_EN = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

/**
 * Safely coerces a date input to a Date object.
 * Handles ISO strings, Date instances, and invalid values.
 */
function toDate(date: string | Date): Date {
  if (date instanceof Date) return date;
  const parsed = new Date(date);
  if (isNaN(parsed.getTime())) {
    throw new Error(`Invalid date: "${date}"`);
  }
  return parsed;
}

/**
 * Formats a date in English Gregorian style: "09 Jul 2026".
 * Day is zero-padded; month is abbreviated.
 *
 * @example formatDate('2026-07-09') → "09 Jul 2026"
 * @example formatDate(new Date())   → "09 Jul 2026"
 */
export function formatDate(date: string | Date): string {
  const d = toDate(date);
  const day = String(d.getDate()).padStart(2, '0');
  const month = MONTHS_EN[d.getMonth()];
  const year = d.getFullYear();
  return `${day} ${month} ${year}`;
}

/** formatDate that never throws: falls back to the raw string, or an em-dash when empty. */
export function formatDateSafe(d: string): string {
  try { return formatDate(d); } catch { return d || '—'; }
}

/** formatDate for optional inputs: null/empty → null; unparseable → the raw string. */
export function formatDateSafeOrNull(d: string | null | undefined): string | null {
  if (!d) return null;
  try { return formatDate(d); } catch { return d; }
}

/** Collapses newlines (and the indentation that follows them) into single spaces. */
export function oneLine(s: string): string {
  return s.replace(/\n\s*/g, ' ');
}

/* ───── Relative Time (bonus utility) ───── */

/**
 * Returns a human-readable relative time string.
 * Used for "Last synced 5 minutes ago" indicators.
 *
 * @example timeAgo('2026-07-09T12:00:00Z') → "3 minutes ago"
 */
export function timeAgo(date: string | Date): string {
  const d = toDate(date);
  const now = Date.now();
  const diffMs = now - d.getTime();
  const diffSec = Math.floor(diffMs / 1000);

  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} minute${diffMin > 1 ? 's' : ''} ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hour${diffHr > 1 ? 's' : ''} ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay} day${diffDay > 1 ? 's' : ''} ago`;
  const diffMon = Math.floor(diffDay / 30);
  return `${diffMon} month${diffMon > 1 ? 's' : ''} ago`;
}
