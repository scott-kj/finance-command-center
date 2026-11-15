// ─────────────────────────────────────────────────────────────
// chart-theme.ts — Chart.js cannot resolve CSS custom properties on a
// canvas, so read the computed token values once on the client.
// Charts follow the design system: hairline grids, mono tick labels,
// restrained categorical palette, quiet tooltips.
// ─────────────────────────────────────────────────────────────

const FALLBACKS: Record<string, string> = {
  '--text': '#e9edf3',
  '--text-secondary': '#9aa4b2',
  '--text-tertiary': '#7a8593',
  '--text-muted': '#5b6473',
  '--border': 'rgba(148,163,184,0.10)',
  '--border-strong': 'rgba(148,163,184,0.18)',
  '--surface': '#10141b',
  '--surface-2': '#151a22',
  '--accent': '#5b9cff',
  '--accent-soft': 'rgba(91, 156, 255, 0.12)',
  '--positive': '#3fc98e',
  '--negative': '#f0655f',
  '--warning': '#e6b85c',
  '--cat-1': '#5b9cff',
  '--cat-2': '#3fbfb4',
  '--cat-3': '#3fc98e',
  '--cat-4': '#9d8cf5',
  '--cat-5': '#e6b85c',
  '--cat-6': '#e08a7a',
  '--cat-7': '#8a94a6',
};

export function cssVar(name: string): string {
  if (typeof window === 'undefined') return FALLBACKS[name] ?? '#9aa4b2';
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || (FALLBACKS[name] ?? '#9aa4b2');
}

function chartFonts() {
  const ui = typeof window === 'undefined' ? 'system-ui' : getComputedStyle(document.documentElement).getPropertyValue('--font-ui').trim() || 'system-ui';
  const mono = typeof window === 'undefined' ? 'monospace' : getComputedStyle(document.documentElement).getPropertyValue('--font-mono').trim() || 'monospace';
  return { ui, mono };
}

/** Category colours for the canonical asset buckets (CSS custom properties, resolvable in DOM and canvas). */
const CATEGORY_TOKENS: Record<string, string> = {
  'Real Estate': '--cat-1',
  Cash: '--cat-2',
  Investment: '--cat-3',
  Retirement: '--cat-4',
  Gold: '--cat-5',
  Cooperative: '--cat-6',
  Other: '--cat-7',
};

/** Colour for a category — resolves the live token on the client, falls back to the static palette. */
export function categoryColor(cat: string): string {
  const token = CATEGORY_TOKENS[cat] ?? '--cat-7';
  return cssVar(token);
}

/** Ordered series palette for charts with arbitrary series (units, lines). */
const SERIES_TOKENS = ['--cat-1', '--cat-2', '--cat-4', '--cat-5', '--cat-6', '--cat-3', '--cat-7'];
export function seriesColor(i: number): string {
  return cssVar(SERIES_TOKENS[i % SERIES_TOKENS.length]);
}

/** Shared scale styling: hairline grid, mono tick labels, no axis border. */
export function baseScaleOptions() {
  const f = chartFonts();
  return {
    ticks: { color: cssVar('--text-tertiary'), font: { family: f.mono, size: 11 }, padding: 6 },
    grid: { color: cssVar('--border'), drawTicks: false },
    border: { display: false },
  };
}

/** Shared tooltip styling: solid surface, hairline border, mono body. */
export function baseTooltipOptions() {
  const f = chartFonts();
  return {
    backgroundColor: cssVar('--surface-2'),
    titleColor: cssVar('--text'),
    bodyColor: cssVar('--text-secondary'),
    borderColor: cssVar('--border-strong'),
    borderWidth: 1,
    cornerRadius: 6,
    padding: 10,
    titleFont: { family: f.ui, size: 12, weight: 600 as const },
    bodyFont: { family: f.mono, size: 12 },
    displayColors: true,
    boxWidth: 8,
    boxHeight: 8,
    boxPadding: 4,
    usePointStyle: true,
  };
}

/** Shared legend styling. */
export function baseLegendOptions() {
  const f = chartFonts();
  return {
    labels: { color: cssVar('--text-secondary'), font: { family: f.ui, size: 11 }, usePointStyle: true, pointStyle: 'rect' as const, boxWidth: 8, boxHeight: 8, padding: 14 },
  };
}
