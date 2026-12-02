import { describe, it, expect } from 'vitest';
// @ts-expect-error Operator script deliberately uses dependency-free Node ESM.
import { encryptBackup, decryptBackup } from './finance-backup.mjs';

describe('encrypted operator backups', () => {
  const secret = 'a long test-only backup passphrase';
  it('authenticates and restores binary data, including Thai text', () => {
    const input = Buffer.concat([Buffer.from([0, 255, 1]), Buffer.from('ข้อมูลทดสอบ')]);
    expect(decryptBackup(encryptBackup(input, secret), secret)).toEqual(input);
  });
  it('rejects a wrong passphrase before restoration', () => {
    expect(() => decryptBackup(encryptBackup(Buffer.from('private'), secret), 'different passphrase')).toThrow();
  });
  it('rejects modified ciphertext and unsupported versions', () => {
    const data = JSON.parse(encryptBackup(Buffer.from('private'), secret));
    const payload = Buffer.from(data.payload, 'base64'); payload[0] ^= 1;
    data.payload = payload.toString('base64');
    expect(() => decryptBackup(JSON.stringify(data), secret)).toThrow();
    data.version = 2;
    expect(() => decryptBackup(JSON.stringify(data), secret)).toThrow('Unsupported');
  });
});
