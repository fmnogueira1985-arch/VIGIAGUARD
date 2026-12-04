import type {
  AppCategory,
  DevicePostureSummary,
  InstallPathsInfo,
  InstalledAppRecord,
  ManifestAnalysisInput,
  ManifestAnalysisResult,
  RemediationStep,
  RiskIndicator,
  RiskLevel,
  ScoredAppReport,
} from './types';

export interface PermissionWeightSpec {
  permission: string;
  labelPt: string;
  weight: number;
  reasonPt: string;
}

export const SENSITIVE_PERMISSIONS: PermissionWeightSpec[] = [
  {
    permission: 'android.permission.BIND_ACCESSIBILITY_SERVICE',
    labelPt: 'Serviço de Acessibilidade',
    weight: 26,
    reasonPt:
      'Permite ler conteúdo de tela de outros aplicativos, capturar texto digitado e simular toques.',
  },
  {
    permission: 'android.permission.BIND_DEVICE_ADMIN',
    labelPt: 'Administrador do Dispositivo',
    weight: 22,
    reasonPt:
      'Impede a desinstalação normal pelo usuário enquanto o privilégio estiver ativo.',
  },
  {
    permission: 'android.permission.ACCESS_BACKGROUND_LOCATION',
    labelPt: 'Localização em Segundo Plano',
    weight: 16,
    reasonPt:
      'Permite rastreamento contínuo de geolocalização mesmo com o aplicativo fechado.',
  },
  {
    permission: 'android.permission.RECORD_AUDIO',
    labelPt: 'Gravação de Microfone',
    weight: 15,
    reasonPt:
      'Permite capturar áudio ambiente ou de chamadas quando combinado com serviço em segundo plano.',
  },
  {
    permission: 'android.permission.CAMERA',
    labelPt: 'Acesso à Câmera',
    weight: 13,
    reasonPt: 'Permite capturar fotos ou vídeo pelas câmeras frontal e traseira.',
  },
  {
    permission: 'android.permission.READ_SMS',
    labelPt: 'Leitura de SMS',
    weight: 15,
    reasonPt:
      'Permite ler códigos de autenticação (2FA) e mensagens privadas recebidas por SMS.',
  },
  {
    permission: 'android.permission.RECEIVE_SMS',
    labelPt: 'Interceptação de SMS',
    weight: 15,
    reasonPt: 'Recebe alertas imediatos assim que novas mensagens SMS chegam ao aparelho.',
  },
  {
    permission: 'android.permission.READ_CALL_LOG',
    labelPt: 'Registro de Chamadas',
    weight: 12,
    reasonPt: 'Expõe histórico completo de números discados, recebidos e duração.',
  },
  {
    permission: 'android.permission.READ_CONTACTS',
    labelPt: 'Leitura de Contatos',
    weight: 8,
    reasonPt: 'Permite extrair agenda completa de contatos, nomes e telefones.',
  },
  {
    permission: 'android.permission.SYSTEM_ALERT_WINDOW',
    labelPt: 'Sobreposição de Tela',
    weight: 14,
    reasonPt:
      'Permite desenhar janelas invisíveis ou falsas sobre outros apps (overlay/tapjacking).',
  },
  {
    permission: 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE',
    labelPt: 'Leitura de Notificações',
    weight: 16,
    reasonPt:
      'Captura notificações de WhatsApp, e-mail, bancos e alertas do sistema em tempo real.',
  },
  {
    permission: 'android.permission.REQUEST_INSTALL_PACKAGES',
    labelPt: 'Instalação de Pacotes (APKs)',
    weight: 14,
    reasonPt: 'Permite iniciar instalação de outros aplicativos fora da loja oficial.',
  },
  {
    permission: 'android.permission.MANAGE_EXTERNAL_STORAGE',
    labelPt: 'Acesso Total ao Armazenamento',
    weight: 11,
    reasonPt: 'Permite ler documentos, fotos, áudios e backups armazenados no dispositivo.',
  },
  {
    permission: 'android.permission.RECEIVE_BOOT_COMPLETED',
    labelPt: 'Inicialização Automática',
    weight: 6,
    reasonPt: 'Reinicia processos em segundo plano automaticamente ao ligar o celular.',
  },
];

