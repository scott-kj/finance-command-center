# Design system

Everything visual lives in three places: `src/app/globals.css` (tokens, component CSS, layout helpers), `src/components/ui/primitives.tsx` (React primitives) and `src/components/ui/chart-theme.ts` (Chart.js options that read the same tokens). Threshold bands for badges are in `src/components/ui/tone.ts`; number formatting in `src/components/ui/formatters.ts`.

## Principles

1. **Information first.** A clear page title, prominent net worth and four monthly decision metrics lead the dashboard. Keep supporting details quieter than the figures.
2. **Blue for actions.** Blue (`--accent`) identifies links and selection. Green / red / amber indicate financial meaning, paired with a sign, label or badge. Blue, teal and violet ambient light sits behind the glass canvas.
3. **Shared glass surfaces.** Panels, navigation and data-source strips share `--glass`, a 1 px edge, 18 px backdrop blur and restrained shadow. Panel corners are 20 px. Nested panels and flush stat strips avoid repeated blur. Controls and table headers remain opaque. Unsupported blur, reduced transparency and increased contrast use opaque fallbacks in both themes.
4. **Tabular numerals everywhere.** Every figure uses JetBrains Mono with `font-variant-numeric: tabular-nums`.
5. **Motion communicates state only.** 120–320 ms transitions on hover / focus / panel entry; counters settle in 700 ms; `prefers-reduced-motion` is honoured.

## Tokens

`globals.css` section 1 defines the dark palette on `:root`; section 1b redefines the same names under `:root[data-theme="light"]`. Components and charts only ever read tokens, so a theme change touches nothing else.

| Group | Token | Dark | Light | Use |
|---|---|---|---|---|
| Surface | `--bg` | `#0b1220` | `#edf3fb` | canvas with static radial ambient light |
| | `--bg-sunken` | `#101a2b` | `#e7eef8` | inputs and tables |
| | `--surface` / `--surface-2` / `--surface-3` | `#152238` / `#1b2b42` / `#223650` | `#ffffff` / `#f7f9fc` / `#eef2f7` | opaque fallback / table headers, popovers / hover fills |
| Glass | `--glass` / `--glass-edge` / `--glass-highlight` | navy @ 76% / pale edge | white @ 72% / white edge | shared frosted surface |
| Atmosphere | `--ambient-a…c` / `--shadow-glass` | blue, teal, violet | softer blue, teal, violet | static canvas light and depth |
| Border | `--border` / `--border-strong` / `--border-subtle` | slate @ 10 / 18 / 6 % | ink @ 10 / 18 / 6 % | hairlines |
| Text | `--text` / `--text-secondary` / `--text-tertiary` / `--text-muted` | `#edf3ff` / `#b3c0d3` / `#a3b2c8` / `#96a6be` | `#0f172a` / `#475569` / `#52617a` / `#53627a` | opaque readable text over both themes |
| Accent | `--accent` (+ `-strong`, `-dim`, `-soft`, `-line`, `-ring`) | `#5b9cff` | `#2563eb` | links, active nav, primary button, info |
| Semantic | `--positive` / `--negative` / `--warning` / `--neutral` (+ `-soft`, `-line`) | `#3fc98e` / `#f0655f` / `#e6b85c` / `#9aa4b2` | `#126b34` / `#be2525` / `#934309` / `#52617a` | gains / losses / caution / n.a. |
| Categorical | `--cat-1…7` | blue, teal, green, violet, amber, coral, slate | deepened hues | Real Estate, Cash, Investment, Retirement, Gold, Cooperative, Other; chart series |
| Fills | `--fill-1…5`, `--shimmer`, `--seg-shadow`, `--overlay`, `--shadow-pop` | translucent slate | translucent ink | scrollbars, meters, hover rows, skeletons and overlays — never hard-code an rgba grey |
| Type | `--font-ui` Prompt · `--font-mono` JetBrains Mono | | | Prompt covers Thai + Latin; both self-hosted via `next/font/local` |
| Scale | `--fs-2xs` 12 · `xs` 12 · `sm` 13 · `md` 14 · `lg` 16 · `xl` 20 · `2xl` 30 | | | UI text |
| Numeric | `--fs-num-sm` 15 · `md` 22 · `lg` 28 · `xl` 52 | | | table totals · stat · key stat · hero |
| Spacing | `--sp-1…12` (4 px base: 4, 8, 12, 16, 20, 24, 32, 40, 48) | | | |
| Radius | `--r-sm` 8 · `md` 12 · `lg` 20 · `full` | | | |
| Shell | `--sidebar-w` 248 (224 ≤ 1100 px) · `--topbar-h` 76 | | | |

