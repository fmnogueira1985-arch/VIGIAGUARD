package com.vigiaguard.android.receiver

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.vigiaguard.android.worker.SecurityMonitorWorker

class PackageMonitorReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: return
        if (action == Intent.ACTION_PACKAGE_ADDED ||
            action == Intent.ACTION_PACKAGE_REPLACED ||
            action == Intent.ACTION_PACKAGE_REMOVED
        ) {
            SecurityMonitorWorker.enqueueImmediateScan(context)
        }
    }
}
