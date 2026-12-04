package com.vigiaguard.android.domain.scoring

import com.vigiaguard.android.domain.model.AppInspectionSnapshot
import com.vigiaguard.android.domain.model.IndicatorCategory
import com.vigiaguard.android.domain.model.RiskIndicator
import com.vigiaguard.android.domain.model.RiskLevel
import com.vigiaguard.android.domain.model.ScoredAppReport

class RiskScoringEngine {

    private data class PermissionRule(
        val permission: String,
        val label: String,
        val weight: Int,
        val reason: String
    )

    private val sensitiveRules = listOf(
        PermissionRule(
            "android.permission.ACCESS_BACKGROUND_LOCATION",
            "Localização em Segundo Plano",
            16,
            "Permite rastreamento contínuo mesmo com o aplicativo fechado."
        ),
        PermissionRule(
            "android.permission.RECORD_AUDIO",
            "Gravação de Microfone",
            15,
            "Permite captura de áudio ambiente ou chamadas."
        ),
        PermissionRule(
            "android.permission.CAMERA",
            "Acesso à Câmera",
            13,
            "Permite captura de imagens ou vídeo."
        ),
        PermissionRule(
            "android.permission.READ_SMS",
            "Leitura de SMS",
            15,
            "Expõe mensagens privadas e códigos 2FA."
        ),
        PermissionRule(
            "android.permission.RECEIVE_SMS",
            "Interceptação de SMS",
            15,
            "Recebe mensagens SMS em tempo real."
        ),
        PermissionRule(
            "android.permission.READ_CALL_LOG",
            "Registro de Chamadas",
            12,
            "Acessa histórico de ligações."
        ),
        PermissionRule(
            "android.permission.READ_CONTACTS",
            "Leitura de Contatos",
            8,
            "Permite copiar toda a agenda telefônica."
        ),
        PermissionRule(
            "android.permission.MANAGE_EXTERNAL_STORAGE",
            "Acesso Amplo a Arquivos",
            11,
            "Permite leitura de documentos e mídias no armazenamento."
        ),
        PermissionRule(
            "android.permission.RECEIVE_BOOT_COMPLETED",
            "Inicialização no Boot",
            6,
            "Reinicia em segundo plano ao ligar o aparelho."
        )
    )

    private val officialInstallers = setOf(
        "com.android.vending",
        "com.sec.android.app.samsungapps"
    )

    private val deceptiveNames = listOf(
        Regex("system\\s*update", RegexOption.IGNORE_CASE),
        Regex("android\\s*service", RegexOption.IGNORE_CASE),
        Regex("config\\s*service", RegexOption.IGNORE_CASE),
        Regex("wifi\\s*helper", RegexOption.IGNORE_CASE)
    )

