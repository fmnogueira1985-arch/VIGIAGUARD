import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  EyeOff,
  Fingerprint,
  Lock,
  MousePointerClick,
  ScanFace,
  ShieldCheck,
} from 'lucide-react';
import type { AppShieldingSettings, OwnerAuthVerification } from '../engine/types';
import {
  hasAtLeastOneAuthMethod,
  isWeakeningShielding,
} from '../engine/shieldingPolicy';
import { OwnerAuthModal } from './OwnerAuthModal';

interface AppShieldingViewProps {
  shielding: AppShieldingSettings;
  onUpdateShielding: (
    updates: Partial<AppShieldingSettings>,
    authVerification?: OwnerAuthVerification
  ) => Promise<{ ok: boolean; requiresOwnerAuth?: boolean; message: string }>;
  onTestOwnerAuth: (
    authVerification: OwnerAuthVerification
  ) => Promise<{ ok: boolean; message: string }>;
}

export function AppShieldingView({
  shielding,
  onUpdateShielding,
  onTestOwnerAuth,
}: AppShieldingViewProps) {
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [pendingUpdates, setPendingUpdates] = useState<Partial<AppShieldingSettings> | null>(
    null
  );
  const [pendingAuthLabel, setPendingAuthLabel] = useState('');
  const [isTestAuthMode, setIsTestAuthMode] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showTech, setShowTech] = useState(false);

  const activeCount = [
    shielding.screenCaptureBlocked,
    shielding.overlayTapBlocked,
    shielding.selfAdminLockEnabled,
    shielding.requireOwnerAuthToChange,
  ].filter(Boolean).length;

  const handleRequestChange = async (
    updates: Partial<AppShieldingSettings>,
    description: string
  ) => {
    setFeedback(null);
    setModalError(null);
    if (!hasAtLeastOneAuthMethod(shielding, updates)) {
      setFeedback({
        ok: false,
        message:
          'Deixe pelo menos uma forma de confirmação marcada (Rosto, Digital ou PIN) para não perder o acesso às proteções.',
      });
      return;
    }
    if (shielding.requireOwnerAuthToChange && isWeakeningShielding(shielding, updates)) {
      setIsTestAuthMode(false);
      setPendingUpdates(updates);
      setPendingAuthLabel(description);
      return;
    }
    const res = await onUpdateShielding(updates);
    if (res.requiresOwnerAuth) {
      setIsTestAuthMode(false);
      setPendingUpdates(updates);
      setPendingAuthLabel(description);
      return;
    }
    setFeedback({ ok: res.ok, message: res.message });
  };

  const handleConfirmAuthModal = async (auth: OwnerAuthVerification) => {
    setSubmitting(true);
    setModalError(null);
    try {
      if (isTestAuthMode) {
        const res = await onTestOwnerAuth(auth);
        if (!res.ok) {
          setModalError(res.message);
          return;
        }
        setFeedback({ ok: true, message: res.message });
        setIsTestAuthMode(false);
        return;
      }

      if (!pendingUpdates) return;
      const res = await onUpdateShielding(pendingUpdates, auth);
      if (!res.ok) {
        setModalError(res.message);
        return;
      }
      setPendingUpdates(null);
      setFeedback({ ok: true, message: res.message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Summary Card */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-6 h-6 text-emerald-700 shrink-0" aria-hidden="true" />
              <h2 className="text-xl font-bold text-slate-900">
                Blindagem do Próprio VigiaGuard ({activeCount} de 4 proteções ligadas)
              </h2>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">
              Estas travas impedem que outro aplicativo espião grave a tela do VigiaGuard, clique por cima dos botões, desligue suas proteções ou apague o aplicativo sem a sua permissão.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setModalError(null);
              setPendingUpdates(null);
              setIsTestAuthMode(true);
              setPendingAuthLabel(
                'Teste como o VigiaGuard pede seu Rosto (Facial), Digital ou PIN antes de liberar qualquer mudança importante:'
              );
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            <ScanFace className="w-4 h-4" aria-hidden="true" />
            <span>Testar Rosto / Digital / PIN</span>
          </button>
        </div>

        {feedback && (
          <div
            role="status"
            className={`p-3.5 rounded-lg border text-sm font-medium ${
              feedback.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            {feedback.message}
          </div>
        )}
      </section>

      {/* 4 Main Plain-Language Shields */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* 1. FLAG_SECURE */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <EyeOff className="w-5 h-5 text-slate-800 shrink-0" aria-hidden="true" />
                <h3 className="text-sm font-bold text-slate-900">
                  Tela invisível para espiões
                </h3>
              </div>
              <span
                className={`text-xs font-semibold ${
                  shielding.screenCaptureBlocked ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                {shielding.screenCaptureBlocked ? 'Ligado' : 'Desligado'}
              </span>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              Se alguém estiver espelhando seu celular ou tentando tirar print, a tela do VigiaGuard fica toda preta para o invasor.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              void handleRequestChange(
                { screenCaptureBlocked: !shielding.screenCaptureBlocked },
                'Confirme com Rosto, Digital ou PIN para desligar a proteção de tela invisível.'
              )
            }
            className={`w-full py-2.5 text-xs font-semibold rounded-lg border transition-colors ${
              shielding.screenCaptureBlocked
                ? 'bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200'
                : 'bg-slate-900 border-slate-900 text-white hover:bg-slate-800'
            }`}
          >
            {shielding.screenCaptureBlocked ? 'Desligar proteção de tela' : 'Ligar proteção de tela'}
          </button>
        </div>

        {/* 2. Overlay Tapjacking Protection */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MousePointerClick className="w-5 h-5 text-slate-800 shrink-0" aria-hidden="true" />
                <h3 className="text-sm font-bold text-slate-900">
                  Bloquear cliques falsos por cima
                </h3>
              </div>
              <span
                className={`text-xs font-semibold ${
                  shielding.overlayTapBlocked ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                {shielding.overlayTapBlocked ? 'Ligado' : 'Desligado'}
              </span>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              Impede que outro aplicativo coloque uma camada invisível na frente dos botões do VigiaGuard para enganar o seu toque.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              void handleRequestChange(
                { overlayTapBlocked: !shielding.overlayTapBlocked },
                'Confirme com Rosto, Digital ou PIN para desligar o bloqueio contra cliques falsos.'
              )
            }
            className={`w-full py-2.5 text-xs font-semibold rounded-lg border transition-colors ${
              shielding.overlayTapBlocked
                ? 'bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200'
                : 'bg-slate-900 border-slate-900 text-white hover:bg-slate-800'
            }`}
          >
            {shielding.overlayTapBlocked ? 'Desligar bloqueio de cliques' : 'Ligar bloqueio de cliques'}
          </button>
        </div>

        {/* 3. Optional Self Device Admin Lock */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Lock className="w-5 h-5 text-slate-800 shrink-0" aria-hidden="true" />
                <h3 className="text-sm font-bold text-slate-900">
                  Impedir remoção fácil (Trava do Dono)
                </h3>
              </div>
              <span
                className={`text-xs font-semibold ${
                  shielding.selfAdminLockEnabled ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                {shielding.selfAdminLockEnabled ? 'Ligado' : 'Desligado'}
              </span>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              Ativa o VigiaGuard como Administrador opcional do celular. Assim nenhum invasor apaga o aplicativo rápido — mas você pode desligar a trava quando quiser confirmando sua identidade.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              void handleRequestChange(
                { selfAdminLockEnabled: !shielding.selfAdminLockEnabled },
                'Confirme com Rosto, Digital ou PIN para desligar a trava contra remoção do VigiaGuard.'
              )
            }
            className={`w-full py-2.5 text-xs font-semibold rounded-lg border transition-colors ${
              shielding.selfAdminLockEnabled
                ? 'bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200'
                : 'bg-slate-900 border-slate-900 text-white hover:bg-slate-800'
            }`}
          >
            {shielding.selfAdminLockEnabled
              ? 'Desligar trava contra remoção'
              : 'Ligar trava contra remoção'}
          </button>
        </div>

        {/* 4. Biometrics (Face + Fingerprint + PIN) */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Fingerprint className="w-5 h-5 text-slate-800 shrink-0" aria-hidden="true" />
                <h3 className="text-sm font-bold text-slate-900">
                  Pedir Rosto (Facial), Digital ou PIN
                </h3>
              </div>
              <span
                className={`text-xs font-semibold ${
                  shielding.requireOwnerAuthToChange ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                {shielding.requireOwnerAuthToChange ? 'Ligado' : 'Desligado'}
              </span>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              Exige a confirmação do dono para desligar o Firewall de bloqueio de internet ou mexer nas proteções do VigiaGuard.
            </p>

            <div className="space-y-2 pt-1 text-xs text-slate-800">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={shielding.allowFaceUnlock}
                  onChange={() =>
                    void handleRequestChange(
                      { allowFaceUnlock: !shielding.allowFaceUnlock },
                      'Confirme sua identidade para desativar o desbloqueio por rosto (facial).'
                    )
                  }
                  className="w-4 h-4 rounded border-slate-300 text-slate-900"
                />
                <span>Aceitar Reconhecimento Facial (rosto)</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={shielding.allowFingerprint}
                  onChange={() =>
                    void handleRequestChange(
                      { allowFingerprint: !shielding.allowFingerprint },
                      'Confirme sua identidade para desativar a impressão digital.'
                    )
                  }
                  className="w-4 h-4 rounded border-slate-300 text-slate-900"
                />
                <span>Aceitar Impressão Digital</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={shielding.allowOwnerPinFallback}
                  onChange={() =>
                    void handleRequestChange(
                      { allowOwnerPinFallback: !shielding.allowOwnerPinFallback },
                      'Confirme sua identidade para desativar o PIN alternativo.'
                    )
                  }
                  className="w-4 h-4 rounded border-slate-300 text-slate-900"
                />
                <span>Aceitar PIN do dono como reserva</span>
              </label>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              void handleRequestChange(
                { requireOwnerAuthToChange: !shielding.requireOwnerAuthToChange },
                'Confirme com Rosto, Digital ou PIN para desligar o pedido de senha/biometria.'
              )
            }
            className={`w-full py-2.5 text-xs font-semibold rounded-lg border transition-colors ${
              shielding.requireOwnerAuthToChange
                ? 'bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200'
                : 'bg-slate-900 border-slate-900 text-white hover:bg-slate-800'
            }`}
          >
            {shielding.requireOwnerAuthToChange
              ? 'Desligar pedido de confirmação'
              : 'Ligar pedido de confirmação'}
          </button>
        </div>
      </section>

      {/* Self-Integrity Verification Strip */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <p className="text-sm font-bold text-slate-900">
              Aplicativo VigiaGuard original e sem adulteração
            </p>
            <p className="text-xs text-slate-600">
              A assinatura digital do aplicativo confere com o código original ({' '}
              <span className="font-mono text-slate-800">
                {shielding.selfPackageSignatureSha256.slice(0, 16)}...
              </span>
              ) e os arquivos salvos usam criptografia do aparelho.
            </p>
          </div>
        </div>
      </section>

      {/* Collapsible Technical Details */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <button
          type="button"
          onClick={() => setShowTech((v) => !v)}
          aria-expanded={showTech}
          className="w-full flex items-center justify-between gap-3 text-left"
        >
          <span className="text-sm font-semibold text-slate-800">
            Como funciona no Android real (para suporte técnico)
          </span>
          {showTech ? (
            <ChevronUp className="w-4 h-4 text-slate-600" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-600" aria-hidden="true" />
          )}
        </button>

        {showTech && (
          <div className="mt-4 pt-4 border-t border-slate-200 space-y-2.5 text-xs text-slate-700 leading-relaxed">
            <p>
              <strong>Reconhecimento Facial + Digital + PIN (<code className="font-mono">BiometricPrompt</code>):</strong> no código Kotlin nativo (<code className="font-mono">AppSelfShieldManager.kt</code>), usamos <code className="font-mono">BIOMETRIC_STRONG or BIOMETRIC_WEAK or DEVICE_CREDENTIAL</code>, que habilita automaticamente o desbloqueio facial, o leitor de digital e o PIN/padrão do Android.
            </p>
            <p>
              <strong>Trava de Administrador própria (<code className="font-mono">VigiaDeviceAdminReceiver</code>):</strong> ao ativar via <code className="font-mono">ACTION_ADD_DEVICE_ADMIN</code>, o Android impede a desinstalação direta por apps ou usuários comuns. Como o receptor pertence ao próprio VigiaGuard, o dono pode desligá-lo instantaneamente via <code className="font-mono">DevicePolicyManager.removeActiveAdmin()</code> após passar pela biometria.
            </p>
            <p>
              <strong>Proteção visual (<code className="font-mono">FLAG_SECURE</code> + <code className="font-mono">filterTouchesWhenObscured</code>):</strong> escurece capturas de tela/espelhamento e descarta toques quando houver janela sobreposta.
            </p>
          </div>
        )}
      </section>

      <OwnerAuthModal
        open={isTestAuthMode || pendingUpdates !== null}
        actionDescription={pendingAuthLabel}
        shielding={shielding}
        errorMessage={modalError}
        submitting={submitting}
        onConfirm={(auth) => void handleConfirmAuthModal(auth)}
        onCancel={() => {
          setIsTestAuthMode(false);
          setPendingUpdates(null);
          setModalError(null);
        }}
      />
    </div>
  );
}
