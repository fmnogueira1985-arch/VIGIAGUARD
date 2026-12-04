package com.vigiaguard.android.security

import android.app.Activity
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.view.View
import android.view.WindowManager
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import com.vigiaguard.android.receiver.VigiaDeviceAdminReceiver
import java.security.MessageDigest

/**
 * Gerenciador nativo de autoproteção (Blindagem do VigiaGuard):
 * 1. FLAG_SECURE: impede captura de tela, gravação e espelhamento da janela do app.
 * 2. filterTouchesWhenObscured: bloqueia cliques quando outro app coloca camada falsa por cima.
 * 3. BiometricPrompt (BIOMETRIC_STRONG | BIOMETRIC_WEAK | DEVICE_CREDENTIAL):
 *    suporta Reconhecimento Facial, Impressão Digital e PIN/Senha do aparelho.
 * 4. Trava opcional de Administrador do Dispositivo (impede desinstalação fácil por invasor,
 *    mas permite que o próprio dono desative com removeActiveAdmin após confirmar biometria).
 */
object AppSelfShieldManager {

    fun applyScreenAndTouchShield(
        activity: Activity,
        rootView: View,
        blockScreenCapture: Boolean,
        blockObscuredTouches: Boolean
    ) {
        if (blockScreenCapture) {
            activity.window.setFlags(
                WindowManager.LayoutParams.FLAG_SECURE,
                WindowManager.LayoutParams.FLAG_SECURE
            )
        } else {
            activity.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
        }
        rootView.filterTouchesWhenObscured = blockObscuredTouches
    }

    fun getSupportedBiometricsSummary(context: Context): String {
        val manager = BiometricManager.from(context)
        val authenticators =
            BiometricManager.Authenticators.BIOMETRIC_STRONG or
                BiometricManager.Authenticators.BIOMETRIC_WEAK or
                BiometricManager.Authenticators.DEVICE_CREDENTIAL

        return when (manager.canAuthenticate(authenticators)) {
            BiometricManager.BIOMETRIC_SUCCESS ->
                "Reconhecimento Facial, Digital e PIN do aparelho disponíveis"
            BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED ->
                "Nenhuma biometria cadastrada — usando PIN/Senha do aparelho"
            else ->
                "Usando PIN interno do VigiaGuard"
        }
    }

    fun authenticateOwner(
        activity: FragmentActivity,
        title: String = "Confirme que é você",
        subtitle: String = "Use seu rosto (facial), digital ou PIN para alterar a proteção",
        allowFaceAndFingerprint: Boolean = true,
        onSuccess: () -> Unit,
        onFailure: (String) -> Unit
    ) {
        val executor = ContextCompat.getMainExecutor(activity)
        val callback = object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                super.onAuthenticationSucceeded(result)
                onSuccess()
            }

            override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                super.onAuthenticationError(errorCode, errString)
                onFailure(errString.toString())
            }

            override fun onAuthenticationFailed() {
                super.onAuthenticationFailed()
                onFailure("Rosto ou digital não reconhecidos. Tente novamente.")
            }
        }

        val authenticators = if (allowFaceAndFingerprint) {
            // BIOMETRIC_WEAK garante suporte a desbloqueio facial na maioria dos Androids,
            // junto com BIOMETRIC_STRONG (digital / facial 3D) e DEVICE_CREDENTIAL (PIN/Padrão).
            BiometricManager.Authenticators.BIOMETRIC_STRONG or
                BiometricManager.Authenticators.BIOMETRIC_WEAK or
                BiometricManager.Authenticators.DEVICE_CREDENTIAL
        } else {
            BiometricManager.Authenticators.DEVICE_CREDENTIAL
        }

        val promptInfo = BiometricPrompt.PromptInfo.Builder()
            .setTitle(title)
            .setSubtitle(subtitle)
            .setAllowedAuthenticators(authenticators)
            .build()

        BiometricPrompt(activity, executor, callback).authenticate(promptInfo)
    }

    fun isSelfAdminActive(context: Context): Boolean {
        val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
        val adminComponent = ComponentName(context, VigiaDeviceAdminReceiver::class.java)
        return dpm.isAdminActive(adminComponent)
    }

    fun requestEnableSelfAdmin(context: Context) {
        val adminComponent = ComponentName(context, VigiaDeviceAdminReceiver::class.java)
        val intent = Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN).apply {
            putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, adminComponent)
            putExtra(
                DevicePolicyManager.EXTRA_ADD_EXPLANATION,
                "Protege o VigiaGuard contra desinstalação fácil por invasores. Você pode desativar esta trava a qualquer momento após confirmar sua identidade."
            )
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }

    /**
     * Como o receptor pertence ao próprio VigiaGuard, o Android permite
     * que o dono desative essa trava diretamente após passar pelo BiometricPrompt.
     */
    fun disableSelfAdminByOwner(context: Context) {
        val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
        val adminComponent = ComponentName(context, VigiaDeviceAdminReceiver::class.java)
        if (dpm.isAdminActive(adminComponent)) {
            dpm.removeActiveAdmin(adminComponent)
        }
    }

    fun verifySelfApkSignature(context: Context, expectedSha256Hex: String): Boolean {
        return try {
            val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                PackageManager.GET_SIGNING_CERTIFICATES
            } else {
                @Suppress("DEPRECATION")
                PackageManager.GET_SIGNATURES
            }
            val pkgInfo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                context.packageManager.getPackageInfo(
                    context.packageName,
                    PackageManager.PackageInfoFlags.of(flags.toLong())
                )
            } else {
                @Suppress("DEPRECATION")
                context.packageManager.getPackageInfo(context.packageName, flags)
            }
            val certBytes = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                pkgInfo.signingInfo?.apkContentsSigners?.firstOrNull()?.toByteArray()
            } else {
                @Suppress("DEPRECATION")
                pkgInfo.signatures?.firstOrNull()?.toByteArray()
            } ?: return false
            val actualHex = MessageDigest.getInstance("SHA-256")
                .digest(certBytes)
                .joinToString("") { "%02x".format(it) }
            actualHex.equals(expectedSha256Hex, ignoreCase = true)
        } catch (_: Exception) {
            false
        }
    }
}
