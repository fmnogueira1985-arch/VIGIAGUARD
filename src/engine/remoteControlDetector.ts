import type {
  DeviceRemoteEnvironment,
  ForensicDossierReport,
  InstallerSource,
  InstalledAppRecord,
  RemoteControlAssessment,
  RemoteControlReasonPlain,
  RemoteOriginRecord,
  RootAssessment,
  RootEnvironmentSnapshot,
  RootSignalPlain,
  ScoredAppReport,
} from './types';

const KNOWN_ROOT_MANAGERS = [
  'com.topjohnwu.magisk',
  'eu.chainfire.supersu',
  'me.weishu.kernelsu',
  'com.noshufou.android.su',
  'com.koushikdutta.superuser',
  'com.kingroot.kinguser',
];

const KNOWN_REMOTE_ACCESS_TOKENS = [
  'anydesk',
  'teamviewer',
  'rustdesk',
  'airdroid',
  'scrcpy',
  'vnc',
  'quicksupport',
];

function describeInstallerPlain(source: InstallerSource): string {
  switch (source) {
    case 'com.android.vending':
      return 'Baixado pela loja oficial Google Play';
    case 'com.sec.android.app.samsungapps':
      return 'Baixado pela loja oficial Samsung Galaxy Store';
    case 'com.google.android.packageinstaller':
      return 'Instalado manualmente fora da loja oficial (arquivo APK)';
    case 'adb':
      return 'Instalado por cabo ou comando de computador (ADB)';
    case 'unknown_sideload':
      return 'Instalado por origem desconhecida fora da Play Store';
  }
}

