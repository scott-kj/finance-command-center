'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { useState, useRef, useEffect } from 'react';
import { NAV_ITEMS, isActivePath } from '@/components/layout/nav';
import { IconMore, IconClose } from '@/components/ui/icons';

const MAIN_TABS = NAV_ITEMS.slice(0, 4);
const MORE_ITEMS = NAV_ITEMS.slice(4);

export default function MobileNav() {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  // Native modal dialogs handle focus containment, Escape and focus restoration.
  useEffect(() => { dialogRef.current?.close(); }, [pathname]);
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 769px)');
    const closeOnDesktop = () => { if (desktop.matches) dialogRef.current?.close(); };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  const isMoreActive = MORE_ITEMS.some((item) => isActivePath(pathname, item.href));

  return (
    <>
      <dialog ref={dialogRef} className="mobile-sheet" aria-labelledby="mobile-more-title" onClose={() => setMoreOpen(false)} onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
        <div className="mobile-sheet-content">
          <div className="mobile-sheet-head">
            <h2 id="mobile-more-title" className="panel-title">Your workspace</h2>
            <button type="button" onClick={() => dialogRef.current?.close()} className="btn btn-icon" aria-label="Close menu"><IconClose size={18} /></button>
          </div>
          <nav aria-label="More pages">
            {MORE_ITEMS.map((item) => {
              const active = isActivePath(pathname, item.href);
              const Icon = item.icon;
              return (
                <Link key={item.href} href={item.href} onClick={() => dialogRef.current?.close()} className={`mobile-sheet-item${active ? ' active' : ''}`} aria-current={active ? 'page' : undefined}>
                  <Icon />
                  <span className="t"><b>{item.label}</b><small lang="th">{item.thai}</small></span>
                </Link>
              );
            })}
          </nav>
        </div>
      </dialog>
      <nav className="mobile-nav" aria-label="Mobile navigation">
        <div className="mobile-nav-bar">
          {MAIN_TABS.map((tab) => {
            const active = isActivePath(pathname, tab.href);
            const Icon = tab.icon;
            return (
              <Link key={tab.href} href={tab.href} className={`mobile-tab${active ? ' active' : ''}`} aria-current={active ? 'page' : undefined}>
                <Icon /><span>{tab.short}</span>
              </Link>
            );
          })}
          <button type="button" className={`mobile-tab${isMoreActive || moreOpen ? ' active' : ''}`} onClick={() => { dialogRef.current?.showModal(); setMoreOpen(true); }} aria-expanded={moreOpen} aria-haspopup="dialog" aria-label="More pages">
            <IconMore /><span>More</span>
          </button>
        </div>
      </nav>
    </>
  );
}
