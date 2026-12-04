import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import {
  INITIAL_ACTIVITIES,
  INITIAL_ALERTS,
  INITIAL_EXTERNAL_CHECKLIST,
  INITIAL_INSTALLED_APPS,
  INITIAL_RECOMMENDATIONS,
  INITIAL_REMOTE_ENVIRONMENT,
  INITIAL_ROOT_ENVIRONMENT,
  INITIAL_SETTINGS,
  INITIAL_SHIELDING,
} from './src/data/seedDevice';
import {
  assessRemoteManipulation,
  assessRootStatus,
  buildForensicDossierText,
} from './src/engine/remoteControlDetector';
import {
  hasAtLeastOneAuthMethod,
  isWeakeningShielding,
  validateOwnerAuthForAction,
} from './src/engine/shieldingPolicy';
import {
  computeAuditEntryHash,
  hashPinWithSalt,
  signPayloadHmac,
  verifyAuditChain,
  verifyOwnerPin,
  verifyPayloadHmac,
} from './src/engine/remoteCrypto';
import {
  SENSITIVE_PERMISSIONS,
  analyzeManifestInput,
  computeDevicePosture,
  evaluateAppRisk,
} from './src/engine/riskScorer';
import { buildZipBytes } from './src/engine/zipBuilder';
import type {
  ActivityTelemetry,
  AppShieldingSettings,
  DeviceRemoteEnvironment,
  ExternalAccountCheckItem,
  InstalledAppRecord,
  ManifestAnalysisInput,
  OwnerAuthVerification,
  RecommendationItem,
  RemediationStepType,
  RemoteCommandRecord,
  RootEnvironmentSnapshot,
  SecurityAlert,
  SecuritySettings,
} from './src/engine/types';

dotenv.config();

const PORT = 3000;

// Ephemeral server secrets generated at startup (no hardcoded private secrets)
const SERVER_SESSION_SECRET = crypto.randomBytes(32).toString('hex');
const DEVICE_HMAC_SECRET = crypto.randomBytes(32).toString('hex');
const OWNER_PIN_SALT = crypto.randomBytes(16).toString('hex');
// PIN padrão do proprietário para demonstração interativa (exibido no fluxo de pareamento)
const OWNER_PIN_HASH = hashPinWithSalt('248610', OWNER_PIN_SALT);

interface DeviceStoreState {
  deviceMeta: {
    deviceId: string;
    deviceModel: string;
    androidVersion: string;
    securityPatchLevel: string;
    playProtectEnabled: boolean;
    developerOptionsEnabled: boolean;
    unknownSourcesAllowedApps: number;
    lastQuickScanAt: string;
    lastFullScanAt: string;
  };
  apps: InstalledAppRecord[];
  alerts: SecurityAlert[];
  activities: ActivityTelemetry[];
  recommendations: RecommendationItem[];
  settings: SecuritySettings;
  shielding: AppShieldingSettings;
  remoteEnvironment: DeviceRemoteEnvironment;
  rootEnvironment: RootEnvironmentSnapshot;
  externalAccountChecklist: ExternalAccountCheckItem[];
  remoteAuditLog: RemoteCommandRecord[];
  failedAuthAttempts: number;
}

function createInitialAuditLog(): RemoteCommandRecord[] {
  const ts1 = '2026-12-01T08:00:00Z';
  const payload1 = JSON.stringify({ commandType: 'REQUEST_FULL_SCAN', ts: ts1 });
  const hmac1 = signPayloadHmac(payload1, DEVICE_HMAC_SECRET);
  const prev1 = 'GENESIS_0000000000000000';
  const hash1 = computeAuditEntryHash(prev1, ts1, 'REQUEST_FULL_SCAN', 'Proprietário (Web)', hmac1);

  const ts2 = '2026-12-01T11:45:00Z';
  const payload2 = JSON.stringify({ commandType: 'CAPTURE_SECURITY_REPORT', ts: ts2 });
  const hmac2 = signPayloadHmac(payload2, DEVICE_HMAC_SECRET);
  const hash2 = computeAuditEntryHash(hash1, ts2, 'CAPTURE_SECURITY_REPORT', 'Proprietário (Web)', hmac2);

  return [
    {
      id: 'cmd-1',
      timestamp: ts1,
      commandType: 'REQUEST_FULL_SCAN',
      requestedBy: 'Proprietário (Web)',
      criticalConfirmed: true,
      signatureValid: true,
      hmacDigest: hmac1,
      previousHash: prev1,
      entryHash: hash1,
      status: 'Executado',
      resultSummary: 'Varredura completa concluída: 8 pacotes avaliados, 2 críticos identificados.',
    },
    {
      id: 'cmd-2',
      timestamp: ts2,
      commandType: 'CAPTURE_SECURITY_REPORT',
      requestedBy: 'Proprietário (Web)',
      criticalConfirmed: false,
      signatureValid: true,
      hmacDigest: hmac2,
      previousHash: hash1,
      entryHash: hash2,
      status: 'Executado',
      resultSummary: 'Relatório criptografado sincronizado após alerta de microfone em 2º plano.',
    },
  ];
}

