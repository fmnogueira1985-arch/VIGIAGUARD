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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Checklist
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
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
import com.vigiaguard.android.ui.remediation.RemediationNavigator
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private enum class VigiaSection(val title: String) {
    HOME("Painel Principal"),
    REMOTE_AND_ROOT("Controle Remoto e Root"),
    SHIELDING("Blindagem do App"),
    PERMISSIONS("Relatório de Permissões"),
    RECOMMENDATIONS("Central de Recomendações"),
    HISTORY("Histórico de Alertas")
}

private data class LocalAuditEvent(
    val timestamp: String,
    val title: String,
    val detail: String
)

class MainActivity : FragmentActivity() {

    private var pendingVpnPackages: List<String> = emptyList()
    private val vpnActiveState = mutableStateOf(false)
    private val statusMessageState = mutableStateOf<String?>(null)
    private val adminActiveState = mutableStateOf(false)
    private val adminRestrictedHintState = mutableStateOf(false)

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

    private val deviceAdminLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { _ ->
        val activeNow = AppSelfShieldManager.isSelfAdminActive(this)
        adminActiveState.value = activeNow
        if (activeNow) {
            adminRestrictedHintState.value = false
            statusMessageState.value =
                "Trava contra remoção fácil ativada com sucesso."
        } else {
            adminRestrictedHintState.value = true
            statusMessageState.value =
                "O Android não ativou o Administrador ainda. Se apareceu 'Configuração restrita', libere nos 3 pontinhos em Configurações do App."
        }
    }

    private val notificationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { _ -> }

