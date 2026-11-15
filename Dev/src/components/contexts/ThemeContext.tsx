'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type Theme = 'dark' | 'light';

import { THEME_STORAGE_KEY } from '@/lib/theme-bootstrap';
import { apiFetch, jsonInit } from '@/lib/api';

interface ThemeContextValue {
  theme: Theme;
  setTheme: (t: Theme) => void;
  toggle: () => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function readStored(): Theme | null {
  try {
    const t = localStorage.getItem(THEME_STORAGE_KEY);
    return t === 'light' || t === 'dark' ? t : null;
  } catch {
    return null;
  }
}

function apply(t: Theme) {
  const root = document.documentElement;
  root.setAttribute('data-theme', t);
  root.style.colorScheme = t;
}

/**
 * Colour-scheme state. Dark is the default; Light is opt-in via the toggle in the top bar.
 * The choice is kept in localStorage (instant on next launch) and mirrored to user_settings.theme.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>('dark');

  // Adopt what the bootstrap script chose, then fall back to the database when nothing is stored.
  useEffect(() => {
    const stored = readStored();
    if (stored) { setThemeState(stored); apply(stored); return; }
    let cancelled = false;
    apiFetch('/api/setup/theme', { cache: 'no-store' }).then((r) => {
      if (!r.ok && (r.network || r.raw === null)) return; // keep dark
      const t: Theme = (r.raw?.data as { theme?: string } | undefined)?.theme === 'light' ? 'light' : 'dark';
      if (cancelled) return;
      setThemeState(t);
      apply(t);
      try { localStorage.setItem(THEME_STORAGE_KEY, t); } catch { /* private mode */ }
    });
    return () => { cancelled = true; };
  }, []);

  const setTheme = useCallback((t: Theme) => {
    setThemeState(t);
    apply(t);
    try { localStorage.setItem(THEME_STORAGE_KEY, t); } catch { /* private mode */ }
    void apiFetch('/api/setup/theme', jsonInit('PUT', { theme: t })); // best effort
  }, []);

  const value = useMemo<ThemeContextValue>(() => ({ theme, setTheme, toggle: () => setTheme(theme === 'dark' ? 'light' : 'dark') }), [theme, setTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within a ThemeProvider');
  return ctx;
}