function createInitialStoreState(): DeviceStoreState {
  return {
    deviceMeta: {
      deviceId: 'vg-pixel8-9a4f2c',
      deviceModel: 'Google Pixel 8 (Android 14)',
      androidVersion: '14 (API 34)',
      securityPatchLevel: '2026-11-05',
      playProtectEnabled: false,
      developerOptionsEnabled: true,
      unknownSourcesAllowedApps: 2,
      lastQuickScanAt: '2026-12-01T12:15:00Z',
      lastFullScanAt: '2026-12-01T08:00:00Z',
    },
    apps: structuredClone(INITIAL_INSTALLED_APPS),
    alerts: structuredClone(INITIAL_ALERTS),
    activities: structuredClone(INITIAL_ACTIVITIES),
    recommendations: structuredClone(INITIAL_RECOMMENDATIONS),
    settings: structuredClone(INITIAL_SETTINGS),
    shielding: structuredClone(INITIAL_SHIELDING),
    remoteEnvironment: structuredClone(INITIAL_REMOTE_ENVIRONMENT),
    rootEnvironment: structuredClone(INITIAL_ROOT_ENVIRONMENT),
    externalAccountChecklist: structuredClone(INITIAL_EXTERNAL_CHECKLIST),
    remoteAuditLog: createInitialAuditLog(),
    failedAuthAttempts: 0,
  };
}

const store: DeviceStoreState = createInitialStoreState();

function buildSnapshotResponse() {
  const scoredApps = store.apps
    .map((app) => evaluateAppRisk(app, store.settings.trustedPackages))
    .sort((a, b) => b.riskScore - a.riskScore);

  const posture = computeDevicePosture(scoredApps, store.deviceMeta);
  const auditChainValid = verifyAuditChain(store.remoteAuditLog);
  const remoteControl = assessRemoteManipulation(
    store.apps,
    scoredApps,
    store.remoteEnvironment
  );
  const rootStatus = assessRootStatus(store.rootEnvironment, store.apps);

  return {
    posture,
    apps: scoredApps,
    alerts: store.alerts,
    activities: store.activities,
    recommendations: store.recommendations,
    settings: store.settings,
    shielding: store.shielding,
    remoteEnvironment: store.remoteEnvironment,
    remoteControl,
    rootEnvironment: store.rootEnvironment,
    rootStatus,
    externalAccountChecklist: store.externalAccountChecklist,
    remoteAuditLog: [...store.remoteAuditLog].reverse(),
    auditChainValid,
  };
}

function createSignedSessionToken(ownerLabel: string): string {
  const payload = JSON.stringify({
    sub: ownerLabel,
    iat: Date.now(),
    exp: Date.now() + 1000 * 60 * 60 * 4,
  });
  const encoded = Buffer.from(payload, 'utf8').toString('base64url');
  const sig = signPayloadHmac(encoded, SERVER_SESSION_SECRET);
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string | undefined): { valid: boolean; sub?: string } {
  if (!token || !token.includes('.')) return { valid: false };
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return { valid: false };
  if (!verifyPayloadHmac(encoded, sig, SERVER_SESSION_SECRET)) {
    return { valid: false };
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      sub: string;
      exp: number;
    };
    if (Date.now() > parsed.exp) return { valid: false };
    return { valid: true, sub: parsed.sub };
  } catch {
    return { valid: false };
  }
}

function collectAndroidFiles(baseDir: string, currentDir = baseDir): Array<{ path: string; language: string; content: string }> {
  if (!fs.existsSync(currentDir)) return [];
  const results: Array<{ path: string; language: string; content: string }> = [];
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectAndroidFiles(baseDir, fullPath));
    } else if (entry.isFile()) {
      const rel = path.relative(baseDir, fullPath).replaceAll(path.sep, '/');
      const ext = path.extname(entry.name);
      const language =
        ext === '.kt' || ext === '.kts'
          ? 'kotlin'
          : ext === '.xml'
            ? 'xml'
            : 'text';
      results.push({
        path: `android-app/${rel}`,
        language,
        content: fs.readFileSync(fullPath, 'utf8'),
      });
    }
  }
  return results.sort((a, b) => a.path.localeCompare(b.path));
}

const EXCLUDED_PROJECT_DIRS = new Set([
  'node_modules',
  'dist',
  '.git',
  '.playwright-cli',
  '.aistudio',
]);

