import type { ComponentType, SVGProps } from 'react';
import { IconOverview, IconCashflow, IconBalance, IconBuilding, IconInvest, IconShield, IconTax, IconSettings, IconWallet } from '@/components/ui/icons';

export interface NavItem {
  label: string;
  short: string;
  thai: string;
  href: string;
  icon: ComponentType<SVGProps<SVGSVGElement> & { size?: number }>;
  group: 'primary' | 'settings';
}

/** Single source of truth for the information architecture (sidebar, top bar titles, mobile nav). */
export const NAV_ITEMS: NavItem[] = [
  { label: 'Overview', short: 'Home', thai: 'ภาพรวม', href: '/', icon: IconOverview, group: 'primary' },
  { label: 'Accounting', short: 'Accounts', thai: 'บัญชีรายรับรายจ่าย', href: '/accounting', icon: IconWallet, group: 'primary' },
  { label: 'Cash Flow', short: 'Cash', thai: 'กระแสเงินสด', href: '/cashflow', icon: IconCashflow, group: 'primary' },
  { label: 'Balance sheet', short: 'Balance', thai: 'สินทรัพย์และหนี้สิน', href: '/assets-liabilities', icon: IconBalance, group: 'primary' },
  { label: 'Real estate', short: 'Property', thai: 'อสังหาริมทรัพย์', href: '/portfolio', icon: IconBuilding, group: 'primary' },
  { label: 'Investments', short: 'Invest', thai: 'การลงทุน', href: '/investments', icon: IconInvest, group: 'primary' },
  { label: 'Insurance', short: 'Cover', thai: 'ความคุ้มครอง', href: '/insurance', icon: IconShield, group: 'primary' },
  { label: 'Tax Planning', short: 'Tax', thai: 'วางแผนภาษี', href: '/tax-planning', icon: IconTax, group: 'primary' },
  { label: 'Setup & roadmap', short: 'Setup', thai: 'จัดการข้อมูลและแผนเป้าหมาย', href: '/user-setup', icon: IconSettings, group: 'settings' },
];

export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || (href !== '/' && pathname.startsWith(`${href}/`));
}

export const PAGE_TITLES: Record<string, { en: string; th: string }> = Object.fromEntries(
  NAV_ITEMS.map((n) => [n.href, { en: n.label, th: n.thai }]),
);
