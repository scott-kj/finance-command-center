/** PIN hashing (domain/pin.ts). */
import { describe, it, expect } from 'vitest';
import { hashPin, verifyPin, validatePinFormat } from '@/domain/pin';

describe('pin', () => {
  it('hashes with a random salt and verifies', () => {
    const h1 = hashPin('123456');
    const h2 = hashPin('123456');
    expect(h1).not.toBe(h2);
    expect(h1.startsWith('scrypt$')).toBe(true);
    expect(verifyPin('123456', h1)).toBe(true);
    expect(verifyPin('123456', h2)).toBe(true);
    expect(verifyPin('654321', h1)).toBe(false);
  });
  it('rejects malformed stored hashes', () => {
    expect(verifyPin('1234', 'nonsense')).toBe(false);
    expect(verifyPin('1234', 'scrypt$$')).toBe(false);
    expect(verifyPin('1234', 'md5$abc$def')).toBe(false);
  });
  it('validates the PIN format', () => {
    expect(validatePinFormat('1234')).toBeNull();
    expect(validatePinFormat('123456789012')).toBeNull();
    expect(validatePinFormat('123')).toMatch(/4 to 12/);
    expect(validatePinFormat('12a4')).toMatch(/digits/);
    expect(validatePinFormat('1111')).toMatch(/repeated/);
  });
});
