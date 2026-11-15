'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { usePortfolio } from '@/components/contexts/PortfolioContext';
import { formatTHBCompact, timeAgo } from '@/components/ui/formatters';
import { NAV_ITEMS, isActivePath } from '@/components/layout/nav';
import { IconMark, IconShield } from '@/components/ui/icons';

export default function Sidebar() {
  const pathname = usePathname();
  const { summary, error, isLoading, lastLoadedAt } = usePortfolio();
  const profileName = summary?.profileName ?? '—';
  const profileAge = summary?.profileAge ?? null;
  const freedomTarget = summary?.freedomTarget ?? null;
  const statusLabel = error ? 'Unable to load data' : isLoading ? 'Loading…' : lastLoadedAt ? `Updated ${timeAgo(lastLoadedAt)}` : 'No data';

  const primary = NAV_ITEMS.filter((n) => n.group === 'primary');
  const settings = NAV_ITEMS.filter((n) => n.group === 'settings');

  const renderItem = (item: (typeof NAV_ITEMS)[number]) => {
    const active = isActivePath(pathname, item.href);
    const Icon = item.icon;
    return (
      <Link key={item.href} href={item.href} className={`sidebar-item${active ? ' active' : ''}`} aria-current={active ? 'page' : undefined}>
        <Icon className="sidebar-item-icon" />
        <span className="sidebar-item-text">
          <span className="sidebar-item-label">{item.label}</span>
          <span className="sidebar-item-th" lang="th">{item.thai}</span>
        </span>
      </Link>
    );
  };

  return (
    <aside className="sidebar desktop-sidebar" aria-label="Primary">
      <div className="sidebar-brand">
        <span className="sidebar-mark" aria-hidden="true"><IconMark size={22} /></span>
        <div style={{ minWidth: 0 }}>
          <div className="sidebar-brand-text">Finance</div>
          <div className="sidebar-brand-sub">Command Center</div>
        </div>
      </div>

      <div className="sidebar-profile">
        <div className="label">Personal workspace</div>
        <div className="name">{profileName}{profileAge !== null ? <span className="text-tertiary" style={{ fontWeight: 400 }}> · {profileAge}</span> : null}</div>
        <div className="meta">TARGET {freedomTarget !== null && freedomTarget > 0 ? formatTHBCompact(freedomTarget) : '—'}</div>
      </div>

      <nav className="sidebar-section" role="navigation" aria-label="Main navigation">
        <div className="label sidebar-section-label">Overview & planning</div>
        <div className="sidebar-nav">{primary.map(renderItem)}</div>
        <div className="label sidebar-section-label" style={{ marginTop: 'var(--sp-5)' }}>Manage</div>
        <div className="sidebar-nav">{settings.map(renderItem)}</div>
      </nav>

      <div className="sidebar-footer">
        <div className="sidebar-privacy"><IconShield size={16} /><span>Your data stays here</span></div>
        <div className="sidebar-status" role="status">
          <span className={`status-dot${!error && lastLoadedAt ? ' status-dot--live' : ''}`} data-tone={error ? 'negative' : isLoading || !lastLoadedAt ? 'neutral' : 'positive'} aria-hidden="true" />
          <span>{statusLabel}</span>
        </div>
      </div>
    </aside>
  );
}
