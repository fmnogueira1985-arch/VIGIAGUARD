export type RiskLevel = 'Baixo' | 'Moderado' | 'Alto' | 'Crítico';

export type AppCategory =
  | 'system_utility'
  | 'communication'
  | 'navigation'
  | 'finance'
  | 'accessibility_tool'
  | 'security'
  | 'productivity'
  | 'unknown';

export type InstallerSource =
  | 'com.android.vending'
  | 'com.sec.android.app.samsungapps'
  | 'com.google.android.packageinstaller'
  | 'adb'
  | 'unknown_sideload';

export interface RiskIndicator {
  id: string;
  code: string;
  title: string;
  description: string;
  weight: number;
  category: 'permission' | 'behavior' | 'persistence' | 'origin' | 'network';
  verifiableEvidence: string;
}

export interface TimelineEvent {
  id: string;
  timestamp: string;
  type:
    | 'install'
    | 'permission_grant'
    | 'sensor_access'
    | 'network_beacon'
    | 'service_start'
    | 'config_change';
  summary: string;
  detail: string;
  severity: RiskLevel;
}

export interface InstallPathsInfo {
  sourceDir: string;
  installFolder: string;
  nativeLibraryDir: string;
  dataDir: string;
  isSystemPartition: boolean;
}

export interface InstalledAppRecord {
  packageName: string;
  appName: string;
  versionName: string;
  versionCode: number;
  category: AppCategory;
  installerSource: InstallerSource;
  installedAt: string;
  updatedAt: string;
  sha256: string;
  hasLauncherIcon: boolean;
  isSystemApp: boolean;
  isDeviceAdminActive: boolean;
  isAccessibilityEnabled: boolean;
  isNotificationListenerActive: boolean;
  canDrawOverlays: boolean;
  canInstallPackages: boolean;
  permissions: string[];
  backgroundBatteryPercent24h: number;
  backgroundDataMb24h: number;
  externalEndpoints: string[];
  uninstallBlockedReason?: string;
  userTrusted?: boolean;
  remediationCompleted?: boolean;
  installPaths?: InstallPathsInfo;
  timeline: TimelineEvent[];
}

export interface ScoredAppReport extends InstalledAppRecord {
  installPaths: InstallPathsInfo;
  riskScore: number;
  riskLevel: RiskLevel;
  indicators: RiskIndicator[];
  legitimateJustifications: string[];
  explanationSummary: string;
  canUninstallDirectly: boolean;
  recommendedActions: RemediationStep[];
}

export type RemediationStepType =
  | 'revoke_admin'
  | 'disable_accessibility'
  | 'disable_notifications'
  | 'disable_overlay'
  | 'revoke_permissions'
  | 'uninstall';

export interface RemediationStep {
  id: string;
  stepType: RemediationStepType;
  title: string;
  actionButtonLabel: string;
  technicalBasis: string;
  androidSettingsPath: string;
  intentAction: string;
  androidApiCall: string;
  adbCommand: string;
  automatedByApp: boolean;
  reasonIfManual: string;
  instructions: string[];
}

export interface SecurityAlert {
  id: string;
  timestamp: string;
  title: string;
  packageName: string;
  appName: string;
  category:
    | 'permission_change'
    | 'sensor_access'
    | 'sideload_install'
    | 'battery_anomaly'
    | 'security_setting'
    | 'network_anomaly';
  severity: RiskLevel;
  description: string;
  evidence: string;
  acknowledged: boolean;
}

export interface ActivityTelemetry {
  id: string;
  timestamp: string;
  packageName: string;
  appName: string;
  eventType: 'microfone' | 'camera' | 'localizacao_bg' | 'bateria' | 'dados_bg' | 'servico_persistente' | 'config_seguranca';
  durationSeconds?: number;
  metricValue: string;
  inBackground: boolean;
  riskLevel: RiskLevel;
  detail: string;
}

export interface RecommendationItem {
  id: string;
  priority: 'Crítica' | 'Alta' | 'Média';
  title: string;
  targetPackage?: string;
  category: 'permissao' | 'acessibilidade' | 'device_admin' | 'remocao' | 'recuperacao' | 'sistema';
  description: string;
  androidPath: string;
  completed: boolean;
}

export interface SecuritySettings {
  workManagerIntervalMinutes: number;
  realtimeAppOpsWatch: boolean;
  alertOnNewSideload: boolean;
  alertOnAccessibilityChange: boolean;
  alertOnBackgroundMicCamera: boolean;
  batteryAnomalyThresholdPercent: number;
  remoteSyncEnabled: boolean;
  requireCriticalPinConfirmation: boolean;
  strictModeEnabled: boolean;
  trustedPackages: string[];
}

export interface RemoteCommandRecord {
  id: string;
  timestamp: string;
  commandType:
    | 'REQUEST_QUICK_SCAN'
    | 'REQUEST_FULL_SCAN'
    | 'CAPTURE_SECURITY_REPORT'
    | 'ENABLE_STRICT_WATCH'
    | 'LOCK_DEVICE_ADMIN';
  requestedBy: string;
  criticalConfirmed: boolean;
  signatureValid: boolean;
  hmacDigest: string;
  previousHash: string;
  entryHash: string;
  status: 'Executado' | 'Pendente de Confirmação' | 'Rejeitado';
  resultSummary: string;
}

