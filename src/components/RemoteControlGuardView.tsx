import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileText,
  Globe,
  KeyRound,
  Lock,
  Plane,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  WifiOff,
} from 'lucide-react';
import type {
  AppShieldingSettings,
  DeviceRemoteEnvironment,
  ExternalAccountCheckItem,
  ForensicDossierReport,
  OwnerAuthVerification,
  RemoteControlAssessment,
  RootAssessment,
  ScoredAppReport,
} from '../engine/types';
import { OwnerAuthModal } from './OwnerAuthModal';
import { formatDateTimeBr } from './shared';

interface RemoteControlGuardViewProps {
  assessment: RemoteControlAssessment;
  environment: DeviceRemoteEnvironment;
  rootStatus: RootAssessment;
  shielding: AppShieldingSettings;
  apps: ScoredAppReport[];
  checklist: ExternalAccountCheckItem[];
  onQuarantineSuspects: (
    packages: string[],
    unblock?: boolean,
    authVerification?: OwnerAuthVerification
  ) => Promise<{ ok: boolean; message: string }>;
  onDisableAdb: () => Promise<{ ok: boolean; message: string }>;
  onTestDeviceOwnerSuspend: (packageName: string) => Promise<{ ok: boolean; message: string }>;
  onRunRootScan: () => Promise<{ ok: boolean; message: string }>;
  onSimulateRoot: (enabled: boolean) => Promise<{ ok: boolean; message: string }>;
  onToggleChecklistItem: (id: string) => Promise<void>;
  onFetchDossier: () => Promise<ForensicDossierReport | null>;
  onInspectApp: (packageName: string) => void;
}

