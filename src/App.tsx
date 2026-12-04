import React, { useCallback, useEffect, useState } from 'react';
import { ActivityMonitorView } from './components/ActivityMonitorView';
import { AlertsHistoryView } from './components/AlertsHistoryView';
import { AndroidBlueprintView } from './components/AndroidBlueprintView';
import { AppShieldingView } from './components/AppShieldingView';
import { DashboardOverview } from './components/DashboardOverview';
import { PermissionsReportView } from './components/PermissionsReportView';
import { RecommendationsView } from './components/RecommendationsView';
import { RemoteControlGuardView } from './components/RemoteControlGuardView';
import { RemotePanelView } from './components/RemotePanelView';
import { SecuritySettingsView } from './components/SecuritySettingsView';
import type { NavSectionId } from './components/shared';
import { SidebarNav } from './components/SidebarNav';
import { SuspiciousAppsView } from './components/SuspiciousAppsView';
import { TopBar } from './components/TopBar';
import type {
  ActivityTelemetry,
  AppShieldingSettings,
  DevicePostureSummary,
  DeviceRemoteEnvironment,
  ExternalAccountCheckItem,
  ForensicDossierReport,
  OwnerAuthVerification,
  RecommendationItem,
  RemediationStepType,
  RemoteCommandRecord,
  RemoteControlAssessment,
  RootAssessment,
  ScoredAppReport,
  SecurityAlert,
  SecuritySettings,
} from './engine/types';

interface DeviceStateResponse {
  posture: DevicePostureSummary;
  apps: ScoredAppReport[];
  alerts: SecurityAlert[];
  activities: ActivityTelemetry[];
  recommendations: RecommendationItem[];
  settings: SecuritySettings;
  shielding: AppShieldingSettings;
  remoteEnvironment: DeviceRemoteEnvironment;
  remoteControl: RemoteControlAssessment;
  rootStatus: RootAssessment;
  externalAccountChecklist: ExternalAccountCheckItem[];
  remoteAuditLog: RemoteCommandRecord[];
  auditChainValid: boolean;
}

