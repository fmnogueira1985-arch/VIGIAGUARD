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
    onRunQuickScan: () -> Unit,
    onRunFullScan: () -> Unit
) {
    val context = LocalContext.current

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
                    Column(modifier = Modifier.padding(16.dp)) {
                        Text(
                            text = "Índice de Segurança: $overallScore / 100",
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold
                        )
                        Spacer(modifier = Modifier.height(8.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(
                                onClick = onRunFullScan,
                                enabled = !isScanning
                            ) {
                                Text("Análise Completa")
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

            items(reports.filter { it.riskLevel != RiskLevel.LOW }) { report ->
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
                        report.indicators.forEach { indicator ->
                            Text(
                                text = "• ${indicator.title}",
                                style = MaterialTheme.typography.bodyMedium
                            )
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
                            if (report.canUninstallDirectly) {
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
