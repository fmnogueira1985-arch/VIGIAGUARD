import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAuditEntryHash,
  hashPinWithSalt,
  signPayloadHmac,
  verifyAuditChain,
  verifyOwnerPin,
  verifyPayloadHmac,
} from './remoteCrypto';

test('scrypt PIN hashing and timing-safe verification', () => {
  const salt = 'vigiaguard-test-salt';
  const hash = hashPinWithSalt('248610', salt);

  assert.equal(verifyOwnerPin('248610', salt, hash), true);
  assert.equal(verifyOwnerPin('000000', salt, hash), false);
  assert.equal(verifyOwnerPin('', salt, hash), false);
});

test('HMAC-SHA256 payload signing detects tampering', () => {
  const secret = 'device-keystore-ephemeral-secret';
  const payload = JSON.stringify({ command: 'REQUEST_FULL_SCAN', ts: '2026-12-01T12:00:00Z' });
  const sig = signPayloadHmac(payload, secret);

  assert.equal(verifyPayloadHmac(payload, sig, secret), true);
  assert.equal(verifyPayloadHmac(payload + ' ', sig, secret), false);
  assert.equal(verifyPayloadHmac(payload, sig, 'wrong-secret'), false);
});

test('audit log hash chain validates unbroken chain and detects modification', () => {
  const e1Hmac = 'aaa111';
  const e1Prev = 'GENESIS_0000000000000000';
  const e1Hash = computeAuditEntryHash(e1Prev, '2026-12-01T10:00:00Z', 'REQUEST_QUICK_SCAN', 'owner', e1Hmac);

  const e2Hmac = 'bbb222';
  const e2Hash = computeAuditEntryHash(e1Hash, '2026-12-01T10:05:00Z', 'CAPTURE_SECURITY_REPORT', 'owner', e2Hmac);

  const entries = [
    {
      previousHash: e1Prev,
      timestamp: '2026-12-01T10:00:00Z',
      commandType: 'REQUEST_QUICK_SCAN',
      requestedBy: 'owner',
      hmacDigest: e1Hmac,
      entryHash: e1Hash,
    },
    {
      previousHash: e1Hash,
      timestamp: '2026-12-01T10:05:00Z',
      commandType: 'CAPTURE_SECURITY_REPORT',
      requestedBy: 'owner',
      hmacDigest: e2Hmac,
      entryHash: e2Hash,
    },
  ];

  assert.equal(verifyAuditChain(entries), true);

  // Tamper entry 1 commandType
  const tampered = [{ ...entries[0], commandType: 'LOCK_DEVICE_ADMIN' }, entries[1]];
  assert.equal(verifyAuditChain(tampered), false);
});
