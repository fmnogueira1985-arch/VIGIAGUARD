package com.vigiaguard.android.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.vigiaguard.android.domain.model.RiskLevel
import com.vigiaguard.android.domain.model.ScoredAppReport
import com.vigiaguard.android.ui.remediation.RemediationNavigator

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MainDashboardScreen(
    reports: List<ScoredAppReport>,
    overallScore: Int,
    isScanning: Boolean,
    activeScanModeLabel: String,
    lastScanSummary: String?,
    scanError: String?,
    hasUsageAccess: Boolean,
    onRunQuickScan: () -> Unit,
    onRunFullScan: () -> Unit,
    onOpenUsageAccess: () -> Unit
) {
    val context = LocalContext.current
    var showAllApps by remember { mutableStateOf(false) }

    val suspiciousReports = remember(reports) {
        reports.filter { it.riskLevel != RiskLevel.LOW }
    }
    val displayedReports = if (showAllApps) reports else suspiciousReports

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("VigiaGuard", fontWeight = FontWeight.SemiBold) }
            )
        }
    ) { padding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            item {
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(
                            text = "Índice de Segurança: $overallScore / 100",
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold
                        )

                        if (isScanning) {
                            LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
                            Text(
                                text = "Executando $activeScanModeLabel nos aplicativos do celular...",
                                style = MaterialTheme.typography.bodySmall
                            )
                        } else if (lastScanSummary != null) {
                            Text(
                                text = lastScanSummary,
                                style = MaterialTheme.typography.bodySmall
                            )
                        }

                        if (scanError != null) {
                            Text(
                                text = "Aviso na leitura: $scanError",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.error
                            )
                        }

                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(
                                onClick = onRunFullScan,
                                enabled = !isScanning
                            ) {
                                Text(if (isScanning) "Analisando..." else "Análise Completa")
                            }
                            OutlinedButton(
                                onClick = onRunQuickScan,
                                enabled = !isScanning
                            ) {
                                Text("Análise Rápida")
                            }
                        }
                    }
                }
            }

            if (!hasUsageAccess) {
                item {
                    Card(modifier = Modifier.fillMaxWidth()) {
                        Column(
                            modifier = Modifier.padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Text(
                                text = "Permissão opcional para análise mais profunda",
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.SemiBold
                            )
                            Text(
                                text = "Ative o Acesso de Uso para o VigiaGuard enxergar quais aplicativos ficam ativos em segundo plano.",
                                style = MaterialTheme.typography.bodySmall
                            )
                            OutlinedButton(onClick = onOpenUsageAccess) {
                                Text("Liberar Acesso de Uso")
                            }
                        }
                    }
                }
            }

            if (!isScanning && reports.isNotEmpty()) {
                item {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(
                            text = if (showAllApps) {
                                "Todos os aplicativos verificados (${reports.size})"
                            } else {
                                "Aplicativos em atenção (${suspiciousReports.size})"
                            },
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.SemiBold
                        )
                        TextButton(onClick = { showAllApps = !showAllApps }) {
                            Text(if (showAllApps) "Ver só suspeitos" else "Ver todos (${reports.size})")
                        }
                    }
                }
            }

            if (!isScanning && reports.isNotEmpty() && displayedReports.isEmpty()) {
                item {
                    Card(modifier = Modifier.fillMaxWidth()) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Text(
                                text = "Nenhum aplicativo suspeito encontrado",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.SemiBold
                            )
                            Text(
                                text = "Foram verificados ${reports.size} aplicativo(s) no seu aparelho e todos ficaram com risco Baixo. Toque em \"Ver todos\" se quiser conferir a lista completa.",
                                style = MaterialTheme.typography.bodyMedium
                            )
                        }
                    }
                }
            }

            items(displayedReports, key = { it.snapshot.packageName }) { report ->
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Text(
                            text = "${report.snapshot.appName} (${report.riskLevel.labelPt} · ${report.riskScore}/100)",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.SemiBold
                        )
                        Text(
                            text = report.snapshot.packageName,
                            style = MaterialTheme.typography.bodySmall
                        )
                        Spacer(modifier = Modifier.height(8.dp))
                        if (report.indicators.isEmpty()) {
                            Text(
                                text = "• Nenhum sinal de risco relevante encontrado.",
                                style = MaterialTheme.typography.bodySmall
                            )
                        } else {
                            report.indicators.forEach { indicator ->
                                Text(
                                    text = "• ${indicator.title}",
                                    style = MaterialTheme.typography.bodyMedium
                                )
                            }
                        }
                        Spacer(modifier = Modifier.height(10.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(
                                onClick = {
                                    RemediationNavigator.openAppDetailsSettings(
                                        context,
                                        report.snapshot.packageName
                                    )
                                }
                            ) {
                                Text("Configurações do App")
                            }
                            if (report.canUninstallDirectly && report.riskLevel != RiskLevel.LOW) {
                                Button(
                                    onClick = {
                                        RemediationNavigator.requestSystemUninstall(
                                            context,
                                            report.snapshot.packageName
                                        )
                                    }
                                ) {
                                    Text("Desinstalar")
                                }
                            } else if (report.snapshot.isDeviceAdminActive) {
                                Button(
                                    onClick = {
                                        RemediationNavigator.openDeviceAdminSettings(context)
                                    }
                                ) {
                                    Text("Revogar Admin")
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
