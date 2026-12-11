package com.vigiaguard.android

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.lifecycleScope
import com.vigiaguard.android.data.scanner.AndroidPackageInspector
import com.vigiaguard.android.data.scanner.RemoteControlDetector
import com.vigiaguard.android.data.scanner.RootIntegrityChecker
import com.vigiaguard.android.domain.model.AppShieldingConfig
import com.vigiaguard.android.domain.model.RemoteControlSignal
import com.vigiaguard.android.domain.model.RiskLevel
import com.vigiaguard.android.domain.model.RootIntegrityReport
import com.vigiaguard.android.domain.model.ScoredAppReport
import com.vigiaguard.android.domain.scoring.RiskScoringEngine
import com.vigiaguard.android.security.AppSelfShieldManager
import com.vigiaguard.android.service.VigiaLocalFirewallVpnService
import com.vigiaguard.android.ui.MainDashboardScreen
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class MainActivity : FragmentActivity() {

    private var pendingVpnPackages: List<String> = emptyList()
    private val vpnActiveState = mutableStateOf(false)
    private val statusMessageState = mutableStateOf<String?>(null)

    private val vpnConsentLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK && pendingVpnPackages.isNotEmpty()) {
            val intent = Intent(this, VigiaLocalFirewallVpnService::class.java).apply {
                action = VigiaLocalFirewallVpnService.ACTION_START_QUARANTINE
                putStringArrayListExtra(
                    VigiaLocalFirewallVpnService.EXTRA_QUARANTINED_PACKAGES,
                    ArrayList(pendingVpnPackages)
                )
            }
            startService(intent)
            vpnActiveState.value = true
            statusMessageState.value =
                "Internet cortada para ${pendingVpnPackages.size} aplicativo(s) suspeito(s)."
        }
    }

    private val notificationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { _ -> }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Solicita permissão de notificação no Android 13+
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(
                    this,
                    Manifest.permission.POST_NOTIFICATIONS
                ) != PackageManager.PERMISSION_GRANTED
            ) {
                notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }

        // Aplica Blindagem inicial (FLAG_SECURE e bloqueio de cliques sobrepostos)
        AppSelfShieldManager.applyScreenAndTouchShield(
            activity = this,
            rootView = window.decorView,
            blockScreenCapture = true,
            blockObscuredTouches = true
        )

        val inspector = AndroidPackageInspector(this)
        val scorer = RiskScoringEngine()
        val remoteDetector = RemoteControlDetector(this)
        val rootChecker = RootIntegrityChecker(this)

        setContent {
            MaterialTheme {
                var selectedTab by remember { mutableIntStateOf(0) }
                var reports by remember { mutableStateOf<List<ScoredAppReport>>(emptyList()) }
                var remoteSignals by remember { mutableStateOf<List<RemoteControlSignal>>(emptyList()) }
                var rootReport by remember { mutableStateOf<RootIntegrityReport?>(null) }
                var isScanning by remember { mutableStateOf(false) }
                var activeScanModeLabel by remember { mutableStateOf("Análise Completa") }
                var lastScanSummary by remember { mutableStateOf<String?>(null) }
                var scanError by remember { mutableStateOf<String?>(null) }
                var hasUsageAccess by remember { mutableStateOf(inspector.hasUsageStatsPermission()) }
                var overallScore by remember { mutableIntStateOf(100) }
                var shielding by remember {
                    mutableStateOf(
                        AppShieldingConfig(
                            selfAdminLockEnabled = AppSelfShieldManager.isSelfAdminActive(this@MainActivity)
                        )
                    )
                }

                fun runAnalysis(fullMode: Boolean) {
                    if (isScanning) return
                    isScanning = true
                    scanError = null
                    activeScanModeLabel = if (fullMode) "Análise Completa" else "Análise Rápida"
                    lifecycleScope.launch {
                        try {
                            val result = withContext(Dispatchers.IO) {
                                val snapshots = inspector.inspectInstalledApplications(
                                    includePrivilegedSystemApps = fullMode
                                )
                                val scored = snapshots.map { scorer.evaluate(it) }
                                    .sortedByDescending { it.riskScore }
                                val signals = remoteDetector.detectActiveSignals(snapshots)
                                val root = rootChecker.checkRootStatus()
                                val usageGranted = inspector.hasUsageStatsPermission()
                                Pair(Triple(scored, signals, root), usageGranted)
                            }
                            val (triple, usageGranted) = result
                            reports = triple.first
                            remoteSignals = triple.second
                            rootReport = triple.third
                            hasUsageAccess = usageGranted

                            val criticalCount = reports.count { it.riskLevel == RiskLevel.CRITICAL }
                            val highCount = reports.count { it.riskLevel == RiskLevel.HIGH }
                            val moderateCount = reports.count { it.riskLevel == RiskLevel.MODERATE }
                            val remotePenalty = if (remoteSignals.isNotEmpty()) 15 else 0
                            val rootPenalty = if (rootReport?.isRooted == true) 30 else 0
                            overallScore = (
                                100 - criticalCount * 35 - highCount * 15 - moderateCount * 5 - remotePenalty - rootPenalty
                            ).coerceIn(5, 100)

                            shielding = shielding.copy(
                                selfAdminLockEnabled = AppSelfShieldManager.isSelfAdminActive(this@MainActivity)
                            )

                            val timeNow = java.text.SimpleDateFormat("HH:mm:ss", java.util.Locale("pt", "BR"))
                                .format(java.util.Date())
                            lastScanSummary =
                                "$activeScanModeLabel concluída às $timeNow · ${reports.size} app(s) analisado(s) · " +
                                    "$criticalCount crítico(s), $highCount alto(s), $moderateCount moderado(s)"
                        } catch (e: Exception) {
                            scanError = e.localizedMessage ?: "Falha inesperada ao ler os aplicativos do aparelho."
                        } finally {
                            isScanning = false
                        }
                    }
                }

                LaunchedEffect(Unit) {
                    runAnalysis(fullMode = true)
                }

                Scaffold(
                    bottomBar = {
                        NavigationBar {
                            NavigationBarItem(
                                selected = selectedTab == 0,
                                onClick = { selectedTab = 0 },
                                icon = {},
                                label = { Text("Início") }
                            )
                            NavigationBarItem(
                                selected = selectedTab == 1,
                                onClick = { selectedTab = 1 },
                                icon = {},
                                label = { Text("Controle e Root") }
                            )
                            NavigationBarItem(
                                selected = selectedTab == 2,
                                onClick = { selectedTab = 2 },
                                icon = {},
                                label = { Text("Blindagem") }
                            )
                        }
                    }
                ) { innerPadding ->
                    Box(modifier = Modifier.padding(innerPadding)) {
                        when (selectedTab) {
                            0 -> MainDashboardScreen(
                                reports = reports,
                                overallScore = overallScore,
                                isScanning = isScanning,
                                activeScanModeLabel = activeScanModeLabel,
                                lastScanSummary = lastScanSummary,
                                scanError = scanError,
                                hasUsageAccess = hasUsageAccess,
                                onRunQuickScan = { runAnalysis(fullMode = false) },
                                onRunFullScan = { runAnalysis(fullMode = true) },
                                onOpenUsageAccess = {
                                    startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
                                }
                            )
                            1 -> RemoteAndRootTab(
                                signals = remoteSignals,
                                rootReport = rootReport,
                                vpnActive = vpnActiveState.value,
                                statusMessage = statusMessageState.value,
                                onCutInternet = {
                                    val targets = remoteSignals.mapNotNull { it.suspectPackageName }.distinct()
                                    if (targets.isEmpty()) {
                                        statusMessageState.value = "Nenhum aplicativo remoto suspeito para bloquear."
                                    } else {
                                        pendingVpnPackages = targets
                                        val prepIntent = VigiaLocalFirewallVpnService.prepareAndStart(
                                            this@MainActivity,
                                            targets
                                        )
                                        if (prepIntent != null) {
                                            vpnConsentLauncher.launch(prepIntent)
                                        } else {
                                            vpnActiveState.value = true
                                            statusMessageState.value =
                                                "Internet cortada para ${targets.size} aplicativo(s) suspeito(s)."
                                        }
                                    }
                                },
                                onStopVpnWithAuth = {
                                    AppSelfShieldManager.authenticateOwner(
                                        activity = this@MainActivity,
                                        title = "Desfazer bloqueio de internet",
                                        subtitle = "Confirme com seu Rosto, Digital ou PIN para liberar o Firewall",
                                        allowFaceAndFingerprint = shielding.allowFaceUnlock || shielding.allowFingerprint,
                                        onSuccess = {
                                            val stopIntent = Intent(
                                                this@MainActivity,
                                                VigiaLocalFirewallVpnService::class.java
                                            ).apply {
                                                action = VigiaLocalFirewallVpnService.ACTION_STOP_QUARANTINE
                                            }
                                            startService(stopIntent)
                                            vpnActiveState.value = false
                                            statusMessageState.value = "Firewall desligado após confirmação do dono."
                                        },
                                        onFailure = { msg -> statusMessageState.value = msg }
                                    )
                                },
                                onOpenUsageSettings = {
                                    startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
                                },
                                onRefresh = { runAnalysis(fullMode = true) }
                            )
                            else -> ShieldingTab(
                                shielding = shielding,
                                biometricsSummary = AppSelfShieldManager.getSupportedBiometricsSummary(this@MainActivity),
                                statusMessage = statusMessageState.value,
                                onToggleScreenShield = { enable ->
                                    if (!enable && shielding.requireOwnerAuthToChange) {
                                        AppSelfShieldManager.authenticateOwner(
                                            activity = this@MainActivity,
                                            allowFaceAndFingerprint = shielding.allowFaceUnlock || shielding.allowFingerprint,
                                            onSuccess = {
                                                shielding = shielding.copy(screenCaptureBlocked = false)
                                                AppSelfShieldManager.applyScreenAndTouchShield(
                                                    this@MainActivity,
                                                    window.decorView,
                                                    false,
                                                    shielding.overlayTapBlocked
                                                )
                                            },
                                            onFailure = { msg -> statusMessageState.value = msg }
                                        )
                                    } else {
                                        shielding = shielding.copy(screenCaptureBlocked = enable)
                                        AppSelfShieldManager.applyScreenAndTouchShield(
                                            this@MainActivity,
                                            window.decorView,
                                            enable,
                                            shielding.overlayTapBlocked
                                        )
                                    }
                                },
                                onToggleAdminLock = { enable ->
                                    if (enable) {
                                        AppSelfShieldManager.requestEnableSelfAdmin(this@MainActivity)
                                    } else {
                                        AppSelfShieldManager.authenticateOwner(
                                            activity = this@MainActivity,
                                            title = "Desligar trava contra remoção",
                                            allowFaceAndFingerprint = shielding.allowFaceUnlock || shielding.allowFingerprint,
                                            onSuccess = {
                                                AppSelfShieldManager.disableSelfAdminByOwner(this@MainActivity)
                                                shielding = shielding.copy(selfAdminLockEnabled = false)
                                                statusMessageState.value = "Trava contra remoção desativada pelo dono."
                                            },
                                            onFailure = { msg -> statusMessageState.value = msg }
                                        )
                                    }
                                },
                                onTestBiometric = {
                                    AppSelfShieldManager.authenticateOwner(
                                        activity = this@MainActivity,
                                        title = "Teste de Identidade (Rosto / Digital / PIN)",
                                        onSuccess = {
                                            statusMessageState.value = "Identidade confirmada com sucesso!"
                                        },
                                        onFailure = { msg -> statusMessageState.value = msg }
                                    )
                                }
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun RemoteAndRootTab(
    signals: List<RemoteControlSignal>,
    rootReport: RootIntegrityReport?,
    vpnActive: Boolean,
    statusMessage: String?,
    onCutInternet: () -> Unit,
    onStopVpnWithAuth: () -> Unit,
    onOpenUsageSettings: () -> Unit,
    onRefresh: () -> Unit
) {
    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text(
                text = "Controle Remoto e Root",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold
            )
            if (statusMessage != null) {
                Spacer(modifier = Modifier.height(6.dp))
                Text(text = statusMessage, style = MaterialTheme.typography.bodyMedium)
            }
        }

        item {
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = if (signals.isEmpty()) "Nenhum sinal de controle remoto agora"
                        else "Atenção: ${signals.size} sinal(is) de acesso remoto encontrado(s)",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (!vpnActive) {
                            Button(onClick = onCutInternet) {
                                Text("Cortar Internet Suspeita")
                            }
                        } else {
                            OutlinedButton(onClick = onStopVpnWithAuth) {
                                Text("Desfazer Bloqueio")
                            }
                        }
                        OutlinedButton(onClick = onRefresh) {
                            Text("Reavaliar")
                        }
                    }
                }
            }
        }

        items(signals) { signal ->
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Text(signal.simpleTitle, fontWeight = FontWeight.SemiBold)
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(signal.simpleExplanation, style = MaterialTheme.typography.bodyMedium)
                }
            }
        }

        if (rootReport != null) {
            item {
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(
                            text = "Verificador de Root (Chave Mestra)",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.SemiBold
                        )
                        Text(rootReport.statusTitlePlain, fontWeight = FontWeight.Medium)
                        rootReport.signalsFound.forEach { sig ->
                            Text("• $sig", style = MaterialTheme.typography.bodySmall)
                        }
                        Text(rootReport.recoveryGuidancePlain, style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }

        item {
            OutlinedButton(onClick = onOpenUsageSettings, modifier = Modifier.fillMaxWidth()) {
                Text("Liberar Acesso de Uso nas Configurações")
            }
        }
    }
}

@Composable
private fun ShieldingTab(
    shielding: AppShieldingConfig,
    biometricsSummary: String,
    statusMessage: String?,
    onToggleScreenShield: (Boolean) -> Unit,
    onToggleAdminLock: (Boolean) -> Unit,
    onTestBiometric: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text(
            text = "Blindagem do VigiaGuard",
            style = MaterialTheme.typography.titleLarge,
            fontWeight = FontWeight.Bold
        )
        Text(biometricsSummary, style = MaterialTheme.typography.bodySmall)

        if (statusMessage != null) {
            Text(text = statusMessage, style = MaterialTheme.typography.bodyMedium)
        }

        Card(modifier = Modifier.fillMaxWidth()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(16.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("Tela invisível para espiões", fontWeight = FontWeight.SemiBold)
                    Text(
                        "Impede print e gravação de tela (FLAG_SECURE)",
                        style = MaterialTheme.typography.bodySmall
                    )
                }
                Switch(
                    checked = shielding.screenCaptureBlocked,
                    onCheckedChange = onToggleScreenShield
                )
            }
        }

        Card(modifier = Modifier.fillMaxWidth()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(16.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("Trava contra remoção fácil", fontWeight = FontWeight.SemiBold)
                    Text(
                        "Ativa Administrador do Dispositivo opcional do VigiaGuard",
                        style = MaterialTheme.typography.bodySmall
                    )
                }
                Switch(
                    checked = shielding.selfAdminLockEnabled,
                    onCheckedChange = onToggleAdminLock
                )
            }
        }

        Button(onClick = onTestBiometric, modifier = Modifier.fillMaxWidth()) {
            Text("Testar Rosto (Facial) / Digital / PIN")
        }
    }
}