export function RemoteControlGuardView({
  assessment,
  environment,
  rootStatus,
  shielding,
  apps,
  checklist,
  onQuarantineSuspects,
  onDisableAdb,
  onTestDeviceOwnerSuspend,
  onRunRootScan,
  onSimulateRoot,
  onToggleChecklistItem,
  onFetchDossier,
  onInspectApp,
}: RemoteControlGuardViewProps) {
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [dossier, setDossier] = useState<ForensicDossierReport | null>(null);
  const [copiedDossier, setCopiedDossier] = useState(false);
  const [showTechnicalDetails, setShowTechnicalDetails] = useState(false);
  const [unblockAuthOpen, setUnblockAuthOpen] = useState(false);
  const [unblockAuthError, setUnblockAuthError] = useState<string | null>(null);

  const primaryCulpritPkg = assessment.culpritPackages[0];
  const primaryCulpritApp = apps.find((a) => a.packageName === primaryCulpritPkg);

  const handleCutInternet = async () => {
    setBusyAction('quarantine');
    setActionFeedback(null);
    try {
      const res = await onQuarantineSuspects(assessment.culpritPackages, false);
      setActionFeedback(res);
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestoreInternet = async () => {
    if (shielding.requireOwnerAuthToChange) {
      setUnblockAuthError(null);
      setUnblockAuthOpen(true);
      return;
    }
    setBusyAction('unblock');
    setActionFeedback(null);
    try {
      const res = await onQuarantineSuspects(assessment.culpritPackages, true);
      setActionFeedback(res);
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmUnblockWithAuth = async (auth: OwnerAuthVerification) => {
    setBusyAction('unblock');
    setUnblockAuthError(null);
    try {
      const res = await onQuarantineSuspects(assessment.culpritPackages, true, auth);
      if (!res.ok) {
        setUnblockAuthError(res.message);
        return;
      }
      setUnblockAuthOpen(false);
      setActionFeedback(res);
    } finally {
      setBusyAction(null);
    }
  };

  const handleTurnOffAdb = async () => {
    setBusyAction('adb');
    setActionFeedback(null);
    try {
      const res = await onDisableAdb();
      setActionFeedback(res);
    } finally {
      setBusyAction(null);
    }
  };

  const handleGenerateDossier = async (downloadFile: boolean) => {
    setBusyAction('dossier');
    try {
      const report = await onFetchDossier();
      if (!report) return;
      setDossier(report);

      if (downloadFile) {
        const blob = new Blob([report.plainTextReport], {
          type: 'text/plain;charset=utf-8',
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `vigiaguard-prova-controle-remoto-${report.generatedAt.slice(0, 10)}.txt`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyDossier = async () => {
    if (!dossier) return;
    try {
      await navigator.clipboard.writeText(dossier.plainTextReport);
      setCopiedDossier(true);
      setTimeout(() => setCopiedDossier(false), 1800);
    } catch {
      // Clipboard denied ignored gracefully
    }
  };

  const handleTestSuspend = async () => {
    if (!primaryCulpritPkg) return;
    setBusyAction('suspend');
    setActionFeedback(null);
    try {
      const res = await onTestDeviceOwnerSuspend(primaryCulpritPkg);
      setActionFeedback(res);
    } finally {
      setBusyAction(null);
    }
  };

  const handleRootScan = async () => {
    setBusyAction('root-scan');
    setActionFeedback(null);
    try {
      const res = await onRunRootScan();
      setActionFeedback(res);
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleRootSim = async (enabled: boolean) => {
    setBusyAction('root-sim');
    setActionFeedback(null);
    try {
      const res = await onSimulateRoot(enabled);
      setActionFeedback(res);
    } finally {
      setBusyAction(null);
    }
  };

  const bannerTone = !assessment.isBeingManipulated
    ? 'bg-emerald-50/70 border-emerald-200'
    : assessment.allSuspectsQuarantined && !environment.adbWifiEnabled
      ? 'bg-amber-50/80 border-amber-300'
      : 'bg-red-50/80 border-red-200';

  return (
    <div className="space-y-6">
      {/* 1. Clear Answer in Plain Portuguese */}
      <section className={`border rounded-xl p-6 space-y-5 ${bannerTone}`}>
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2.5">
              {!assessment.isBeingManipulated ? (
                <ShieldCheck className="w-6 h-6 text-emerald-700 shrink-0" aria-hidden="true" />
              ) : assessment.allSuspectsQuarantined ? (
                <Lock className="w-6 h-6 text-amber-800 shrink-0" aria-hidden="true" />
              ) : (
                <ShieldAlert className="w-6 h-6 text-red-700 shrink-0" aria-hidden="true" />
              )}
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                {assessment.statusTitlePlain}
              </h2>
            </div>

            <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
              {assessment.statusSummaryPlain}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 shrink-0">
            {assessment.culpritPackages.length > 0 && !assessment.allSuspectsQuarantined && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleCutInternet()}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 disabled:opacity-50 transition-colors"
              >
                <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {busyAction === 'quarantine'
                    ? 'Cortando internet...'
                    : 'Cortar Internet do App Suspeito Agora'}
                </span>
              </button>
            )}

            {assessment.allSuspectsQuarantined && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-900 bg-white border border-emerald-300 rounded-lg">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                  <span>Internet do app suspeito cortada</span>
                </span>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleRestoreInternet()}
                  className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Desfazer bloqueio
                </button>
              </div>
            )}

            {environment.adbWifiEnabled && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleTurnOffAdb()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors"
              >
                <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {busyAction === 'adb'
                    ? 'Desligando...'
                    : 'Desligar Comando por Wi-Fi (ADB)'}
                </span>
              </button>
            )}
          </div>
        </div>

        {actionFeedback && (
          <div
            role="status"
            className={`p-3.5 rounded-lg border text-sm font-medium ${
              actionFeedback.ok
                ? 'bg-white border-emerald-300 text-emerald-900'
                : 'bg-white border-amber-300 text-amber-900'
            }`}
          >
            {actionFeedback.message}
          </div>
        )}
      </section>

      {/* 2. What we found in plain words */}
      {assessment.reasonsPlain.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Por que achamos que há controle remoto?
            </h3>
            <p className="text-sm text-slate-600 mt-0.5">
              Explicação simples do que está acontecendo agora no aparelho:
            </p>
          </div>

          <ul className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
            {assessment.reasonsPlain.map((reason) => (
              <li
                key={reason.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <AlertTriangle
                      className={`w-4 h-4 shrink-0 ${
                        reason.severity === 'Crítico' ? 'text-red-700' : 'text-amber-700'
                      }`}
                      aria-hidden="true"
                    />
                    <p className="text-sm font-semibold text-slate-900">
                      {reason.simpleTitle}
                    </p>
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">
                    {reason.simpleExplanation}
                  </p>
                </div>

                {reason.packageName && (
                  <button
                    type="button"
                    onClick={() => onInspectApp(reason.packageName!)}
                    className="px-3.5 py-2 text-xs font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap shrink-0 self-start sm:self-center"
                  >
                    Ver aplicativo
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 3. Step-by-Step Plain Anti-Tamper Protection Guide */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            O que fazer agora (passo a passo sem o invasor atrapalhar)
          </h3>
          <p className="text-sm text-slate-600 mt-0.5">
            Siga esta ordem para o aplicativo suspeito não perceber nem fechar a tela quando você tentar apagá-lo:
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Step 1: Save evidence first */}
          <div className="p-4 border border-slate-200 rounded-lg bg-slate-50/60 space-y-3">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                1
              </span>
              <h4 className="text-sm font-bold text-slate-900">
                Salve a prova antes de apagar
              </h4>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">
              Se você apagar o aplicativo antes, os registros de endereço de internet (IP) somem. Baixe este resumo primeiro para guardar como prova.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleGenerateDossier(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Baixar Prova (Arquivo)</span>
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleGenerateDossier(false)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 disabled:opacity-50"
              >
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ver resumo aqui</span>
              </button>
            </div>
          </div>

          {/* Step 2: Airplane mode */}
          <div className="p-4 border border-slate-200 rounded-lg bg-slate-50/60 space-y-2.5">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                2
              </span>
              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Plane className="w-4 h-4 text-slate-700" aria-hidden="true" />
                <span>Ligue o Modo Avião</span>
              </h4>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">
              Deslize o dedo do alto da tela para baixo e toque no desenho de <strong>Avião</strong> (ou desligue Wi-Fi e Dados Móveis). Sem internet, ninguém consegue assistir nem enviar comandos enquanto você limpa o celular.
            </p>
          </div>

          {/* Step 3: Safe Mode */}
          <div className="p-4 border border-slate-200 rounded-lg bg-slate-50/60 space-y-2.5">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                3
              </span>
              <h4 className="text-sm font-bold text-slate-900">
                Se a tela fechar sozinha, use o Modo de Segurança
              </h4>
            </div>
            <ol className="list-decimal list-inside text-sm text-slate-700 space-y-1 leading-relaxed">
              <li>Segure o botão de ligar o celular até aparecer &ldquo;Desligar&rdquo;.</li>
              <li>
                Encoste e <strong>segure o dedo na palavra &ldquo;Desligar&rdquo;</strong> na tela por 3 segundos.
              </li>
              <li>
                Toque em <strong>OK</strong> quando perguntar de &ldquo;Modo de Segurança&rdquo;. Lá dentro, o aplicativo espião fica travado e não atrapalha.
              </li>
            </ol>
          </div>

          {/* Step 4: Uninstall culprit */}
          <div className="p-4 border border-slate-200 rounded-lg bg-slate-50/60 space-y-3">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                4
              </span>
              <h4 className="text-sm font-bold text-slate-900">
                Apague o aplicativo suspeito
              </h4>
            </div>
            {primaryCulpritApp ? (
              <>
                <p className="text-sm text-slate-700 leading-relaxed">
                  Abra o passo a passo de remoção do aplicativo{' '}
                  <strong>{primaryCulpritApp.appName}</strong> para desativar o bloqueio dele e apagar do aparelho.
                </p>
                <button
                  type="button"
                  onClick={() => onInspectApp(primaryCulpritApp.packageName)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800"
                >
                  <span>Ir para Apagar &ldquo;{primaryCulpritApp.appName}&rdquo;</span>
                </button>
              </>
            ) : (
              <p className="text-sm text-slate-700 leading-relaxed">
                Nenhum aplicativo suspeito de controle remoto está ativo neste momento.
              </p>
            )}
          </div>
        </div>

        {dossier && (
          <div className="mt-2 p-4 bg-slate-50 border border-slate-300 rounded-lg space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-900">
                Dossiê Técnico Gerado · Código de Integridade (SHA-256):{' '}
                <span className="font-mono text-slate-600">
                  {dossier.integritySha256.slice(0, 16)}...
                </span>
              </p>
              <button
                type="button"
                onClick={() => void handleCopyDossier()}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-100"
              >
                {copiedDossier ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copiar tudo</span>
                  </>
                )}
              </button>
            </div>
            <pre className="text-xs font-mono text-slate-800 whitespace-pre-wrap bg-white border border-slate-200 rounded p-3 max-h-64 overflow-y-auto">
              {dossier.plainTextReport}
            </pre>
          </div>
        )}
      </section>

      {/* 4. Who / Where is it coming from? */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-start gap-2.5">
          <Globe className="w-5 h-5 text-slate-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Tem como saber quem está mexendo? (De onde vem e para onde vai)
            </h3>
            <p className="text-sm text-slate-600 mt-1 leading-relaxed">
              O celular <strong>não consegue saber o nome ou CPF da pessoa</strong> sozinho, porque a internet não mostra isso. Mas ele mostra <strong>qual aplicativo</strong> foi colocado no aparelho e <strong>o endereço de internet (IP)</strong> para onde seus dados estão indo — com isso salvo no arquivo acima, a polícia pode pedir à operadora quem é o dono da conexão.
            </p>
          </div>
        </div>

        {assessment.networkOrigins.length === 0 ? (
          <p className="text-sm text-slate-500">
            Nenhuma conexão suspeita em andamento registrada agora.
          </p>
        ) : (
          <div className="space-y-3">
            {assessment.networkOrigins.map((origin) => (
              <div
                key={origin.id}
                className="p-4 border border-slate-200 rounded-lg bg-slate-50/50 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900">
                    {origin.appName}
                  </span>
                  <span
                    className={`text-xs font-semibold ${
                      origin.isQuarantined ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {origin.isQuarantined
                      ? 'Conexão bloqueada pelo Firewall'
                      : 'Conexão ativa'}
                  </span>
                </div>
                <p className="text-sm text-slate-700">
                  <strong>Como entrou no celular:</strong> {origin.installerDescriptionPlain}
                </p>
                <p className="text-sm text-slate-700">
                  <strong>Para onde envia dados:</strong>{' '}
                  <span className="font-mono text-slate-900">
                    {origin.destinationIp}:{origin.port}
                  </span>{' '}
                  ({origin.networkType})
                  {origin.destinationDomain ? ` · ${origin.destinationDomain}` : ''}
                </p>
                <p className="text-xs text-slate-500 font-mono tabular-nums">
                  Observado em {formatDateTimeBr(origin.observedAt)} · ID do app: {origin.packageName}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 5. Check external accounts (WhatsApp Web, Google, Call forwarding) */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            Confira também suas contas (muitas vezes não é vírus)
          </h3>
          <p className="text-sm text-slate-600 mt-0.5">
            Às vezes alguém pegou seu celular desbloqueado por alguns segundos só para conectar suas contas em outro lugar. Marque conforme for conferindo:
          </p>
        </div>

        <ul className="space-y-3">
          {checklist.map((item) => (
            <li
              key={item.id}
              className="p-4 border border-slate-200 rounded-lg flex items-start gap-3"
            >
              <input
                id={`chk-${item.id}`}
                type="checkbox"
                checked={item.checked}
                onChange={() => void onToggleChecklistItem(item.id)}
                className="mt-1 w-4 h-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
              />
              <label htmlFor={`chk-${item.id}`} className="flex-1 cursor-pointer space-y-1">
                <p
                  className={`text-sm font-semibold ${
                    item.checked ? 'line-through text-slate-400' : 'text-slate-900'
                  }`}
                >
                  {item.appName}: {item.simpleTitle}
                </p>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {item.simpleHowTo}
                </p>
              </label>
            </li>
          ))}
        </ul>
      </section>

      {/* 5.5 Plain-Language Root Checker */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <KeyRound className="w-5 h-5 text-slate-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Verificador de Root (Chave Mestra do Celular)
              </h3>
              <p className="text-sm text-slate-600 mt-0.5 leading-relaxed">
                Root é uma &ldquo;chave mestra&rdquo; que destrava as proteções de fábrica do aparelho. Confira se alguém modificou o sistema do celular sem você saber.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleRootScan()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 self-start"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${busyAction === 'root-scan' ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Verificar Root Agora</span>
          </button>
        </div>

        <div
          className={`p-4 rounded-lg border space-y-2 ${
            rootStatus.isRooted
              ? 'bg-red-50/80 border-red-200'
              : 'bg-emerald-50/70 border-emerald-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {rootStatus.isRooted ? (
              <ShieldAlert className="w-5 h-5 text-red-700 shrink-0" aria-hidden="true" />
            ) : (
              <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" aria-hidden="true" />
            )}
            <p className="text-sm font-bold text-slate-900">
              {rootStatus.statusTitlePlain}
            </p>
          </div>
          <p className="text-sm text-slate-700 leading-relaxed">
            {rootStatus.statusSummaryPlain}
          </p>
        </div>

        {rootStatus.isRooted && (
          <div className="space-y-4">
            <ul className="space-y-2 border border-slate-200 rounded-lg p-4 bg-slate-50/50">
              {rootStatus.signalsFound.map((sig) => (
                <li key={sig.id} className="text-sm space-y-0.5">
                  <p className="font-semibold text-slate-900">• {sig.simpleTitle}</p>
                  <p className="text-slate-600 text-xs">{sig.simpleExplanation}</p>
                </li>
              ))}
            </ul>

            <div className="p-4 bg-amber-50/80 border border-amber-200 rounded-lg space-y-2">
              <p className="text-xs font-semibold text-slate-900">
                {rootStatus.cannotDisableAutomaticallyReason}
              </p>
              <p className="text-xs font-semibold text-slate-900 pt-1">
                Como reverter e deixar o celular seguro de novo:
              </p>
              <ol className="list-decimal list-inside text-xs text-slate-700 space-y-1 leading-relaxed">
                {rootStatus.recoveryStepsPlain.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </div>
          </div>
        )}
      </section>

      {/* 6. Collapsible Advanced Technical Limits (so simple users are never overwhelmed) */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <button
          type="button"
          onClick={() => setShowTechnicalDetails((v) => !v)}
          aria-expanded={showTechnicalDetails}
          className="w-full flex items-center justify-between gap-3 text-left"
        >
          <span className="text-sm font-semibold text-slate-800">
            Detalhes técnicos e limites do Android (para suporte técnico)
          </span>
          {showTechnicalDetails ? (
            <ChevronUp className="w-4 h-4 text-slate-600" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-600" aria-hidden="true" />
          )}
        </button>

        {showTechnicalDetails && (
          <div className="mt-4 pt-4 border-t border-slate-200 space-y-3 text-xs text-slate-700 leading-relaxed">
            <p>
              <strong>Firewall Local sem root (`VigiaLocalFirewallVpnService`):</strong> utiliza <code className="font-mono">android.net.VpnService.Builder.addAllowedApplication(pkg)</code> para interceptar e descartar pacotes apenas dos pacotes suspeitos em quarentena, derrubando a transmissão de tela e comandos externos sem cortar a rede dos aplicativos legítimos.
            </p>
            <p>
              <strong>Limite de congelamento local (`DevicePolicyManager`):</strong> em aparelhos comuns (Modo Device Owner:{' '}
              <span className="font-mono">{environment.isDeviceOwnerMode ? 'ATIVO' : 'Desativado'}</span>), o Android impede que um app comum suspenda ou mate o serviço de Acessibilidade de outro app. Apenas quando provisionado como <em>Device Owner</em> o sistema libera <code className="font-mono">setPackagesSuspended()</code>.
            </p>
            <div className="flex flex-wrap gap-2">
              {primaryCulpritPkg && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleTestSuspend()}
                  className="px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200"
                >
                  Testar suspensão automática (Device Owner) em {primaryCulpritPkg}
                </button>
              )}
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleToggleRootSim(!rootStatus.isRooted)}
                className="px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200"
              >
                {rootStatus.isRooted
                  ? 'Voltar ao cenário normal (sem Root)'
                  : 'Simular detecção de Root (teste)'}
              </button>
            </div>
            <ul className="space-y-1 font-mono text-[11px] text-slate-600 bg-slate-50 p-3 rounded border border-slate-200">
              {assessment.reasonsPlain.map((r) => (
                <li key={r.id}>• {r.technicalDetail}</li>
              ))}
              {rootStatus.signalsFound.map((s) => (
                <li key={s.id}>• {s.technicalDetail}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <OwnerAuthModal
        open={unblockAuthOpen}
        actionDescription="Para ninguém desligar o bloqueio de internet do aplicativo suspeito sem você deixar, confirme com seu Rosto (Facial), Digital ou PIN:"
        shielding={shielding}
        errorMessage={unblockAuthError}
        submitting={busyAction === 'unblock'}
        onConfirm={(auth) => void handleConfirmUnblockWithAuth(auth)}
        onCancel={() => {
          setUnblockAuthOpen(false);
          setUnblockAuthError(null);
        }}
      />
    </div>
  );
}
