package com.vigiaguard.android.data.scanner

import android.accessibilityservice.AccessibilityServiceInfo
import android.app.AppOpsManager
import android.app.admin.DevicePolicyManager
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.pm.ApplicationInfo
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Settings
import android.view.accessibility.AccessibilityManager
import com.vigiaguard.android.domain.model.AppInspectionSnapshot
import java.security.MessageDigest

class AndroidPackageInspector(private val context: Context) {

    private val packageManager = context.packageManager
    private val devicePolicyManager =
        context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
    private val accessibilityManager =
        context.getSystemService(Context.ACCESSIBILITY_SERVICE) as AccessibilityManager
    private val appOpsManager =
        context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
    private val usageStatsManager =
        context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager

    fun inspectInstalledApplications(includeSystemApps: Boolean = false): List<AppInspectionSnapshot> {
        val certFlag = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            PackageManager.GET_SIGNING_CERTIFICATES
        } else {
            @Suppress("DEPRECATION")
            PackageManager.GET_SIGNATURES
        }
        val flags = PackageManager.GET_PERMISSIONS or certFlag
        val packages = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            packageManager.getInstalledPackages(PackageManager.PackageInfoFlags.of(flags.toLong()))
        } else {
            @Suppress("DEPRECATION")
            packageManager.getInstalledPackages(flags)
        }

        val activeAdmins = devicePolicyManager.activeAdmins?.map { it.packageName }?.toSet() ?: emptySet()
        val enabledA11yPackages = accessibilityManager
            .getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_ALL_MASK)
            .mapNotNull { it.resolveInfo?.serviceInfo?.packageName }
            .toSet()

        val notifListeners = Settings.Secure.getString(
            context.contentResolver,
            "enabled_notification_listeners"
        ).orEmpty()

        val usageByPackage = queryUsageMinutes24h()

        return packages.mapNotNull { pkg ->
            val appInfo = pkg.applicationInfo ?: return@mapNotNull null
            val isSystem = (appInfo.flags and ApplicationInfo.FLAG_SYSTEM) != 0
            if (isSystem && !includeSystemApps) return@mapNotNull null
            if (pkg.packageName == context.packageName) return@mapNotNull null

            val grantedPermissions = extractGrantedPermissions(pkg)
            val installer = resolveInstallerPackage(pkg.packageName)
            val hasLauncher = packageManager.getLaunchIntentForPackage(pkg.packageName) != null
            val canOverlay = checkOpAllowed(AppOpsManager.OPSTR_SYSTEM_ALERT_WINDOW, appInfo.uid, pkg.packageName)
            val canInstall = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                "android.permission.REQUEST_INSTALL_PACKAGES" in grantedPermissions
            } else false

            AppInspectionSnapshot(
                packageName = pkg.packageName,
                appName = appInfo.loadLabel(packageManager).toString(),
                versionName = pkg.versionName ?: "desconhecida",
                versionCode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) pkg.longVersionCode else 0L,
                installerPackage = installer,
                firstInstallTimeMs = pkg.firstInstallTime,
                lastUpdateTimeMs = pkg.lastUpdateTime,
                signingCertSha256 = computeCertSha256(pkg),
                hasLauncherIcon = hasLauncher,
                isSystemApp = isSystem,
                isDeviceAdminActive = pkg.packageName in activeAdmins,
                isAccessibilityEnabled = pkg.packageName in enabledA11yPackages,
                isNotificationListenerActive = notifListeners.contains(pkg.packageName),
                canDrawOverlays = canOverlay,
                canRequestPackageInstalls = canInstall,
                grantedPermissions = grantedPermissions,
                foregroundUsageMinutes24h = usageByPackage[pkg.packageName] ?: 0L,
                backgroundBucket = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    try {
                        usageStatsManager.appStandbyBucket
                    } catch (_: Exception) {
                        0
                    }
                } else 0,
                sourceDir = appInfo.sourceDir ?: "",
                nativeLibraryDir = appInfo.nativeLibraryDir ?: "",
                dataDir = appInfo.dataDir ?: ""
            )
        }
    }

    private fun extractGrantedPermissions(pkg: PackageInfo): List<String> {
        val requested = pkg.requestedPermissions ?: return emptyList()
        val flags = pkg.requestedPermissionsFlags ?: return emptyList()
        val granted = mutableListOf<String>()
        for (i in requested.indices) {
            if ((flags[i] and PackageInfo.REQUESTED_PERMISSION_GRANTED) != 0) {
                granted += requested[i]
            }
        }
        return granted
    }

    private fun resolveInstallerPackage(packageName: String): String? {
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                packageManager.getInstallSourceInfo(packageName).installingPackageName
            } else {
                @Suppress("DEPRECATION")
                packageManager.getInstallerPackageName(packageName)
            }
        } catch (_: Exception) {
            null
        }
    }

    private fun checkOpAllowed(opStr: String, uid: Int, packageName: String): Boolean {
        return try {
            val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                appOpsManager.unsafeCheckOpNoThrow(opStr, uid, packageName)
            } else {
                @Suppress("DEPRECATION")
                appOpsManager.checkOpNoThrow(opStr, uid, packageName)
            }
            mode == AppOpsManager.MODE_ALLOWED
        } catch (_: Exception) {
            false
        }
    }

    private fun queryUsageMinutes24h(): Map<String, Long> {
        return try {
            val end = System.currentTimeMillis()
            val start = end - 24 * 60 * 60 * 1000L
            val stats = usageStatsManager.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, start, end)
                ?: return emptyMap()
            stats.associate { it.packageName to (it.totalTimeInForeground / 60_000L) }
        } catch (_: Exception) {
            emptyMap()
        }
    }

    private fun computeCertSha256(pkg: PackageInfo): String {
        val signatures = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            pkg.signingInfo?.apkContentsSigners
        } else {
            @Suppress("DEPRECATION")
            pkg.signatures
        }
        val firstCert = signatures?.firstOrNull()?.toByteArray() ?: return "sem-assinatura"
        val digest = MessageDigest.getInstance("SHA-256").digest(firstCert)
        return digest.joinToString("") { "%02x".format(it) }
    }
}
