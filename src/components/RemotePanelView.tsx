import React, { useState } from 'react';
import {
  CheckCircle2,
  FileSearch,
  KeyRound,
  Lock,
  Radio,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type {
  DevicePostureSummary,
  InstallerSource,
  ManifestAnalysisResult,
  RemoteCommandRecord,
} from '../engine/types';
import { formatDateTimeBr, RiskStatusInline } from './shared';

interface RemotePanelViewProps {
  posture: DevicePostureSummary;
  remoteAuditLog: RemoteCommandRecord[];
  auditChainValid: boolean;
  remoteSyncEnabled: boolean;
  requireCriticalPinConfirmation: boolean;
  onDeviceStateUpdated: (newState: any) => void;
}

const SAMPLE_SUSPICIOUS_MANIFEST = `<manifest package="com.android.system.telemetry.svc">
  <uses-permission android:name="android.permission.ACCESS_BACKGROUND_LOCATION" />
  <uses-permission android:name="android.permission.RECORD_AUDIO" />
  <uses-permission android:name="android.permission.READ_SMS" />
  <uses-permission android:name="android.permission.RECEIVE_SMS" />
  <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />
  <uses-permission android:name="android.permission.BIND_ACCESSIBILITY_SERVICE" />
  <uses-permission android:name="android.permission.BIND_DEVICE_ADMIN" />
  <uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />
</manifest>`;

export function RemotePanelView({
  posture,
  remoteAuditLog,
  auditChainValid,
  remoteSyncEnabled,
  requireCriticalPinConfirmation,
  onDeviceStateUpdated,
}: RemotePanelViewProps) {
  // Auth state
  const [pinInput, setPinInput] = useState('');
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // Command execution state
  const [pendingCriticalCmd, setPendingCriticalCmd] = useState<
    RemoteCommandRecord['commandType'] | null
  >(null);
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [commandFeedback, setCommandFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [sendingCmd, setSendingCmd] = useState(false);

  // Manifest analyzer state
  const [pkgName, setPkgName] = useState('com.android.system.telemetry.svc');
  const [appLabel, setAppLabel] = useState('System Service');
  const [installerSource, setInstallerSource] =
    useState<InstallerSource>('unknown_sideload');
  const [hasLauncherIcon, setHasLauncherIcon] = useState(false);
  const [isDeviceAdmin, setIsDeviceAdmin] = useState(true);
  const [isA11y, setIsA11y] = useState(true);
  const [canOverlays, setCanOverlays] = useState(true);
  const [rawManifest, setRawManifest] = useState(SAMPLE_SUSPICIOUS_MANIFEST);
  const [manifestResult, setManifestResult] =
    useState<ManifestAnalysisResult | null>(null);
  const [manifestError, setManifestError] = useState<string | null>(null);
  const [analyzingManifest, setAnalyzingManifest] = useState(false);

  const handleAuthenticate = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const res = await fetch('/api/remote/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: pinInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Falha na autenticação.');
        return;
      }
      setAuthToken(data.token);
      setPinInput('');
    } catch {
      setAuthError('Erro de comunicação ao validar credencial.');
    } finally {
      setAuthLoading(false);
    }
  };

  const executeRemoteCommand = async (
    commandType: RemoteCommandRecord['commandType'],
    confirmationPin = ''
  ) => {
    if (!authToken) return;
    setSendingCmd(true);
    setCommandFeedback(null);
    try {
      const res = await fetch('/api/remote/command', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ commandType, confirmationPin }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCommandFeedback({
          ok: false,
          message: data.error || 'Comando rejeitado.',
        });
        return;
      }
      setPendingCriticalCmd(null);
      setConfirmPinInput('');
      setCommandFeedback({
        ok: true,
        message: data.command.resultSummary,
      });
      onDeviceStateUpdated(data.state);
    } catch {
      setCommandFeedback({
        ok: false,
        message: 'Falha de rede ao enviar comando remoto.',
      });
    } finally {
      setSendingCmd(false);
    }
  };

  const handleCommandClick = (commandType: RemoteCommandRecord['commandType']) => {
    const isCritical =
      commandType === 'LOCK_DEVICE_ADMIN' ||
      commandType === 'ENABLE_STRICT_WATCH' ||
      commandType === 'REQUEST_FULL_SCAN';

    if (isCritical && requireCriticalPinConfirmation) {
      setPendingCriticalCmd(commandType);
      setConfirmPinInput('');
      setCommandFeedback(null);
    } else {
      void executeRemoteCommand(commandType);
    }
  };

  const handleAnalyzeManifest = async (e: React.FormEvent) => {
    e.preventDefault();
    setManifestError(null);
    setAnalyzingManifest(true);
    try {
      const res = await fetch('/api/analyzer/manifest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          packageName: pkgName,
          appName: appLabel,
          installerSource,
          hasLauncherIcon,
          isDeviceAdminActive: isDeviceAdmin,
          isAccessibilityEnabled: isA11y,
          canDrawOverlays: canOverlays,
          rawManifestOrPermissions: rawManifest,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setManifestError(data.error || 'Não foi possível analisar o manifesto.');
        return;
      }
      setManifestResult(data);
    } catch {
      setManifestError('Erro de comunicação ao analisar manifesto.');
    } finally {
      setAnalyzingManifest(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Remote Owner Session Card */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Radio className="w-4 h-4 text-slate-800" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">
                Console Remoto do Proprietário
              </h2>
            </div>
            <p className="text-xs text-slate-500">
              Dispositivo pareado: <span className="font-mono">{posture.deviceId}</span> ·
              Cadeia de auditoria:{' '}
              <span className={auditChainValid ? 'text-emerald-700 font-medium' : 'text-red-700 font-medium'}>
                {auditChainValid ? 'Íntegra (HMAC-SHA256)' : 'Adulteração detectada'}
              </span>
            </p>
          </div>

          {authToken && (
            <button
              type="button"
              onClick={() => {
                setAuthToken(null);
                setPendingCriticalCmd(null);
              }}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 self-start"
            >
              Encerrar Sessão Remota
            </button>
          )}
        </div>

        {!remoteSyncEnabled && (
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
            O monitoramento remoto está desabilitado nas Configurações de Segurança. Comandos remotos serão bloqueados pelo dispositivo.
          </div>
        )}

        {!authToken ? (
          <form onSubmit={handleAuthenticate} className="max-w-md space-y-4">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-slate-700" aria-hidden="true" />
                <span>Autenticação Obrigatória do Proprietário</span>
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Somente o proprietário autenticado pode solicitar análises ou ações remotas. Para testar este ambiente de demonstração, utilize o PIN de proprietário{' '}
                <span className="font-mono font-semibold text-slate-900">248610</span>.
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="remote-owner-pin"
                className="block text-xs font-medium text-slate-700"
              >
                PIN do Proprietário
              </label>
              <input
                id="remote-owner-pin"
                type="password"
                inputMode="numeric"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="Digite o PIN (ex.: 248610)"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            {authError && (
              <p role="alert" className="text-xs text-red-700 font-medium">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="px-4 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50"
            >
              {authLoading ? 'Verificando...' : 'Desbloquear Painel Remoto'}
            </button>
          </form>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center gap-2 text-xs text-emerald-700 font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Sessão autenticada com token assinado (HMAC-SHA256).</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <button
                type="button"
                disabled={sendingCmd}
                onClick={() => handleCommandClick('REQUEST_QUICK_SCAN')}
                className="p-3.5 text-left border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                <p className="text-sm font-semibold text-slate-900">
                  Solicitar Análise Rápida
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Reavalia permissões e serviços ativos
                </p>
              </button>

              <button
                type="button"
                disabled={sendingCmd}
                onClick={() => handleCommandClick('REQUEST_FULL_SCAN')}
                className="p-3.5 text-left border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                <p className="text-sm font-semibold text-slate-900">
                  Solicitar Análise Completa
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Ação crítica · Auditoria total de pacotes
                </p>
              </button>

              <button
                type="button"
                disabled={sendingCmd}
                onClick={() => handleCommandClick('CAPTURE_SECURITY_REPORT')}
                className="p-3.5 text-left border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                <p className="text-sm font-semibold text-slate-900">
                  Sincronizar Relatório Assinado
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Gera snapshot criptografado de evidências
                </p>
              </button>

              <button
                type="button"
                disabled={sendingCmd}
                onClick={() => handleCommandClick('ENABLE_STRICT_WATCH')}
                className="p-3.5 text-left border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                <p className="text-sm font-semibold text-slate-900">
                  Ativar Vigilância Estrita (15 min)
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Ação crítica · Reduz intervalo WorkManager
                </p>
              </button>

              <button
                type="button"
                disabled={sendingCmd}
                onClick={() => handleCommandClick('LOCK_DEVICE_ADMIN')}
                className="p-3.5 text-left border border-red-200 bg-red-50/40 rounded-lg hover:bg-red-50 transition-colors"
              >
                <p className="text-sm font-semibold text-red-800 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Solicitar Bloqueio de Tela</span>
                </p>
                <p className="text-xs text-red-700 mt-0.5">
                  Ação crítica · Requer Device Admin do VigiaGuard
                </p>
              </button>
            </div>

            {pendingCriticalCmd && (
              <div className="p-4 bg-slate-50 border border-slate-300 rounded-lg space-y-3">
                <p className="text-sm font-semibold text-slate-900">
                  Confirmação Obrigatória de Ação Crítica ({pendingCriticalCmd})
                </p>
                <p className="text-xs text-slate-600">
                  Informe novamente seu PIN de proprietário para assinar e autorizar este comando.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <label htmlFor="critical-pin" className="sr-only">
                    PIN de confirmação
                  </label>
                  <input
                    id="critical-pin"
                    type="password"
                    value={confirmPinInput}
                    onChange={(e) => setConfirmPinInput(e.target.value)}
                    placeholder="PIN de confirmação"
                    className="px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                  />
                  <button
                    type="button"
                    disabled={sendingCmd}
                    onClick={() =>
                      void executeRemoteCommand(pendingCriticalCmd, confirmPinInput)
                    }
                    className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                  >
                    Confirmar e Executar
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingCriticalCmd(null)}
                    className="px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg bg-white hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}

            {commandFeedback && (
              <div
                role="status"
                className={`p-3 rounded-lg border text-xs font-medium ${
                  commandFeedback.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                {commandFeedback.message}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Immutable Command Audit Log */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Registro Imutável de Comandos Remotos
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Cada entrada possui assinatura HMAC-SHA256 e hash encadeado ao registro anterior
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {remoteAuditLog.length} registro(s)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-5 font-medium">Data / Hora</th>
                <th className="py-2.5 px-4 font-medium">Comando</th>
                <th className="py-2.5 px-4 font-medium">Origem</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-4 font-medium">Resultado</th>
                <th className="py-2.5 px-5 font-medium">Hash SHA-256</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {remoteAuditLog.map((cmd) => (
                <tr key={cmd.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-5 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                    {formatDateTimeBr(cmd.timestamp)}
                  </td>
                  <td className="py-3 px-4 font-mono font-medium text-slate-900 whitespace-nowrap">
                    {cmd.commandType}
                  </td>
                  <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                    {cmd.requestedBy}
                  </td>
                  <td className="py-3 px-4 text-emerald-700 font-medium whitespace-nowrap">
                    {cmd.status}
                  </td>
                  <td className="py-3 px-4 text-slate-600">{cmd.resultSummary}</td>
                  <td className="py-3 px-5 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                    {cmd.entryHash.slice(0, 14)}…
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Real AndroidManifest.xml & Permissions Analyzer */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
          <div>
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <FileSearch className="w-4 h-4 text-slate-800" aria-hidden="true" />
              <span>Inspetor Real de AndroidManifest.xml e Permissões</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Cole o manifesto XML ou saída de <code className="font-mono">adb shell dumpsys package</code> para executar o motor heurístico de classificação de risco
            </p>
          </div>
        </div>

        <form onSubmit={handleAnalyzeManifest} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label htmlFor="m-pkg" className="block text-xs font-medium text-slate-700">
                Nome do Pacote
              </label>
              <input
                id="m-pkg"
                type="text"
                value={pkgName}
                onChange={(e) => setPkgName(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="m-name" className="block text-xs font-medium text-slate-700">
                Nome Exibido
              </label>
              <input
                id="m-name"
                type="text"
                value={appLabel}
                onChange={(e) => setAppLabel(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="m-installer" className="block text-xs font-medium text-slate-700">
                Origem da Instalação
              </label>
              <select
                id="m-installer"
                value={installerSource}
                onChange={(e) =>
                  setInstallerSource(e.target.value as InstallerSource)
                }
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="unknown_sideload">Sideload / Desconhecida</option>
                <option value="com.google.android.packageinstaller">
                  Instalador de Pacotes (APK manual)
                </option>
                <option value="adb">ADB (Depuração USB)</option>
                <option value="com.android.vending">Google Play Store</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-5 text-xs text-slate-700">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={hasLauncherIcon}
                onChange={(e) => setHasLauncherIcon(e.target.checked)}
              />
              <span>Possui ícone visível no menu</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isA11y}
                onChange={(e) => setIsA11y(e.target.checked)}
              />
              <span>Acessibilidade ativa</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isDeviceAdmin}
                onChange={(e) => setIsDeviceAdmin(e.target.checked)}
              />
              <span>Device Admin ativo</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={canOverlays}
                onChange={(e) => setCanOverlays(e.target.checked)}
              />
              <span>Sobreposição de tela</span>
            </label>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="m-xml"
              className="block text-xs font-medium text-slate-700"
            >
              Conteúdo do AndroidManifest.xml ou lista de permissões
            </label>
            <textarea
              id="m-xml"
              rows={6}
              value={rawManifest}
              onChange={(e) => setRawManifest(e.target.value)}
              className="w-full p-3 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          {manifestError && (
            <p role="alert" className="text-xs text-red-700 font-medium">
              {manifestError}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={analyzingManifest}
              className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50"
            >
              {analyzingManifest ? 'Analisando...' : 'Avaliar Risco do Manifesto'}
            </button>
            <button
              type="button"
              onClick={() => {
                setPkgName('com.exemplo.lanterna');
                setAppLabel('Lanterna Simples');
                setInstallerSource('com.android.vending');
                setHasLauncherIcon(true);
                setIsA11y(false);
                setIsDeviceAdmin(false);
                setCanOverlays(false);
                setRawManifest('android.permission.CAMERA');
              }}
              className="px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Carregar Exemplo Legítimo
            </button>
          </div>
        </form>

        {manifestResult && (
          <div className="mt-4 p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                {manifestResult.riskLevel === 'Baixo' ? (
                  <ShieldCheck className="w-5 h-5 text-emerald-700" aria-hidden="true" />
                ) : (
                  <ShieldAlert className="w-5 h-5 text-red-700" aria-hidden="true" />
                )}
                <span className="text-sm font-bold text-slate-900">
                  {manifestResult.appName}
                </span>
                <RiskStatusInline
                  level={manifestResult.riskLevel}
                  score={manifestResult.riskScore}
                />
              </div>
              <span className="text-xs font-mono text-slate-500">
                {manifestResult.extractedPermissions.length} permissão(ões) detectada(s)
              </span>
            </div>
            <p className="text-xs text-slate-700">{manifestResult.explanationSummary}</p>
            {manifestResult.indicators.length > 0 && (
              <ul className="space-y-1 text-xs text-slate-700 pt-1">
                {manifestResult.indicators.map((ind) => (
                  <li key={ind.id}>
                    • <strong>{ind.title}</strong> (+{ind.weight} pts) — {ind.verifiableEvidence}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