export function assessRemoteManipulation(
  apps: InstalledAppRecord[],
  scoredApps: ScoredAppReport[],
  env: DeviceRemoteEnvironment
): RemoteControlAssessment {
  const reasonsPlain: RemoteControlReasonPlain[] = [];
  const culpritSet = new Set<string>();
  const appByPkg = new Map(apps.map((a) => [a.packageName, a]));
  const scoreByPkg = new Map(scoredApps.map((s) => [s.packageName, s]));

  // 1. Virtual display / screen mirroring detection (MediaProjection / DisplayManager)
  for (const disp of env.virtualDisplaysActive) {
    const owner = appByPkg.get(disp.ownerPackage);
    const ownerName = owner?.appName ?? disp.ownerPackage;
    const isQuarantined = env.vpnFirewallActive && env.quarantinedPackages.includes(disp.ownerPackage);
    culpritSet.add(disp.ownerPackage);

    reasonsPlain.push({
      id: `rc-display-${disp.id}`,
      simpleTitle: isQuarantined
        ? `Transmissão de tela de "${ownerName}" bloqueada pela quarentena`
        : `Tem alguém vendo a sua tela ao vivo por "${ownerName}"`,
      simpleExplanation: isQuarantined
        ? `O aplicativo "${ownerName}" abriu uma tela escondida para espelhar seu celular, mas a internet dele foi cortada pelo Firewall.`
        : `O aplicativo "${ownerName}" abriu uma cópia virtual da tela do celular neste momento. É assim que programas de controle remoto enxergam o que você faz.`,
      technicalDetail: `DisplayManager VirtualDisplay #${disp.id} ("${disp.name}") · Flags: ${disp.flags} · Pacote: ${disp.ownerPackage}`,
      packageName: disp.ownerPackage,
      severity: 'Crítico',
    });
  }

  // 2. Accessibility remote touch / gesture hijacking
  for (const app of apps) {
    if (app.isSystemApp || app.userTrusted) continue;
    const scored = scoreByPkg.get(app.packageName);
    const isHighRisk = scored ? scored.riskLevel === 'Crítico' || scored.riskLevel === 'Alto' : false;
    const isKnownRemote = KNOWN_REMOTE_ACCESS_TOKENS.some(
      (tok) => app.packageName.toLowerCase().includes(tok) || app.appName.toLowerCase().includes(tok)
    );

    if (app.isAccessibilityEnabled && (isHighRisk || isKnownRemote || !app.hasLauncherIcon)) {
      culpritSet.add(app.packageName);
      reasonsPlain.push({
        id: `rc-a11y-${app.packageName}`,
        simpleTitle: `"${app.appName}" pode tocar e digitar na sua tela sozinho`,
        simpleExplanation:
          `Esse aplicativo está ligado na Acessibilidade do celular. Isso deixa ele apertar botões, ler senhas digitadas e até fechar janelas se você tentar apagá-lo.`,
        technicalDetail: `AccessibilityManager ativo para ${app.packageName} (CAPABILITY_CAN_PERFORM_GESTURES / leitura de janela)`,
        packageName: app.packageName,
        severity: 'Crítico',
      });
    } else if (isKnownRemote) {
      culpritSet.add(app.packageName);
      reasonsPlain.push({
        id: `rc-known-rat-${app.packageName}`,
        simpleTitle: `App de acesso remoto instalado: "${app.appName}"`,
        simpleExplanation:
          `Este aplicativo serve para outra pessoa mexer no celular à distância. Se você não pediu suporte técnico para alguém de confiança agora, apague-o.`,
        technicalDetail: `Pacote compatível com ferramenta de controle remoto (${app.packageName})`,
        packageName: app.packageName,
        severity: 'Alto',
      });
    }

    // Active background exfiltration / hidden control channel
    if (
      !app.hasLauncherIcon &&
      app.externalEndpoints.length > 0 &&
      app.backgroundDataMb24h >= 20
    ) {
      culpritSet.add(app.packageName);
      reasonsPlain.push({
        id: `rc-hidden-chan-${app.packageName}`,
        simpleTitle: `App escondido "${app.appName}" enviando dados em segredo`,
        simpleExplanation:
          `Ele não aparece na lista normal de aplicativos do celular, mas já gastou ${app.backgroundDataMb24h.toFixed(0)} MB se comunicando com um endereço externo.`,
        technicalDetail: `Sem ícone no lançador + ${app.backgroundDataMb24h.toFixed(1)} MB em 2º plano para ${app.externalEndpoints.join(', ')}`,
        packageName: app.packageName,
        severity: 'Crítico',
      });
    }
  }

  // 3. Wireless or USB ADB debugging enabled
  if (env.adbWifiEnabled) {
    reasonsPlain.push({
      id: 'rc-adb-wifi',
      simpleTitle: 'Comando à distância pelo Wi-Fi (Depuração sem fio) está ligado',
      simpleExplanation:
        'Com essa opção ligada, um computador na mesma rede Wi-Fi consegue mandar comandos e mexer no seu aparelho sem cabo.',
      technicalDetail: 'Settings.Global.adb_wifi_enabled == 1 (porta TCP ADB ativa)',
      severity: 'Alto',
    });
  }

  if (env.adbUsbEnabled) {
    reasonsPlain.push({
      id: 'rc-adb-usb',
      simpleTitle: 'Depuração por cabo USB ligada nas Opções do Desenvolvedor',
      simpleExplanation:
        'Se alguém conectar seu celular em um computador por cabo, consegue instalar apps escondidos ou enviar comandos técnicos.',
      technicalDetail: 'Settings.Global.ADB_ENABLED == 1',
      severity: 'Moderado',
    });
  }

  const culpritPackages = Array.from(culpritSet);

  const networkOrigins: RemoteOriginRecord[] = env.activeConnections.map((conn) => {
    const app = appByPkg.get(conn.packageName);
    const isQuarantined =
      env.vpnFirewallActive && env.quarantinedPackages.includes(conn.packageName);
    const isSuspended =
      env.isDeviceOwnerMode && env.suspendedPackages.includes(conn.packageName);

    return {
      id: conn.id,
      packageName: conn.packageName,
      appName: conn.appName,
      installerDescriptionPlain: app
        ? describeInstallerPlain(app.installerSource)
        : 'Origem desconhecida',
      destinationIp: conn.destinationIp,
      destinationDomain: conn.destinationDomain,
      port: conn.port,
      networkType: conn.networkType,
      isQuarantined,
      isSuspended,
      sha256: app?.sha256 ?? 'indisponível',
      observedAt: conn.observedAt,
    };
  });

  const allSuspectsQuarantined =
    culpritPackages.length > 0 &&
    env.vpnFirewallActive &&
    culpritPackages.every((pkg) => env.quarantinedPackages.includes(pkg));

  const hasUncutActiveChannel =
    reasonsPlain.some(
      (r) =>
        r.severity === 'Crítico' &&
        (!r.packageName ||
          !(env.vpnFirewallActive && env.quarantinedPackages.includes(r.packageName)))
    ) ||
    networkOrigins.some((o) => !o.isQuarantined && !o.isSuspended) ||
    env.adbWifiEnabled;

  const isBeingManipulated = reasonsPlain.length > 0;

  let statusTitlePlain = 'Tudo limpo: nenhum sinal de controle remoto ativo';
  let statusSummaryPlain =
    'Não encontramos tela sendo transmitida, comando por Wi-Fi nem aplicativos escondidos controlando seus toques.';

  if (isBeingManipulated && allSuspectsQuarantined && !env.adbWifiEnabled) {
    statusTitlePlain = 'Internet do aplicativo suspeito cortada — finalize a remoção com segurança';
    statusSummaryPlain =
      'O Firewall do VigiaGuard bloqueou toda a internet do aplicativo suspeito para derrubar o invasor. Se ele ainda tentar fechar a tela localmente, use o Modo de Segurança abaixo.';
  } else if (isBeingManipulated) {
    statusTitlePlain = 'Atenção: há sinais de que outra pessoa pode estar mexendo neste celular';
    statusSummaryPlain =
      'Encontramos transmissões de tela ou permissões que permitem controlar botões à distância. Corte a internet do aplicativo suspeito agora e salve as provas antes de apagá-lo.';
  }

  return {
    isBeingManipulated,
    hasUncutActiveChannel,
    allSuspectsQuarantined,
    statusTitlePlain,
    statusSummaryPlain,
    culpritPackages,
    reasonsPlain,
    networkOrigins,
  };
}