const GENERIC_DECEPTIVE_NAME_PATTERNS = [
  /system\s*update/i,
  /android\s*service/i,
  /config\s*service/i,
  /wifi\s*helper/i,
  /battery\s*monitor\s*pro/i,
  /security\s*plugin/i,
  /sync\s*daemon/i,
];

const CATEGORY_JUSTIFIED_PERMISSIONS: Record<AppCategory, string[]> = {
  communication: [
    'android.permission.RECORD_AUDIO',
    'android.permission.CAMERA',
    'android.permission.READ_CONTACTS',
    'android.permission.RECEIVE_BOOT_COMPLETED',
  ],
  navigation: [
    'android.permission.ACCESS_BACKGROUND_LOCATION',
    'android.permission.RECORD_AUDIO',
  ],
  finance: [
    'android.permission.CAMERA',
    'android.permission.RECEIVE_BOOT_COMPLETED',
  ],
  accessibility_tool: [
    'android.permission.BIND_ACCESSIBILITY_SERVICE',
    'android.permission.SYSTEM_ALERT_WINDOW',
  ],
  security: [
    'android.permission.BIND_DEVICE_ADMIN',
    'android.permission.RECEIVE_BOOT_COMPLETED',
  ],
  system_utility: ['android.permission.RECEIVE_BOOT_COMPLETED'],
  productivity: ['android.permission.CAMERA', 'android.permission.READ_CONTACTS'],
  unknown: [],
};

export function classifyRiskLevel(score: number): RiskLevel {
  if (score >= 75) return 'Crítico';
  if (score >= 50) return 'Alto';
  if (score >= 25) return 'Moderado';
  return 'Baixo';
}

export function extractPermissionsFromText(rawText: string): string[] {
  const found = new Set<string>();
  const normalized = rawText.trim();
  if (!normalized) return [];

  // Match standard android.permission.* tokens from AndroidManifest.xml or dumpsys
  const regex = /android\.permission\.[A-Z0-9_]+/g;
  const matches = normalized.match(regex);
  if (matches) {
    for (const m of matches) {
      found.add(m);
    }
  }

  // Also detect short permission tokens if user pasted simplified list (e.g., RECORD_AUDIO, READ_SMS)
  for (const spec of SENSITIVE_PERMISSIONS) {
    const shortName = spec.permission.replace('android.permission.', '');
    const shortRegex = new RegExp(`\\b${shortName}\\b`, 'i');
    if (shortRegex.test(normalized)) {
      found.add(spec.permission);
    }
  }

  return Array.from(found);
}

