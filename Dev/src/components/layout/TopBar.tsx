'use client';

import { usePathname } from 'next/navigation';
import { usePortfolio } from '@/components/contexts/PortfolioContext';
import { timeAgo } from '@/components/ui/formatters';
import { PAGE_TITLES } from '@/components/layout/nav';
import { useAuthStatus } from '@/components/hooks/useAuthStatus';
import { IconLock, IconShield } from '@/components/ui/icons';
import ThemeToggle from '@/components/ui/ThemeToggle';

export default function TopBar() {
  const pathname = usePathname();
  const { isLoading, error, lastLoadedAt } = usePortfolio();
  const auth = useAuthStatus();
  const page = PAGE_TITLES[pathname] ?? { en: 'Command Center', th: 'ภาพรวม' };
  const status = error ? 'Unable to load' : isLoading ? 'Loading' : lastLoadedAt ? `Updated ${timeAgo(lastLoadedAt)}` : 'No data';

  return (
    <header className="topbar">
      <div className="topbar-title">
        <span className="en">{page.en}</span>
        <span className="th" lang="th">{page.th}</span>
      </div>
      <div className="topbar-right">
        <span className="topbar-private"><IconShield size={15} /> Local workspace</span>
        <span className="badge badge--dot topbar-status" data-tone={error ? 'negative' : isLoading || !lastLoadedAt ? 'neutral' : 'positive'} role="status">{status}</span>
        <ThemeToggle />
        {auth.pinEnabled && (
          <button type="button" className="btn btn-icon" title="Lock the app now" aria-label="Lock the app now" onClick={async () => { await auth.lockNow(); window.location.reload(); }}>
            <IconLock size={16} />
          </button>
        )}
      </div>
    </header>
  );
}
