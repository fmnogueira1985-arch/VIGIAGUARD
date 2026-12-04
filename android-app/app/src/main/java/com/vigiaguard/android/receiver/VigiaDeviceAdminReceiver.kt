package com.vigiaguard.android.receiver

import android.app.admin.DeviceAdminReceiver
import android.content.Context
import android.content.Intent
import android.widget.Toast

class VigiaDeviceAdminReceiver : DeviceAdminReceiver() {
    override fun onEnabled(context: Context, intent: Intent) {
        Toast.makeText(
            context,
            "Trava do Dono ativada: o VigiaGuard agora está protegido contra remoção fácil.",
            Toast.LENGTH_SHORT
        ).show()
    }

    override fun onDisabled(context: Context, intent: Intent) {
        Toast.makeText(
            context,
            "Trava do Dono do VigiaGuard desativada.",
            Toast.LENGTH_SHORT
        ).show()
    }
}