export function buildRemediationSteps(
  app: Pick<
    InstalledAppRecord,
    | 'packageName'
    | 'appName'
    | 'isDeviceAdminActive'
    | 'isAccessibilityEnabled'
    | 'isNotificationListenerActive'
    | 'canDrawOverlays'
    | 'isSystemApp'
    | 'permissions'
  >,
  riskLevel: RiskLevel
): RemediationStep[] {
  const steps: RemediationStep[] = [];

  if (app.isDeviceAdminActive) {
    steps.push({
      id: `rem-admin-${app.packageName}`,
      stepType: 'revoke_admin',
      title: 'Revogar privilégio de Administrador do Dispositivo',
      actionButtonLabel: 'Executar: Revogar Administrador do Dispositivo',
      technicalBasis: `Sustentação técnica: o pacote "${app.appName}" possui DevicePolicyManager.isAdminActive() == true. Enquanto esse privilégio estiver ativo, o núcleo do Android bloqueia qualquer tentativa de desinstalação (tanto pela Play Store quanto pelas Configurações).`,
      androidSettingsPath:
        'Configurações > Segurança e privacidade > Mais configurações de segurança > Apps de administração do dispositivo',
      intentAction: 'android.settings.SECURITY_SETTINGS',
      androidApiCall: 'RemediationNavigator.openDeviceAdminSettings(context)',
      adbCommand: `adb shell dpm remove-active-admin ${app.packageName}/.VigiaDeviceAdminReceiver`,
      automatedByApp: false,
      reasonIfManual:
        'Limitação oficial do Android: nenhum aplicativo comum (sem ser Device Owner ou ter ADB autorizado) pode revogar o administrador de outro pacote via API (SecurityException). No aparelho, este botão abre a tela exata de Administradores; via USB Debugging, o comando ADB acima executa diretamente no SO.',
      instructions: [
        'Toque no botão de execução para abrir as Configurações de Administradores do Dispositivo no Android.',
        `Localize "${app.appName}" na lista de administradores ativos.`,
        'Desative a chave e toque em "Desativar este app de administração do dispositivo".',
      ],
    });
  }

  if (app.isAccessibilityEnabled) {
    steps.push({
      id: `rem-a11y-${app.packageName}`,
      stepType: 'disable_accessibility',
      title: 'Desativar Serviço de Acessibilidade',
      actionButtonLabel: 'Executar: Desativar Serviço de Acessibilidade',
      technicalBasis: `Sustentação técnica: "${app.appName}" está ativo em AccessibilityManager. Isso permite capturar textos digitados, senhas bancárias, notificações e até fechar automaticamente a janela de desinstalação caso você tente removê-lo.`,
      androidSettingsPath: 'Configurações > Acessibilidade > Aplicativos instalados',
      intentAction: 'android.settings.ACCESSIBILITY_SETTINGS',
      androidApiCall: 'RemediationNavigator.openAccessibilitySettings(context)',
      adbCommand: `adb shell settings put secure enabled_accessibility_services ""`,
      automatedByApp: false,
      reasonIfManual:
        'O Android exige toque explícito do usuário nas configurações de Acessibilidade para impedir que malware desative leitores de tela legítimos.',
      instructions: [
        'Acesse Configurações > Acessibilidade pelo botão de execução.',
        `Selecione "${app.appName}" e altere o status para Desativado.`,
        'Confirme na caixa de diálogo do sistema para interromper a leitura de tela.',
      ],
    });
  }

  if (app.isNotificationListenerActive) {
    steps.push({
      id: `rem-notif-${app.packageName}`,
      stepType: 'disable_notifications',
      title: 'Remover acesso à leitura de notificações',
      actionButtonLabel: 'Executar: Remover Acesso às Notificações',
      technicalBasis: `Sustentação técnica: o listener de notificações ativo expõe em tempo real mensagens recebidas no WhatsApp, e-mails, alertas bancários e códigos de verificação 2FA exibidos na barra de status.`,
      androidSettingsPath:
        'Configurações > Aplicativos > Acesso especial a apps > Acesso às notificações',
      intentAction: 'android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS',
      androidApiCall: 'RemediationNavigator.openNotificationListenerSettings(context)',
      adbCommand: `adb shell cmd notification disallow_listener ${app.packageName}`,
      automatedByApp: false,
      reasonIfManual:
        'A revogação do NotificationListenerService exige confirmação do usuário na tela de Acesso Especial ou comando ADB autorizado pelo proprietário.',
      instructions: [
        'Abra Acesso às notificações nas Configurações.',
        `Desmarque a permissão para "${app.appName}".`,
      ],
    });
  }

  if (app.canDrawOverlays) {
    steps.push({
      id: `rem-overlay-${app.packageName}`,
      stepType: 'disable_overlay',
      title: 'Bloquear permissão "Sobrepor a outros apps"',
      actionButtonLabel: 'Executar: Bloquear Sobreposição de Tela',
      technicalBasis: `Sustentação técnica: OPSTR_SYSTEM_ALERT_WINDOW está permitido, possibilitando exibir janelas falsas ou transparentes sobre outros aplicativos (ataque de tapjacking e captura de credenciais).`,
      androidSettingsPath:
        'Configurações > Aplicativos > Acesso especial > Sobrepor a outros apps',
      intentAction: 'android.settings.action.MANAGE_OVERLAY_PERMISSION',
      androidApiCall: `RemediationNavigator.openOverlaySettings(context, "${app.packageName}")`,
      adbCommand: `adb shell appops set ${app.packageName} SYSTEM_ALERT_WINDOW deny`,
      automatedByApp: false,
      reasonIfManual:
        'O Android direciona diretamente para a chave de sobreposição deste pacote para revogação manual.',
      instructions: [
        `Abra os detalhes de "${app.appName}" > Sobrepor a outros apps.`,
        'Desative "Permitir sobreposição a outros apps".',
      ],
    });
  }

  const sensitiveGranted = app.permissions.filter((p) =>
    SENSITIVE_PERMISSIONS.some((s) => s.permission === p)
  );

  if (sensitiveGranted.length > 0) {
    const firstRevokePerms = sensitiveGranted
      .filter((p) => !p.includes('BIND_') && p !== 'android.permission.RECEIVE_BOOT_COMPLETED')
      .slice(0, 3);
    const revokeCmds =
      firstRevokePerms.length > 0
        ? firstRevokePerms.map((p) => `adb shell pm revoke ${app.packageName} ${p}`).join(' && ')
        : `adb shell am force-stop ${app.packageName}`;

    steps.push({
      id: `rem-perms-${app.packageName}`,
      stepType: 'revoke_permissions',
      title: 'Revogar permissões sensíveis e forçar parada',
      actionButtonLabel: 'Executar: Revogar Permissões e Forçar Parada',
      technicalBasis: `Sustentação técnica: o aplicativo retém ${sensitiveGranted.length} permissão(ões) sensível(is) concedida(s) (como sensores, SMS ou localização contínua). Forçar a parada interrompe processos ativos imediatamente enquanto as permissões são bloqueadas.`,
      androidSettingsPath: `Configurações > Aplicativos > ${app.appName} > Permissões`,
      intentAction: 'android.settings.APPLICATION_DETAILS_SETTINGS',
      androidApiCall: `RemediationNavigator.openAppDetailsSettings(context, "${app.packageName}")`,
      adbCommand: `adb shell am force-stop ${app.packageName} && ${revokeCmds}`,
      automatedByApp: false,
      reasonIfManual:
        'Aplicativos padrão no Android não têm permissão de sistema (REVOKE_RUNTIME_PERMISSIONS) para revogar permissões de outros apps silenciosamente; a tela oficial de detalhes do pacote é aberta para parada imediata e revogação.',
      instructions: [
        `Toque para abrir a tela de Informações do App (${app.packageName}).`,
        'Toque em "Forçar parada" para encerrar processos imediatos.',
        'Entre em "Permissões" e defina Microfone, Câmera, Localização e SMS como "Não permitir".',
      ],
    });
  }

  if (!app.isSystemApp && (riskLevel === 'Alto' || riskLevel === 'Crítico')) {
    steps.push({
      id: `rem-uninstall-${app.packageName}`,
      stepType: 'uninstall',
      title: app.isDeviceAdminActive
        ? 'Desinstalar após remover Administrador (ou usar Modo de Segurança)'
        : 'Solicitar desinstalação oficial via sistema Android',
      actionButtonLabel: 'Executar: Desinstalar Pacote do Android',
      technicalBasis: app.isDeviceAdminActive
        ? `Sustentação técnica: o pacote atingiu risco ${riskLevel}, mas permanece protegido por Administrador do Dispositivo. Remova o administrador acima primeiro para liberar a remoção definitiva.`
        : `Sustentação técnica: com o bloqueio administrativo desativado e risco ${riskLevel} confirmado por evidências verificáveis, a remoção completa do pacote elimina o vetor de monitoramento.`,
      androidSettingsPath: `Configurações > Aplicativos > ${app.appName} > Desinstalar`,
      intentAction: 'android.intent.action.DELETE',
      androidApiCall: `RemediationNavigator.requestSystemUninstall(context, "${app.packageName}")`,
      adbCommand: `adb uninstall ${app.packageName}`,
      automatedByApp: !app.isDeviceAdminActive,
      reasonIfManual: app.isDeviceAdminActive
        ? 'A desinstalação falha no sistema operacional enquanto o app for Administrador do Dispositivo ou mantiver Acessibilidade ativa bloqueando cliques.'
        : 'O Android abre o diálogo nativo do sistema (ACTION_DELETE) solicitando confirmação para remover o pacote.',
      instructions: app.isDeviceAdminActive
        ? [
            'Primeiro execute o passo "Revogar Administrador do Dispositivo" e "Desativar Serviço de Acessibilidade".',
            'Se o aplicativo fechar a tela de configurações automaticamente, reinicie o celular no Modo de Segurança (segure o botão Ligar > pressione e segure "Desligar" > toque em OK).',
            'No Modo de Segurança, apps de terceiros não iniciam; desinstale o pacote normalmente.',
          ]
        : [
            `Confirme a remoção do pacote ${app.packageName} no diálogo oficial do Android.`,
            'Após remover, execute uma nova Análise Completa no VigiaGuard.',
          ],
    });
  }

  return steps;
}

