package com.vigiaguard.android

import android.app.Application
import com.vigiaguard.android.worker.NotificationHelper
import com.vigiaguard.android.worker.SecurityMonitorWorker

class VigiaGuardApp : Application() {
    override fun onCreate() {
        super.onCreate()
        NotificationHelper.ensureChannel(this)
        SecurityMonitorWorker.schedulePeriodicAudit(this, intervalMinutes = 30L)
    }
}
