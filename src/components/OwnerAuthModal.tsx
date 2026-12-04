import React, { useEffect, useState } from 'react';
import { Fingerprint, KeyRound, Lock, ScanFace, X } from 'lucide-react';
import type { AppShieldingSettings, OwnerAuthVerification } from '../engine/types';

interface OwnerAuthModalProps {
  open: boolean;
  actionDescription: string;
  shielding: AppShieldingSettings;
  errorMessage: string | null;
  submitting: boolean;
  onConfirm: (auth: OwnerAuthVerification) => void;
  onCancel: () => void;
}

export function OwnerAuthModal({
  open,
  actionDescription,
  shielding,
  errorMessage,
  submitting,
  onConfirm,
  onCancel,
}: OwnerAuthModalProps) {
  const [pinInput, setPinInput] = useState('');

  useEffect(() => {
    if (!open) {
      setPinInput('');
    }
  }, [open]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="owner-auth-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-5 shadow-lg">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Lock className="w-5 h-5 text-slate-900 shrink-0" aria-hidden="true" />
            <h3 id="owner-auth-title" className="text-lg font-bold text-slate-900">
              Confirme que é você (dono)
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Fechar janela de confirmação"
            className="p-1 text-slate-500 hover:text-slate-900 rounded"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-slate-700 leading-relaxed">
          {actionDescription}
        </p>

        {errorMessage && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-800"
          >
            {errorMessage}
          </div>
        )}

        <div className="space-y-2.5">
          {shielding.allowFaceUnlock && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => onConfirm({ method: 'face' })}
              className="w-full flex items-center justify-center gap-2.5 px-4 py-3 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors"
            >
              <ScanFace className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>Desbloquear com Rosto (Reconhecimento Facial)</span>
            </button>
          )}

          {shielding.allowFingerprint && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => onConfirm({ method: 'fingerprint' })}
              className="w-full flex items-center justify-center gap-2.5 px-4 py-3 text-sm font-semibold text-slate-900 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200 disabled:opacity-50 transition-colors"
            >
              <Fingerprint className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>Desbloquear com Impressão Digital</span>
            </button>
          )}
        </div>

        {shielding.allowOwnerPinFallback && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onConfirm({ method: 'pin', pin: pinInput });
            }}
            className="pt-3 border-t border-slate-200 space-y-2.5"
          >
            <label
              htmlFor="owner-auth-pin"
              className="block text-xs font-medium text-slate-700"
            >
              Ou digite o PIN do dono (demonstração: <span className="font-mono font-semibold">248610</span>)
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <KeyRound
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  id="owner-auth-pin"
                  type="password"
                  inputMode="numeric"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="Digite seu PIN"
                  className="w-full pl-9 pr-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
              <button
                type="submit"
                disabled={submitting || !pinInput.trim()}
                className="px-4 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
              >
                Confirmar PIN
              </button>
            </div>
          </form>
        )}

        <p className="text-[11px] text-slate-500 leading-relaxed">
          No aparelho Android real, este bloqueio abre diretamente o diálogo oficial do sistema (<code className="font-mono">BiometricPrompt</code>) aceitando Rosto, Digital ou PIN do celular.
        </p>
      </div>
    </div>
  );
}
