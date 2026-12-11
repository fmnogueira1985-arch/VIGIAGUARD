package com.vigiaguard.android.security

import android.app.Activity
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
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
 * 3. BiometricPrompt compatível com Android 8 até 15 (Facial, Digital e PIN do aparelho).
 * 4. Trava opcional de Administrador do Dispositivo usando ActivityResultLauncher
 *    e tratamento de configurações restritas do Android 13+.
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

    private fun resolveSupportedAuthenticators(
        context: Context,
        allowFaceAndFingerprint: Boolean
    ): Int? {
        val manager = BiometricManager.from(context)
        val candidates = mutableListOf<Int>()

        if (allowFaceAndFingerprint) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                candidates += (
                    BiometricManager.Authenticators.BIOMETRIC_STRONG or
                        BiometricManager.Authenticators.BIOMETRIC_WEAK or
                        BiometricManager.Authenticators.DEVICE_CREDENTIAL
                    )
            }
            candidates += (
                BiometricManager.Authenticators.BIOMETRIC_STRONG or
                    BiometricManager.Authenticators.DEVICE_CREDENTIAL
                )
        }
        candidates += BiometricManager.Authenticators.DEVICE_CREDENTIAL

        for (combo in candidates) {
            if (manager.canAuthenticate(combo) == BiometricManager.BIOMETRIC_SUCCESS) {
                return combo
            }
        }
        return null
    }

    fun getSupportedBiometricsSummary(context: Context): String {
        val manager = BiometricManager.from(context)
        val checkMask = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            BiometricManager.Authenticators.BIOMETRIC_STRONG or
                BiometricManager.Authenticators.BIOMETRIC_WEAK or
                BiometricManager.Authenticators.DEVICE_CREDENTIAL
        } else {
            BiometricManager.Authenticators.BIOMETRIC_STRONG or
                BiometricManager.Authenticators.DEVICE_CREDENTIAL
        }

        return when (manager.canAuthenticate(checkMask)) {
            BiometricManager.BIOMETRIC_SUCCESS ->
                "Reconhecimento Facial, Digital e PIN do aparelho disponíveis"
            BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED ->
                "Nenhuma senha/biometria cadastrada no celular — cadastre um PIN nas configurações do aparelho"
            else ->
                "Biometria/PIN do aparelho indisponível neste momento"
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
        val authenticators = resolveSupportedAuthenticators(activity, allowFaceAndFingerprint)
        if (authenticators == null) {
            onFailure(
                "Seu aparelho ainda não tem senha/biometria configurada. Cadastre um PIN, Digital ou Rosto nas configurações do Android para usar esta trava."
            )
            return
        }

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

        try {
            val promptInfo = BiometricPrompt.PromptInfo.Builder()
                .setTitle(title)
                .setSubtitle(subtitle)
                .setAllowedAuthenticators(authenticators)
                .build()

            BiometricPrompt(activity, executor, callback).authenticate(promptInfo)
        } catch (e: Exception) {
            onFailure(e.localizedMessage ?: "Não foi possível abrir a confirmação biométrica neste aparelho.")
        }
    }

    fun isSelfAdminActive(context: Context): Boolean {
        return try {
            val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
            val adminComponent = ComponentName(context, VigiaDeviceAdminReceiver::class.java)
            dpm.isAdminActive(adminComponent)
        } catch (_: Exception) {
            false
        }
    }

    fun createEnableSelfAdminIntent(context: Context): Intent {
        val adminComponent = ComponentName(context, VigiaDeviceAdminReceiver::class.java)
        return Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN).apply {
            putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, adminComponent)
            putExtra(
                DevicePolicyManager.EXTRA_ADD_EXPLANATION,
                "Protege o VigiaGuard contra desinstalação fácil por invasores. Você pode desativar esta trava a qualquer momento após confirmar sua identidade."
            )
        }
    }

    fun openSelfAppDetailsForRestrictedSettings(context: Context) {
        val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.fromParts("package", context.packageName, null)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }

    fun disableSelfAdminByOwner(context: Context): Boolean {
        return try {
            val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
            val adminComponent = ComponentName(context, VigiaDeviceAdminReceiver::class.java)
            if (dpm.isAdminActive(adminComponent)) {
                dpm.removeActiveAdmin(adminComponent)
            }
            !dpm.isAdminActive(adminComponent)
        } catch (_: Exception) {
            false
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