export function assessRootStatus(
  rootEnv: RootEnvironmentSnapshot,
  apps: InstalledAppRecord[]
): RootAssessment {
  const signalsFound: RootSignalPlain[] = [];

  if (rootEnv.suBinaryPathsFound.length > 0) {
    signalsFound.push({
      id: 'root-su-bin',
      simpleTitle: 'Programa de "chave mestra" (su) encontrado no aparelho',
      simpleExplanation:
        'Encontramos um arquivo escondido que libera acesso total ao sistema, o que não existe em celulares originais de fábrica.',
      technicalDetail: `Binários su detectados: ${rootEnv.suBinaryPathsFound.join(', ')}`,
    });
  }

  const installedManagers = new Set(rootEnv.rootManagerPackages);
  for (const app of apps) {
    if (
      KNOWN_ROOT_MANAGERS.some((m) => app.packageName.toLowerCase().includes(m)) ||
      app.appName.toLowerCase().includes('magisk') ||
      app.appName.toLowerCase().includes('supersu')
    ) {
      installedManagers.add(app.packageName);
    }
  }

  if (installedManagers.size > 0) {
    signalsFound.push({
      id: 'root-manager-app',
      simpleTitle: 'Aplicativo controlador de Root instalado',
      simpleExplanation:
        'Existe um aplicativo usado para dar superpoderes escondidos a outros apps no celular.',
      technicalDetail: `Pacotes detectados: ${Array.from(installedManagers).join(', ')}`,
    });
  }

  if (rootEnv.buildTags === 'test-keys') {
    signalsFound.push({
      id: 'root-test-keys',
      simpleTitle: 'Sistema com assinatura de teste (não oficial)',
      simpleExplanation:
        'A versão do Android deste aparelho não está usando a assinatura oficial fechada da fabricante.',
      technicalDetail: 'android.os.Build.TAGS == "test-keys"',
    });
  }

  if (rootEnv.bootloaderUnlocked) {
    signalsFound.push({
      id: 'root-bootloader',
      simpleTitle: 'Trava inicial de fábrica (Bootloader) destravada',
      simpleExplanation:
        'A trava de proteção que impede trocar o sistema do celular está aberta.',
      technicalDetail: 'ro.boot.flash.locked == 0 / Bootloader unlocked',
    });
  }

  if (rootEnv.systemPartitionWritable) {
    signalsFound.push({
      id: 'root-rw-system',
      simpleTitle: 'Pasta protegida do sistema liberada para alteração',
      simpleExplanation:
        'A área do sistema que deveria ser só leitura está permitindo gravação de arquivos.',
      technicalDetail: 'Partição /system montada como leitura e escrita (rw)',
    });
  }

  const isRooted = signalsFound.length > 0;

  return {
    isRooted,
    statusTitlePlain: isRooted
      ? 'Atenção: encontramos sinais de Root (chave mestra aberta)'
      : 'Aparelho original e travado (sem sinais de Root)',
    statusSummaryPlain: isRooted
      ? 'O sistema deste celular foi modificado além das travas normais de fábrica. Isso permite que aplicativos maliciosos se escondam e ignorem proteções comuns.'
      : 'Não encontramos arquivos de chave mestra (su), aplicativos de Root nem alterações na trava original da fabricante.',
    signalsFound,
    cannotDisableAutomaticallyReason:
      'Por que o VigiaGuard não desativa o Root em um clique: o Root não é uma opção comum como Wi-Fi; ele altera arquivos profundos da inicialização do aparelho, que nenhum aplicativo normal tem autorização do Android para reescrever.',
    recoveryStepsPlain: [
      'Salve suas fotos, vídeos e contatos importantes em um local seguro (nuvem ou computador).',
      'Se você encontrar um aplicativo chamado "Magisk" ou "SuperSU" instalado, abra-o e procure a opção "Desinstalar > Restaurar imagens originais".',
      'Para garantir 100% que nenhuma porta escondida sobrou no aparelho, peça a reinstalação do sistema original de fábrica (assistência técnica autorizada ou programa oficial da fabricante no computador).',
      'Depois de restaurar o aparelho, troque suas senhas de banco, e-mail e WhatsApp.',
    ],
  };
}

