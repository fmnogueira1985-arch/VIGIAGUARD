export interface DeliverableSection {
  id: string;
  number: string;
  title: string;
  summary: string;
  bullets: string[];
  details?: Array<{ label: string; value: string }>;
}

export const ANDROID_DELIVERABLE_SECTIONS: DeliverableSection[] = [
  {
    id: 'arch',
    number: '01',
    title: 'Arquitetura Completa do Aplicativo',
    summary:
      'Arquitetura limpa em camadas (Clean Architecture + MVVM), desacoplando coleta de telemetria Android, motor heurístico de pontuação e canal remoto criptografado.',
    bullets: [
      'Camada de Apresentação (UI): Jetpack Compose com Material 3, StateFlow reativo e Navigation Compose sem bloqueio da thread principal.',
      'Camada de Domínio: RiskScoringEngine puro em Kotlin (100% testável em JVM sem emulador), regras combinatórias e mitigação de falsos positivos.',
      'Camada de Coleta (Data/Scanner): AndroidPackageInspector usando APIs oficiais (PackageManager, AppOpsManager, UsageStatsManager, DevicePolicyManager, AccessibilityManager).',
      'Persistência Segura: Room Database criptografado com SQLCipher + chave mestra armazenada no Android Keystore (AES-256-GCM).',
      'Monitoramento Contínuo: WorkManager (intervalo mínimo 15 min) + PackageMonitorReceiver para detecção imediata de novas instalações.',
      'Canal Remoto Seguro: OkHttp com TLS 1.3 + Certificate Pinning, assinatura HMAC-SHA256 e confirmação obrigatória por PIN do proprietário.',
    ],
  },
  {
    id: 'possible',
    number: '02',
    title: 'Recursos Realmente Possíveis no Android (Sem Root)',
    summary:
      'Tudo o que um aplicativo legítimo de segurança consegue inspecionar e executar utilizando exclusivamente APIs públicas e documentadas do Android SDK.',
    bullets: [
      'Inventário completo de aplicativos instalados, origem do instalador (Play Store vs sideload), assinatura SHA-256 e datas de instalação/atualização.',
      'Identificação de aplicativos sem ícone no lançador (getLaunchIntentForPackage == null) e nomes genéricos.',
      'Auditoria de permissões declaradas e efetivamente concedidas (REQUESTED_PERMISSION_GRANTED).',
      'Detecção em tempo real de Serviços de Acessibilidade ativos, Administradores do Dispositivo ativos, Notification Listeners e permissão de Sobreposição.',
      'Detecção imediata de novas instalações/atualizações via BroadcastReceiver (ACTION_PACKAGE_ADDED / REPLACED).',
      'Abertura direta das telas corretas de Configurações do Android e solicitação do diálogo oficial de desinstalação (ACTION_DELETE).',
    ],
  },
  {
    id: 'special-perms',
    number: '03',
    title: 'Recursos que Exigem Permissões Especiais (Acesso Concedido pelo Usuário)',
    summary:
      'Funcionalidades legítimas que o Android protege atrás de fluxos explícitos em Configurações ou revisão da Google Play.',
    bullets: [
      'QUERY_ALL_PACKAGES: Obrigatória no Android 11+ para listar todos os pacotes instalados; exige declaração de aplicativo antivírus/segurança na Play Store.',
      'PACKAGE_USAGE_STATS: Concedida manualmente em "Acesso de uso" para medir tempo em primeiro plano e anomalias de uso em segundo plano.',
      'BIND_VPN_SERVICE (opcional): VpnService local (loopback) permite inspecionar metadados DNS/IP de conexões sem root, sem interceptar conteúdo TLS criptografado.',
      'POST_NOTIFICATIONS + FOREGROUND_SERVICE_DATA_SYNC: Necessárias no Android 13–15 para alertas urgentes e varreduras completas em progresso.',
      'DevicePolicyManager (Device Admin opcional do próprio VigiaGuard): Necessário apenas se o proprietário quiser bloquear a tela remotamente.',
    ],
  },
  {
    id: 'impossible',
    number: '04',
    title: 'Limitações Reais: O Que Um Aplicativo Comum NÃO Pode Fazer',
    summary:
      'Por arquitetura de sandbox e segurança do Android, o VigiaGuard nunca simula ações impossíveis nem usa técnicas clandestinas.',
    bullets: [
      'Não pode desinstalar outro aplicativo silenciosamente sem interação do usuário (requer diálogo ACTION_DELETE ou remoção manual no Modo de Segurança).',
      'Não pode revogar permissões runtime (Microfone, Câmera, GPS, SMS) de outros aplicativos via código.',
      'Não pode desativar automaticamente o Serviço de Acessibilidade ou o Administrador do Dispositivo de outro app.',
      'Não pode matar definitivamente serviços persistentes de outro app (killBackgroundProcesses não encerra processos em primeiro plano/Device Admin).',
      'Não pode ler arquivos privados (/data/data/<outro_app>) nem descriptografar tráfego HTTPS de outros aplicativos sem certificado CA instalado manualmente pelo usuário.',
    ],
  },
  {
    id: 'roadmap',
    number: '05',
    title: 'Plano de Desenvolvimento por Etapas',
    summary: 'Cronograma técnico estruturado para entrega incremental auditável e testável.',
    bullets: [
      'Fase 1 — Núcleo e Banco Criptografado: Modelos de domínio, Room + SQLCipher, EncryptedSharedPreferences e Android Keystore.',
      'Fase 2 — Coleta e Motor de Risco: AndroidPackageInspector, RiskScoringEngine e testes unitários determinísticos em JVM.',
      'Fase 3 — Monitoramento e Resposta Honesta: WorkManager periódico, PackageMonitorReceiver, RemediationNavigator com Intents reais e guia de Modo de Segurança.',
      'Fase 4 — Painel Remoto Seguro: Autenticação scrypt + 2FA/PIN, assinatura HMAC-SHA256, Certificate Pinning e trilha de auditoria encadeada.',
      'Fase 5 — Interface Compose & Hardening: Telas Material 3, auditoria de acessibilidade e testes com APK sintético de permissões.',
    ],
  },
  {
    id: 'db',
    number: '06',
    title: 'Estrutura de Banco de Dados (Room + SQLCipher)',
    summary:
      'Armazenamento local criptografado com AES-256 para proteger inventário de ameaças e logs contra leitura indevida.',
    bullets: [
      'scanned_apps: packageName (PK), appName, installerPackage, signingCertSha256, riskScore, riskLevel, hasLauncherIcon, isDeviceAdminActive, isAccessibilityEnabled, indicatorsJson, permissionsJson, lastScannedAtMs, userTrusted.',
      'security_alerts: id (PK), timestampMs, packageName, appName, category, severity, title, evidence, acknowledged.',
      'permission_audit_log: id (PK), observedAtMs, packageName, permissionName, eventType (GRANTED | REVOKED | NEW_INSTALL).',
      'remote_command_log: commandId (PK), receivedAtMs, commandType, hmacSignature, previousHash, entryHash, executionStatus.',
    ],
  },
  {
    id: 'remote-sec',
    number: '07',
    title: 'Estrutura de Segurança e Monitoramento Remoto',
    summary:
      'Controle estritamente restrito ao proprietário legítimo do aparelho, com integridade criptográfica ponta a ponta.',
    bullets: [
      'Pareamento Único: Chave simétrica HMAC gerada no dispositivo e armazenada em EncryptedSharedPreferences vinculada ao Android Keystore.',
      'Autenticação Forte do Proprietário: PIN/Senha verificada via scrypt + token de sessão assinado com expiração curta.',
      'Assinatura de Comandos: Toda solicitação remota carrega HMAC-SHA256 e timestamp; alterações no payload invalidam o comando.',
      'Confirmação de Ações Críticas: Comandos sensíveis (ex.: bloqueio de tela ou auditoria forçada) exigem revalidação explícita do PIN.',
      'Auditoria Imutável Encadeada: Cada registro em remote_command_log inclui o SHA-256 do registro anterior (cadeia verificável contra adulteração).',
    ],
  },
  {
    id: 'ui-design',
    number: '08',
    title: 'Interface Visual Proposta (Jetpack Compose Material 3)',
    summary:
      'Design limpo, de alto contraste e foco em clareza técnica para tomada de decisão sob estresse.',
    bullets: [
      'Painel Principal: Índice de postura (0–100), botões primários de Análise Completa e Análise Rápida, e contagem por severidade.',
      'Lista de Suspeitos e Evidências: Filtros por nível de risco, explicação objetiva de cada indicador e botões diretos para Configurações do Android.',
      'Relatórios, Alertas e Atividades: Visão unificada de permissões críticas, linha do tempo de eventos e anomalias de bateria/dados.',
      'Central de Recuperação e Painel Remoto: Passo a passo de Modo de Segurança e console remoto autenticado.',
    ],
  },
  {
    id: 'build-test',
    number: '10',
    title: 'Instruções para Compilar, Instalar e Testar',
    summary:
      'Passos práticos para gerar o APK no Android Studio e validar a detecção usando um aplicativo de teste benigno (sem malware real).',
    bullets: [
      '1. Pré-requisitos: Android Studio Ladybug+, JDK 17 e Android SDK API 35.',
      '2. Copie a pasta android-app/ gerada neste projeto e abra-a no Android Studio.',
      '3. Configure o certificado SHA-256 do seu servidor remoto em RemoteSyncCryptoManager.kt (CertificatePinner).',
      '4. Compile via terminal: ./gradlew assembleDebug e instale no aparelho via ADB: adb install -r app/build/outputs/apk/debug/app-debug.apk.',
      '5. Conceda Acesso de Uso (PACKAGE_USAGE_STATS) quando solicitado ao abrir a aba de Atividades.',
      '6. Teste seguro (sem risco): Instale via ADB um APK de teste próprio contendo READ_SMS + ACCESS_BACKGROUND_LOCATION sem ícone LAUNCHER e confirme que o VigiaGuard o classifica como Crítico e abre corretamente as telas de revogação.',
    ],
  },
];