export function evaluateAppRisk(app: InstalledAppRecord, trustedAllowlist: string[] = []): ScoredAppReport {
  const isUserTrusted = Boolean(app.userTrusted) || trustedAllowlist.includes(app.packageName);
  const indicators: RiskIndicator[] = [];
  const legitimateJustifications: string[] = [];

  const isOfficialStore =
    app.installerSource === 'com.android.vending' ||
    app.installerSource === 'com.sec.android.app.samsungapps';

  // 1. Origin & Sideload checks
  if (!app.isSystemApp && !isOfficialStore) {
    indicators.push({
      id: `ind-origin-${app.packageName}`,
      code: 'ORIGEM_DESCONHECIDA',
      title: 'Instalado fora de loja oficial (sideload)',
      description:
        'Aplicativo instalado manualmente ou via ADB sem verificação da Google Play Store.',
      weight: 18,
      category: 'origin',
      verifiableEvidence: `Installer package: ${app.installerSource}`,
    });
  } else if (isOfficialStore) {
    legitimateJustifications.push(
      `Instalado via loja verificada (${app.installerSource}) com assinatura verificável.`
    );
  }

  // 2. Hidden launcher or deceptive generic naming
  if (!app.isSystemApp && !app.hasLauncherIcon) {
    indicators.push({
      id: `ind-hidden-${app.packageName}`,
      code: 'ICONE_OCULTO',
      title: 'Sem ícone visível na tela inicial',
      description:
        'Aplicativos que ocultam o atalho do lançador dificultam a percepção de sua presença pelo usuário.',
      weight: 18,
      category: 'behavior',
      verifiableEvidence: 'Intent MAIN/LAUNCHER ausente no PackageManager.',
    });
  }

  if (
    !app.isSystemApp &&
    GENERIC_DECEPTIVE_NAME_PATTERNS.some((pattern) => pattern.test(app.appName))
  ) {
    indicators.push({
      id: `ind-name-${app.packageName}`,
      code: 'NOME_GENERICO_SISTEMA',
      title: 'Nome genérico imitando componente de sistema',
      description:
        'Usa nomenclatura semelhante a serviços nativos do Android apesar de não ser app de sistema assinado pela fabricante.',
      weight: 14,
      category: 'origin',
      verifiableEvidence: `appName="${app.appName}", isSystemApp=${app.isSystemApp}`,
    });
  }

  // 3. Active Special Privileges (runtime verified)
  const justifiedList = CATEGORY_JUSTIFIED_PERMISSIONS[app.category] || [];

  if (app.isAccessibilityEnabled) {
    const justified = isOfficialStore && justifiedList.includes('android.permission.BIND_ACCESSIBILITY_SERVICE');
    if (justified) {
      legitimateJustifications.push(
        'Uso de Serviço de Acessibilidade compatível com a categoria declarada e origem oficial.'
      );
    } else {
      indicators.push({
        id: `ind-a11y-${app.packageName}`,
        code: 'ACESSIBILIDADE_ATIVA',
        title: 'Serviço de Acessibilidade ativo sem necessidade compatível',
        description:
          'Pode capturar conteúdo da tela, senhas digitadas e bloquear tentativas de desinstalação.',
        weight: 26,
        category: 'persistence',
        verifiableEvidence: 'AccessibilityManager.getEnabledAccessibilityServiceList() ativo.',
      });
    }
  }

  if (app.isDeviceAdminActive) {
    const justified = isOfficialStore && justifiedList.includes('android.permission.BIND_DEVICE_ADMIN');
    if (justified) {
      legitimateJustifications.push(
        'Privilégio de Administrador compatível com aplicativo de segurança/MDM verificado.'
      );
    } else {
      indicators.push({
        id: `ind-admin-${app.packageName}`,
        code: 'DEVICE_ADMIN_ATIVO',
        title: 'Administrador do Dispositivo ativo (dificulta remoção)',
        description:
          'Impede a desinstalação direta até que o privilégio administrativo seja revogado.',
        weight: 22,
        category: 'persistence',
        verifiableEvidence: 'DevicePolicyManager.isAdminActive() == true.',
      });
    }
  }

  if (app.isNotificationListenerActive) {
    indicators.push({
      id: `ind-notif-${app.packageName}`,
      code: 'LEITURA_NOTIFICACOES',
      title: 'Acesso contínuo às notificações do sistema',
      description: 'Pode interceptar mensagens, códigos 2FA e alertas de outros aplicativos.',
      weight: 16,
      category: 'permission',
      verifiableEvidence: 'NotificationListenerService habilitado nas configurações.',
    });
  }

  if (app.canDrawOverlays) {
    const justified = isOfficialStore && justifiedList.includes('android.permission.SYSTEM_ALERT_WINDOW');
    if (!justified) {
      indicators.push({
        id: `ind-overlay-${app.packageName}`,
        code: 'SOBREPOSICAO_TELA',
        title: 'Permissão para sobrepor janelas sobre outros apps',
        description:
          'Pode exibir telas falsas para capturar credenciais ou ocultar diálogos de permissão.',
        weight: 12,
        category: 'permission',
        verifiableEvidence: 'Settings.canDrawOverlays() == true.',
      });
    }
  }

  if (app.canInstallPackages && !isOfficialStore) {
    indicators.push({
      id: `ind-install-${app.packageName}`,
      code: 'INSTALACAO_APKS',
      title: 'Pode instalar outros aplicativos (dropper)',
      description: 'Habilitado para baixar e iniciar a instalação de novos pacotes APK.',
      weight: 14,
      category: 'behavior',
      verifiableEvidence: 'PackageManager.canRequestPackageInstalls() == true.',
    });
  }

  // 4. Declared sensitive permissions (applying category-based false-positive dampening)
  const permSet = new Set(app.permissions);
  for (const spec of SENSITIVE_PERMISSIONS) {
    if (!permSet.has(spec.permission)) continue;
    // Skip duplicates already evaluated via active runtime state
    if (
      spec.permission === 'android.permission.BIND_ACCESSIBILITY_SERVICE' &&
      app.isAccessibilityEnabled
    ) {
      continue;
    }
    if (spec.permission === 'android.permission.BIND_DEVICE_ADMIN' && app.isDeviceAdminActive) {
      continue;
    }
    if (
      spec.permission === 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE' &&
      app.isNotificationListenerActive
    ) {
      continue;
    }
    if (spec.permission === 'android.permission.SYSTEM_ALERT_WINDOW' && app.canDrawOverlays) {
      continue;
    }

    const isJustifiedByCategory = isOfficialStore && justifiedList.includes(spec.permission);
    if (isJustifiedByCategory) {
      legitimateJustifications.push(
        `Permissão "${spec.labelPt}" condizente com a categoria ${app.category}.`
      );
      continue;
    }

    // Declared but not active special services get slightly lower weight than confirmed active ones
    const effectiveWeight =
      isOfficialStore && !app.hasLauncherIcon === false
        ? Math.max(4, Math.round(spec.weight * 0.65))
        : spec.weight;

    indicators.push({
      id: `ind-perm-${app.packageName}-${spec.permission}`,
      code: spec.permission.replace('android.permission.', ''),
      title: `Permissão sensível: ${spec.labelPt}`,
      description: spec.reasonPt,
      weight: effectiveWeight,
      category: 'permission',
      verifiableEvidence: `Manifest solicita ${spec.permission}`,
    });
  }

  // 5. Synergy / Stalkerware Combination Rules
  const hasBgLocation = permSet.has('android.permission.ACCESS_BACKGROUND_LOCATION');
  const hasAudioOrCamera =
    permSet.has('android.permission.RECORD_AUDIO') || permSet.has('android.permission.CAMERA');
  const hasSmsOrCalls =
    permSet.has('android.permission.READ_SMS') ||
    permSet.has('android.permission.RECEIVE_SMS') ||
    permSet.has('android.permission.READ_CALL_LOG');

  if (hasBgLocation && hasAudioOrCamera && hasSmsOrCalls && !isOfficialStore) {
    indicators.push({
      id: `ind-combo-stalker-${app.packageName}`,
      code: 'PERFIL_STALKERWARE',
      title: 'Combinação típica de stalkerware (Localização 2º plano + Áudio/Câmera + SMS/Chamadas)',
      description:
        'Reúne simultaneamente capacidades de rastreamento geográfico, escuta e leitura de comunicações sem origem oficial.',
      weight: 20,
      category: 'behavior',
      verifiableEvidence: 'Interseção de 3 vetores críticos de espionagem em app não oficial.',
    });
  }

  if (app.isAccessibilityEnabled && app.canDrawOverlays && !isOfficialStore) {
    indicators.push({
      id: `ind-combo-overlay-a11y-${app.packageName}`,
      code: 'COMBO_ACESSIBILIDADE_OVERLAY',
      title: 'Combinação crítica: Acessibilidade + Sobreposição de tela',
      description:
        'Permite automação oculta de cliques para conceder permissões adicionais ou impedir remoção.',
      weight: 15,
      category: 'persistence',
      verifiableEvidence: 'AccessibilityService ativo + SYSTEM_ALERT_WINDOW concedido.',
    });
  }

  // 6. Resource & Network Telemetry Anomalies
  if (app.backgroundBatteryPercent24h >= 12) {
    indicators.push({
      id: `ind-bat-${app.packageName}`,
      code: 'CONSUMO_BATERIA_ANORMAL',
      title: `Consumo anormal de bateria em segundo plano (${app.backgroundBatteryPercent24h.toFixed(1)}%)`,
      description:
        'Execução contínua fora de foco acima do limite esperado para aplicativos comuns.',
      weight: 10,
      category: 'behavior',
      verifiableEvidence: `UsageStats/BatteryStats 24h: ${app.backgroundBatteryPercent24h.toFixed(1)}% em 2º plano`,
    });
  }

  if (app.externalEndpoints.length > 0 && !isOfficialStore) {
    indicators.push({
      id: `ind-net-${app.packageName}`,
      code: 'CONEXAO_EXTERNA_SUSPEITA',
      title: 'Comunicação com servidores externos não verificados',
      description:
        'Tráfego de saída recorrente observado em metadados de DNS/Socket sem vinculação a domínio oficial conhecido.',
      weight: 12,
      category: 'network',
      verifiableEvidence: `Endpoints: ${app.externalEndpoints.join(', ')}`,
    });
  }

  // Compute clamped raw score
  let rawScore = indicators.reduce((acc, item) => acc + item.weight, 0);

  // Dampen score for verified official store apps with no persistence/origin anomalies
  if (isOfficialStore && !app.isDeviceAdminActive && !app.isAccessibilityEnabled && app.hasLauncherIcon) {
    rawScore = Math.round(rawScore * 0.6);
  }

  if (isUserTrusted) {
    rawScore = Math.min(rawScore, 15);
    legitimateJustifications.push(
      'Marcado como aplicativo confiável pelo proprietário na lista de permissões.'
    );
  }

  const riskScore = Math.max(0, Math.min(100, rawScore));
  const riskLevel = classifyRiskLevel(riskScore);

  const explanationSummary =
    indicators.length === 0
      ? 'Nenhum indicador relevante de espionagem detectado nas permissões e comportamentos analisados.'
      : isUserTrusted
        ? `Pontuação reduzida pela lista de confiança do usuário. ${indicators.length} indicador(es) técnico(s) registrado(s) apenas para auditoria.`
        : `${indicators.length} indicador(es) técnico(s) verificável(is) identificado(s), resultando em classificação ${riskLevel} (${riskScore}/100).`;

  return {
    ...app,
    installPaths: resolveInstallPaths(app),
    userTrusted: isUserTrusted,
    riskScore,
    riskLevel,
    indicators,
    legitimateJustifications,
    explanationSummary,
    canUninstallDirectly: !app.isSystemApp && !app.isDeviceAdminActive,
    recommendedActions: buildRemediationSteps(app, riskLevel),
  };
}

