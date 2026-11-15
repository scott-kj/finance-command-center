'use client';

import { useTheme } from '@/components/contexts/ThemeContext';
import { IconMoon, IconSun } from '@/components/ui/icons';

/** Dark ⇄ Light switch. Dark is the default; the choice persists (localStorage + user_settings.theme). */
export default function ThemeToggle({ showLabel = true, className }: { showLabel?: boolean; className?: string }) {
  const { theme, toggle } = useTheme();
  const next = theme === 'dark' ? 'light' : 'dark';
  return (
    <button
      type="button"
      className={`btn btn-sm theme-toggle${className ? ` ${className}` : ''}`}
      onClick={toggle}
      aria-pressed={theme === 'light'}
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
    >
      {theme === 'dark' ? <IconSun size={14} /> : <IconMoon size={14} />}
      {showLabel && <span className="theme-label">{theme === 'dark' ? 'Light' : 'Dark'}</span>}
    </button>
  );
}