function collectFullProjectFiles(
  rootDir: string,
  currentDir = rootDir
): Array<{ path: string; content: Buffer }> {
  if (!fs.existsSync(currentDir)) return [];
  const results: Array<{ path: string; content: Buffer }> = [];
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    if (EXCLUDED_PROJECT_DIRS.has(entry.name)) continue;
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFullProjectFiles(rootDir, fullPath));
    } else if (entry.isFile()) {
      const rel = path.relative(rootDir, fullPath).replaceAll(path.sep, '/');
      results.push({
        path: `vigiaguard/${rel}`,
        content: fs.readFileSync(fullPath),
      });
    }
  }
  return results.sort((a, b) => a.path.localeCompare(b.path));
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'vigiaguard-console' });
  });

  app.get('/api/device/state', (_req, res) => {
    res.json(buildSnapshotResponse());
  });

  app.post('/api/device/scan', (req, res) => {
    const mode = req.body?.mode === 'full' ? 'full' : 'quick';
    const nowIso = new Date().toISOString();

    if (mode === 'full') {
      store.deviceMeta.lastFullScanAt = nowIso;
      store.deviceMeta.lastQuickScanAt = nowIso;
    } else {
      store.deviceMeta.lastQuickScanAt = nowIso;
    }

    const snapshot = buildSnapshotResponse();
    res.json({
      mode,
      scannedAt: nowIso,
      analyzedPackages: snapshot.apps.length,
      criticalCount: snapshot.posture.countsByRisk['Crítico'],
      highCount: snapshot.posture.countsByRisk['Alto'],
      state: snapshot,
    });
  });

  app.post('/api/device/apps/:packageName/trust', (req, res) => {
    const packageName = decodeURIComponent(req.params.packageName);
    const trusted = Boolean(req.body?.trusted);

    const target = store.apps.find((a) => a.packageName === packageName);
    if (!target) {
      res.status(404).json({ error: 'Pacote não encontrado no inventário do dispositivo.' });
      return;
    }

    target.userTrusted = trusted;
    if (trusted && !store.settings.trustedPackages.includes(packageName)) {
      store.settings.trustedPackages.push(packageName);
    } else if (!trusted) {
      store.settings.trustedPackages = store.settings.trustedPackages.filter(
        (p) => p !== packageName
      );
    }

    res.json(buildSnapshotResponse());
  });

  app.post('/api/device/apps/:packageName/remediated', (req, res) => {
    const packageName = decodeURIComponent(req.params.packageName);
    const completed = Boolean(req.body?.completed);

    const target = store.apps.find((a) => a.packageName === packageName);
    if (!target) {
      res.status(404).json({ error: 'Pacote não encontrado.' });
      return;
    }

    target.remediationCompleted = completed;
    res.json(buildSnapshotResponse());
  });

  app.post('/api/device/apps/:packageName/execute-remediation', (req, res) => {
    const packageName = decodeURIComponent(req.params.packageName);
    const stepType = req.body?.stepType as RemediationStepType | undefined;
    const confirmedByUser = Boolean(req.body?.confirmedByUser);

    const targetIndex = store.apps.findIndex((a) => a.packageName === packageName);
    if (targetIndex === -1) {
      res.status(404).json({ error: 'Pacote não encontrado no inventário do dispositivo.' });
      return;
    }

    const target = store.apps[targetIndex];
    const nowIso = new Date().toISOString();

    if (!confirmedByUser) {
      res.status(400).json({
        error:
          'Ação não executada: o Android exige confirmação explícita do usuário na tela do sistema ou diálogo oficial.',
      });
      return;
    }

    let summary = '';

    switch (stepType) {
      case 'revoke_admin': {
        target.isDeviceAdminActive = false;
        target.permissions = target.permissions.filter(
          (p) => p !== 'android.permission.BIND_DEVICE_ADMIN'
        );
        if (!target.isAccessibilityEnabled) {
          target.uninstallBlockedReason = undefined;
        }
        summary = `Privilégio de Administrador do Dispositivo revogado via Configurações (${target.appName}). A desinstalação direta agora está liberada pelo sistema.`;
        break;
      }
      case 'disable_accessibility': {
        target.isAccessibilityEnabled = false;
        target.permissions = target.permissions.filter(
          (p) => p !== 'android.permission.BIND_ACCESSIBILITY_SERVICE'
        );
        if (!target.isDeviceAdminActive) {
          target.uninstallBlockedReason = undefined;
        }
        summary = `Serviço de Acessibilidade desativado nas Configurações do Android para ${target.appName}.`;
        break;
      }
      case 'disable_notifications': {
        target.isNotificationListenerActive = false;
        target.permissions = target.permissions.filter(
          (p) => p !== 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE'
        );
        summary = `Acesso à leitura de notificações removido para ${target.appName}.`;
        break;
      }
      case 'disable_overlay': {
        target.canDrawOverlays = false;
        target.permissions = target.permissions.filter(
          (p) => p !== 'android.permission.SYSTEM_ALERT_WINDOW'
        );
        summary = `Permissão de sobreposição de tela bloqueada para ${target.appName}.`;
        break;
      }
      case 'revoke_permissions': {
        const sensitiveSet = new Set(SENSITIVE_PERMISSIONS.map((s) => s.permission));
        target.permissions = target.permissions.filter((p) => !sensitiveSet.has(p));
        target.canInstallPackages = false;
        target.backgroundBatteryPercent24h = 0;
        target.backgroundDataMb24h = 0;
        summary = `Permissões sensíveis revogadas e parada forçada aplicada em ${target.appName}.`;
        break;
      }
      case 'uninstall': {
        if (target.isSystemApp) {
          res.status(409).json({
            error:
              'Aplicativos de sistema assinados pela fabricante não podem ser desinstalados por aplicativos comuns.',
          });
          return;
        }
        if (target.isDeviceAdminActive) {
          res.status(409).json({
            error:
              'Desinstalação bloqueada pelo Android: revogue primeiro o privilégio de Administrador do Dispositivo.',
          });
          return;
        }
        store.apps.splice(targetIndex, 1);
        store.remoteEnvironment.virtualDisplaysActive =
          store.remoteEnvironment.virtualDisplaysActive.filter(
            (d) => d.ownerPackage !== packageName
          );
        store.remoteEnvironment.activeConnections =
          store.remoteEnvironment.activeConnections.filter(
            (c) => c.packageName !== packageName
          );
        store.remoteEnvironment.quarantinedPackages =
          store.remoteEnvironment.quarantinedPackages.filter((p) => p !== packageName);
        store.remoteEnvironment.suspendedPackages =
          store.remoteEnvironment.suspendedPackages.filter((p) => p !== packageName);
        for (const rec of store.recommendations) {
          if (rec.targetPackage === packageName) {
            rec.completed = true;
          }
        }
        for (const alert of store.alerts) {
          if (alert.packageName === packageName) {
            alert.acknowledged = true;
          }
        }
        summary = `Desinstalação oficial concluída via diálogo do sistema (android.intent.action.DELETE) para ${target.appName} (${packageName}).`;
        break;
      }
      default: {
        res.status(400).json({ error: 'Tipo de ação de contenção inválido.' });
        return;
      }
    }

    if (stepType !== 'uninstall') {
      target.timeline.unshift({
        id: `tl-exec-${Date.now()}`,
        timestamp: nowIso,
        type: 'config_change',
        summary: 'Ação de contenção executada',
        detail: summary,
        severity: 'Baixo',
      });
    }

    store.activities.unshift({
      id: `act-exec-${Date.now()}`,
      timestamp: nowIso,
      packageName,
      appName: target.appName,
      eventType: 'config_seguranca',
      metricValue: stepType,
      inBackground: false,
      riskLevel: 'Baixo',
      detail: summary,
    });

    res.json({
      executedStepType: stepType,
      uninstalled: stepType === 'uninstall',
      message: summary,
      state: buildSnapshotResponse(),
    });
  });

  app.post('/api/device/alerts/:id/acknowledge', (req, res) => {
    const alert = store.alerts.find((a) => a.id === req.params.id);
    if (!alert) {
      res.status(404).json({ error: 'Alerta não encontrado.' });
      return;
    }
    alert.acknowledged = true;
    res.json(buildSnapshotResponse());
  });

  app.post('/api/device/recommendations/:id/toggle', (req, res) => {
    const rec = store.recommendations.find((r) => r.id === req.params.id);
    if (!rec) {
      res.status(404).json({ error: 'Recomendação não encontrada.' });
      return;
    }
    rec.completed = !rec.completed;
    res.json(buildSnapshotResponse());
  });

  app.put('/api/device/settings', (req, res) => {
    const body = req.body as Partial<SecuritySettings>;
    if (typeof body.workManagerIntervalMinutes === 'number') {
      store.settings.workManagerIntervalMinutes = Math.max(15, Math.min(240, body.workManagerIntervalMinutes));
    }
    if (typeof body.realtimeAppOpsWatch === 'boolean') {
      store.settings.realtimeAppOpsWatch = body.realtimeAppOpsWatch;
    }
    if (typeof body.alertOnNewSideload === 'boolean') {
      store.settings.alertOnNewSideload = body.alertOnNewSideload;
    }
    if (typeof body.alertOnAccessibilityChange === 'boolean') {
      store.settings.alertOnAccessibilityChange = body.alertOnAccessibilityChange;
    }
    if (typeof body.alertOnBackgroundMicCamera === 'boolean') {
      store.settings.alertOnBackgroundMicCamera = body.alertOnBackgroundMicCamera;
    }
    if (typeof body.batteryAnomalyThresholdPercent === 'number') {
      store.settings.batteryAnomalyThresholdPercent = Math.max(5, Math.min(40, body.batteryAnomalyThresholdPercent));
    }
    if (typeof body.remoteSyncEnabled === 'boolean') {
      store.settings.remoteSyncEnabled = body.remoteSyncEnabled;
    }
    if (typeof body.requireCriticalPinConfirmation === 'boolean') {
      store.settings.requireCriticalPinConfirmation = body.requireCriticalPinConfirmation;
    }
    if (typeof body.strictModeEnabled === 'boolean') {
      store.settings.strictModeEnabled = body.strictModeEnabled;
    }
    res.json(buildSnapshotResponse());
  });

  app.post('/api/analyzer/manifest', (req, res) => {
    const body = req.body as Partial<ManifestAnalysisInput>;
    if (!body.rawManifestOrPermissions || !body.rawManifestOrPermissions.trim()) {
      res.status(400).json({
        error: 'Informe o conteúdo do AndroidManifest.xml ou lista de permissões para análise.',
      });
      return;
    }

    const result = analyzeManifestInput({
      packageName: body.packageName || 'com.desconhecido.pacote',
      appName: body.appName || 'Aplicativo Analisado',
      installerSource: body.installerSource || 'unknown_sideload',
      hasLauncherIcon: Boolean(body.hasLauncherIcon),
      isDeviceAdminActive: Boolean(body.isDeviceAdminActive),
      isAccessibilityEnabled: Boolean(body.isAccessibilityEnabled),
      canDrawOverlays: Boolean(body.canDrawOverlays),
      rawManifestOrPermissions: body.rawManifestOrPermissions,
    });

    res.json(result);
  });

  app.post('/api/remote/auth', (req, res) => {
    const pin = String(req.body?.pin ?? '').trim();
    if (!pin) {
      res.status(400).json({ error: 'Digite o PIN de segurança do proprietário.' });
      return;
    }

    if (store.failedAuthAttempts >= 8) {
      res.status(429).json({
        error: 'Muitas tentativas inválidas. Aguarde antes de tentar novamente.',
      });
      return;
    }

    const ok = verifyOwnerPin(pin, OWNER_PIN_SALT, OWNER_PIN_HASH);
    if (!ok) {
      store.failedAuthAttempts += 1;
      res.status(401).json({ error: 'PIN incorreto. Acesso remoto negado.' });
      return;
    }

    store.failedAuthAttempts = 0;
    const token = createSignedSessionToken('Proprietário (Web)');
    res.json({
      authenticated: true,
      token,
      deviceId: store.deviceMeta.deviceId,
      ownerLabel: 'Proprietário (Web)',
    });
  });

  app.post('/api/remote/command', (req, res) => {
    const authHeader = req.headers.authorization;
    const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
    const session = verifySessionToken(bearer);

    if (!session.valid) {
      res.status(401).json({ error: 'Sessão remota inválida ou expirada. Autentique-se novamente.' });
      return;
    }

    if (!store.settings.remoteSyncEnabled) {
      res.status(403).json({
        error: 'O monitoramento remoto está desabilitado nas Configurações de Segurança do aparelho.',
      });
      return;
    }

    const commandType = req.body?.commandType as RemoteCommandRecord['commandType'] | undefined;
    const confirmationPin = String(req.body?.confirmationPin ?? '').trim();

    const allowedCommands: RemoteCommandRecord['commandType'][] = [
      'REQUEST_QUICK_SCAN',
      'REQUEST_FULL_SCAN',
      'CAPTURE_SECURITY_REPORT',
      'ENABLE_STRICT_WATCH',
      'LOCK_DEVICE_ADMIN',
    ];

    if (!commandType || !allowedCommands.includes(commandType)) {
      res.status(400).json({ error: 'Comando remoto não suportado pela política de segurança.' });
      return;
    }

    const isCriticalCommand =
      commandType === 'LOCK_DEVICE_ADMIN' ||
      commandType === 'ENABLE_STRICT_WATCH' ||
      commandType === 'REQUEST_FULL_SCAN';

    if (isCriticalCommand && store.settings.requireCriticalPinConfirmation) {
      if (!verifyOwnerPin(confirmationPin, OWNER_PIN_SALT, OWNER_PIN_HASH)) {
        res.status(403).json({
          error: 'Confirmação de ação crítica falhou: informe o PIN válido do proprietário.',
        });
        return;
      }
    }

    const nowIso = new Date().toISOString();
    const canonicalPayload = JSON.stringify({
      commandType,
      deviceId: store.deviceMeta.deviceId,
      ts: nowIso,
    });
    const hmacDigest = signPayloadHmac(canonicalPayload, DEVICE_HMAC_SECRET);
    const prevHash =
      store.remoteAuditLog.length > 0
        ? store.remoteAuditLog[store.remoteAuditLog.length - 1].entryHash
        : 'GENESIS_0000000000000000';
    const entryHash = computeAuditEntryHash(
      prevHash,
      nowIso,
      commandType,
      session.sub || 'Proprietário',
      hmacDigest
    );

    let resultSummary = '';
    if (commandType === 'REQUEST_QUICK_SCAN') {
      store.deviceMeta.lastQuickScanAt = nowIso;
      resultSummary = 'Análise rápida executada remotamente via WorkManager.';
    } else if (commandType === 'REQUEST_FULL_SCAN') {
      store.deviceMeta.lastFullScanAt = nowIso;
      store.deviceMeta.lastQuickScanAt = nowIso;
      resultSummary = 'Análise completa executada remotamente com reavaliação de todos os pacotes.';
    } else if (commandType === 'CAPTURE_SECURITY_REPORT') {
      resultSummary = 'Relatório assinado exportado e armazenado com integridade HMAC-SHA256.';
    } else if (commandType === 'ENABLE_STRICT_WATCH') {
      store.settings.strictModeEnabled = true;
      store.settings.workManagerIntervalMinutes = 15;
      resultSummary = 'Modo estrito ativado: intervalo do WorkManager reduzido para 15 minutos.';
    } else if (commandType === 'LOCK_DEVICE_ADMIN') {
      resultSummary =
        'Solicitação de bloqueio imediato de tela enviada (DevicePolicyManager.lockNow() quando ativo).';
    }

    const record: RemoteCommandRecord = {
      id: `cmd-${Date.now()}`,
      timestamp: nowIso,
      commandType,
      requestedBy: session.sub || 'Proprietário (Web)',
      criticalConfirmed: isCriticalCommand,
      signatureValid: true,
      hmacDigest,
      previousHash: prevHash,
      entryHash,
      status: 'Executado',
      resultSummary,
    };

    store.remoteAuditLog.push(record);

    res.json({
      command: record,
      state: buildSnapshotResponse(),
    });
  });

  app.post('/api/remote-control/quarantine', (req, res) => {
    const requestedPackages = Array.isArray(req.body?.packages)
      ? (req.body.packages as string[])
      : [];
    const unblock = Boolean(req.body?.unblock);

    const scoredApps = store.apps.map((app) =>
      evaluateAppRisk(app, store.settings.trustedPackages)
    );
    const assessment = assessRemoteManipulation(
      store.apps,
      scoredApps,
      store.remoteEnvironment
    );

    const targets =
      requestedPackages.length > 0 ? requestedPackages : assessment.culpritPackages;

    if (unblock) {
      const authVerification = req.body?.authVerification as OwnerAuthVerification | undefined;
      const authCheck = validateOwnerAuthForAction({
        shielding: store.shielding,
        auth: authVerification,
        verifyPinFn: (pin) => verifyOwnerPin(pin, OWNER_PIN_SALT, OWNER_PIN_HASH),
      });
      if (!authCheck.ok) {
        res.status(403).json({ error: authCheck.error });
        return;
      }

      store.remoteEnvironment.quarantinedPackages =
        store.remoteEnvironment.quarantinedPackages.filter((p) => !targets.includes(p));
      if (store.remoteEnvironment.quarantinedPackages.length === 0) {
        store.remoteEnvironment.vpnFirewallActive = false;
      }
      store.activities.unshift({
        id: `act-vpn-unblock-${Date.now()}`,
        timestamp: new Date().toISOString(),
        packageName: targets[0] || 'com.vigiaguard.vpn',
        appName: 'Firewall Local VigiaGuard',
        eventType: 'config_seguranca',
        metricValue: authCheck.methodLabel || 'Desbloqueio autorizado',
        inBackground: false,
        riskLevel: 'Baixo',
        detail: `Bloqueio de rede desfeito após confirmação do dono via ${authCheck.methodLabel}.`,
      });
      res.json({
        message: `Bloqueio de rede removido com confirmação via ${authCheck.methodLabel}.`,
        state: buildSnapshotResponse(),
      });
      return;
    }

    store.remoteEnvironment.vpnFirewallActive = true;
    const merged = new Set([
      ...store.remoteEnvironment.quarantinedPackages,
      ...targets,
    ]);
    store.remoteEnvironment.quarantinedPackages = Array.from(merged);

    const nowIso = new Date().toISOString();
    store.activities.unshift({
      id: `act-vpn-${Date.now()}`,
      timestamp: nowIso,
      packageName: targets[0] || 'com.vigiaguard.vpn',
      appName: 'Firewall Local VigiaGuard',
      eventType: 'config_seguranca',
      metricValue: `${targets.length} app(s) isolado(s)`,
      inBackground: false,
      riskLevel: 'Baixo',
      detail: `VpnService local ativada: tráfego de rede bloqueado para ${targets.join(', ')}. O restante do aparelho continua conectado normalmente.`,
    });

    res.json({
      message:
        'Internet dos aplicativos suspeitos cortada pelo Firewall Local (VpnService). Eles não conseguem mais enviar sua tela ou receber comandos de fora.',
      state: buildSnapshotResponse(),
    });
  });

  app.post('/api/remote-control/disable-adb', (_req, res) => {
    store.remoteEnvironment.adbWifiEnabled = false;
    store.remoteEnvironment.adbUsbEnabled = false;
    store.deviceMeta.developerOptionsEnabled = false;

    const nowIso = new Date().toISOString();
    store.activities.unshift({
      id: `act-adb-${Date.now()}`,
      timestamp: nowIso,
      packageName: 'com.android.settings',
      appName: 'Configurações do Sistema',
      eventType: 'config_seguranca',
      metricValue: 'ADB Wi-Fi / USB OFF',
      inBackground: false,
      riskLevel: 'Baixo',
      detail:
        'Opções do Desenvolvedor e Depuração sem fio desativadas via Configurações do Android.',
    });

    res.json({
      message:
        'Depuração por Wi-Fi e USB desativada. Nenhum computador externo pode mais enviar comandos ADB para este celular.',
      state: buildSnapshotResponse(),
    });
  });

  app.post('/api/remote-control/suspend-package', (req, res) => {
    const packageName = String(req.body?.packageName || '');
    if (!store.remoteEnvironment.isDeviceOwnerMode) {
      res.status(409).json({
        error:
          'Congelamento automático bloqueado pelo Android: em celulares comuns (sem modo Device Owner corporativo), o sistema só congela o aplicativo no Modo de Segurança ou via cabo ADB no computador.',
      });
      return;
    }

    if (packageName && !store.remoteEnvironment.suspendedPackages.includes(packageName)) {
      store.remoteEnvironment.suspendedPackages.push(packageName);
    }

    res.json({
      message: `Pacote ${packageName} suspenso via DevicePolicyManager.setPackagesSuspended().`,
      state: buildSnapshotResponse(),
    });
  });

  app.post('/api/remote-control/checklist/:id/toggle', (req, res) => {
    const item = store.externalAccountChecklist.find((c) => c.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Item de verificação não encontrado.' });
      return;
    }
    item.checked = !item.checked;
    res.json(buildSnapshotResponse());
  });

  app.get('/api/remote-control/dossier', (_req, res) => {
    const snapshot = buildSnapshotResponse();
    const generatedAt = new Date().toISOString();
    const draft = buildForensicDossierText({
      generatedAt,
      deviceModel: snapshot.posture.deviceModel,
      androidVersion: snapshot.posture.androidVersion,
      apps: snapshot.apps,
      env: store.remoteEnvironment,
      assessment: snapshot.remoteControl,
      rootStatus: snapshot.rootStatus,
    });
    const integritySha256 = crypto
      .createHash('sha256')
      .update(draft.plainTextReport, 'utf8')
      .digest('hex');

    res.json({
      ...draft,
      integritySha256,
    });
  });

  app.post('/api/remote-control/root-scan', (_req, res) => {
    const snapshot = buildSnapshotResponse();
    const nowIso = new Date().toISOString();
    store.activities.unshift({
      id: `act-root-${Date.now()}`,
      timestamp: nowIso,
      packageName: 'android.os.Build',
      appName: 'Verificador de Root (Chave Mestra)',
      eventType: 'config_seguranca',
      metricValue: snapshot.rootStatus.isRooted ? 'Sinais de Root' : 'Sistema Original',
      inBackground: false,
      riskLevel: snapshot.rootStatus.isRooted ? 'Crítico' : 'Baixo',
      detail: snapshot.rootStatus.statusTitlePlain,
    });

    res.json({
      message: snapshot.rootStatus.statusTitlePlain,
      state: buildSnapshotResponse(),
    });
  });

  app.post('/api/remote-control/root-simulate', (req, res) => {
    const enabled = Boolean(req.body?.enabled);
    if (enabled) {
      store.rootEnvironment = {
        suBinaryPathsFound: ['/system/xbin/su', '/sbin/su'],
        rootManagerPackages: ['com.topjohnwu.magisk'],
        buildTags: 'test-keys',
        bootloaderUnlocked: true,
        systemPartitionWritable: false,
      };
    } else {
      store.rootEnvironment = structuredClone(INITIAL_ROOT_ENVIRONMENT);
    }

    const snapshot = buildSnapshotResponse();
    res.json({
      message: enabled
        ? 'Cenário de teste ativado: sinais de Root detectados no aparelho.'
        : 'Cenário restaurado: aparelho sem sinais de Root.',
      state: snapshot,
    });
  });

  app.post('/api/shielding/update', (req, res) => {
    const updates = (req.body?.updates ?? {}) as Partial<AppShieldingSettings>;
    const authVerification = req.body?.authVerification as OwnerAuthVerification | undefined;

    if (!hasAtLeastOneAuthMethod(store.shielding, updates)) {
      res.status(400).json({
        error:
          'Mantenha pelo menos uma forma de confirmação ativa (Rosto, Digital ou PIN).',
      });
      return;
    }

    const weakening = isWeakeningShielding(store.shielding, updates);
    if (weakening) {
      const authCheck = validateOwnerAuthForAction({
        shielding: store.shielding,
        auth: authVerification,
        verifyPinFn: (pin) => verifyOwnerPin(pin, OWNER_PIN_SALT, OWNER_PIN_HASH),
      });
      if (!authCheck.ok) {
        res.status(403).json({
          requiresOwnerAuth: true,
          error: authCheck.error,
        });
        return;
      }
    }

    const booleanKeys: Array<keyof Pick<
      AppShieldingSettings,
      | 'screenCaptureBlocked'
      | 'overlayTapBlocked'
      | 'selfAdminLockEnabled'
      | 'requireOwnerAuthToChange'
      | 'allowFaceUnlock'
      | 'allowFingerprint'
      | 'allowOwnerPinFallback'
      | 'alwaysOnVpnRecommended'
    >> = [
      'screenCaptureBlocked',
      'overlayTapBlocked',
      'selfAdminLockEnabled',
      'requireOwnerAuthToChange',
      'allowFaceUnlock',
      'allowFingerprint',
      'allowOwnerPinFallback',
      'alwaysOnVpnRecommended',
    ];

    for (const key of booleanKeys) {
      if (typeof updates[key] === 'boolean') {
        store.shielding[key] = updates[key] as boolean;
      }
    }

    store.activities.unshift({
      id: `act-shield-${Date.now()}`,
      timestamp: new Date().toISOString(),
      packageName: 'com.vigiaguard.android',
      appName: 'Blindagem do VigiaGuard',
      eventType: 'config_seguranca',
      metricValue: weakening ? 'Proteção alterada pelo dono' : 'Blindagem reforçada',
      inBackground: false,
      riskLevel: 'Baixo',
      detail: weakening
        ? `Alteração na blindagem confirmada via ${authVerification?.method ?? 'proprietário'}.`
        : 'Camada de autoproteção do VigiaGuard ativada.',
    });

    res.json({
      message: 'Configurações de blindagem atualizadas com sucesso.',
      state: buildSnapshotResponse(),
    });
  });

  app.post('/api/shielding/verify-test', (req, res) => {
    const authVerification = req.body?.authVerification as OwnerAuthVerification | undefined;
    const authCheck = validateOwnerAuthForAction({
      shielding: { ...store.shielding, requireOwnerAuthToChange: true },
      auth: authVerification,
      verifyPinFn: (pin) => verifyOwnerPin(pin, OWNER_PIN_SALT, OWNER_PIN_HASH),
    });
    if (!authCheck.ok) {
      res.status(403).json({ error: authCheck.error });
      return;
    }
    res.json({
      ok: true,
      message: `Identidade confirmada com sucesso via ${authCheck.methodLabel}!`,
    });
  });

  app.post('/api/device/reset-demo', (_req, res) => {
    Object.assign(store, createInitialStoreState());
    res.json({
      message:
        'Cenário de teste restaurado: aplicativos suspeitos, alertas, Firewall, ADB e Blindagem voltaram ao estado inicial.',
      state: buildSnapshotResponse(),
    });
  });

  app.get('/api/android-sources', (_req, res) => {
    const androidDir = path.resolve(process.cwd(), 'android-app');
    const files = collectAndroidFiles(androidDir);
    res.json({ files });
  });

  app.get('/api/android-project.zip', (_req, res) => {
    const androidDir = path.resolve(process.cwd(), 'android-app');
    const files = collectAndroidFiles(androidDir);
    const zipBytes = buildZipBytes(
      files.map((file) => ({
        path: file.path,
        content: file.content,
      }))
    );
    const buf = Buffer.from(zipBytes);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Length', String(buf.length));
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="android-app-vigiaguard.zip"'
    );
    res.end(buf);
  });

  app.get('/api/full-sources', (_req, res) => {
    const rootDir = process.cwd();
    const files = collectFullProjectFiles(rootDir);
    res.json({
      files: files.map((file) => ({
        path: file.path,
        contentBase64: file.content.toString('base64'),
      })),
    });
  });

  app.get('/api/full-project.zip', (_req, res) => {
    const rootDir = process.cwd();
    const files = collectFullProjectFiles(rootDir);
    const zipBytes = buildZipBytes(
      files.map((file) => ({
        path: file.path,
        content: new Uint8Array(file.content),
      }))
    );
    const buf = Buffer.from(zipBytes);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Length', String(buf.length));
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="vigiaguard-projeto-completo.zip"'
    );
    res.end(buf);
  });

  app.get('/api/github-workflow', (_req, res) => {
    const workflowPath = path.resolve(process.cwd(), '.github', 'workflows', 'build-apk.yml');
    if (!fs.existsSync(workflowPath)) {
      res.status(404).json({ error: 'Arquivo de workflow não encontrado.' });
      return;
    }
    res.json({
      path: '.github/workflows/build-apk.yml',
      content: fs.readFileSync(workflowPath, 'utf8'),
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VigiaGuard server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