    @OptIn(ExperimentalMaterial3Api::class)
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(
                    this,
                    Manifest.permission.POST_NOTIFICATIONS
                ) != PackageManager.PERMISSION_GRANTED
            ) {
                notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }

        AppSelfShieldManager.applyScreenAndTouchShield(
            activity = this,
            rootView = window.decorView,
            blockScreenCapture = true,
            blockObscuredTouches = true
        )

        adminActiveState.value = AppSelfShieldManager.isSelfAdminActive(this)

        val inspector = AndroidPackageInspector(this)
        val scorer = RiskScoringEngine()
        val remoteDetector = RemoteControlDetector(this)
        val rootChecker = RootIntegrityChecker(this)

        setContent {
            MaterialTheme {
                val drawerState = rememberDrawerState(initialValue = DrawerValue.Closed)
                val coroutineScope = rememberCoroutineScope()

                var currentSection by remember { mutableStateOf(VigiaSection.HOME) }
                var reports by remember { mutableStateOf<List<ScoredAppReport>>(emptyList()) }
                var remoteSignals by remember { mutableStateOf<List<RemoteControlSignal>>(emptyList()) }
                var rootReport by remember { mutableStateOf<RootIntegrityReport?>(null) }
                var auditEvents by remember { mutableStateOf<List<LocalAuditEvent>>(emptyList()) }
                var isScanning by remember { mutableStateOf(false) }
                var activeScanModeLabel by remember { mutableStateOf("Análise Completa") }
                var lastScanSummary by remember { mutableStateOf<String?>(null) }
                var scanError by remember { mutableStateOf<String?>(null) }
                var hasUsageAccess by remember { mutableStateOf(inspector.hasUsageStatsPermission()) }
                var overallScore by remember { mutableIntStateOf(100) }
                var shielding by remember {
                    mutableStateOf(
                        AppShieldingConfig(
                            selfAdminLockEnabled = adminActiveState.value
                        )
                    )
                }

                fun currentTimeLabel(): String {
                    return java.text.SimpleDateFormat("HH:mm:ss", java.util.Locale("pt", "BR"))
                        .format(java.util.Date())
                }

                fun appendAuditEvent(title: String, detail: String) {
                    auditEvents = (listOf(
                        LocalAuditEvent(
                            timestamp = currentTimeLabel(),
                            title = title,
                            detail = detail
                        )
                    ) + auditEvents).take(50)
                }

                // Sincroniza estado real quando o usuário volta das Configurações do Android
                DisposableEffect(this@MainActivity) {
                    val observer = LifecycleEventObserver { _, event ->
                        if (event == Lifecycle.Event.ON_RESUME) {
                            val active = AppSelfShieldManager.isSelfAdminActive(this@MainActivity)
                            adminActiveState.value = active
                            shielding = shielding.copy(selfAdminLockEnabled = active)
                            hasUsageAccess = inspector.hasUsageStatsPermission()
                        }
                    }
                    this@MainActivity.lifecycle.addObserver(observer)
                    onDispose { this@MainActivity.lifecycle.removeObserver(observer) }
                }

                LaunchedEffect(adminActiveState.value) {
                    shielding = shielding.copy(selfAdminLockEnabled = adminActiveState.value)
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

                            val activeNow = AppSelfShieldManager.isSelfAdminActive(this@MainActivity)
                            adminActiveState.value = activeNow
                            shielding = shielding.copy(selfAdminLockEnabled = activeNow)

                            val timeNow = currentTimeLabel()
                            lastScanSummary =
                                "$activeScanModeLabel concluída às $timeNow · ${reports.size} app(s) analisado(s) · " +
                                    "$criticalCount crítico(s), $highCount alto(s), $moderateCount moderado(s)"
                            appendAuditEvent(
                                title = "$activeScanModeLabel concluída",
                                detail = "${reports.size} aplicativos avaliados; ${remoteSignals.size} sinal(is) remoto(s)."
                            )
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

                ModalNavigationDrawer(
                    drawerState = drawerState,
                    drawerContent = {
                        ModalDrawerSheet {
                            Spacer(modifier = Modifier.height(12.dp))
                            Text(
                                text = "Menu do VigiaGuard",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 20.dp, vertical = 8.dp)
                            )
                            HorizontalDivider()
                            Spacer(modifier = Modifier.height(8.dp))
                            val menuItems = listOf(
                                VigiaSection.HOME to Icons.Default.Home,
                                VigiaSection.REMOTE_AND_ROOT to Icons.Default.Security,
                                VigiaSection.SHIELDING to Icons.Default.Shield,
                                VigiaSection.PERMISSIONS to Icons.Default.Lock,
                                VigiaSection.RECOMMENDATIONS to Icons.Default.Checklist,
                                VigiaSection.HISTORY to Icons.Default.History
                            )
                            menuItems.forEach { (section, icon) ->
                                NavigationDrawerItem(
                                    label = { Text(section.title) },
                                    selected = currentSection == section,
                                    onClick = {
                                        currentSection = section
                                        coroutineScope.launch { drawerState.close() }
                                    },
                                    icon = { Icon(icon, contentDescription = null) },
                                    modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
                                )
                            }
                        }
                    }
                ) {
                    Scaffold(
                        topBar = {
                            TopAppBar(
                                title = {
                                    Text(
                                        text = currentSection.title,
                                        fontWeight = FontWeight.SemiBold
                                    )
                                },
                                navigationIcon = {
                                    IconButton(
                                        onClick = {
                                            coroutineScope.launch { drawerState.open() }
                                        }
                                    ) {
                                        Icon(
                                            imageVector = Icons.Default.Menu,
                                            contentDescription = "Abrir Menu"
                                        )
                                    }
                                }
                            )
                        },
                        bottomBar = {
                            NavigationBar {
                                NavigationBarItem(
                                    selected = currentSection == VigiaSection.HOME,
                                    onClick = { currentSection = VigiaSection.HOME },
                                    icon = { Icon(Icons.Default.Home, contentDescription = null) },
                                    label = { Text("Início") }
                                )
                                NavigationBarItem(
                                    selected = currentSection == VigiaSection.REMOTE_AND_ROOT,
                                    onClick = { currentSection = VigiaSection.REMOTE_AND_ROOT },
                                    icon = { Icon(Icons.Default.Security, contentDescription = null) },
                                    label = { Text("Controle e Root") }
                                )
                                NavigationBarItem(
                                    selected = currentSection == VigiaSection.SHIELDING,
                                    onClick = { currentSection = VigiaSection.SHIELDING },
                                    icon = { Icon(Icons.Default.Shield, contentDescription = null) },
                                    label = { Text("Blindagem") }
                                )
                            }
                        }
                    ) { innerPadding ->
                        Box(modifier = Modifier.padding(innerPadding)) {
                            when (currentSection) {
                                VigiaSection.HOME -> MainDashboardScreen(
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

                                VigiaSection.REMOTE_AND_ROOT -> RemoteAndRootTab(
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
                                                appendAuditEvent(
                                                    title = "Firewall VPN ativado",
                                                    detail = "Internet bloqueada para ${targets.joinToString()}."
                                                )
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
                                                appendAuditEvent(
                                                    title = "Firewall VPN encerrado",
                                                    detail = "Liberado após confirmação de identidade do proprietário."
                                                )
                                            },
                                            onFailure = { msg -> statusMessageState.value = msg }
                                        )
                                    },
                                    onOpenUsageSettings = {
                                        startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
                                    },
                                    onRefresh = { runAnalysis(fullMode = true) }
                                )

                                VigiaSection.SHIELDING -> ShieldingTab(
                                    shielding = shielding,
                                    biometricsSummary = AppSelfShieldManager.getSupportedBiometricsSummary(this@MainActivity),
                                    statusMessage = statusMessageState.value,
                                    showRestrictedHint = adminRestrictedHintState.value,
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
                                                    statusMessageState.value = "Proteção de tela desligada pelo dono."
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
                                            statusMessageState.value = "Tela invisível contra prints e gravações ativada."
                                        }
                                    },
                                    onToggleAdminLock = { enable ->
                                        if (enable) {
                                            try {
                                                val adminIntent =
                                                    AppSelfShieldManager.createEnableSelfAdminIntent(this@MainActivity)
                                                deviceAdminLauncher.launch(adminIntent)
                                            } catch (_: Exception) {
                                                adminRestrictedHintState.value = true
                                                statusMessageState.value =
                                                    "O Android bloqueou abrir a trava direto. Libere em Configurações do App → 3 pontinhos → Permitir configurações restritas."
                                            }
                                        } else {
                                            AppSelfShieldManager.authenticateOwner(
                                                activity = this@MainActivity,
                                                title = "Desligar trava contra remoção",
                                                allowFaceAndFingerprint = shielding.allowFaceUnlock || shielding.allowFingerprint,
                                                onSuccess = {
                                                    val disabled = AppSelfShieldManager.disableSelfAdminByOwner(this@MainActivity)
                                                    val activeNow = AppSelfShieldManager.isSelfAdminActive(this@MainActivity)
                                                    adminActiveState.value = activeNow
                                                    shielding = shielding.copy(selfAdminLockEnabled = activeNow)
                                                    statusMessageState.value = if (disabled && !activeNow) {
                                                        "Trava contra remoção desativada pelo dono."
                                                    } else {
                                                        "Abra as Configurações de Segurança do Android para concluir a desativação do Administrador."
                                                    }
                                                },
                                                onFailure = { msg -> statusMessageState.value = msg }
                                            )
                                        }
                                    },
                                    onOpenRestrictedSettings = {
                                        AppSelfShieldManager.openSelfAppDetailsForRestrictedSettings(this@MainActivity)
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

                                VigiaSection.PERMISSIONS -> PermissionsReportTab(reports = reports)

                                VigiaSection.RECOMMENDATIONS -> RecommendationsTab(
                                    hasUsageAccess = hasUsageAccess,
                                    remoteSignals = remoteSignals,
                                    rootReport = rootReport,
                                    suspiciousCount = reports.count { it.riskLevel != RiskLevel.LOW },
                                    adminLockEnabled = shielding.selfAdminLockEnabled,
                                    onOpenUsageSettings = {
                                        startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
                                    },
                                    onOpenSecuritySettings = {
                                        RemediationNavigator.openDeviceAdminSettings(this@MainActivity)
                                    },
                                    onOpenAccessibilitySettings = {
                                        RemediationNavigator.openAccessibilitySettings(this@MainActivity)
                                    },
                                    onGoHome = { currentSection = VigiaSection.HOME },
                                    onGoShielding = { currentSection = VigiaSection.SHIELDING }
                                )

                                VigiaSection.HISTORY -> HistoryTab(events = auditEvents)
                            }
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
            if (statusMessage != null) {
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
    showRestrictedHint: Boolean,
    onToggleScreenShield: (Boolean) -> Unit,
    onToggleAdminLock: (Boolean) -> Unit,
    onOpenRestrictedSettings: () -> Unit,
    onTestBiometric: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text(biometricsSummary, style = MaterialTheme.typography.bodySmall)

        if (statusMessage != null) {
            Card(modifier = Modifier.fillMaxWidth()) {
                Text(
                    text = statusMessage,
                    style = MaterialTheme.typography.bodyMedium,
                    modifier = Modifier.padding(12.dp)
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
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Trava contra remoção fácil", fontWeight = FontWeight.SemiBold)
                        Text(
                            "Ativa Administrador do Dispositivo do VigiaGuard (exige confirmação de Rosto/Digital/PIN para desligar)",
                            style = MaterialTheme.typography.bodySmall
                        )
                    }
                    Switch(
                        checked = shielding.selfAdminLockEnabled,
                        onCheckedChange = onToggleAdminLock
                    )
                }
                if (showRestrictedHint) {
                    Text(
                        text = "Em celulares Android 13 ou superior, apps instalados fora da Play Store exigem liberar 'Configurações restritas': toque abaixo → 3 pontinhos no topo → Permitir configurações restritas.",
                        style = MaterialTheme.typography.bodySmall
                    )
                    OutlinedButton(onClick = onOpenRestrictedSettings) {
                        Text("Abrir Detalhes do VigiaGuard")
                    }
                }
            }
        }

        Button(onClick = onTestBiometric, modifier = Modifier.fillMaxWidth()) {
            Text("Testar Rosto (Facial) / Digital / PIN")
        }
    }
}

@Composable
private fun PermissionsReportTab(reports: List<ScoredAppReport>) {
    val context = LocalContext.current
    val sensitiveMap = mapOf(
        "android.permission.RECORD_AUDIO" to "Microfone",
        "android.permission.CAMERA" to "Câmera",
        "android.permission.ACCESS_BACKGROUND_LOCATION" to "Localização 2º plano",
        "android.permission.READ_SMS" to "Leitura de SMS",
        "android.permission.READ_CALL_LOG" to "Chamadas",
        "android.permission.READ_CONTACTS" to "Contatos"
    )

    val appsWithSensitive = remember(reports) {
        reports.mapNotNull { report ->
            val labels = report.snapshot.grantedPermissions
                .mapNotNull { sensitiveMap[it] }
                .distinct()
            val extras = buildList {
                if (report.snapshot.isAccessibilityEnabled) add("Acessibilidade")
                if (report.snapshot.isDeviceAdminActive) add("Administrador")
                if (report.snapshot.isNotificationListenerActive) add("Notificações")
            }
            val all = (extras + labels).distinct()
            if (all.isEmpty()) null else Pair(report, all)
        }
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item {
            Text(
                text = "${appsWithSensitive.size} aplicativo(s) com permissões sensíveis concedidas",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.SemiBold
            )
        }
        items(appsWithSensitive, key = { it.first.snapshot.packageName }) { (report, perms) ->
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Text(report.snapshot.appName, fontWeight = FontWeight.SemiBold)
                    Text(report.snapshot.packageName, style = MaterialTheme.typography.bodySmall)
                    Text(
                        text = "Permissões: ${perms.joinToString(", ")}",
                        style = MaterialTheme.typography.bodySmall
                    )
                    OutlinedButton(
                        onClick = {
                            RemediationNavigator.openAppDetailsSettings(
                                context,
                                report.snapshot.packageName
                            )
                        }
                    ) {
                        Text("Gerenciar Permissões")
                    }
                }
            }
        }
    }
}

