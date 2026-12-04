import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assessRemoteManipulation,
  assessRootStatus,
  buildForensicDossierText,
} from './remoteControlDetector';
import { evaluateAppRisk } from './riskScorer';
import type {
  DeviceRemoteEnvironment,
  InstalledAppRecord,
  RootEnvironmentSnapshot,
} from './types';

function makeApp(overrides: Partial<InstalledAppRecord> = {}): InstalledAppRecord {
  return {
    packageName: 'com.example.clean',
    appName: 'Clean App',
    versionName: '1.0',
    versionCode: 1,
    category: 'productivity',
    installerSource: 'com.android.vending',
    installedAt: '2026-11-01T10:00:00Z',
    updatedAt: '2026-11-01T10:00:00Z',
    sha256: 'abc123def456',
    hasLauncherIcon: true,
    isSystemApp: false,
    isDeviceAdminActive: false,
    isAccessibilityEnabled: false,
    isNotificationListenerActive: false,
    canDrawOverlays: false,
    canInstallPackages: false,
    permissions: [],
    backgroundBatteryPercent24h: 0.5,
    backgroundDataMb24h: 1.0,
    externalEndpoints: [],
    timeline: [],
    ...overrides,
  };
}

function makeEnv(overrides: Partial<DeviceRemoteEnvironment> = {}): DeviceRemoteEnvironment {
  return {
    virtualDisplaysActive: [],
    adbWifiEnabled: false,
    adbUsbEnabled: false,
    vpnFirewallActive: false,
    quarantinedPackages: [],
    isDeviceOwnerMode: false,
    suspendedPackages: [],
    activeConnections: [],
    ...overrides,
  };
}

test('clean device with no virtual displays, adb, or remote apps reports safe status', () => {
  const apps = [makeApp()];
  const scored = apps.map((a) => evaluateAppRisk(a));
  const result = assessRemoteManipulation(apps, scored, makeEnv());

  assert.equal(result.isBeingManipulated, false);
  assert.equal(result.reasonsPlain.length, 0);
  assert.ok(result.statusTitlePlain.includes('Tudo limpo'));
});

test('detects virtual display screen mirroring, accessibility control, and wireless ADB', () => {
  const spy = makeApp({
    packageName: 'com.android.system.update.service',
    appName: 'System Update',
    installerSource: 'unknown_sideload',
    hasLauncherIcon: false,
    isAccessibilityEnabled: true,
    isDeviceAdminActive: true,
    backgroundDataMb24h: 140,
    externalEndpoints: ['185.220.101.44:8443'],
  });
  const apps = [spy];
  const scored = apps.map((a) => evaluateAppRisk(a));
  const env = makeEnv({
    adbWifiEnabled: true,
    virtualDisplaysActive: [
      {
        id: 2,
        name: 'MirrorCastSession',
        ownerPackage: spy.packageName,
        flags: 'VIRTUAL_DISPLAY_FLAG_PUBLIC | PRESENTATION',
      },
    ],
    activeConnections: [
      {
        id: 'conn-1',
        packageName: spy.packageName,
        appName: spy.appName,
        destinationIp: '185.220.101.44',
        port: 8443,
        networkType: 'Internet Externa',
        bytesLast15m: 12_400_000,
        observedAt: '2026-12-01T12:15:00Z',
      },
    ],
  });

  const result = assessRemoteManipulation(apps, scored, env);
  assert.equal(result.isBeingManipulated, true);
  assert.equal(result.hasUncutActiveChannel, true);
  assert.ok(result.culpritPackages.includes(spy.packageName));
  assert.ok(result.reasonsPlain.some((r) => r.simpleTitle.includes('vendo a sua tela')));
  assert.ok(result.reasonsPlain.some((r) => r.simpleTitle.includes('tocar e digitar')));
  assert.ok(result.reasonsPlain.some((r) => r.simpleTitle.includes('Depuração sem fio')));
  assert.equal(result.networkOrigins[0]?.destinationIp, '185.220.101.44');
});

test('marks remote channel as cut when VpnService firewall quarantines culprit package and ADB Wi-Fi is off', () => {
  const spy = makeApp({
    packageName: 'com.spy.mirror',
    appName: 'Screen Helper',
    installerSource: 'unknown_sideload',
    hasLauncherIcon: false,
    isAccessibilityEnabled: true,
    backgroundDataMb24h: 85,
    externalEndpoints: ['192.168.1.50:5555'],
  });
  const apps = [spy];
  const scored = apps.map((a) => evaluateAppRisk(a));
  const env = makeEnv({
    vpnFirewallActive: true,
    quarantinedPackages: [spy.packageName],
    virtualDisplaysActive: [
      {
        id: 3,
        name: 'VirtualMirror',
        ownerPackage: spy.packageName,
        flags: 'VIRTUAL_DISPLAY_FLAG_OWN_CONTENT_ONLY',
      },
    ],
    activeConnections: [
      {
        id: 'conn-2',
        packageName: spy.packageName,
        appName: spy.appName,
        destinationIp: '192.168.1.50',
        port: 5555,
        networkType: 'Wi-Fi Local (mesma rede)',
        bytesLast15m: 0,
        observedAt: '2026-12-01T12:20:00Z',
      },
    ],
  });

  const result = assessRemoteManipulation(apps, scored, env);
  assert.equal(result.allSuspectsQuarantined, true);
  assert.ok(result.statusTitlePlain.includes('Internet do aplicativo suspeito cortada'));
  assert.equal(result.networkOrigins[0]?.isQuarantined, true);

  const dossier = buildForensicDossierText({
    generatedAt: '2026-12-01T12:25:00Z',
    deviceModel: 'Pixel 8',
    androidVersion: '14',
    apps: scored,
    env,
    assessment: result,
  });
  assert.ok(dossier.plainTextReport.includes('192.168.1.50:5555'));
  assert.ok(dossier.plainTextReport.includes('Delegacia de Crimes Cibernéticos'));
});

test('assessRootStatus distinguishes original locked phone from rooted device', () => {
  const cleanRootEnv: RootEnvironmentSnapshot = {
    suBinaryPathsFound: [],
    rootManagerPackages: [],
    buildTags: 'release-keys',
    bootloaderUnlocked: false,
    systemPartitionWritable: false,
  };
  const cleanRes = assessRootStatus(cleanRootEnv, [makeApp()]);
  assert.equal(cleanRes.isRooted, false);
  assert.equal(cleanRes.signalsFound.length, 0);
  assert.ok(cleanRes.statusTitlePlain.includes('sem sinais de Root'));

  const rootedEnv: RootEnvironmentSnapshot = {
    suBinaryPathsFound: ['/system/xbin/su'],
    rootManagerPackages: ['com.topjohnwu.magisk'],
    buildTags: 'test-keys',
    bootloaderUnlocked: true,
    systemPartitionWritable: false,
  };
  const rootedRes = assessRootStatus(rootedEnv, [makeApp()]);
  assert.equal(rootedRes.isRooted, true);
  assert.equal(rootedRes.signalsFound.length, 4);
  assert.ok(rootedRes.statusTitlePlain.includes('sinais de Root'));
  assert.ok(rootedRes.recoveryStepsPlain.length >= 3);
});