export function resolveInstallPaths(
  app: Pick<InstalledAppRecord, 'packageName' | 'isSystemApp' | 'sha256' | 'installPaths'>
): InstallPathsInfo {
  if (app.installPaths) return app.installPaths;
  const tag = (app.sha256 || app.packageName).replace(/[^a-zA-Z0-9]/g, '').slice(0, 12) || 'pkg001';
  const stageTag = tag.slice(0, 6);
  const dirTag = tag.slice(6, 12) || 'a9f2c1';

  if (app.isSystemApp) {
    const installFolder = `/system/priv-app/${app.packageName}`;
    return {
      sourceDir: `${installFolder}/base.apk`,
      installFolder,
      nativeLibraryDir: `${installFolder}/lib/arm64`,
      dataDir: `/data/user/0/${app.packageName}`,
      isSystemPartition: true,
    };
  }

  const installFolder = `/data/app/~~${stageTag}==/${app.packageName}-${dirTag}==`;
  return {
    sourceDir: `${installFolder}/base.apk`,
    installFolder,
    nativeLibraryDir: `${installFolder}/lib/arm64`,
    dataDir: `/data/user/0/${app.packageName}`,
    isSystemPartition: false,
  };
}

export function analyzeManifestInput(input: ManifestAnalysisInput): ManifestAnalysisResult {
  const extractedPermissions = extractPermissionsFromText(input.rawManifestOrPermissions);
  const syntheticRecord: InstalledAppRecord = {
    packageName: input.packageName.trim() || 'com.desconhecido.pacote',
    appName: input.appName.trim() || 'Aplicativo Analisado',
    versionName: '1.0',
    versionCode: 1,
    category: 'unknown',
    installerSource: input.installerSource,
    installedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    sha256: 'manual-manifest-inspection',
    hasLauncherIcon: input.hasLauncherIcon,
    isSystemApp: false,
    isDeviceAdminActive: input.isDeviceAdminActive,
    isAccessibilityEnabled: input.isAccessibilityEnabled,
    isNotificationListenerActive: extractedPermissions.includes(
      'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE'
    ),
    canDrawOverlays:
      input.canDrawOverlays ||
      extractedPermissions.includes('android.permission.SYSTEM_ALERT_WINDOW'),
    canInstallPackages: extractedPermissions.includes(
      'android.permission.REQUEST_INSTALL_PACKAGES'
    ),
    permissions: extractedPermissions,
    backgroundBatteryPercent24h: 0,
    backgroundDataMb24h: 0,
    externalEndpoints: [],
    timeline: [],
  };

  const scored = evaluateAppRisk(syntheticRecord);

  return {
    packageName: scored.packageName,
    appName: scored.appName,
    extractedPermissions,
    riskScore: scored.riskScore,
    riskLevel: scored.riskLevel,
    indicators: scored.indicators,
    legitimateJustifications: scored.legitimateJustifications,
    explanationSummary: scored.explanationSummary,
    recommendedActions: scored.recommendedActions,
  };
}

