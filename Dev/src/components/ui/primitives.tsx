'use client';

/**
 * Design-system primitives — presentation only.
 * Every component here formats and arranges values it is given; none of them
 * compute financial figures. See docs/DESIGN_SYSTEM.md for usage.
 */
import React, { type CSSProperties, type ReactNode } from 'react';

export type Tone = 'positive' | 'negative' | 'warning' | 'info' | 'neutral' | 'default';

function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

/* ───── Panel ───── */
export interface PanelProps {
  title?: ReactNode;
  /** Secondary text placed after the title in a lighter weight (e.g. Thai label). */
  titleSub?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  variant?: 'default' | 'sunken' | 'flat' | 'accent' | 'warning' | 'negative' | 'positive';
  /** Draw a hairline under the header. */
  dividedHead?: boolean;
  /** Remove body padding (tables, charts that manage their own). */
  flush?: boolean;
  tight?: boolean;
  interactive?: boolean;
  className?: string;
  style?: CSSProperties;
  id?: string;
  as?: 'div' | 'section' | 'article' | 'form';
  'aria-labelledby'?: string;
  'aria-label'?: string;
  role?: string;
}

export function Panel({ title, titleSub, subtitle, actions, children, footer, variant = 'default', dividedHead, flush, tight, interactive, className, style, id, as = 'div', ...rest }: PanelProps) {
  const Tag = as;
  const hasHead = title || subtitle || actions;
  return (
    <Tag id={id} className={cx('panel', variant !== 'default' && `panel--${variant}`, interactive && 'panel--interactive', className)} style={style} {...rest}>
      {hasHead && (
        <div className={cx('panel-head', dividedHead && 'panel-head--divided')}>
          <div style={{ minWidth: 0 }}>
            {title && (
              <div className="panel-title">
                {title}
                {titleSub && <span className="sub"> {titleSub}</span>}
              </div>
            )}
            {subtitle && <div className="panel-subtitle">{subtitle}</div>}
          </div>
          {actions && <div className="panel-actions">{actions}</div>}
        </div>
      )}
      {children !== undefined && <div className={cx('panel-body', flush && 'panel-body--flush', tight && 'panel-body--tight')}>{children}</div>}
      {footer && <div className="panel-foot">{footer}</div>}
    </Tag>
  );
}