@Composable
private fun RecommendationsTab(
    hasUsageAccess: Boolean,
    remoteSignals: List<RemoteControlSignal>,
    rootReport: RootIntegrityReport?,
    suspiciousCount: Int,
    adminLockEnabled: Boolean,
    onOpenUsageSettings: () -> Unit,
    onOpenSecuritySettings: () -> Unit,
    onOpenAccessibilitySettings: () -> Unit,
    onGoHome: () -> Unit,
    onGoShielding: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Card(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    text = if (hasUsageAccess) "1. Acesso de Uso: Liberado" else "1. Liberar Acesso de Uso",
                    fontWeight = FontWeight.SemiBold
                )
                Text(
                    text = "Permite detectar aplicativos rodando escondidos em segundo plano.",
                    style = MaterialTheme.typography.bodySmall
                )
                if (!hasUsageAccess) {
                    OutlinedButton(onClick = onOpenUsageSettings) {
                        Text("Abrir Acesso de Uso")
                    }
                }
            }
        }

        Card(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    text = if (suspiciousCount == 0) "2. Aplicativos em atenção: Nenhum" else "2. Revisar $suspiciousCount app(s) em atenção",
                    fontWeight = FontWeight.SemiBold
                )
                Text(
                    text = "Confira os aplicativos destacados no Painel Principal e desinstale o que não reconhecer.",
                    style = MaterialTheme.typography.bodySmall
                )
                if (suspiciousCount > 0) {
                    OutlinedButton(onClick = onGoHome) {
                        Text("Ver no Painel Principal")
                    }
                }
            }
        }

        Card(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    text = "3. Sinais de controle remoto (${remoteSignals.size})",
                    fontWeight = FontWeight.SemiBold
                )
                Text(
                    text = "Desative Serviços de Acessibilidade e Depuração USB/Wi-Fi que você não esteja usando.",
                    style = MaterialTheme.typography.bodySmall
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = onOpenAccessibilitySettings) {
                        Text("Acessibilidade")
                    }
                    OutlinedButton(onClick = onOpenSecuritySettings) {
                        Text("Segurança")
                    }
                }
            }
        }

        Card(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    text = if (adminLockEnabled) "4. Blindagem: Trava de remoção ativa" else "4. Ativar trava contra remoção fácil",
                    fontWeight = FontWeight.SemiBold
                )
                Text(
                    text = "Evita que invasores apaguem o VigiaGuard rapidamente sem sua autorização.",
                    style = MaterialTheme.typography.bodySmall
                )
                if (!adminLockEnabled) {
                    OutlinedButton(onClick = onGoShielding) {
                        Text("Ir para Blindagem")
                    }
                }
            }
        }

        if (rootReport != null) {
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("5. Integridade do aparelho (Root)", fontWeight = FontWeight.SemiBold)
                    Text(rootReport.statusTitlePlain, style = MaterialTheme.typography.bodySmall)
                }
            }
        }
    }
}

@Composable
private fun HistoryTab(events: List<LocalAuditEvent>) {
    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        if (events.isEmpty()) {
            item {
                Text("Nenhum evento registrado nesta sessão ainda.")
            }
        } else {
            items(events) { ev ->
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text("${ev.timestamp} · ${ev.title}", fontWeight = FontWeight.SemiBold)
                        Text(ev.detail, style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }
    }
}
