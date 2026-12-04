/**
 * Line icons (16–20px, 1.5px stroke). Inline SVG keeps the bundle dependency-free
 * and lets icons inherit `currentColor` from the design tokens.
 */
import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 18, children, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...rest}>
      {children}
    </svg>
  );
}

export const IconOverview = (p: IconProps) => (
  <Svg {...p}><rect x="3" y="3" width="8" height="8" rx="1.5" /><rect x="13" y="3" width="8" height="5" rx="1.5" /><rect x="13" y="10" width="8" height="11" rx="1.5" /><rect x="3" y="13" width="8" height="8" rx="1.5" /></Svg>
);
export const IconCashflow = (p: IconProps) => (
  <Svg {...p}><path d="M3 17l5-5 4 4 9-9" /><path d="M15 7h6v6" /></Svg>
);
export const IconWallet = (p: IconProps) => (
  <Svg {...p}><path d="M20 8V5a2 2 0 00-2-2H6a3 3 0 000 6h14v11H6a3 3 0 01-3-3V6" /><path d="M20 12h-5v5h5" /><path d="M17 14.5h.01" /></Svg>
);
export const IconBalance = (p: IconProps) => (
  <Svg {...p}><path d="M12 3v18" /><path d="M5 7h14" /><path d="M5 7l-3 7a3 3 0 006 0L5 7z" /><path d="M19 7l-3 7a3 3 0 006 0l-3-7z" /></Svg>
);
export const IconBuilding = (p: IconProps) => (
  <Svg {...p}><path d="M4 21V5a1 1 0 011-1h9a1 1 0 011 1v16" /><path d="M15 9h4a1 1 0 011 1v11" /><path d="M2 21h20" /><path d="M8 8h2M8 12h2M8 16h2M12 8h0M12 12h0M12 16h0" /></Svg>
);
export const IconInvest = (p: IconProps) => (
  <Svg {...p}><path d="M4 20h16" /><path d="M6 16V9" /><path d="M11 16V4" /><path d="M16 16v-6" /><path d="M21 16v-3" /></Svg>
);
export const IconShield = (p: IconProps) => (
  <Svg {...p}><path d="M12 3l8 3v6c0 4.5-3.2 7.9-8 9-4.8-1.1-8-4.5-8-9V6l8-3z" /><path d="M9 12l2 2 4-4" /></Svg>
);
export const IconTax = (p: IconProps) => (
  <Svg {...p}><path d="M6 3h9l5 5v13a1 1 0 01-1 1H6a1 1 0 01-1-1V4a1 1 0 011-1z" /><path d="M14 3v6h6" /><path d="M9 14l6-6" /><circle cx="9.5" cy="9.5" r="1" /><circle cx="14.5" cy="14.5" r="1" /></Svg>
);
export const IconSettings = (p: IconProps) => (
  <Svg {...p}><path d="M4 6h16" /><path d="M4 12h16" /><path d="M4 18h16" /><circle cx="9" cy="6" r="2" fill="var(--bg-sunken)" /><circle cx="15" cy="12" r="2" fill="var(--bg-sunken)" /><circle cx="8" cy="18" r="2" fill="var(--bg-sunken)" /></Svg>
);
export const IconMore = (p: IconProps) => (
  <Svg {...p}><circle cx="5" cy="12" r="1.2" fill="currentColor" /><circle cx="12" cy="12" r="1.2" fill="currentColor" /><circle cx="19" cy="12" r="1.2" fill="currentColor" /></Svg>
);
export const IconClose = (p: IconProps) => (
  <Svg {...p}><path d="M6 6l12 12M18 6L6 18" /></Svg>
);
export const IconRefresh = (p: IconProps) => (
  <Svg {...p}><path d="M20 12a8 8 0 01-14.2 5" /><path d="M4 12a8 8 0 0114.2-5" /><path d="M18 3v4h-4" /><path d="M6 21v-4h4" /></Svg>
);
export const IconUpload = (p: IconProps) => (
  <Svg {...p}><path d="M12 16V4" /><path d="M7 9l5-5 5 5" /><path d="M4 20h16" /></Svg>
);
export const IconLock = (p: IconProps) => (
  <Svg {...p}><rect x="5" y="11" width="14" height="10" rx="1.5" /><path d="M8 11V7a4 4 0 018 0v4" /></Svg>
);
export const IconMark = (p: IconProps) => (
  <Svg {...p} strokeWidth={1.75}><path d="M5 19L12 5l7 14" /><path d="M8.5 13.5h7" /></Svg>
);
export const IconSun = (p: IconProps) => (
  <Svg {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></Svg>
);
export const IconMoon = (p: IconProps) => (
  <Svg {...p}><path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z" /></Svg>
);
