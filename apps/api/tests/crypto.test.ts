import { describe, expect, it } from 'vitest';
import {
  computeTotpCode,
  decryptSensitiveText,
  encryptSensitiveText,
  generateTotpSecret,
  hashPassword,
  verifyPassword,
  verifyTotpCode,
} from '../src/lib/crypto.js';

describe('Security cryptography helpers', () => {
  it('hashes and verifies passwords with Argon2id', async () => {
    const hash = await hashPassword('CampusFind@2026');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await verifyPassword(hash, 'CampusFind@2026')).toBe(true);
    expect(await verifyPassword(hash, 'WrongPassword@1')).toBe(false);
  });

  it('encrypts and decrypts hidden identifying details using AES-256-GCM', () => {
    const secret = 'Sticker inside back flap reading CS-204';
    const encrypted = encryptSensitiveText(secret);
    expect(encrypted).not.toContain('CS-204');
    expect(decryptSensitiveText(encrypted)).toBe(secret);
  });

  it('generates valid RFC-6238 TOTP codes for admin MFA', () => {
    const secret = generateTotpSecret();
    const code = computeTotpCode(secret);
    expect(code).toMatch(/^\d{6}$/);
    expect(verifyTotpCode(secret, code)).toBe(true);
    expect(verifyTotpCode(secret, '000000')).toBe(false);
  });
});
