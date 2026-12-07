import { describe, expect, it, vi } from 'vitest';
import {
  canTransitionClaimStatus,
  canTransitionCustodyStatus,
  canTransitionItemStatus,
} from '@campus-find/shared';
import {
  computeAuditEntryHash,
  decryptSensitiveJson,
  encryptSensitiveJson,
} from '../src/lib/crypto.js';
import {
  createSignedObjectUrl,
  verifySignedObjectUrl,
} from '../src/lib/storage.js';

describe('Independent state machines', () => {
  it('enforces independent ItemStatus, ClaimStatus, and CustodyStatus transitions', () => {
    expect(canTransitionItemStatus('REPORTED_FOUND', 'IN_COLLEGE_CUSTODY')).toBe(true);
    expect(canTransitionItemStatus('RETURNED', 'REPORTED_FOUND')).toBe(false);

    expect(canTransitionClaimStatus('PENDING', 'UNDER_REVIEW')).toBe(true);
    expect(canTransitionClaimStatus('UNDER_REVIEW', 'APPROVED')).toBe(true);
    expect(canTransitionClaimStatus('REJECTED', 'APPROVED')).toBe(false);

    expect(canTransitionCustodyStatus('IN_CUSTODY', 'RELEASE_AUTHORIZED')).toBe(true);
    expect(canTransitionCustodyStatus('RETURNED', 'IN_CUSTODY')).toBe(false);
  });
});

describe('Encrypted ownership evidence & signed private storage URLs', () => {
  it('encrypts and decrypts structured ownership verification answers', () => {
    const payload = { serialSuffix: '9921', purchaseYear: '2025' };
    const cipher = encryptSensitiveJson(payload);
    expect(cipher).not.toContain('9921');
    expect(decryptSensitiveJson<typeof payload>(cipher)).toEqual(payload);
  });

  it('creates verifiable signed URLs and rejects tampered or expired signatures', () => {
    const key = 'private-evidence/claims/receipt-1.webp';
    const signedUrl = createSignedObjectUrl(key, 120);
    const url = new URL(signedUrl);
    const exp = Number(url.searchParams.get('exp'));
    const sig = url.searchParams.get('sig')!;

    expect(verifySignedObjectUrl(key, exp, sig)).toBe(true);
    expect(verifySignedObjectUrl('private-evidence/claims/other.webp', exp, sig)).toBe(false);
    expect(verifySignedObjectUrl(key, Math.floor(Date.now() / 1000) - 10, sig)).toBe(false);
  });
});

describe('Immutable-style audit log hash chaining', () => {
  it('produces deterministic SHA-256 chain hashes sensitive to mutations', () => {
    const h1 = computeAuditEntryHash({
      prevHash: null,
      actorId: 'user-1',
      action: 'CLAIM_APPROVED_TRANSACTIONAL',
      entity: 'claim',
      entityId: 'claim-1',
      status: 'SUCCESS',
      createdAtIso: '2026-12-07T10:00:00.000Z',
    });

    const h2 = computeAuditEntryHash({
      prevHash: h1,
      actorId: 'user-2',
      action: 'CUSTODY_HANDOVER_RETURNED',
      entity: 'custody_record',
      entityId: 'cus-1',
      status: 'SUCCESS',
      createdAtIso: '2026-12-07T10:05:00.000Z',
    });

    const tamperedH2 = computeAuditEntryHash({
      prevHash: 'tampered',
      actorId: 'user-2',
      action: 'CUSTODY_HANDOVER_RETURNED',
      entity: 'custody_record',
      entityId: 'cus-1',
      status: 'SUCCESS',
      createdAtIso: '2026-12-07T10:05:00.000Z',
    });

    expect(h1).toHaveLength(64);
    expect(h2).not.toBe(tamperedH2);
  });
});
