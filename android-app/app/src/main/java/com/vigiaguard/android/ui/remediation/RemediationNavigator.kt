package com.vigiaguard.android.ui.remediation

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings

enum class RemediationStepType {
    REVOKE_ADMIN,
    DISABLE_ACCESSIBILITY,
    DISABLE_NOTIFICATIONS,
    DISABLE_OVERLAY,
    REVOKE_PERMISSIONS,
    UNINSTALL
}

object RemediationNavigator {

    /**
     * Executa o redirecionamento direto do sistema operacional permitido pelo Android
     * para cada medida proposta no Módulo de Resposta e Contenção.
     */
    fun executeProposedStep(context: Context, packageName: String, stepType: RemediationStepType) {
        when (stepType) {
            RemediationStepType.REVOKE_ADMIN -> openDeviceAdminSettings(context)
            RemediationStepType.DISABLE_ACCESSIBILITY -> openAccessibilitySettings(context)
            RemediationStepType.DISABLE_NOTIFICATIONS -> openNotificationListenerSettings(context)
            RemediationStepType.DISABLE_OVERLAY -> openOverlaySettings(context, packageName)
            RemediationStepType.REVOKE_PERMISSIONS -> openAppDetailsSettings(context, packageName)
            RemediationStepType.UNINSTALL -> requestSystemUninstall(context, packageName)
        }
    }

    /**
     * Abre a tela oficial de detalhes do aplicativo para que o usuário
     * revogue permissões sensíveis ou toque em "Forçar parada".
     */
    fun openAppDetailsSettings(context: Context, packageName: String) {
        val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.fromParts("package", packageName, null)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }

    /**
     * Abre diretamente a tela de permissão de sobreposição para o pacote específico.
     */
    fun openOverlaySettings(context: Context, packageName: String) {
        val intent = Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION).apply {
            data = Uri.fromParts("package", packageName, null)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }

    /**
     * Direciona o usuário às configurações de Acessibilidade (Android não permite
     * que apps comuns desativem serviços de acessibilidade de terceiros via código).
     */
    fun openAccessibilitySettings(context: Context) {
        val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }

    /**
     * Direciona às configurações de Segurança / Administradores do Dispositivo.
     */
    fun openDeviceAdminSettings(context: Context) {
        val intent = Intent(Settings.ACTION_SECURITY_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }

    /**
     * Direciona às configurações de Acesso às Notificações.
     */
    fun openNotificationListenerSettings(context: Context) {
        val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }

    /**
     * Solicita desinstalação oficial pelo diálogo do sistema Android.
     * Falhará se o app ainda possuir privilégio de Administrador ativo.
     */
    fun requestSystemUninstall(context: Context, packageName: String) {
        val intent = Intent(Intent.ACTION_DELETE).apply {
            data = Uri.fromParts("package", packageName, null)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }
}