    fun evaluate(snapshot: AppInspectionSnapshot, trustedAllowlist: Set<String> = emptySet()): ScoredAppReport {
        val indicators = mutableListOf<RiskIndicator>()
        val justifications = mutableListOf<String>()
        val isOfficialStore = snapshot.installerPackage in officialInstallers

        if (isOfficialStore) {
            justifications += "Instalado via loja oficial (${snapshot.installerPackage})."
        } else if (!snapshot.isSystemApp) {
            indicators += RiskIndicator(
                code = "ORIGEM_DESCONHECIDA",
                title = "Instalado fora de loja oficial (sideload)",
                description = "Pacote instalado sem verificação da Play Store.",
                weight = 18,
                category = IndicatorCategory.ORIGIN,
                verifiableEvidence = "Installer: ${snapshot.installerPackage ?: "desconhecido"}"
            )
        }

        if (!snapshot.isSystemApp && !snapshot.hasLauncherIcon) {
            indicators += RiskIndicator(
                code = "ICONE_OCULTO",
                title = "Sem ícone visível no lançador",
                description = "Oculta presença na tela inicial do Android.",
                weight = 18,
                category = IndicatorCategory.BEHAVIOR,
                verifiableEvidence = "getLaunchIntentForPackage() retornou null"
            )
        }

        if (!snapshot.isSystemApp && deceptiveNames.any { it.containsMatchIn(snapshot.appName) }) {
            indicators += RiskIndicator(
                code = "NOME_GENERICO_SISTEMA",
                title = "Nome genérico semelhante ao sistema",
                description = "Tenta se passar por componente nativo do Android.",
                weight = 14,
                category = IndicatorCategory.ORIGIN,
                verifiableEvidence = "appName=${snapshot.appName}, isSystemApp=false"
            )
        }

        if (snapshot.isAccessibilityEnabled) {
            indicators += RiskIndicator(
                code = "ACESSIBILIDADE_ATIVA",
                title = "Serviço de Acessibilidade ativo",
                description = "Pode ler conteúdo da tela e simular interações.",
                weight = 26,
                category = IndicatorCategory.PERSISTENCE,
                verifiableEvidence = "AccessibilityManager.getEnabledAccessibilityServiceList()"
            )
        }

        if (snapshot.isDeviceAdminActive) {
            indicators += RiskIndicator(
                code = "DEVICE_ADMIN_ATIVO",
                title = "Administrador do Dispositivo ativo",
                description = "Bloqueia desinstalação normal pelo usuário.",
                weight = 22,
                category = IndicatorCategory.PERSISTENCE,
                verifiableEvidence = "DevicePolicyManager.activeAdmins"
            )
        }

        if (snapshot.isNotificationListenerActive) {
            indicators += RiskIndicator(
                code = "LEITURA_NOTIFICACOES",
                title = "Acesso contínuo às notificações",
                description = "Captura mensagens e alertas de outros aplicativos.",
                weight = 16,
                category = IndicatorCategory.PERMISSION,
                verifiableEvidence = "Settings.Secure enabled_notification_listeners"
            )
        }

        if (snapshot.canDrawOverlays && !isOfficialStore) {
            indicators += RiskIndicator(
                code = "SOBREPOSICAO_TELA",
                title = "Sobreposição de tela habilitada",
                description = "Pode desenhar janelas invisíveis ou capturar toques.",
                weight = 12,
                category = IndicatorCategory.PERMISSION,
                verifiableEvidence = "AppOps OPSTR_SYSTEM_ALERT_WINDOW == ALLOWED"
            )
        }

        if (snapshot.canRequestPackageInstalls && !isOfficialStore) {
            indicators += RiskIndicator(
                code = "INSTALACAO_APKS",
                title = "Permissão para instalar outros APKs",
                description = "Pode atuar como dropper de novos binários.",
                weight = 14,
                category = IndicatorCategory.BEHAVIOR,
                verifiableEvidence = "PackageManager.canRequestPackageInstalls() == true"
            )
        }

        val granted = snapshot.grantedPermissions.toSet()
        for (rule in sensitiveRules) {
            if (rule.permission in granted) {
                val weight = if (isOfficialStore && snapshot.hasLauncherIcon) {
                    (rule.weight * 0.65).toInt().coerceAtLeast(4)
                } else {
                    rule.weight
                }
                indicators += RiskIndicator(
                    code = rule.permission.substringAfterLast('.'),
                    title = "Permissão concedida: ${rule.label}",
                    description = rule.reason,
                    weight = weight,
                    category = IndicatorCategory.PERMISSION,
                    verifiableEvidence = "PackageInfo.requestedPermissionsFlags GRANTED"
                )
            }
        }

        // Regra combinada de stalkerware
        val hasLocation = "android.permission.ACCESS_BACKGROUND_LOCATION" in granted
        val hasAudioOrCam = "android.permission.RECORD_AUDIO" in granted || "android.permission.CAMERA" in granted
        val hasMessages = "android.permission.READ_SMS" in granted || "android.permission.READ_CALL_LOG" in granted
        if (!isOfficialStore && hasLocation && hasAudioOrCam && hasMessages) {
            indicators += RiskIndicator(
                code = "PERFIL_STALKERWARE",
                title = "Combinação crítica de monitoramento remoto",
                description = "Localização contínua + Áudio/Câmera + SMS/Chamadas em app não oficial.",
                weight = 20,
                category = IndicatorCategory.BEHAVIOR,
                verifiableEvidence = "Interseção de 3 vetores críticos"
            )
        }

        var score = indicators.sumOf { it.weight }
        if (isOfficialStore && !snapshot.isDeviceAdminActive && !snapshot.isAccessibilityEnabled && snapshot.hasLauncherIcon) {
            score = (score * 0.6).toInt()
        }
        if (snapshot.packageName in trustedAllowlist) {
            score = score.coerceAtMost(15)
            justifications += "Pacote marcado como confiável pelo proprietário."
        }

        val finalScore = score.coerceIn(0, 100)
        val level = when {
            finalScore >= 75 -> RiskLevel.CRITICAL
            finalScore >= 50 -> RiskLevel.HIGH
            finalScore >= 25 -> RiskLevel.MODERATE
            else -> RiskLevel.LOW
        }

        return ScoredAppReport(
            snapshot = snapshot,
            riskScore = finalScore,
            riskLevel = level,
            indicators = indicators,
            legitimateJustifications = justifications,
            canUninstallDirectly = !snapshot.isSystemApp && !snapshot.isDeviceAdminActive
        )
    }
}