export function buildForensicDossierText(params: {
  generatedAt: string;
  deviceModel: string;
  androidVersion: string;
  apps: ScoredAppReport[];
  env: DeviceRemoteEnvironment;
  assessment: RemoteControlAssessment;
  rootStatus?: RootAssessment;
}): Omit<ForensicDossierReport, 'integritySha256'> {
  const { generatedAt, deviceModel, androidVersion, apps, env, assessment, rootStatus } = params;
  const culpritApps = apps.filter((a) => assessment.culpritPackages.includes(a.packageName));

  const lines: string[] = [
    '====================================================================',
    'VIGIAGUARD - DOSSIÊ TÉCNICO DE EVIDÊNCIAS DE CONTROLE REMOTO',
    '====================================================================',
    `Data/Hora da geração: ${generatedAt}`,
    `Aparelho analisado: ${deviceModel} (Android ${androidVersion})`,
    `Diagnóstico geral: ${assessment.statusTitlePlain}`,
    `Integridade de fábrica (Root): ${rootStatus ? rootStatus.statusTitlePlain : 'Não avaliado'}`,
    `Firewall Local (VpnService) ativo: ${env.vpnFirewallActive ? 'SIM' : 'NÃO'}`,
    `Depuração ADB Wi-Fi ativa: ${env.adbWifiEnabled ? 'SIM' : 'NÃO'}`,
    `Depuração ADB USB ativa: ${env.adbUsbEnabled ? 'SIM' : 'NÃO'}`,
    '',
    '1. SINAIS DE MANIPULAÇÃO IDENTIFICADOS',
    '--------------------------------------------------------------------',
  ];

  if (assessment.reasonsPlain.length === 0) {
    lines.push('- Nenhum sinal de controle remoto ativo no momento da coleta.');
  } else {
    for (const reason of assessment.reasonsPlain) {
      lines.push(`- [${reason.severity}] ${reason.simpleTitle}`);
      lines.push(`  Explicação: ${reason.simpleExplanation}`);
      lines.push(`  Evidência técnica: ${reason.technicalDetail}`);
    }
  }

  lines.push('');
  lines.push('2. APLICATIVOS ENVOLVIDOS E ORIGEM DE INSTALAÇÃO');
  lines.push('--------------------------------------------------------------------');
  if (culpritApps.length === 0) {
    lines.push('- Nenhum pacote suspeito de controle remoto vinculado.');
  } else {
    for (const app of culpritApps) {
      lines.push(`- Nome: ${app.appName}`);
      lines.push(`  Pacote (ID): ${app.packageName}`);
      lines.push(`  Origem da instalação: ${app.installerSource}`);
      lines.push(`  Instalado em: ${app.installedAt}`);
      lines.push(`  Pasta do APK: ${app.installPaths.sourceDir}`);
      lines.push(`  Hash SHA-256 do certificado/APK: ${app.sha256}`);
      lines.push(`  Risco calculado: ${app.riskLevel} (${app.riskScore}/100)`);
      lines.push(`  Acessibilidade: ${app.isAccessibilityEnabled ? 'ATIVA' : 'Inativa'} | Device Admin: ${app.isDeviceAdminActive ? 'ATIVO' : 'Inativo'}`);
    }
  }

  lines.push('');
  lines.push('3. DESTINOS DE REDE OBSERVADOS (IP / PORTA / DOMÍNIO)');
  lines.push('--------------------------------------------------------------------');
  if (assessment.networkOrigins.length === 0) {
    lines.push('- Nenhuma conexão ativa suspeita registrada.');
  } else {
    for (const net of assessment.networkOrigins) {
      lines.push(
        `- ${net.appName} (${net.packageName}) -> ${net.destinationIp}:${net.port}` +
          (net.destinationDomain ? ` (${net.destinationDomain})` : '') +
          ` | Tipo: ${net.networkType} | Bloqueado por VPN: ${net.isQuarantined ? 'SIM' : 'NÃO'} | Horário: ${net.observedAt}`
      );
    }
  }

  lines.push('');
  lines.push('4. OBSERVAÇÃO LEGAL PARA IDENTIFICAÇÃO DE AUTORIA');
  lines.push('--------------------------------------------------------------------');
  lines.push(
    'Um aplicativo no celular registra o pacote, o hash do arquivo e o IP/domínio de destino.'
  );
  lines.push(
    'Para identificar o titular da conexão (nome/CPF/endereço), apresente este relatório e os IPs listados acima à autoridade policial (Delegacia de Crimes Cibernéticos) para requisição judicial junto ao provedor de internet.'
  );

  return {
    generatedAt,
    deviceModel,
    androidVersion,
    plainTextReport: lines.join('\n'),
  };
}
