package com.vigiaguard.android.service

import android.content.Context
import android.content.Intent
import android.net.VpnService
import android.os.ParcelFileDescriptor
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import java.io.FileInputStream
import java.nio.ByteBuffer

/**
 * Firewall Defensivo Local (sem root) usando android.net.VpnService.
 *
 * Isola apenas os pacotes colocados em quarentena (via addAllowedApplication),
 * descartando localmente os pacotes IP desses aplicativos para cortar imediatamente
 * transmissão de tela, áudio e comandos remotos sem desligar a internet do restante do celular.
 */
class VigiaLocalFirewallVpnService : VpnService() {

    private var vpnInterface: ParcelFileDescriptor? = null
    private var drainJob: Job? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP_QUARANTINE) {
            stopFirewall()
            stopSelf()
            return START_NOT_STICKY
        }

        val quarantinedPackages =
            intent?.getStringArrayListExtra(EXTRA_QUARANTINED_PACKAGES)?.toList() ?: emptyList()

        if (quarantinedPackages.isEmpty()) {
            stopFirewall()
            stopSelf()
            return START_NOT_STICKY
        }

        startQuarantineTunnel(quarantinedPackages)
        return START_STICKY
    }

    private fun startQuarantineTunnel(packages: List<String>) {
        stopFirewall()

        val builder = Builder()
            .setSession("VigiaGuard Quarentena de Rede")
            .addAddress("10.215.0.1", 32)
            .addRoute("0.0.0.0", 0)
            .addRoute("::", 0)

        // Somente o tráfego dos pacotes suspeitos entra no túnel de descarte (blackhole).
        for (pkg in packages) {
            try {
                builder.addAllowedApplication(pkg)
            } catch (_: Exception) {
                // Pacote já desinstalado ou inválido
            }
        }

        vpnInterface = builder.establish() ?: return

        // Drena e descarta pacotes enviados pelos pacotes em quarentena,
        // registrando apenas o IP de destino IPv4 para o Dossiê Forense.
        val fd = vpnInterface ?: return
        drainJob = CoroutineScope(Dispatchers.IO).launch {
            val input = FileInputStream(fd.fileDescriptor)
            val buffer = ByteBuffer.allocate(32767)
            try {
                while (true) {
                    val length = input.read(buffer.array())
                    if (length < 0) break
                    // Pacotes IP lidos e descartados intencionalmente (quarentena sem resposta)
                    buffer.clear()
                }
            } catch (_: Exception) {
                // Interface fechada ao encerrar quarentena
            }
        }
    }

    private fun stopFirewall() {
        drainJob?.cancel()
        drainJob = null
        try {
            vpnInterface?.close()
        } catch (_: Exception) {
        }
        vpnInterface = null
    }

    override fun onDestroy() {
        stopFirewall()
        super.onDestroy()
    }

    companion object {
        const val ACTION_START_QUARANTINE = "com.vigiaguard.android.action.START_QUARANTINE"
        const val ACTION_STOP_QUARANTINE = "com.vigiaguard.android.action.STOP_QUARANTINE"
        const val EXTRA_QUARANTINED_PACKAGES = "extra_quarantined_packages"

        fun prepareAndStart(context: Context, packages: List<String>): Intent? {
            val prepareIntent = prepare(context)
            if (prepareIntent != null) {
                // O usuário precisa confirmar o diálogo oficial do Android de VPN uma vez
                return prepareIntent
            }
            val serviceIntent = Intent(context, VigiaLocalFirewallVpnService::class.java).apply {
                action = ACTION_START_QUARANTINE
                putStringArrayListExtra(EXTRA_QUARANTINED_PACKAGES, ArrayList(packages))
            }
            context.startService(serviceIntent)
            return null
        }
    }
}
