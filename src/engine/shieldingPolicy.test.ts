import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hasAtLeastOneAuthMethod,
  isWeakeningShielding,
  validateOwnerAuthForAction,
} from './shieldingPolicy';
import type { AppShieldingSettings } from './types';

const BASE_SHIELDING: AppShieldingSettings = {
  screenCaptureBlocked: true,
  overlayTapBlocked: true,
  selfAdminLockEnabled: true,
  requireOwnerAuthToChange: true,
  allowFaceUnlock: true,
  allowFingerprint: true,
  allowOwnerPinFallback: true,
  alwaysOnVpnRecommended: true,
  selfIntegrityVerified: true,
  selfPackageSignatureSha256: 'abc123',
};

test('isWeakeningShielding detects disabling protections but allows enabling them', () => {
  assert.equal(isWeakeningShielding(BASE_SHIELDING, { selfAdminLockEnabled: false }), true);
  assert.equal(isWeakeningShielding(BASE_SHIELDING, { screenCaptureBlocked: false }), true);
  assert.equal(
    isWeakeningShielding({ ...BASE_SHIELDING, selfAdminLockEnabled: false }, { selfAdminLockEnabled: true }),
    false
  );
});

test('hasAtLeastOneAuthMethod rejects disabling the final remaining unlock method', () => {
  const onlyPin: AppShieldingSettings = {
    ...BASE_SHIELDING,
    allowFaceUnlock: false,
    allowFingerprint: false,
    allowOwnerPinFallback: true,
  };
  assert.equal(hasAtLeastOneAuthMethod(onlyPin, { allowOwnerPinFallback: false }), false);
  assert.equal(hasAtLeastOneAuthMethod(BASE_SHIELDING, { allowFaceUnlock: false }), true);
  assert.equal(
    hasAtLeastOneAuthMethod(onlyPin, { requireOwnerAuthToChange: false }),
    true
  );
});

test('validateOwnerAuthForAction accepts enabled face, fingerprint, or valid PIN and rejects missing/wrong PIN', () => {
  const verifyPin = (pin: string) => pin === '248610';

  assert.equal(
    validateOwnerAuthForAction({ shielding: BASE_SHIELDING, verifyPinFn: verifyPin }).ok,
    false
  );
  assert.equal(
    validateOwnerAuthForAction({
      shielding: BASE_SHIELDING,
      auth: { method: 'face' },
      verifyPinFn: verifyPin,
    }).ok,
    true
  );
  assert.equal(
    validateOwnerAuthForAction({
      shielding: BASE_SHIELDING,
      auth: { method: 'fingerprint' },
      verifyPinFn: verifyPin,
    }).ok,
    true
  );
  assert.equal(
    validateOwnerAuthForAction({
      shielding: BASE_SHIELDING,
      auth: { method: 'pin', pin: '000000' },
      verifyPinFn: verifyPin,
    }).ok,
    false
  );
  assert.equal(
    validateOwnerAuthForAction({
      shielding: BASE_SHIELDING,
      auth: { method: 'pin', pin: '248610' },
      verifyPinFn: verifyPin,
    }).ok,
    true
  );

  // Disabled face unlock must be rejected
  assert.equal(
    validateOwnerAuthForAction({
      shielding: { ...BASE_SHIELDING, allowFaceUnlock: false },
      auth: { method: 'face' },
      verifyPinFn: verifyPin,
    }).ok,
    false
  );
});
