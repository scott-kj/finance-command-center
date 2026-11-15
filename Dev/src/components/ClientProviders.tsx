'use client';

import React from 'react';
import { PortfolioProvider } from '@/components/contexts/PortfolioContext';
import { ThemeProvider } from '@/components/contexts/ThemeContext';
import { LockGate } from '@/components/LockGate';
import { SystemBanner } from '@/components/SystemBanner';

export function ClientProviders({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <LockGate>
        <PortfolioProvider>
          <SystemBanner />
          {children}
        </PortfolioProvider>
      </LockGate>
    </ThemeProvider>
  );
}
