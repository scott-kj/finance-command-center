'use client';

import Sidebar from '@/components/layout/Sidebar';
import TopBar from '@/components/layout/TopBar';
import MobileNav from '@/components/layout/MobileNav';

/**
 * App Shell
 * Wraps the entire application with the layout chrome (sidebar, topbar, mobile nav).
 * Portfolio state is provided by ClientProviders at the root layout.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-layout">
      <Sidebar />
      <div className="app-main">
        <TopBar />
        <main id="main" tabIndex={-1} className="app-content">{children}</main>
      </div>
      <MobileNav />
    </div>
  );
}