/* ───── Page & section headers ───── */
export function PageHeader({ title, thai, subtitle, actions, eyebrow }: { title: ReactNode; thai?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <header className="page-header fade-up">
      <div style={{ minWidth: 0 }}>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1 className="page-title">
          {title}
          {thai && <span className="th" lang="th">{thai}</span>}
        </h1>
        {subtitle && <p className="page-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="panel-actions">{actions}</div>}
    </header>
  );
}

export function SectionHeader({ title, thai, index, children, tone, subtitle }: { title: ReactNode; thai?: ReactNode; index?: string; children?: ReactNode; tone?: Tone; /** One line under the title explaining what the section is for. */ subtitle?: ReactNode }) {
  return (
    <div className="section-header fade-up">
      <div style={{ minWidth: 0 }}>
        <h2 className="section-title">
          {index ? <span className="section-index">{index}</span> : <span className="section-dot" data-tone={tone} style={tone ? { background: 'var(--tone)' } : undefined} aria-hidden="true" />}
          <span>{title}</span>
          {thai && <span className="th" lang="th">{thai}</span>}
        </h2>
        {subtitle && <p className="section-subtitle">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

/* ───── Stat ───── */
export interface StatProps {
  label: ReactNode;
  thai?: ReactNode;
  value: ReactNode;
  /** Colour of the value. Default is neutral text; use tones for gains/losses/warnings. */
  tone?: Tone;
  size?: 'sm' | 'md' | 'lg';
  /** Short supporting line under the value. */
  meta?: ReactNode;
  /** Status badge shown next to the label. */
  badge?: { label: ReactNode; tone: Tone } | null;
  /** Render inside its own bordered card (default: bare, for use inside StatStrip). */
  card?: boolean;
  className?: string;
  style?: CSSProperties;
}

export function Stat({ label, thai, value, tone = 'default', size = 'md', meta, badge, card, className, style }: StatProps) {
  return (
    <div className={cx('stat', card && 'stat--card', className)} style={style}>
      <div className="stat-label">
        <span className="label">{label}</span>
      </div>
      {thai && <div className="stat-th" lang="th">{thai}</div>}
      <div className="stat-value-row">
        <div className={cx('stat-value', size === 'lg' && 'stat-value--lg', size === 'sm' && 'stat-value--sm')} data-tone={tone === 'default' ? undefined : tone}>{value}</div>
        {badge && badge.label !== '—' && <Badge tone={badge.tone}>{badge.label}</Badge>}
      </div>
      {meta && <div className="stat-meta">{meta}</div>}
    </div>
  );
}

/** A run of Stats that share one bordered surface, separated by hairlines. */
export function StatStrip({ columns, children, flush, className, style }: { columns: 2 | 3 | 4 | 5; children: ReactNode; flush?: boolean; className?: string; style?: CSSProperties }) {
  return (
    <div className={cx('stat-strip', `stat-strip--${columns}`, flush && 'stat-strip--flush', 'fade-up', className)} style={style}>
      {children}
    </div>
  );
}

/* ───── Badge ───── */
export function Badge({ children, tone = 'neutral', dot, mono, outline, className, style, title, role }: { children: ReactNode; tone?: Tone; dot?: boolean; mono?: boolean; outline?: boolean; className?: string; style?: CSSProperties; title?: string; role?: string }) {
  return (
    <span className={cx('badge', dot && 'badge--dot', mono && 'badge--mono', outline && 'badge--outline', className)} data-tone={tone} style={style} title={title} role={role}>
      {children}
    </span>
  );
}

/* ───── Meter (progress) ───── */
export function Meter({ percent, tone = 'info', color, size = 'md', label, className }: { percent: number | null; tone?: Tone; color?: string; size?: 'md' | 'lg'; label: string; className?: string }) {
  const pct = percent === null || !Number.isFinite(percent) ? 0 : Math.max(0, Math.min(100, percent));
  return (
    <div className={cx('meter', size === 'lg' && 'meter--lg', className)} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} data-tone={tone}>
      <div className="meter-fill" style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}

/** Label + value + meter in one row (share breakdowns). */
export function MeterRow({ label, value, percent, color, tone, swatch }: { label: ReactNode; value: ReactNode; percent: number | null; color?: string; tone?: Tone; swatch?: boolean }) {
  return (
    <div className="meter-row">
      <div className="meter-head">
        <span className="k">{swatch && <span className="swatch" style={{ background: color }} aria-hidden="true" />}{label}</span>
        <span className="v">{value}</span>
      </div>
      <Meter percent={percent} color={color} tone={tone} label={typeof label === 'string' ? label : 'share'} />
    </div>
  );
}

/* ───── Key / value row ───── */
export function KV({ k, v, tone, total, sub, swatch }: { k: ReactNode; v: ReactNode; tone?: Tone; total?: boolean; sub?: ReactNode; swatch?: string }) {
  return (
    <div className={cx('kv-row', total && 'kv-row--total')}>
      <span className="kv-key">
        {swatch && <span className="swatch" style={{ background: swatch }} aria-hidden="true" />}
        <span>
          {k}
          {sub && <span className="cell-sub">{sub}</span>}
        </span>
      </span>
      <span className="kv-val" data-tone={tone} style={tone && tone !== 'default' ? { color: 'var(--tone)' } : undefined}>{v}</span>
    </div>
  );
}

/* ───── Notice ───── */
export function Notice({ tone = 'info', title, children, actions, compact, role, icon, className, style }: { tone?: Tone; title?: ReactNode; children?: ReactNode; actions?: ReactNode; compact?: boolean; role?: string; icon?: ReactNode; className?: string; style?: CSSProperties }) {
  const glyph = icon ?? (tone === 'negative' ? '!' : tone === 'warning' ? '△' : tone === 'positive' ? '✓' : 'i');
  return (
    <div className={cx('notice', compact && 'notice--compact', className)} data-tone={tone} role={role ?? (tone === 'negative' ? 'alert' : 'status')} style={style}>
      <span className="notice-icon" aria-hidden="true">{glyph}</span>
      <div className="notice-body">
        {title && <strong>{title}</strong>}
        {title && children ? ' ' : null}
        {children}
      </div>
      {actions && <div className="notice-actions">{actions}</div>}
    </div>
  );
}

/* ───── Callout ───── */
export function Callout({ label, value, tone, size, children, className }: { label: ReactNode; value: ReactNode; tone?: Tone; size?: 'lg'; children?: ReactNode; className?: string }) {
  return (
    <div className={cx('callout', className)} data-tone={tone}>
      <div className="label">{label}</div>
      <div className={cx('value', size === 'lg' && 'value--lg')}>{value}</div>
      {children}
    </div>
  );
}

/* ───── Segmented control ───── */
export function Segmented<T extends string>({ options, value, onChange, ariaLabel, size }: { options: Array<{ id: T; label: ReactNode; count?: number }>; value: T; onChange: (v: T) => void; ariaLabel: string; size?: 'lg' }) {
  return (
    <div role="tablist" aria-label={ariaLabel} className={cx('segmented', size === 'lg' && 'segmented--lg')}>
      {options.map((o) => (
        <button key={o.id} type="button" role="tab" aria-selected={value === o.id} className="seg" onClick={() => onChange(o.id)}>
          {o.label}
          {o.count !== undefined && <span className="tab-count">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

/* ───── Field ───── */
export function Field({ id, label, required, hint, error, children, inline }: { id: string; label: ReactNode; required?: boolean; hint?: ReactNode; error?: string[] | string | null; children: ReactNode; inline?: boolean }) {
  const err = Array.isArray(error) ? error.join(' ') : error;
  return (
    <div className={cx('field', inline && 'field--inline')}>
      <label htmlFor={id} className="field-label">
        {label}
        {required && <span className="req" aria-hidden="true">*</span>}
      </label>
      {children}
      {hint && !err && <div className="field-hint">{hint}</div>}
      {err && <div id={`${id}-err`} className="field-error">{err}</div>}
    </div>
  );
}

/* ───── Data table: scroll wrapper + table ───── */
export function DataTable({ children, style, tableStyle }: { children: ReactNode; style?: CSSProperties; tableStyle?: CSSProperties }) {
  return (
    <div className="data-table-wrap" style={style}>
      <table className="data-table" style={tableStyle}>{children}</table>
    </div>
  );
}

/* ───── Empty state (inside tables / panels) ───── */
export function Empty({ children, style, as: Tag = 'div' }: { children: ReactNode; style?: CSSProperties; as?: 'div' | 'p' }) {
  return <Tag className="table-empty" style={style}>{children}</Tag>;
}