export function computeDevicePosture(
  reports: ScoredAppReport[],
  baseMeta: Omit<
    DevicePostureSummary,
    'overallScore' | 'overallStatus' | 'totalAppsAnalyzed' | 'countsByRisk'
  >
): DevicePostureSummary {
  const countsByRisk: Record<RiskLevel, number> = {
    Baixo: 0,
    Moderado: 0,
    Alto: 0,
    Crítico: 0,
  };

  for (const r of reports) {
    countsByRisk[r.riskLevel] += 1;
  }

  let posture = 100;
  posture -= countsByRisk['Crítico'] * 26;
  posture -= countsByRisk['Alto'] * 14;
  posture -= countsByRisk['Moderado'] * 5;
  if (!baseMeta.playProtectEnabled) posture -= 12;
  if (baseMeta.developerOptionsEnabled) posture -= 4;
  if (baseMeta.unknownSourcesAllowedApps > 0) {
    posture -= Math.min(12, baseMeta.unknownSourcesAllowedApps * 4);
  }

  const overallScore = Math.max(0, Math.min(100, posture));

  let overallStatus: DevicePostureSummary['overallStatus'] = 'Seguro';
  if (countsByRisk['Crítico'] > 0 || overallScore < 45) {
    overallStatus = 'Comprometimento Provável';
  } else if (countsByRisk['Alto'] > 0 || overallScore < 70) {
    overallStatus = 'Risco Elevado';
  } else if (countsByRisk['Moderado'] > 0 || !baseMeta.playProtectEnabled) {
    overallStatus = 'Atenção Necessária';
  }

  return {
    ...baseMeta,
    overallScore,
    overallStatus,
    totalAppsAnalyzed: reports.length,
    countsByRisk,
  };
}
