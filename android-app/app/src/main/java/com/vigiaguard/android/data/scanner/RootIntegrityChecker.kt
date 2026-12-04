package com.vigiaguard.android.data.scanner

import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import com.vigiaguard.android.domain.model.RootIntegrityReport
import java.io.File

/**
 * Verificador nativo de Root ("chave mestra" do Android).
 *
 * IMPORTANTE (Transparência Android):
 * - Um aplicativo comum pode detectar sinais de modificação (binário su, Magisk, test-keys).
 * - Nenhum aplicativo comum consegue desativar ou remover o Root automaticamente com um botão,
 *   pois o Root altera partições de inicialização do aparelho. A reversão segura exige
 *   usar o desinstalador oficial do gerenciador (ex.: Magisk) ou reinstalar a ROM original de fábrica.
 */
class RootIntegrityChecker(private val context: Context) {

    private val suPaths = listOf(
        "/system/app/Superuser.apk",
        "/sbin/su",
        "/system/bin/su",
        "/system/xbin/su",
        "/data/local/xbin/su",
        "/data/local/bin/su",
        "/system/sd/xbin/su",
        "/system/bin/failsafe/su",
        "/data/local/su",
        "/su/bin/su"
    )

    private val knownRootPackages = listOf(
        "com.topjohnwu.magisk",
        "eu.chainfire.supersu",
        "me.weishu.kernelsu",
        "com.noshufou.android.su",
        "com.koushikdutta.superuser",
        "com.kingroot.kinguser"
    )

    fun checkRootStatus(): RootIntegrityReport {
        val foundSuPaths = suPaths.filter { path ->
            try {
                File(path).exists()
            } catch (_: Exception) {
                false
            }
        }

        val foundManagers = knownRootPackages.filter { pkg ->
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    context.packageManager.getPackageInfo(
                        pkg,
                        PackageManager.PackageInfoFlags.of(0L)
                    )
                } else {
                    @Suppress("DEPRECATION")
                    context.packageManager.getPackageInfo(pkg, 0)
                }
                true
            } catch (_: Exception) {
                false
            }
        }

        val hasTestKeys = Build.TAGS?.contains("test-keys") == true
        val suViaWhich = checkWhichSu()

        val signals = mutableListOf<String>()
        if (foundSuPaths.isNotEmpty() || suViaWhich) {
            signals += "Arquivo de superusuário (su) encontrado: ${(foundSuPaths + listOfNotNull(if (suViaWhich) "which su" else null)).joinToString()}"
        }
        if (foundManagers.isNotEmpty()) {
            signals += "Aplicativo gerenciador de Root encontrado: ${foundManagers.joinToString()}"
        }
        if (hasTestKeys) {
            signals += "Sistema assinado com chaves de teste (Build.TAGS = test-keys)"
        }

        val isRooted = signals.isNotEmpty()
        return RootIntegrityReport(
            isRooted = isRooted,
            statusTitlePlain = if (isRooted) {
                "Atenção: encontramos sinais de Root (chave mestra aberta)"
            } else {
                "Aparelho original e travado (sem sinais de Root)"
            },
            signalsFound = signals,
            recoveryGuidancePlain = if (isRooted) {
                "Salve suas fotos e contatos, procure a opção de desinstalar dentro do gerenciador (se houver) ou peça a reinstalação do sistema original de fábrica."
            } else {
                "Nenhuma modificação de Root encontrada."
            }
        )
    }

    private fun checkWhichSu(): Boolean {
        return try {
            val process = Runtime.getRuntime().exec(arrayOf("/system/xbin/which", "su"))
            val output = process.inputStream.bufferedReader().readLine()
            !output.isNullOrBlank()
        } catch (_: Exception) {
            false
        }
    }
}
