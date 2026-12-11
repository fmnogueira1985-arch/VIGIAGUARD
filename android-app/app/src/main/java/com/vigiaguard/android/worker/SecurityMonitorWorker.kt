package com.vigiaguard.android.worker

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.vigiaguard.android.data.scanner.AndroidPackageInspector
import com.vigiaguard.android.domain.model.RiskLevel
import com.vigiaguard.android.domain.scoring.RiskScoringEngine
import java.util.concurrent.TimeUnit

class SecurityMonitorWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        return try {
            val inspector = AndroidPackageInspector(applicationContext)
            val engine = RiskScoringEngine()

            val snapshots = inspector.inspectInstalledApplications(includePrivilegedSystemApps = false)
            val reports = snapshots.map { engine.evaluate(it) }

            val criticalCount = reports.count { it.riskLevel == RiskLevel.CRITICAL }
            val highCount = reports.count { it.riskLevel == RiskLevel.HIGH }

            if (criticalCount > 0 || highCount > 0) {
                // Dispara notificação local de alerta com transparência para o proprietário
                NotificationHelper.notifyThreatSummary(
                    context = applicationContext,
                    criticalCount = criticalCount,
                    highCount = highCount
                )
            }

            Result.success()
        } catch (_: Exception) {
            Result.retry()
        }
    }

    companion object {
        private const val UNIQUE_WORK_NAME = "vigiaguard_periodic_audit"

        fun schedulePeriodicAudit(context: Context, intervalMinutes: Long = 30L) {
            val safeInterval = intervalMinutes.coerceAtLeast(15L) // Limite mínimo oficial do WorkManager
            val request = PeriodicWorkRequestBuilder<SecurityMonitorWorker>(
                safeInterval,
                TimeUnit.MINUTES
            ).build()

            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                UNIQUE_WORK_NAME,
                ExistingPeriodicWorkPolicy.UPDATE,
                request
            )
        }

        fun enqueueImmediateScan(context: Context) {
            val request = OneTimeWorkRequestBuilder<SecurityMonitorWorker>().build()
            WorkManager.getInstance(context).enqueue(request)
        }
    }
}
