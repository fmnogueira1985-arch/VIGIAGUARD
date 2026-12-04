package com.vigiaguard.android.domain.model

enum class RiskLevel(val labelPt: String) {
    LOW("Baixo"),
    MODERATE("Moderado"),
    HIGH("Alto"),
    CRITICAL("Crítico")
}

enum class IndicatorCategory {
    PERMISSION,
    BEHAVIOR,
    PERSISTENCE,
    ORIGIN,
    NETWORK
}

data class RiskIndicator(
    val code: String,
    val title: String,
    val description: String,
    val weight: Int,
    val category: IndicatorCategory,
    val verifiableEvidence: String
)

data class AppInspectionSnapshot(
    val packageName: String,
    val appName: String,
    val versionName: String,
    val versionCode: Long,
    val installerPackage: String?,
    val firstInstallTimeMs: Long,
    val lastUpdateTimeMs: Long,
    val signingCertSha256: String,
    val hasLauncherIcon: Boolean,
    val isSystemApp: Boolean,
    val isDeviceAdminActive: Boolean,
    val isAccessibilityEnabled: Boolean,
    val isNotificationListenerActive: Boolean,
    val canDrawOverlays: Boolean,
    val canRequestPackageInstalls: Boolean,
    val grantedPermissions: List<String>,
    val foregroundUsageMinutes24h: Long,
    val backgroundBucket: Int,
    val sourceDir: String,
    val nativeLibraryDir: String,
    val dataDir: String
)

data class ScoredAppReport(
    val snapshot: AppInspectionSnapshot,
    val riskScore: Int,
    val riskLevel: RiskLevel,
    val indicators: List<RiskIndicator>,
    val legitimateJustifications: List<String>,
    val canUninstallDirectly: Boolean
)

data class RemoteControlSignal(
    val id: String,
    val simpleTitle: String,
    val simpleExplanation: String,
    val technicalDetail: String,
    val suspectPackageName: String?
)

data class RootIntegrityReport(
    val isRooted: Boolean,
    val statusTitlePlain: String,
    val signalsFound: List<String>,
    val recoveryGuidancePlain: String
)

data class AppShieldingConfig(
    val screenCaptureBlocked: Boolean = true,
    val overlayTapBlocked: Boolean = true,
    val selfAdminLockEnabled: Boolean = true,
    val requireOwnerAuthToChange: Boolean = true,
    val allowFaceUnlock: Boolean = true,
    val allowFingerprint: Boolean = true
)



