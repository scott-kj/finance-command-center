import { expect, it } from 'vitest';
import { navigationTarget } from '../desktop/navigation';

it('restricts Electron navigation to its exact origin and external links to web protocols', () => {
  const origin = 'http://127.0.0.1:3000';
  expect(navigationTarget(`${origin}/user-setup`, origin)).toBe('internal');
  expect(navigationTarget('https://github.com/scott-kj/finance-command-center', origin)).toBe('external');
  expect(navigationTarget('http://127.0.0.1:30001', origin)).toBe('external');
  expect(navigationTarget('http://127.0.0.1:3000@evil.example', origin)).toBe('external');
  for (const url of ['file:///private.txt', 'javascript:alert(1)', 'ms-settings:privacy', 'not a url']) {
    expect(navigationTarget(url, origin)).toBe('blocked');
  }
});
