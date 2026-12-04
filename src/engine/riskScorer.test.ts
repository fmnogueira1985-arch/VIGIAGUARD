import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeManifestInput,
  classifyRiskLevel,
  computeDevicePosture,
  evaluateAppRisk,
  extractPermissionsFromText,
} from './riskScorer';
import type { InstalledAppRecord } from './types';

function createBaseApp(overrides: Partial<InstalledAppRecord> = {}): InstalledAppRecord {
  return {
    packageName: 'com.example.sample',
    appName: 'Sample App',
    versionName: '1.0.0',
    versionCode: 10,
    category: 'productivity',
    installerSource: 'com.android.vending',
    installedAt: '2026-11-01T10:00:00Z',
    updatedAt: '2026-11-10T10:00:00Z',
    sha256: 'abc123',
    hasLauncherIcon: true,
    isSystemApp: false,
    isDeviceAdminActive: false,
    isAccessibilityEnabled: false,
    isNotificationListenerActive: false,
    canDrawOverlays: false,
    canInstallPackages: false,
    permissions: [],
    backgroundBatteryPercent24h: 0.4,
    backgroundDataMb24h: 2.0,
    externalEndpoints: [],
    timeline: [],
    ...overrides,
  };
}

test('classifyRiskLevel maps thresholds accurately', () => {
  assert.equal(classifyRiskLevel(0), 'Baixo');
  assert.equal(classifyRiskLevel(24), 'Baixo');
  assert.equal(classifyRiskLevel(25), 'Moderado');
  assert.equal(classifyRiskLevel(49), 'Moderado');
  assert.equal(classifyRiskLevel(50), 'Alto');
  assert.equal(classifyRiskLevel(74), 'Alto');
  assert.equal(classifyRiskLevel(75), 'Crítico');
  assert.equal(classifyRiskLevel(100), 'Crítico');
});

test('legitimate navigation app with Play Store origin is not falsely flagged as high risk', () => {
  const mapsApp = createBaseApp({
    packageName: 'com.google.android.apps.maps',
    appName: 'Google Maps',
    category: 'navigation',
    installerSource: 'com.android.vending',
    permissions: [
      'android.permission.ACCESS_BACKGROUND_LOCATION',
      'android.permission.RECORD_AUDIO',
    ],
  });

  const report = evaluateAppRisk(mapsApp);
  assert.equal(report.riskLevel, 'Baixo');
  assert.equal(report.riskScore, 0);
  assert.ok(report.legitimateJustifications.length >= 2);
});

test('sideloaded hidden stalkerware with Accessibility, Device Admin, and sensor permissions scores Crítico', () => {
  const stalkerware = createBaseApp({
    packageName: 'com.android.system.update.service',
    appName: 'System Update',
    category: 'unknown',
    installerSource: 'unknown_sideload',
    hasLauncherIcon: false,
    isDeviceAdminActive: true,
    isAccessibilityEnabled: true,
    canDrawOverlays: true,
    backgroundBatteryPercent24h: 18.5,
    externalEndpoints: ['185.220.101.44:8443'],
    permissions: [
      'android.permission.ACCESS_BACKGROUND_LOCATION',
      'android.permission.RECORD_AUDIO',
      'android.permission.READ_SMS',
      'android.permission.RECEIVE_BOOT_COMPLETED',
    ],
  });

  const report = evaluateAppRisk(stalkerware);
  assert.equal(report.riskLevel, 'Crítico');
  assert.ok(report.riskScore >= 85);
  assert.equal(report.canUninstallDirectly, false);
  assert.ok(report.indicators.some((i) => i.code === 'PERFIL_STALKERWARE'));
  assert.ok(report.indicators.some((i) => i.code === 'COMBO_ACESSIBILIDADE_OVERLAY'));
  assert.ok(report.recommendedActions.some((s) => s.automatedByApp === false));
});

test('extractPermissionsFromText parses XML manifest and short permission names', () => {
  const xml = `
    <manifest package="com.spy.test">
      <uses-permission android:name="android.permission.READ_SMS" />
      <uses-permission android:name="android.permission.ACCESS_BACKGROUND_LOCATION" />
      <service android:permission="android.permission.BIND_ACCESSIBILITY_SERVICE" />
    </manifest>
  `;
  const perms = extractPermissionsFromText(xml);
  assert.ok(perms.includes('android.permission.READ_SMS'));
  assert.ok(perms.includes('android.permission.ACCESS_BACKGROUND_LOCATION'));
  assert.ok(perms.includes('android.permission.BIND_ACCESSIBILITY_SERVICE'));
});

