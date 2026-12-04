package com.vigiaguard.android.data.scanner

import android.accessibilityservice.AccessibilityServiceInfo
import android.content.Context
import android.hardware.display.DisplayManager
import android.os.Build
import android.provider.Settings
import android.view.Display
import android.view.accessibility.AccessibilityManager
import com.vigiaguard.android.domain.model.AppInspectionSnapshot
import com.vigiaguard.android.domain.model.RemoteControlSignal

/**
 * Detector nativo de manipulação remota para Android (sem root):
 * - Verifica telas virtuais ativas (MediaProjection / espelhamento) via DisplayManager
 * - Verifica serviços de acessibilidade com permissão de gestos/toques remotos
 * - Verifica depuração USB e Wi-Fi (ADB) via Settings.Global
 * - Identifica aplicativos conhecidos de acesso remoto
 */
class RemoteControlDetector(private val context: Context) {

    private val displayManager =
        context.getSystemService(Context.DISPLAY_SERVICE) as DisplayManager
    private val accessibilityManager =
        context.getSystemService(Context.ACCESSIBILITY_SERVICE) as AccessibilityManager

    private val knownRemoteToolKeywords = listOf(
        "anydesk", "teamviewer", "rustdesk", "airdroid", "scrcpy", "vnc", "quicksupport"
    )

    fun detectActiveSignals(installedApps: List<AppInspectionSnapshot>): List<RemoteControlSignal> {
        val signals = mutableListOf<RemoteControlSignal>()

        // 1. Telas virtuais / espelhamento de tela (DisplayManager)
        val displays = displayManager.displays
        for (display in displays) {
            if (display.displayId != Display.DEFAULT_DISPLAY) {
                val isPresentation = (display.flags and Display.FLAG_PRESENTATION) != 0
                val isPrivate = (display.flags and Display.FLAG_PRIVATE) != 0
                if (isPresentation || isPrivate || display.name.contains("Virtual", ignoreCase = true)) {
                    signals += RemoteControlSignal(
                        id = "disp-${display.displayId}",
                        simpleTitle = "Transmissão de tela ativa detectada",
                        simpleExplanation = "Existe uma tela virtual (${display.name}) aberta neste momento, usada para espelhar o celular à distância.",
                        technicalDetail = "DisplayManager id=${display.displayId}, name=${display.name}, flags=${display.flags}",
                        suspectPackageName = null
                    )
                }
            }
        }

        // 2. Acessibilidade com capacidade de simular toques/gestos
        val enabledA11y = accessibilityManager
            .getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_ALL_MASK)

        for (serviceInfo in enabledA11y) {
            val pkg = serviceInfo.resolveInfo?.serviceInfo?.packageName ?: continue
            if (pkg == context.packageName) continue
            val canPerformGestures =
                (serviceInfo.capabilities and AccessibilityServiceInfo.CAPABILITY_CAN_PERFORM_GESTURES) != 0
            val appSnap = installedApps.firstOrNull { it.packageName == pkg }
            val appLabel = appSnap?.appName ?: pkg

            if (canPerformGestures || (appSnap != null && !appSnap.isSystemApp)) {
                signals += RemoteControlSignal(
                    id = "a11y-$pkg",
                    simpleTitle = "\"$appLabel\" pode tocar na sua tela sozinho",
                    simpleExplanation = "O serviço de acessibilidade desse aplicativo está ligado e permite apertar botões ou fechar telas automaticamente.",
                    technicalDetail = "AccessibilityService ativo: $pkg (canPerformGestures=$canPerformGestures)",
                    suspectPackageName = pkg
                )
            }
        }

        // 3. Ferramentas conhecidas de controle remoto
        for (app in installedApps) {
            if (app.isSystemApp) continue
            val lower = "${app.packageName} ${app.appName}".lowercase()
            if (knownRemoteToolKeywords.any { it in lower }) {
                signals += RemoteControlSignal(
                    id = "rat-${app.packageName}",
                    simpleTitle = "Aplicativo de controle remoto encontrado: ${app.appName}",
                    simpleExplanation = "Este tipo de aplicativo permite que outra pessoa veja e mexa no celular pela internet.",
                    technicalDetail = "Pacote de acesso remoto: ${app.packageName}",
                    suspectPackageName = app.packageName
                )
            }
        }

        // 4. Depuração ADB por Wi-Fi ou USB
        val adbUsb = Settings.Global.getInt(context.contentResolver, Settings.Global.ADB_ENABLED, 0) == 1
        val adbWifi = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Settings.Global.getInt(context.contentResolver, "adb_wifi_enabled", 0) == 1
        } else false

        if (adbWifi) {
            signals += RemoteControlSignal(
                id = "adb-wifi",
                simpleTitle = "Comando à distância pelo Wi-Fi (ADB) ligado",
                simpleExplanation = "Um computador na mesma rede Wi-Fi pode enviar comandos técnicos para o aparelho.",
                technicalDetail = "Settings.Global.adb_wifi_enabled == 1",
                suspectPackageName = null
            )
        }

        if (adbUsb) {
            signals += RemoteControlSignal(
                id = "adb-usb",
                simpleTitle = "Depuração por cabo USB ligada",
                simpleExplanation = "As Opções do Desenvolvedor permitem comandos via cabo USB quando conectado a um computador.",
                technicalDetail = "Settings.Global.ADB_ENABLED == 1",
                suspectPackageName = null
            )
        }

        return signals
    }
}