export default function App() {
  const [deviceState, setDeviceState] = useState<DeviceStateResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<NavSectionId>('dashboard');
  const [selectedPackage, setSelectedPackage] = useState<string | null>(null);
  const [scanningMode, setScanningMode] = useState<'quick' | 'full' | null>(null);
  const [lastScanNotice, setLastScanNotice] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const loadState = useCallback(async () => {
    try {
      const res = await fetch('/api/device/state');
      if (!res.ok) throw new Error('Falha ao carregar estado de segurança.');
      const data = (await res.json()) as DeviceStateResponse;
      setDeviceState(data);
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Erro desconhecido ao carregar dados.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [activeSection]);

  const handleRunScan = async (mode: 'quick' | 'full') => {
    setScanningMode(mode);
    setLastScanNotice(null);
    try {
      const res = await fetch('/api/device/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode }),
      });
      const data = await res.json();
      if (res.ok && data.state) {
        setDeviceState(data.state);
        setLastScanNotice(
          `${mode === 'full' ? 'Análise Completa' : 'Análise Rápida'} concluída: ${data.analyzedPackages} pacotes avaliados (${data.criticalCount} crítico(s), ${data.highCount} alto(s)).`
        );
      }
    } finally {
      setScanningMode(null);
    }
  };

  const handleInspectApp = (packageName: string) => {
    setSelectedPackage(packageName);
    setActiveSection('apps');
  };

  const handleToggleTrust = async (packageName: string, trusted: boolean) => {
    const res = await fetch(
      `/api/device/apps/${encodeURIComponent(packageName)}/trust`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trusted }),
      }
    );
    if (res.ok) {
      setDeviceState(await res.json());
    }
  };

  const handleToggleRemediated = async (packageName: string, completed: boolean) => {
    const res = await fetch(
      `/api/device/apps/${encodeURIComponent(packageName)}/remediated`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ completed }),
      }
    );
    if (res.ok) {
      setDeviceState(await res.json());
    }
  };

  const handleExecuteRemediationStep = async (
    packageName: string,
    stepType: RemediationStepType
  ): Promise<{ ok: boolean; message: string; uninstalled?: boolean }> => {
    const res = await fetch(
      `/api/device/apps/${encodeURIComponent(packageName)}/execute-remediation`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stepType, confirmedByUser: true }),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      return {
        ok: false,
        message: data.error || 'Não foi possível executar a ação proposta.',
      };
    }
    setDeviceState(data.state);
    if (data.uninstalled && selectedPackage === packageName) {
      setSelectedPackage(null);
    }
    return {
      ok: true,
      message: data.message,
      uninstalled: Boolean(data.uninstalled),
    };
  };

  const handleAcknowledgeAlert = async (id: string) => {
    const res = await fetch(`/api/device/alerts/${encodeURIComponent(id)}/acknowledge`, {
      method: 'POST',
    });
    if (res.ok) {
      setDeviceState(await res.json());
    }
  };

  const handleToggleRecommendation = async (id: string) => {
    const res = await fetch(
      `/api/device/recommendations/${encodeURIComponent(id)}/toggle`,
      { method: 'POST' }
    );
    if (res.ok) {
      setDeviceState(await res.json());
    }
  };

  const handleSaveSettings = async (nextSettings: SecuritySettings) => {
    const res = await fetch('/api/device/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(nextSettings),
    });
    if (res.ok) {
      setDeviceState(await res.json());
    }
  };

  const handleQuarantineSuspects = async (
    packages: string[],
    unblock = false,
    authVerification?: OwnerAuthVerification
  ): Promise<{ ok: boolean; message: string }> => {
    const res = await fetch('/api/remote-control/quarantine', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ packages, unblock, authVerification }),
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, message: data.error || 'Falha ao acionar Firewall Local.' };
    }
    setDeviceState(data.state);
    return { ok: true, message: data.message };
  };

  const handleDisableAdb = async (): Promise<{ ok: boolean; message: string }> => {
    const res = await fetch('/api/remote-control/disable-adb', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, message: data.error || 'Falha ao desligar ADB.' };
    }
    setDeviceState(data.state);
    return { ok: true, message: data.message };
  };

  const handleTestDeviceOwnerSuspend = async (
    packageName: string
  ): Promise<{ ok: boolean; message: string }> => {
    const res = await fetch('/api/remote-control/suspend-package', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ packageName }),
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, message: data.error || 'Bloqueado pelo sistema Android.' };
    }
    setDeviceState(data.state);
    return { ok: true, message: data.message };
  };

  const handleToggleChecklistItem = async (id: string) => {
    const res = await fetch(
      `/api/remote-control/checklist/${encodeURIComponent(id)}/toggle`,
      { method: 'POST' }
    );
    if (res.ok) {
      setDeviceState(await res.json());
    }
  };

  const handleFetchDossier = async (): Promise<ForensicDossierReport | null> => {
    const res = await fetch('/api/remote-control/dossier');
    if (!res.ok) return null;
    return (await res.json()) as ForensicDossierReport;
  };

  const handleRunRootScan = async (): Promise<{ ok: boolean; message: string }> => {
    const res = await fetch('/api/remote-control/root-scan', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, message: data.error || 'Erro ao verificar Root.' };
    }
    setDeviceState(data.state);
    return { ok: true, message: data.message };
  };

  const handleSimulateRoot = async (
    enabled: boolean
  ): Promise<{ ok: boolean; message: string }> => {
    const res = await fetch('/api/remote-control/root-simulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, message: data.error || 'Erro ao atualizar teste de Root.' };
    }
    setDeviceState(data.state);
    return { ok: true, message: data.message };
  };

  const handleUpdateShielding = async (
    updates: Partial<AppShieldingSettings>,
    authVerification?: OwnerAuthVerification
  ): Promise<{ ok: boolean; requiresOwnerAuth?: boolean; message: string }> => {
    const res = await fetch('/api/shielding/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ updates, authVerification }),
    });
    const data = await res.json();
    if (!res.ok) {
      return {
        ok: false,
        requiresOwnerAuth: Boolean(data.requiresOwnerAuth),
        message: data.error || 'Confirmação do dono necessária.',
      };
    }
    setDeviceState(data.state);
    return { ok: true, message: data.message };
  };

  const handleTestOwnerAuth = async (
    authVerification: OwnerAuthVerification
  ): Promise<{ ok: boolean; message: string }> => {
    const res = await fetch('/api/shielding/verify-test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ authVerification }),
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, message: data.error || 'Falha na confirmação.' };
    }
    return { ok: true, message: data.message };
  };

  const handleResetDemo = async (): Promise<{ ok: boolean; message: string }> => {
    const res = await fetch('/api/device/reset-demo', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, message: data.error || 'Erro ao restaurar cenário.' };
    }
    setDeviceState(data.state);
    setSelectedPackage(null);
    setLastScanNotice(null);
    return { ok: true, message: data.message };
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 w-full max-w-md space-y-3">
          <div className="h-5 w-40 bg-slate-200 rounded animate-pulse" />
          <div className="h-4 w-full bg-slate-100 rounded animate-pulse" />
          <div className="h-4 w-3/4 bg-slate-100 rounded animate-pulse" />
        </div>
      </div>
    );
  }

  if (loadError || !deviceState) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-md space-y-3">
          <h1 className="text-lg font-semibold text-slate-900">
            Erro ao iniciar painel VigiaGuard
          </h1>
          <p className="text-sm text-slate-600">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadState()}
            className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg"
          >
            Tentar Novamente
          </button>
        </div>
      </div>
    );
  }

  const criticalAndHighCount =
    deviceState.posture.countsByRisk['Crítico'] +
    deviceState.posture.countsByRisk['Alto'];
  const remoteControlIssueCount = deviceState.remoteControl.reasonsPlain.length;
  const unacknowledgedAlerts = deviceState.alerts.filter((a) => !a.acknowledged).length;
  const pendingRecs = deviceState.recommendations.filter((r) => !r.completed).length;

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <SidebarNav
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        criticalCount={criticalAndHighCount}
        remoteControlIssueCount={remoteControlIssueCount}
        unacknowledgedAlerts={unacknowledgedAlerts}
        pendingRecommendations={pendingRecs}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          activeSection={activeSection}
          deviceModel={deviceState.posture.deviceModel}
          scanningMode={scanningMode}
          onRunQuickScan={() => void handleRunScan('quick')}
          onRunFullScan={() => void handleRunScan('full')}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="flex-1 p-4 sm:p-6 max-w-[1320px] w-full mx-auto">
          {activeSection === 'dashboard' && (
            <DashboardOverview
              posture={deviceState.posture}
              apps={deviceState.apps}
              alerts={deviceState.alerts}
              recommendations={deviceState.recommendations}
              remoteControl={deviceState.remoteControl}
              rootStatus={deviceState.rootStatus}
              lastScanNotice={lastScanNotice}
              onNavigate={setActiveSection}
              onInspectApp={handleInspectApp}
              onRunFullScan={() => void handleRunScan('full')}
              onRunQuickScan={() => void handleRunScan('quick')}
              scanningMode={scanningMode}
            />
          )}

          {activeSection === 'remotecontrol' && (
            <RemoteControlGuardView
              assessment={deviceState.remoteControl}
              environment={deviceState.remoteEnvironment}
              rootStatus={deviceState.rootStatus}
              shielding={deviceState.shielding}
              apps={deviceState.apps}
              checklist={deviceState.externalAccountChecklist}
              onQuarantineSuspects={handleQuarantineSuspects}
              onDisableAdb={handleDisableAdb}
              onTestDeviceOwnerSuspend={handleTestDeviceOwnerSuspend}
              onRunRootScan={handleRunRootScan}
              onSimulateRoot={handleSimulateRoot}
              onToggleChecklistItem={handleToggleChecklistItem}
              onFetchDossier={handleFetchDossier}
              onInspectApp={handleInspectApp}
            />
          )}

          {activeSection === 'shielding' && (
            <AppShieldingView
              shielding={deviceState.shielding}
              onUpdateShielding={handleUpdateShielding}
              onTestOwnerAuth={handleTestOwnerAuth}
            />
          )}

          {activeSection === 'apps' && (
            <SuspiciousAppsView
              apps={deviceState.apps}
              selectedPackageName={selectedPackage}
              onSelectPackage={setSelectedPackage}
              onToggleTrust={(pkg, t) => void handleToggleTrust(pkg, t)}
              onToggleRemediated={(pkg, c) => void handleToggleRemediated(pkg, c)}
              onExecuteRemediationStep={handleExecuteRemediationStep}
            />
          )}

          {activeSection === 'permissions' && (
            <PermissionsReportView
              apps={deviceState.apps}
              onInspectApp={handleInspectApp}
            />
          )}

          {activeSection === 'alerts' && (
            <AlertsHistoryView
              alerts={deviceState.alerts}
              onAcknowledge={(id) => void handleAcknowledgeAlert(id)}
              onInspectApp={handleInspectApp}
            />
          )}

          {activeSection === 'activity' && (
            <ActivityMonitorView
              activities={deviceState.activities}
              onInspectApp={handleInspectApp}
            />
          )}

          {activeSection === 'recommendations' && (
            <RecommendationsView
              recommendations={deviceState.recommendations}
              onToggleComplete={(id) => void handleToggleRecommendation(id)}
              onInspectApp={handleInspectApp}
            />
          )}

          {activeSection === 'remote' && (
            <RemotePanelView
              posture={deviceState.posture}
              remoteAuditLog={deviceState.remoteAuditLog}
              auditChainValid={deviceState.auditChainValid}
              remoteSyncEnabled={deviceState.settings.remoteSyncEnabled}
              requireCriticalPinConfirmation={
                deviceState.settings.requireCriticalPinConfirmation
              }
              onDeviceStateUpdated={(newState) => setDeviceState(newState)}
            />
          )}

          {activeSection === 'settings' && (
            <SecuritySettingsView
              settings={deviceState.settings}
              onSaveSettings={handleSaveSettings}
              onResetDemo={handleResetDemo}
            />
          )}

          {activeSection === 'blueprint' && <AndroidBlueprintView />}
        </main>
      </div>
    </div>
  );
}