Tone helpers: any element with `data-tone="positive|negative|warning|info|neutral"` receives `--tone`, `--tone-soft`, `--tone-line`; `Stat`, `Badge`, `Meter`, `Notice`, `Callout` and `KV` read them.

## Typography roles

| Role | Class | Spec |
|---|---|---|
| Hero figure | `.hero-figure` / `.num-xl` | mono 52 px 600, −0.02 em |
| Key stat | `.stat-value--lg` / `.num-lg` | mono 28 px 500 |
| Stat | `.stat-value` / `.num-md` | mono 22 px 500 |
| Page title | `.page-title` | Prompt 30 px 600 |
| Section | `.section-title` (+ mono index `00`, `01`…) and `.section-subtitle` | Prompt 14 px 600; subtitle 13 px secondary |
| Panel title | `.panel-title` / `.panel-subtitle` | Prompt 14 px 600 / 13 px secondary |
| Body | default | Prompt 14 px 400, line-height 1.55 |
| Micro label | `.label` | 12 px 500, 0.08 em tracking, uppercase, tertiary |
| Caption | `.caption` / `.caption-mono` | 12 px tertiary |
| Thai | `[lang="th"]`, `.th` | line-height 1.7 (stacked marks) |

## Primitives (`src/components/ui/primitives.tsx`)

| Export | Purpose |
|---|---|
| `Tone` | `'positive' \| 'negative' \| 'warning' \| 'info' \| 'neutral' \| 'default'` |
| `Panel` | `.panel` with variants `default \| sunken \| flat \| accent \| warning \| negative \| positive`, slots `title` / `titleSub` / `subtitle` / `actions` / `footer`, flags `dividedHead`, `flush`, `tight`, `interactive`, `as` |
| `PageHeader` | title, Thai sub-title, subtitle, eyebrow, actions |
| `SectionHeader` | numbered (`index`) or dotted section title with `thai`, `subtitle` (one explanatory line) and right-hand children (links, toggles) |
| `Stat`, `StatStrip` | a labelled figure (`label`, `thai`, `value`, `tone`, `size`, `badge`, `meta`) and a 2–5-column strip sharing one surface (`flush` removes the outer border and edge padding). The dashboard uses `.decision-metrics` to separate the four decision metrics; other strips remain compact. |
| `Badge` | `tone`, `dot`, `mono`, `outline` |
| `Meter`, `MeterRow` | flat 4 px bars with `role="progressbar"`; `MeterRow` adds label, value and optional swatch |
| `KV` | key / value row with optional `swatch`, `sub`, `total` |
| `Notice` | inline alert with left rule, `title`, `actions`, `compact` |
| `Callout` | highlighted result block (simulation outputs) |
| `Segmented` | `role="tablist"` pill switcher; scrolls horizontally when cramped |
| `Field` | label / control / hint / error wiring (`aria-describedby`, `aria-invalid`) |
| `DataTable` | `.data-table-wrap > .data-table` (sticky header; `.num` cells right-aligned mono; `.cell-primary/.cell-secondary/.cell-muted/.cell-sub`; `tr.is-total/.is-highlight/.is-dim`; `--compact`, `--auto`) |
| `Empty` | empty-state text block |

Other UI modules:

- `Sparkline` (`ui/Sparkline.tsx`) — inline SVG trend (default 96 × 28, accent stroke, optional fill and `baseline` reference line, `ariaLabel`); net-worth hero, retirement estimate, property cards.
- `Slider` (`ui/Slider.tsx`) — labelled range input with the formatted value and a *Data: …* hint when the value differs from the baseline; both simulators.
- `ThemeToggle` (`ui/ThemeToggle.tsx`) — `.theme-toggle` button with `IconSun` / `IconMoon`, `aria-pressed` when light; label hidden below 720 px; mounted once in `TopBar`, available at every viewport.
- `AllocationPie` (`components/investments/AllocationPie.tsx`) — canvas doughnut fed by `seriesColor` / `categoryColor`, rebuilt on theme change; slices `{ label, value, color }` with an optional centre label.
- `StackBar` (`components/dashboard/StackBar.tsx`) — horizontal composition bar of categorical segments with an optional overlay share (the debt-claimed part of the balance sheet) and legend.
- `PageState` / `WarningStrip` (`ui/PageState.tsx`) — loading skeleton, empty and error states around every page; the top-N data-quality notes.
- `DataSourceBadge`, `AnimatedCounter`, `ProgressRing`, `icons.tsx` (nav and UI icons).
- `tone.ts` — pure band helpers returning `{ label, tone }`: `dscrBand` (≥ 1.3 Comfortable · ≥ 1.1 Adequate · else Tight), `ltvBand` (≤ 0.7 Conservative · ≤ 0.85 Moderate · else High), `surplusBand` (savings rate ≥ 0.4 Strong saver · ≥ 0.2 Healthy · ≥ 0 Thin margin · else Deficit), `runwayBand` (≥ 6 months Comfortable · ≥ 3 Adequate · else Thin buffer), `leverageBand` (debt-to-asset ≤ 0.5 Low · ≤ 0.7 Moderate · else High), `signTone` (sign of a number). Null inputs yield a neutral band with a configurable label.