export interface DevicePostureSummary {
  deviceId: string;
  deviceModel: string;
  androidVersion: string;
  securityPatchLevel: string;
  playProtectEnabled: boolean;
  developerOptionsEnabled: boolean;
  unknownSourcesAllowedApps: number;
  overallScore: number;
  overallStatus: 'Seguro' | 'Atenção Necessária' | 'Risco Elevado' | 'Comprometimento Provável';
  lastQuickScanAt: string;
  lastFullScanAt: string;
  totalAppsAnalyzed: number;
  countsByRisk: Record<RiskLevel, number>;
}

export interface ManifestAnalysisInput {
  packageName: string;
  appName: string;
  installerSource: InstallerSource;
  hasLauncherIcon: boolean;
  isDeviceAdminActive: boolean;
  isAccessibilityEnabled: boolean;
  canDrawOverlays: boolean;
  rawManifestOrPermissions: string;
}

export interface ManifestAnalysisResult {
  packageName: string;
  appName: string;
  extractedPermissions: string[];
  riskScore: number;
  riskLevel: RiskLevel;
  indicators: RiskIndicator[];
  legitimateJustifications: string[];
  explanationSummary: string;
  recommendedActions: RemediationStep[];
}

export interface VirtualDisplaySnapshot {
  id: number;
  name: string;
  ownerPackage: string;
  flags: string;
}

export interface NetworkConnectionSnapshot {
  id: string;
  packageName: string;
  appName: string;
  destinationIp: string;
  destinationDomain?: string;
  port: number;
  networkType: 'Wi-Fi Local (mesma rede)' | 'Internet Externa';
  bytesLast15m: number;
  observedAt: string;
}

export interface DeviceRemoteEnvironment {
  virtualDisplaysActive: VirtualDisplaySnapshot[];
  adbWifiEnabled: boolean;
  adbUsbEnabled: boolean;
  vpnFirewallActive: boolean;
  quarantinedPackages: string[];
  isDeviceOwnerMode: boolean;
  suspendedPackages: string[];
  activeConnections: NetworkConnectionSnapshot[];
}

export interface ExternalAccountCheckItem {
  id: string;
  appName: string;
  simpleTitle: string;
  simpleHowTo: string;
  checked: boolean;
}

export interface RemoteControlReasonPlain {
  id: string;
  simpleTitle: string;
  simpleExplanation: string;
  technicalDetail: string;
  packageName?: string;
  severity: RiskLevel;
}

export interface RemoteOriginRecord {
  id: string;
  packageName: string;
  appName: string;
  installerDescriptionPlain: string;
  destinationIp: string;
  destinationDomain?: string;
  port: number;
  networkType: 'Wi-Fi Local (mesma rede)' | 'Internet Externa';
  isQuarantined: boolean;
  isSuspended: boolean;
  sha256: string;
  observedAt: string;
}

export interface RemoteControlAssessment {
  isBeingManipulated: boolean;
  hasUncutActiveChannel: boolean;
  allSuspectsQuarantined: boolean;
  statusTitlePlain: string;
  statusSummaryPlain: string;
  culpritPackages: string[];
  reasonsPlain: RemoteControlReasonPlain[];
  networkOrigins: RemoteOriginRecord[];
}

export interface ForensicDossierReport {
  generatedAt: string;
  deviceModel: string;
  androidVersion: string;
  integritySha256: string;
  plainTextReport: string;
}

export interface RootEnvironmentSnapshot {
  suBinaryPathsFound: string[];
  rootManagerPackages: string[];
  buildTags: 'release-keys' | 'test-keys';
  bootloaderUnlocked: boolean;
  systemPartitionWritable: boolean;
}

export interface RootSignalPlain {
  id: string;
  simpleTitle: string;
  simpleExplanation: string;
  technicalDetail: string;
}

export interface RootAssessment {
  isRooted: boolean;
  statusTitlePlain: string;
  statusSummaryPlain: string;
  signalsFound: RootSignalPlain[];
  cannotDisableAutomaticallyReason: string;
  recoveryStepsPlain: string[];
}

export type OwnerAuthMethod = 'face' | 'fingerprint' | 'pin';

export interface OwnerAuthVerification {
  method: OwnerAuthMethod;
  pin?: string;
}

export interface AppShieldingSettings {
  screenCaptureBlocked: boolean;
  overlayTapBlocked: boolean;
  selfAdminLockEnabled: boolean;
  requireOwnerAuthToChange: boolean;
  allowFaceUnlock: boolean;
  allowFingerprint: boolean;
  allowOwnerPinFallback: boolean;
  alwaysOnVpnRecommended: boolean;
  selfIntegrityVerified: boolean;
  selfPackageSignatureSha256: string;
}



