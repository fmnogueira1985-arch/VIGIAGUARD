import React, { useState } from 'react';
import {
  AlertOctagon,
  ArrowRight,
  CheckCircle2,
  Download,
  ShieldAlert,
  ShieldOff,
} from 'lucide-react';
import { downloadAndroidProjectZip } from '../utils/downloadAndroidZip';
import type {
  DevicePostureSummary,
  RecommendationItem,
  RemoteControlAssessment,
  RootAssessment,
  ScoredAppReport,
  SecurityAlert,
} from '../engine/types';
import {
  AndroidLimitationNotice,
  formatDateTimeBr,
  NavSectionId,
  RiskStatusInline,
} from './shared';

interface DashboardOverviewProps {
  posture: DevicePostureSummary;
  apps: ScoredAppReport[];
  alerts: SecurityAlert[];
  recommendations: RecommendationItem[];
  remoteControl: RemoteControlAssessment;
  rootStatus: RootAssessment;
  lastScanNotice: string | null;
  onNavigate: (section: NavSectionId) => void;
  onInspectApp: (packageName: string) => void;
  onRunFullScan: () => void;
  onRunQuickScan: () => void;
  scanningMode: 'quick' | 'full' | null;
}

export function DashboardOverview({
  posture,
  apps,
  alerts,
  recommendations,
  remoteControl,
  rootStatus,
  lastScanNotice,
  onNavigate,
  onInspectApp,
  onRunFullScan,
  onRunQuickScan,
  scanningMode,
}: DashboardOverviewProps) {
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [zipFeedback, setZipFeedback] = useState<{ ok: boolean; message: string } | null>(
    null
  );

  const handleDownloadZip = async () => {
    setDownloadingZip(true);
    setZipFeedback(null);
    try {
      const result = await downloadAndroidProjectZip();
      setZipFeedback(result);
    } finally {
      setDownloadingZip(false);
    }
  };

  const highAndCriticalApps = apps.filter(
    (a) => a.riskLevel === 'Crítico' || a.riskLevel === 'Alto'
  );
  const unacknowledgedAlerts = alerts.filter((a) => !a.acknowledged);
  const pendingRecs = recommendations.filter((r) => !r.completed);

  const statusColor =
    posture.overallStatus === 'Comprometimento Provável'
      ? 'text-red-700'
      : posture.overallStatus === 'Risco Elevado'
        ? 'text-amber-700'
        : posture.overallStatus === 'Atenção Necessária'
          ? 'text-blue-700'
          : 'text-emerald-700';

  return (
    <div className="space-y-6">
      {lastScanNotice && (
        <div
          role="status"
          className="flex items-center justify-between gap-4 px-4 py-3 bg-white border border-slate-200 rounded-lg text-sm text-slate-800"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
            <span>{lastScanNotice}</span>
          </span>
        </div>
      )}

      {/* Hero Posture Banner */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>{posture.deviceModel}</span>
              <span aria-hidden="true">·</span>
              <span>Android {posture.androidVersion}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Patch {posture.securityPatchLevel}
              </span>
            </div>

            <div className="flex items-baseline gap-3">
              <h2 className={`text-2xl sm:text-3xl font-bold tracking-tight ${statusColor}`}>
                {posture.overallStatus}
              </h2>
              <span className="text-lg font-mono tabular-nums font-semibold text-slate-700">
                {posture.overallScore}/100
              </span>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed">
              Última análise completa em{' '}
              <span className="font-mono tabular-nums text-slate-800">
                {formatDateTimeBr(posture.lastFullScanAt)}
              </span>
              . Análise rápida mais recente em{' '}
              <span className="font-mono tabular-nums text-slate-800">
                {formatDateTimeBr(posture.lastQuickScanAt)}
              </span>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onRunFullScan}
              disabled={scanningMode !== null}
              className="px-4 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              {scanningMode === 'full' ? 'Executando Análise...' : 'Iniciar Análise Completa'}
            </button>
            <button
              type="button"
              onClick={onRunQuickScan}
              disabled={scanningMode !== null}
              className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              Análise Rápida
            </button>
          </div>
        </div>
      </section>

      {remoteControl.isBeingManipulated && (
        <section
          aria-label="Aviso de possível controle remoto"
          className={`border rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            remoteControl.allSuspectsQuarantined
              ? 'bg-amber-50/80 border-amber-300'
              : 'bg-red-50/80 border-red-200'
          }`}
        >
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900">
              {remoteControl.statusTitlePlain}
            </h3>
            <p className="text-sm text-slate-700 leading-relaxed">
              {remoteControl.statusSummaryPlain}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('remotecontrol')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 whitespace-nowrap shrink-0"
          >
            <span>
              {remoteControl.allSuspectsQuarantined
                ? 'Ver Passo a Passo Seguro'
                : 'Cortar Acesso Remoto Agora'}
            </span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </section>
      )}

      {/* 4-column metric strip */}
      <section
        aria-label="Indicadores principais de segurança"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Risco Crítico</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-red-700">
            {posture.countsByRisk['Crítico']}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Apps com sinais fortes de stalkerware
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Alto e Moderado</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-amber-700">
            {posture.countsByRisk['Alto'] + posture.countsByRisk['Moderado']}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Permissões excessivas ou sideload
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Alertas Pendentes</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {unacknowledgedAlerts.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Sensores e mudanças de segurança
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Ações Recomendadas</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {pendingRecs.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Passos de contenção pendentes
          </p>
        </div>
      </section>

      {/* Priority Threats + System Posture Checks */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Ameaças Prioritárias Detectadas
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Ordenadas por pontuação técnica verificável
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('apps')}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900 whitespace-nowrap"
            >
              <span>Ver todos ({apps.length})</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {highAndCriticalApps.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Nenhum aplicativo classificado como Alto ou Crítico no momento.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {highAndCriticalApps.map((app) => (
                <div
                  key={app.packageName}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-sm font-semibold text-slate-900">
                        {app.appName}
                      </span>
                      <RiskStatusInline level={app.riskLevel} score={app.riskScore} />
                    </div>
                    <p className="text-xs font-mono text-slate-500 truncate">
                      {app.packageName}
                    </p>
                    <p className="text-xs text-slate-600">
                      {app.indicators.slice(0, 2).map((i) => i.title).join(' · ')}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onInspectApp(app.packageName)}
                    className="px-3.5 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
                  >
                    Investigar e Agir
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h3 className="text-base font-semibold text-slate-900">
            Integridade do Sistema Android
          </h3>

          <dl className="divide-y divide-slate-200 text-sm">
            <div className="py-3 flex items-center justify-between gap-3">
              <dt className="text-slate-600">Google Play Protect</dt>
              <dd
                className={`flex items-center gap-1.5 font-medium ${
                  posture.playProtectEnabled ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                <ShieldOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{posture.playProtectEnabled ? 'Ativo' : 'Desativado'}</span>
              </dd>
            </div>
            <div className="py-3 flex items-center justify-between gap-3">
              <dt className="text-slate-600">Opções do Desenvolvedor</dt>
              <dd
                className={`font-medium ${
                  posture.developerOptionsEnabled ? 'text-amber-700' : 'text-emerald-700'
                }`}
              >
                {posture.developerOptionsEnabled ? 'Ativado' : 'Desativado'}
              </dd>
            </div>
            <div className="py-3 flex items-center justify-between gap-3">
              <dt className="text-slate-600">Fontes Desconhecidas</dt>
              <dd className="font-mono tabular-nums font-medium text-slate-900">
                {posture.unknownSourcesAllowedApps} apps
              </dd>
            </div>
            <div className="py-3 flex items-center justify-between gap-3">
              <dt className="text-slate-600">Apps com Acessibilidade</dt>
              <dd className="font-mono tabular-nums font-medium text-slate-900">
                {apps.filter((a) => a.isAccessibilityEnabled).length}
              </dd>
            </div>
            <div className="py-3 flex items-center justify-between gap-3">
              <dt className="text-slate-600">Device Admin Ativo</dt>
              <dd className="font-mono tabular-nums font-medium text-slate-900">
                {apps.filter((a) => a.isDeviceAdminActive).length}
              </dd>
            </div>
            <div className="py-3 flex items-center justify-between gap-3">
              <dt className="text-slate-600">Root (Chave Mestra)</dt>
              <dd
                className={`font-medium ${
                  rootStatus.isRooted ? 'text-red-700' : 'text-emerald-700'
                }`}
              >
                {rootStatus.isRooted ? 'Sinais detectados' : 'Original (sem Root)'}
              </dd>
            </div>
          </dl>

          <button
            type="button"
            onClick={() => onNavigate('recommendations')}
            className="w-full px-4 py-2.5 text-sm font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
          >
            Abrir Central de Recomendações
          </button>
        </section>
      </div>

      {/* Recent Alerts Preview */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-900">
            Eventos Recentes em Tempo Real
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('alerts')}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900"
          >
            <span>Histórico completo</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
        <div className="divide-y divide-slate-200">
          {alerts.slice(0, 3).map((alert) => (
            <div key={alert.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2">
                  {alert.severity === 'Crítico' ? (
                    <AlertOctagon className="w-4 h-4 text-red-700 shrink-0" aria-hidden="true" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                  )}
                  <span className="text-sm font-medium text-slate-900">{alert.title}</span>
                </div>
                <p className="text-xs text-slate-600">{alert.description}</p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                {formatDateTimeBr(alert.timestamp)}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Direct Android Download Card for Easy Access */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900">
              Baixar o Aplicativo Android para Instalar no Celular
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Clique no botão para baixar a pasta completa do aplicativo (<code className="font-mono">android-app-vigiaguard.zip</code>) e abrir no Android Studio no seu computador.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={downloadingZip}
              onClick={() => void handleDownloadZip()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap transition-colors"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {downloadingZip ? 'Gerando .zip...' : 'Baixar Projeto Android (.zip)'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('blueprint')}
              className="px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              Ver Instruções
            </button>
          </div>
        </div>
        {zipFeedback && (
          <p
            role="status"
            className={`text-xs font-medium ${
              zipFeedback.ok ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {zipFeedback.message}
          </p>
        )}
      </section>

      <AndroidLimitationNotice text="Transparência Android: por isolamento de segurança do próprio sistema operacional, aplicativos padrão não desinstalam terceiros silenciosamente nem revogam permissões ou Acessibilidade sem interação do usuário. O VigiaGuard identifica as evidências técnicas e guia cada etapa exatamente até a tela correta do sistema." />
    </div>
  );
}
