import React, { useEffect, useState } from 'react';
import { CheckCircle2, RotateCcw, Save } from 'lucide-react';
import type { SecuritySettings } from '../engine/types';

interface SecuritySettingsViewProps {
  settings: SecuritySettings;
  onSaveSettings: (next: SecuritySettings) => Promise<void>;
  onResetDemo: () => Promise<{ ok: boolean; message: string }>;
}

export function SecuritySettingsView({
  settings,
  onSaveSettings,
  onResetDemo,
}: SecuritySettingsViewProps) {
  const [draft, setDraft] = useState<SecuritySettings>(settings);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetMessage, setResetMessage] = useState<string | null>(null);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      await onSaveSettings(draft);
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    setResetMessage(null);
    setSavedNotice(false);
    try {
      const res = await onResetDemo();
      setResetMessage(res.message);
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <form onSubmit={handleSave} className="space-y-6">
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Políticas de Monitoramento no Dispositivo
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Ajuste a frequência do WorkManager e os gatilhos de alerta em tempo real
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="wm-interval"
                className="block text-xs font-medium text-slate-700"
              >
                Intervalo do WorkManager (minutos, mín. 15)
              </label>
              <input
                id="wm-interval"
                type="number"
                min={15}
                max={240}
                value={draft.workManagerIntervalMinutes}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    workManagerIntervalMinutes: Number(e.target.value) || 15,
                  })
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="battery-threshold"
                className="block text-xs font-medium text-slate-700"
              >
                Limite de bateria anormal em 2º plano (%)
              </label>
              <input
                id="battery-threshold"
                type="number"
                min={5}
                max={40}
                value={draft.batteryAnomalyThresholdPercent}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    batteryAnomalyThresholdPercent: Number(e.target.value) || 10,
                  })
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-200">
            {[
              {
                key: 'realtimeAppOpsWatch' as const,
                label: 'Monitorar AppOpsManager (microfone, câmera e localização)',
              },
              {
                key: 'alertOnNewSideload' as const,
                label: 'Alertar imediatamente sobre instalações fora da Play Store',
              },
              {
                key: 'alertOnAccessibilityChange' as const,
                label: 'Alertar quando um app ativar Serviço de Acessibilidade',
              },
              {
                key: 'alertOnBackgroundMicCamera' as const,
                label: 'Gerar alerta crítico em uso de microfone/câmera com tela bloqueada',
              },
              {
                key: 'strictModeEnabled' as const,
                label: 'Modo estrito de auditoria contínua',
              },
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-center justify-between gap-4 py-1.5 text-sm text-slate-700 cursor-pointer"
              >
                <span>{item.label}</span>
                <input
                  type="checkbox"
                  checked={draft[item.key]}
                  onChange={(e) =>
                    setDraft({ ...draft, [item.key]: e.target.checked })
                  }
                  className="w-4 h-4 rounded border-slate-300"
                />
              </label>
            ))}
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Segurança do Canal Remoto
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Proteção contra acesso não autorizado ao painel remoto
            </p>
          </div>

          <label className="flex items-center justify-between gap-4 py-1.5 text-sm text-slate-700 cursor-pointer">
            <span>Permitir sincronização criptografada com o Painel Remoto</span>
            <input
              type="checkbox"
              checked={draft.remoteSyncEnabled}
              onChange={(e) =>
                setDraft({ ...draft, remoteSyncEnabled: e.target.checked })
              }
              className="w-4 h-4 rounded border-slate-300"
            />
          </label>

          <label className="flex items-center justify-between gap-4 py-1.5 text-sm text-slate-700 cursor-pointer">
            <span>Exigir confirmação de PIN para comandos remotos críticos</span>
            <input
              type="checkbox"
              checked={draft.requireCriticalPinConfirmation}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  requireCriticalPinConfirmation: e.target.checked,
                })
              }
              className="w-4 h-4 rounded border-slate-300"
            />
          </label>
        </section>

        <div className="flex items-center gap-4">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50"
          >
            <Save className="w-4 h-4" aria-hidden="true" />
            <span>{saving ? 'Salvando...' : 'Salvar Configurações'}</span>
          </button>

          {savedNotice && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>Políticas atualizadas com sucesso.</span>
            </span>
          )}
        </div>
      </form>

      {/* Reset Demo Environment for Testing */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900">
              Ambiente de Testes
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Depois de testar a remoção de aplicativos, corte de internet pelo Firewall, ADB ou Blindagem, clique aqui para voltar todos os dados de exemplo ao início.
            </p>
          </div>
          <button
            type="button"
            disabled={resetting}
            onClick={() => void handleReset()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>{resetting ? 'Restaurando...' : 'Restaurar Cenário de Teste'}</span>
          </button>
        </div>

        {resetMessage && (
          <p role="status" className="text-xs font-medium text-emerald-700">
            {resetMessage}
          </p>
        )}
      </section>
    </div>
  );
}