test('analyzeManifestInput evaluates pasted AndroidManifest.xml deterministically', () => {
  const result = analyzeManifestInput({
    packageName: 'com.hidden.logger',
    appName: 'Config Service',
    installerSource: 'unknown_sideload',
    hasLauncherIcon: false,
    isDeviceAdminActive: true,
    isAccessibilityEnabled: true,
    canDrawOverlays: true,
    rawManifestOrPermissions:
      'android.permission.RECORD_AUDIO android.permission.READ_SMS android.permission.ACCESS_BACKGROUND_LOCATION',
  });

  assert.equal(result.riskLevel, 'Crítico');
  assert.ok(result.extractedPermissions.length >= 3);
  assert.ok(result.indicators.length >= 5);
});

test('computeDevicePosture aggregates risk counts and lowers posture on critical threats', () => {
  const lowApp = evaluateAppRisk(createBaseApp({ packageName: 'com.good.app' }));
  const critApp = evaluateAppRisk(
    createBaseApp({
      packageName: 'com.bad.app',
      installerSource: 'unknown_sideload',
      hasLauncherIcon: false,
      isDeviceAdminActive: true,
      isAccessibilityEnabled: true,
      canDrawOverlays: true,
      permissions: ['android.permission.READ_SMS', 'android.permission.RECORD_AUDIO'],
    })
  );

  const posture = computeDevicePosture([lowApp, critApp], {
    deviceId: 'dev-1',
    deviceModel: 'Pixel 8',
    androidVersion: '14',
    securityPatchLevel: '2026-11-05',
    playProtectEnabled: true,
    developerOptionsEnabled: false,
    unknownSourcesAllowedApps: 1,
    lastQuickScanAt: '2026-12-01T10:00:00Z',
    lastFullScanAt: '2026-12-01T09:00:00Z',
  });

  assert.equal(posture.countsByRisk.Baixo, 1);
  assert.equal(posture.countsByRisk.Crítico, 1);
  assert.equal(posture.overallStatus, 'Comprometimento Provável');
  assert.ok(posture.overallScore < 75);
});

test('remediation steps include stepType and unlock uninstall when Device Admin is revoked', () => {
  const lockedApp = createBaseApp({
    packageName: 'com.spy.admin',
    installerSource: 'unknown_sideload',
    hasLauncherIcon: false,
    isDeviceAdminActive: true,
    permissions: ['android.permission.READ_SMS', 'android.permission.RECORD_AUDIO'],
  });

  const before = evaluateAppRisk(lockedApp);
  assert.equal(before.canUninstallDirectly, false);
  const revokeAdmin = before.recommendedActions.find((s) => s.stepType === 'revoke_admin');
  assert.ok(revokeAdmin);
  assert.equal(revokeAdmin.actionButtonLabel, 'Executar: Revogar Administrador do Dispositivo');
  assert.ok(revokeAdmin.technicalBasis.includes('Sustentação técnica'));
  assert.ok(revokeAdmin.androidApiCall.includes('RemediationNavigator'));
  assert.ok(revokeAdmin.adbCommand.includes('adb shell dpm remove-active-admin'));

  const uninstallBefore = before.recommendedActions.find((s) => s.stepType === 'uninstall');
  assert.equal(uninstallBefore?.automatedByApp, false);
  assert.equal(uninstallBefore?.actionButtonLabel, 'Executar: Desinstalar Pacote do Android');

  const after = evaluateAppRisk({ ...lockedApp, isDeviceAdminActive: false });
  assert.equal(after.canUninstallDirectly, true);
  const uninstallAfter = after.recommendedActions.find((s) => s.stepType === 'uninstall');
  assert.equal(uninstallAfter?.automatedByApp, true);
  assert.ok(uninstallAfter?.adbCommand.includes('adb uninstall com.spy.admin'));
});

test('evaluateAppRisk populates realistic Android ApplicationInfo installPaths', () => {
  const userApp = evaluateAppRisk(createBaseApp({ packageName: 'com.spy.hidden', sha256: 'deadbeef123456' }));
  assert.ok(userApp.installPaths.installFolder.startsWith('/data/app/'));
  assert.ok(userApp.installPaths.sourceDir.endsWith('/base.apk'));
  assert.equal(userApp.installPaths.dataDir, '/data/user/0/com.spy.hidden');
  assert.equal(userApp.installPaths.isSystemPartition, false);

  const sysApp = evaluateAppRisk(createBaseApp({ packageName: 'com.android.talkback', isSystemApp: true }));
  assert.equal(sysApp.installPaths.installFolder, '/system/priv-app/com.android.talkback');
  assert.equal(sysApp.installPaths.isSystemPartition, true);
});


