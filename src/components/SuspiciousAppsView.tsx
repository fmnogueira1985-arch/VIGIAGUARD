import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  FolderSearch,
  Play,
  Search,
  ShieldCheck,
  ShieldOff,
  Trash2,
  Wrench,
} from 'lucide-react';
import type {
  RemediationStep,
  RemediationStepType,
  RiskLevel,
  ScoredAppReport,
} from '../engine/types';
import {
  AndroidLimitationNotice,
  formatDateTimeBr,
  RiskStatusInline,
} from './shared';

interface SuspiciousAppsViewProps {
  apps: ScoredAppReport[];
  selectedPackageName: string | null;
  onSelectPackage: (packageName: string | null) => void;
  onToggleTrust: (packageName: string, trusted: boolean) => void;
  onToggleRemediated: (packageName: string, completed: boolean) => void;
  onExecuteRemediationStep: (
    packageName: string,
    stepType: RemediationStepType
  ) => Promise<{ ok: boolean; message: string; uninstalled?: boolean }>;
}

const RISK_FILTERS: Array<'Todos' | RiskLevel> = [
  'Todos',
  'Crítico',
  'Alto',
  'Moderado',
  'Baixo',
];

export function SuspiciousAppsView({
  apps,
  selectedPackageName,
  onSelectPackage,
  onToggleTrust,
  onToggleRemediated,
  onExecuteRemediationStep,
}: SuspiciousAppsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [riskFilter, setRiskFilter] = useState<'Todos' | RiskLevel>('Todos');
  const [executingStepId, setExecutingStepId] = useState<string | null>(null);
  const [showInstallFolder, setShowInstallFolder] = useState(false);
  const [expandedIndicatorId, setExpandedIndicatorId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [remediationFeedback, setRemediationFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Clipboard API fallback ignored if denied
    }
  };

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return apps.filter((app) => {
      if (riskFilter !== 'Todos' && app.riskLevel !== riskFilter) return false;
      if (!q) return true;
      return (
        app.appName.toLowerCase().includes(q) ||
        app.packageName.toLowerCase().includes(q)
      );
    });
  }, [apps, searchQuery, riskFilter]);

  const selectedApp = useMemo(() => {
    if (selectedPackageName) {
      return apps.find((a) => a.packageName === selectedPackageName) || null;
    }
    return filteredApps[0] || null;
  }, [apps, filteredApps, selectedPackageName]);

  return (
    <div className="space-y-6">
      {/* Search & Risk Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white border border-slate-200 rounded-xl p-4">
        <div className="relative flex-1 max-w-md">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <label htmlFor="app-search" className="sr-only">
            Buscar por nome ou pacote
          </label>
          <input
            id="app-search"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filtrar por nome ou pacote (ex.: com.android...)"
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
          />
        </div>

        <div
          role="group"
          aria-label="Filtrar por classificação de risco"
          className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
        >
          {RISK_FILTERS.map((level) => (
            <button
              key={level}
              type="button"
              onClick={() => setRiskFilter(level)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                riskFilter === level
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {level}
            </button>
          ))}
        </div>
      </div>

      {/* Master-Detail Investigation Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-5 xl:sticky xl:top-20 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Pacotes Analisados
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {filteredApps.length} exibidos
            </span>
          </div>

          {filteredApps.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-sm text-slate-600">
                Nenhum aplicativo corresponde aos filtros atuais.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setRiskFilter('Todos');
                }}
                className="text-xs font-medium text-slate-900 underline"
              >
                Limpar filtros
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200">
              {filteredApps.map((app) => {
                const isSelected = selectedApp?.packageName === app.packageName;
                return (
                  <li key={app.packageName}>
                    <button
                      type="button"
                      onClick={() => onSelectPackage(app.packageName)}
                      className={`w-full text-left px-4 py-3.5 flex items-center justify-between gap-3 transition-colors ${
                        isSelected ? 'bg-slate-100' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900 truncate">
                            {app.appName}
                          </span>
                          {!app.hasLauncherIcon && !app.isSystemApp && (
                            <span className="text-xs text-red-700 font-medium">
                              · Oculto
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-mono text-slate-500 truncate">
                          {app.packageName}
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          <RiskStatusInline level={app.riskLevel} score={app.riskScore} />
                          <span className="text-xs text-slate-400" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-xs text-slate-500">
                            {app.indicators.length} indicador(es)
                          </span>
                        </div>
                      </div>
                      <ChevronRight
                        className="w-4 h-4 text-slate-400 shrink-0"
                        aria-hidden="true"
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Detailed Evidence & Honest Remediation Panel */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          {!selectedApp ? (
            <p className="text-sm text-slate-500">
              Selecione um aplicativo na lista ao lado para inspecionar evidências técnicas e ações disponíveis.
            </p>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-200">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-3">
                    <h3 className="text-xl font-bold text-slate-900">
                      {selectedApp.appName}
                    </h3>
                    <RiskStatusInline
                      level={selectedApp.riskLevel}
                      score={selectedApp.riskScore}
                    />
                  </div>
                  <p className="text-xs font-mono text-slate-600 break-all">
                    {selectedApp.packageName} · v{selectedApp.versionName}
                  </p>
                  <p className="text-xs text-slate-500">
                    Origem: <span className="font-mono">{selectedApp.installerSource}</span> ·
                    Instalado em{' '}
                    <span className="font-mono tabular-nums">
                      {formatDateTimeBr(selectedApp.installedAt)}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onToggleTrust(selectedApp.packageName, !selectedApp.userTrusted)
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700 whitespace-nowrap"
                  >
                    {selectedApp.userTrusted ? (
                      <>
                        <ShieldOff className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Remover da Lista Confiável</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Marcar como Confiável</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-sm font-semibold text-slate-900">
                  Diagnóstico da Inteligência de Risco
                </h4>
                <p className="text-sm text-slate-700 leading-relaxed">
                  {selectedApp.explanationSummary}
                </p>
              </div>

              {/* Metadata Summary Grid */}
              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                <div>
                  <dt className="text-slate-500">Bateria (24h 2º plano)</dt>
                  <dd className="mt-1 font-mono tabular-nums font-semibold text-slate-900">
                    {selectedApp.backgroundBatteryPercent24h.toFixed(1)}%
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Dados (24h 2º plano)</dt>
                  <dd className="mt-1 font-mono tabular-nums font-semibold text-slate-900">
                    {selectedApp.backgroundDataMb24h.toFixed(1)} MB
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Acessibilidade</dt>
                  <dd className="mt-1 font-semibold text-slate-900">
                    {selectedApp.isAccessibilityEnabled ? 'Ativa' : 'Inativa'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Device Admin</dt>
                  <dd className="mt-1 font-semibold text-slate-900">
                    {selectedApp.isDeviceAdminActive ? 'Ativo (Bloqueia remoção)' : 'Inativo'}
                  </dd>
                </div>
              </dl>

              {/* Verifiable Indicators & Install Location Locator */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-slate-900">
                    Evidências Técnicas Verificadas ({selectedApp.indicators.length})
                  </h4>
                  <button
                    type="button"
                    onClick={() => setShowInstallFolder((prev) => !prev)}
                    aria-expanded={showInstallFolder}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                  >
                    <FolderSearch className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {showInstallFolder
                        ? 'Ocultar Pasta de Instalação'
                        : 'Localizar Pasta de Instalação'}
                    </span>
                  </button>
                </div>

                {showInstallFolder && (
                  <div className="p-4 bg-slate-50 border border-slate-300 rounded-lg space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h5 className="text-xs font-semibold text-slate-900">
                        Caminhos no Sistema de Arquivos Android (PackageManager / ApplicationInfo)
                      </h5>
                      <span className="text-[11px] font-mono text-slate-600">
                        {selectedApp.installPaths.isSystemPartition
                          ? 'Partição do Sistema'
                          : 'Partição de Usuário (/data/app)'}
                      </span>
                    </div>

                    <dl className="space-y-2 text-xs">
                      <div className="p-2.5 bg-white border border-slate-200 rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="min-w-0">
                          <dt className="text-[11px] font-medium text-slate-500">
                            Pasta onde o APK está instalado (installFolder)
                          </dt>
                          <dd className="font-mono text-slate-900 break-all mt-0.5">
                            {selectedApp.installPaths.installFolder}
                          </dd>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyText(
                              'folder',
                              selectedApp.installPaths.installFolder
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 border border-slate-300 rounded hover:bg-slate-50 shrink-0 self-start sm:self-center"
                        >
                          {copiedKey === 'folder' ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-700" aria-hidden="true" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" aria-hidden="true" />
                              <span>Copiar pasta</span>
                            </>
                          )}
                        </button>
                      </div>

                      <div className="p-2.5 bg-white border border-slate-200 rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="min-w-0">
                          <dt className="text-[11px] font-medium text-slate-500">
                            Binário APK principal (ApplicationInfo.sourceDir)
                          </dt>
                          <dd className="font-mono text-slate-900 break-all mt-0.5">
                            {selectedApp.installPaths.sourceDir}
                          </dd>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyText(
                              'adb',
                              `adb shell pm path ${selectedApp.packageName} && adb pull ${selectedApp.installPaths.sourceDir}`
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 border border-slate-300 rounded hover:bg-slate-50 shrink-0 self-start sm:self-center"
                        >
                          {copiedKey === 'adb' ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-700" aria-hidden="true" />
                              <span>Comando ADB copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" aria-hidden="true" />
                              <span>Copiar comando ADB</span>
                            </>
                          )}
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div className="p-2.5 bg-white border border-slate-200 rounded-md">
                          <dt className="text-[11px] font-medium text-slate-500">
                            Bibliotecas nativas (nativeLibraryDir)
                          </dt>
                          <dd className="font-mono text-[11px] text-slate-800 break-all mt-0.5">
                            {selectedApp.installPaths.nativeLibraryDir}
                          </dd>
                        </div>
                        <div className="p-2.5 bg-white border border-slate-200 rounded-md">
                          <dt className="text-[11px] font-medium text-slate-500">
                            Pasta privada de dados (dataDir · bloqueada)
                          </dt>
                          <dd className="font-mono text-[11px] text-slate-800 break-all mt-0.5">
                            {selectedApp.installPaths.dataDir}
                          </dd>
                        </div>
                      </div>
                    </dl>

                    <div className="text-xs text-slate-700 leading-relaxed space-y-2 pt-1">
                      <p>
                        <strong>Limite real do Android (Sandbox / SELinux):</strong> o VigiaGuard consegue consultar e exibir a pasta exata onde o pacote foi instalado via <code className="font-mono">ApplicationInfo.sourceDir</code>, mas nenhum aplicativo comum sem acesso root pode abrir um gerenciador de arquivos dentro de <code className="font-mono">/data/app/</code> ou acessar <code className="font-mono">/data/user/0/</code> de outro app. Para extrair o APK para análise forense sem root, use o comando ADB acima em um computador; para remover o aplicativo do aparelho, utilize o Módulo de Resposta abaixo.
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          document
                            .getElementById('remediation-module')
                            ?.scrollIntoView({ behavior: 'smooth' })
                        }
                        className="text-xs font-semibold text-slate-900 underline hover:text-slate-700"
                      >
                        Ir para Módulo de Resposta e Contenção
                      </button>
                    </div>
                  </div>
                )}

                {selectedApp.indicators.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    Nenhum indicador técnico de risco encontrado para este pacote.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                    {selectedApp.indicators.map((ind) => {
                      const isIndExpanded = expandedIndicatorId === ind.id;
                      return (
                        <li key={ind.id} className="p-3.5 space-y-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedIndicatorId(isIndExpanded ? null : ind.id)
                            }
                            aria-expanded={isIndExpanded}
                            className="w-full text-left flex items-center justify-between gap-3 group"
                          >
                            <span className="text-sm font-medium text-slate-900 group-hover:underline">
                              {ind.title}
                            </span>
                            <span className="text-xs font-mono tabular-nums text-slate-600 shrink-0">
                              +{ind.weight} pts
                            </span>
                          </button>
                          <p className="text-xs text-slate-600">{ind.description}</p>
                          <p className="text-xs font-mono text-slate-500">
                            Evidência: {ind.verifiableEvidence}
                          </p>
                          {isIndExpanded && (
                            <div className="mt-2 pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-mono text-slate-600 break-all">
                                Pasta do pacote: {selectedApp.installPaths.installFolder}
                              </span>
                              <button
                                type="button"
                                onClick={() => setShowInstallFolder(true)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-slate-900 underline whitespace-nowrap"
                              >
                                <FolderSearch className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Abrir detalhes da pasta</span>
                              </button>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {selectedApp.legitimateJustifications.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-sm font-semibold text-slate-900">
                    Fatores de Mitigação de Falso Positivo
                  </h4>
                  <ul className="space-y-1 text-xs text-emerald-800 bg-emerald-50/60 border border-emerald-200 rounded-lg p-3.5">
                    {selectedApp.legitimateJustifications.map((just, idx) => (
                      <li key={idx}>• {just}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Activity Timeline for this app */}
              {selectedApp.timeline.length > 0 && (
                <div className="space-y-3">
                  <h4 className="text-sm font-semibold text-slate-900">
                    Linha do Tempo de Atividades Observadas
                  </h4>
                  <ul className="space-y-2.5 border border-slate-200 rounded-lg p-4">
                    {selectedApp.timeline.map((ev) => (
                      <li key={ev.id} className="text-xs space-y-0.5 pb-2.5 last:pb-0 border-b last:border-b-0 border-slate-100">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">{ev.summary}</span>
                          <span className="font-mono tabular-nums text-slate-500">
                            {formatDateTimeBr(ev.timestamp)}
                          </span>
                        </div>
                        <p className="text-slate-600">{ev.detail}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Honest Android Response Module */}
              <div id="remediation-module" className="space-y-3 pt-2 border-t border-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                    <Wrench className="w-4 h-4 text-slate-700" aria-hidden="true" />
                    <span>Módulo de Resposta e Contenção Android</span>
                  </h4>
                  <button
                    type="button"
                    onClick={() =>
                      onToggleRemediated(
                        selectedApp.packageName,
                        !selectedApp.remediationCompleted
                      )
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      selectedApp.remediationCompleted
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                        : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {selectedApp.remediationCompleted
                        ? 'Ações Marcadas como Concluídas'
                        : 'Marcar Contenção como Concluída'}
                    </span>
                  </button>
                </div>

                <AndroidLimitationNotice
                  text={
                    selectedApp.uninstallBlockedReason
                      ? `${selectedApp.uninstallBlockedReason} Execução real no Android: cada tecla abaixo aciona literalmente a Intent oficial do sistema operacional (RemediationNavigator.executeProposedStep) ou fornece o comando ADB para execução direta via depuração autorizada, sem simular remoção silenciosa bloqueada por SecurityException.`
                      : 'Execução real no Android: cada tecla abaixo dispara literalmente a tela/diálogo oficial correspondente no sistema operacional via RemediationNavigator.executeProposedStep, ou executa diretamente no kernel via comando ADB autorizado pelo proprietário.'
                  }
                />

                {remediationFeedback && (
                  <div
                    role="status"
                    className={`p-3.5 rounded-lg border text-xs font-medium ${
                      remediationFeedback.ok
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-red-50 border-red-200 text-red-800'
                    }`}
                  >
                    {remediationFeedback.message}
                  </div>
                )}

                {selectedApp.recommendedActions.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Nenhuma ação corretiva necessária para este aplicativo.
                  </p>
                ) : (
                  <div className="space-y-3.5">
                    {selectedApp.recommendedActions.map((step: RemediationStep) => {
                      const isExecuting = executingStepId === step.id;
                      const isBlockedUninstall =
                        step.stepType === 'uninstall' && !step.automatedByApp;
                      const adbCopyKey = `adb-${step.id}`;

                      const handleExecuteDirect = async () => {
                        if (isBlockedUninstall || isExecuting) return;
                        setExecutingStepId(step.id);
                        setRemediationFeedback(null);
                        try {
                          const res = await onExecuteRemediationStep(
                            selectedApp.packageName,
                            step.stepType
                          );
                          setRemediationFeedback({
                            ok: res.ok,
                            message: res.message,
                          });
                        } finally {
                          setExecutingStepId(null);
                        }
                      };

                      return (
                        <div
                          key={step.id}
                          className="border border-slate-200 rounded-lg p-4 space-y-3 bg-slate-50/50"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <h5 className="text-sm font-semibold text-slate-900">
                              {step.title}
                            </h5>
                            <span className="text-xs font-mono text-slate-600 shrink-0">
                              {step.automatedByApp
                                ? 'Diálogo nativo do sistema'
                                : 'Intent OS + Comando ADB'}
                            </span>
                          </div>

                          <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-md text-xs text-slate-800 leading-relaxed">
                            {step.technicalBasis}
                          </div>

                          <p className="text-xs text-slate-600 leading-relaxed">
                            {step.reasonIfManual}
                          </p>

                          <p className="text-xs font-medium text-slate-800">
                            Caminho no sistema: {step.androidSettingsPath}
                          </p>

                          <ol className="list-decimal list-inside text-xs text-slate-700 space-y-1">
                            {step.instructions.map((line, i) => (
                              <li key={i}>{line}</li>
                            ))}
                          </ol>

                          <div className="p-2.5 bg-white border border-slate-200 rounded-md space-y-1.5">
                            <p className="text-[11px] font-mono text-slate-600 break-all">
                              Kotlin API: {step.androidApiCall} · Intent: {step.intentAction}
                            </p>
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 border-t border-slate-100">
                              <code className="text-[11px] font-mono text-slate-900 break-all">
                                {step.adbCommand}
                              </code>
                              <button
                                type="button"
                                onClick={() => void handleCopyText(adbCopyKey, step.adbCommand)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 border border-slate-300 rounded hover:bg-slate-50 shrink-0 self-start sm:self-center"
                              >
                                {copiedKey === adbCopyKey ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-700" aria-hidden="true" />
                                    <span>ADB copiado</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" aria-hidden="true" />
                                    <span>Copiar ADB</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/80">
                            {isBlockedUninstall ? (
                              <span className="text-xs font-medium text-amber-800">
                                Desbloqueie primeiro o Administrador do Dispositivo acima para liberar a remoção.
                              </span>
                            ) : (
                              <span className="text-xs text-slate-500">
                                Execução literal da etapa no fluxo de contenção
                              </span>
                            )}

                            <button
                              type="button"
                              disabled={isBlockedUninstall || isExecuting}
                              onClick={() => void handleExecuteDirect()}
                              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
                                step.stepType === 'uninstall'
                                  ? 'bg-red-700 text-white hover:bg-red-800'
                                  : 'bg-slate-900 text-white hover:bg-slate-800'
                              }`}
                            >
                              {step.stepType === 'uninstall' ? (
                                <>
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>
                                    {isExecuting ? 'Executando no sistema...' : step.actionButtonLabel}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>
                                    {isExecuting ? 'Executando no sistema...' : step.actionButtonLabel}
                                  </span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