CSS-only components: `.btn` + `.btn-primary | .btn-ghost | .btn-danger | .btn-link`, sizes `.btn-sm .btn-lg .btn-icon` (44 px default and on touch); `.tabs > .tab` with `.tab-count`; forms `.field`, `fieldset.form-section`, `.form-grid` (3 → 2 → 1), `.control-group`, `.slider`, `.dropzone`, `.readonly-value`; shell `.sidebar`, `.topbar`, `.mobile-nav` + sheet; misc `.provenance`, `.spec-grid`, `.tile` (coverage map), `.ladder-row` (computation ladder), `.entity-head`, `.chip`. Glass is applied to existing primitives; there is no separate component library or added dependency.

## Layout helpers

`.grid-2` / `.grid-3` (stretch children to equal height), `.stack`, `.flex-between`, `.flex-wrap`, `.section-body` (vertical stack with `--sp-4` gap), `.stat-strip--flush` (no border and no edge padding when the strip sits inside a panel), `.meter--stack-sm` (6 px stacked bar), `.meter--signed` (4 px bar with a centred zero line; fills extend left or right), `.divider-top` (hairline + spacing), `.data-table-wrap--flush` (table flush to the panel edge, top hairline only), `.chart-legend .pct` (tertiary percentage in legends), `.fade-up` (entrance animation), `.panel--fill`.

## Charts

Use `baseScaleOptions()`, `baseTooltipOptions()`, `baseLegendOptions()`, `categoryColor(cat)`, `seriesColor(i)` and `cssVar(name)` from `chart-theme.ts`. Hairline grids only on the value axis, 1.5 px lines, no point markers at rest, 500 ms animations, tooltips on the elevated surface. Colours are resolved from CSS variables when the options object is built, so every chart includes `theme` from `useTheme()` in its rebuild dependencies and re-reads the tokens when the scheme changes. Simulator charts draw the scenario in the accent and the baseline in `--text-muted`, with the target line dashed in `--warning`. The rent-collection chart uses one `seriesColor(i)` per room, the accent for the total and `--text-muted` for the contract line.

## Theme mechanics

`src/lib/theme-bootstrap.ts` exports `THEME_STORAGE_KEY = 'fcc-theme'` and `THEME_BOOTSTRAP_SCRIPT`, an inline script placed in `src/app/layout.tsx` that sets `<html data-theme>` and `color-scheme` from `localStorage` before hydration. `ThemeProvider` (`src/components/contexts/ThemeContext.tsx`) owns the state: initial value from the attribute, fallback `GET /api/setup/theme`, every change written to `localStorage` and `PUT /api/setup/theme` (`user_settings.theme`). `useTheme()` returns `{ theme, setTheme, toggle }`. Dark is the default; light mode also sets `color-scheme: light` so native controls follow.

## Responsive breakpoints

1280 (5 → 3 columns, tighter gutters) · 1100 (224 px sidebar, 4 → 2 columns, Thai nav sub-labels hidden, secondary header labels hidden) · 768 (sidebar hidden, bottom tab bar with *More* sheet, single column, StatStrip 2-up) · 420 (StatStrip 1-up).

## Accessibility

`:focus-visible` ring on every control; `aria-current` on nav; `role="tablist/tab"` with arrow-key movement on the setup tabs; every meter has `role="progressbar"`; charts carry `role="img"` + a descriptive `aria-label`; status colours always accompany text or a sign; opaque text with stronger light-theme semantic colors; `prefers-reduced-motion` and `prefers-contrast: more` honoured.

## Navigation

The header shows the current page, data status, theme toggle and optional PIN lock. Financial figures live in the dashboard; there is no animated ticker or header polling timer. The mobile More menu uses native `<dialog>` for focus containment, Escape and focus restoration. It closes on navigation or a desktop breakpoint change. The bottom bar reserves the device safe area.
