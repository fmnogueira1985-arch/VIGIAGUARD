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
import android.os.Process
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

    fun hasUsageStatsPermission(): Boolean {
        return try {
            val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                appOpsManager.unsafeCheckOpNoThrow(
                    AppOpsManager.OPSTR_GET_USAGE_STATS,
                    Process.myUid(),
                    context.packageName
                )
            } else {
                @Suppress("DEPRECATION")
                appOpsManager.checkOpNoThrow(
                    AppOpsManager.OPSTR_GET_USAGE_STATS,
                    Process.myUid(),
                    context.packageName
                )
            }
            mode == AppOpsManager.MODE_ALLOWED
        } catch (_: Exception) {
            false
        }
    }

    fun inspectInstalledApplications(includePrivilegedSystemApps: Boolean = false): List<AppInspectionSnapshot> {
        val activeAdmins = try {
            devicePolicyManager.activeAdmins?.map { it.packageName }?.toSet() ?: emptySet()
        } catch (_: Exception) {
            emptySet()
        }

        val enabledA11yPackages = try {
            accessibilityManager
                .getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_ALL_MASK)
                .mapNotNull { it.resolveInfo?.serviceInfo?.packageName }
                .toSet()
        } catch (_: Exception) {
            emptySet()
        }

        val notifListeners = try {
            Settings.Secure.getString(
                context.contentResolver,
                "enabled_notification_listeners"
            ).orEmpty()
        } catch (_: Exception) {
            ""
        }

        val usageByPackage = queryUsageMinutes24h()

        // Usa getInstalledApplications(0) para evitar estouro do limite de 1 MB do Binder (TransactionTooLargeException)
        val installedApps = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            packageManager.getInstalledApplications(PackageManager.ApplicationInfoFlags.of(0L))
        } else {
            @Suppress("DEPRECATION")
            packageManager.getInstalledApplications(0)
        }

        val certFlag = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            PackageManager.GET_SIGNING_CERTIFICATES
        } else {
            @Suppress("DEPRECATION")
            PackageManager.GET_SIGNATURES
        }
        val pkgFlags = PackageManager.GET_PERMISSIONS or certFlag

        return installedApps.mapNotNull { appInfo ->
            if (appInfo.packageName == context.packageName) return@mapNotNull null

            val isSystem = (appInfo.flags and ApplicationInfo.FLAG_SYSTEM) != 0
            val isUpdatedSystem = (appInfo.flags and ApplicationInfo.FLAG_UPDATED_SYSTEM_APP) != 0
            val hasSpecialPrivilege =
                appInfo.packageName in activeAdmins ||
                    appInfo.packageName in enabledA11yPackages ||
                    notifListeners.contains(appInfo.packageName)

            if (isSystem && !isUpdatedSystem) {
                if (!includePrivilegedSystemApps || !hasSpecialPrivilege) {
                    return@mapNotNull null
                }
            }

            val pkg = try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    packageManager.getPackageInfo(
                        appInfo.packageName,
                        PackageManager.PackageInfoFlags.of(pkgFlags.toLong())
                    )
                } else {
                    @Suppress("DEPRECATION")
                    packageManager.getPackageInfo(appInfo.packageName, pkgFlags)
                }
            } catch (_: Exception) {
                // Caso a assinatura falhe em algum pacote específico, busca ao menos as permissões
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        packageManager.getPackageInfo(
                            appInfo.packageName,
                            PackageManager.PackageInfoFlags.of(PackageManager.GET_PERMISSIONS.toLong())
                        )
                    } else {
                        @Suppress("DEPRECATION")
                        packageManager.getPackageInfo(appInfo.packageName, PackageManager.GET_PERMISSIONS)
                    }
                } catch (_: Exception) {
                    return@mapNotNull null
                }
            }

            val appName = try {
                appInfo.loadLabel(packageManager).toString()
            } catch (_: Exception) {
                appInfo.packageName
            }

            val grantedPermissions = extractGrantedPermissions(pkg)
            val installer = resolveInstallerPackage(pkg.packageName)
            val hasLauncher = try {
                packageManager.getLaunchIntentForPackage(pkg.packageName) != null
            } catch (_: Exception) {
                false
            }
            val canOverlay = checkOpAllowed(
                AppOpsManager.OPSTR_SYSTEM_ALERT_WINDOW,
                appInfo.uid,
                pkg.packageName
            )
            val canInstall = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                "android.permission.REQUEST_INSTALL_PACKAGES" in grantedPermissions
            } else false

            AppInspectionSnapshot(
                packageName = pkg.packageName,
                appName = appName,
                versionName = pkg.versionName ?: "desconhecida",
                versionCode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) pkg.longVersionCode else 0L,
                installerPackage = installer,
                firstInstallTimeMs = pkg.firstInstallTime,
                lastUpdateTimeMs = pkg.lastUpdateTime,
                signingCertSha256 = computeCertSha256(pkg),
                hasLauncherIcon = hasLauncher,
                isSystemApp = isSystem && !isUpdatedSystem,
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
        val limit = minOf(requested.size, flags.size)
        for (i in 0 until limit) {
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
        return try {
            val signatures = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                pkg.signingInfo?.apkContentsSigners
            } else {
                @Suppress("DEPRECATION")
                pkg.signatures
            }
            val firstCert = signatures?.firstOrNull()?.toByteArray() ?: return "sem-assinatura"
            val digest = MessageDigest.getInstance("SHA-256").digest(firstCert)
            digest.joinToString("") { "%02x".format(it) }
        } catch (_: Exception) {
            "indisponivel"
        }
    }
}
