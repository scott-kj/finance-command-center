import { expect, it } from 'vitest';
import { isActivePath } from '@/components/layout/nav';

it('marks only the current page or a descendant path active', () => {
  expect(isActivePath('/', '/')).toBe(true);
  expect(isActivePath('/portfolio', '/')).toBe(false);
  expect(isActivePath('/portfolio', '/portfolio')).toBe(true);
  expect(isActivePath('/portfolio/unit-1', '/portfolio')).toBe(true);
  expect(isActivePath('/portfolio/', '/portfolio')).toBe(true);
  expect(isActivePath('/portfolio-summary', '/portfolio')).toBe(false);
  expect(isActivePath('/portfolios', '/portfolio')).toBe(false);
  expect(isActivePath('/cashflow', '/portfolio')).toBe(false);
});
