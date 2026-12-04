import type { AppShieldingSettings, OwnerAuthVerification } from './types';

export function isWeakeningShielding(
  current: AppShieldingSettings,
  updates: Partial<AppShieldingSettings>
): boolean {
  const keys: Array<keyof Pick<
    AppShieldingSettings,
    | 'screenCaptureBlocked'
    | 'overlayTapBlocked'
    | 'selfAdminLockEnabled'
    | 'requireOwnerAuthToChange'
    | 'allowFaceUnlock'
    | 'allowFingerprint'
    | 'allowOwnerPinFallback'
  >> = [
    'screenCaptureBlocked',
    'overlayTapBlocked',
    'selfAdminLockEnabled',
    'requireOwnerAuthToChange',
    'allowFaceUnlock',
    'allowFingerprint',
    'allowOwnerPinFallback',
  ];

  return keys.some((key) => current[key] === true && updates[key] === false);
}

export function hasAtLeastOneAuthMethod(
  current: AppShieldingSettings,
  updates: Partial<AppShieldingSettings>
): boolean {
  const nextFace =
    typeof updates.allowFaceUnlock === 'boolean'
      ? updates.allowFaceUnlock
      : current.allowFaceUnlock;
  const nextFinger =
    typeof updates.allowFingerprint === 'boolean'
      ? updates.allowFingerprint
      : current.allowFingerprint;
  const nextPin =
    typeof updates.allowOwnerPinFallback === 'boolean'
      ? updates.allowOwnerPinFallback
      : current.allowOwnerPinFallback;
  const nextRequireAuth =
    typeof updates.requireOwnerAuthToChange === 'boolean'
      ? updates.requireOwnerAuthToChange
      : current.requireOwnerAuthToChange;

  if (!nextRequireAuth) return true;
  return nextFace || nextFinger || nextPin;
}

export function validateOwnerAuthForAction(params: {
  shielding: AppShieldingSettings;
  auth?: OwnerAuthVerification;
  verifyPinFn: (pin: string) => boolean;
}): { ok: boolean; error?: string; methodLabel?: string } {
  const { shielding, auth, verifyPinFn } = params;

  if (!shielding.requireOwnerAuthToChange) {
    return { ok: true, methodLabel: 'Sem exigência de bloqueio' };
  }

  if (!auth) {
    return {
      ok: false,
      error:
        'Confirme sua identidade (Rosto, Digital ou PIN do dono) para alterar ou desligar esta proteção.',
    };
  }

  if (auth.method === 'face') {
    if (!shielding.allowFaceUnlock) {
      return {
        ok: false,
        error: 'O desbloqueio por reconhecimento facial está desativado nas configurações.',
      };
    }
    return { ok: true, methodLabel: 'Reconhecimento Facial' };
  }

  if (auth.method === 'fingerprint') {
    if (!shielding.allowFingerprint) {
      return {
        ok: false,
        error: 'O desbloqueio por impressão digital está desativado nas configurações.',
      };
    }
    return { ok: true, methodLabel: 'Impressão Digital' };
  }

  if (auth.method === 'pin') {
    if (!shielding.allowOwnerPinFallback) {
      return {
        ok: false,
        error: 'O uso de PIN alternativo está desativado nas configurações.',
      };
    }
    const pin = (auth.pin ?? '').trim();
    if (!pin || !verifyPinFn(pin)) {
      return {
        ok: false,
        error: 'PIN incorreto. A proteção foi mantida ativada.',
      };
    }
    return { ok: true, methodLabel: 'PIN do Dono' };
  }

  return { ok: false, error: 'Método de confirmação não reconhecido.' };
}
