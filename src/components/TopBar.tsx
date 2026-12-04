import React from 'react';
import { Menu, RefreshCw, ShieldCheck } from 'lucide-react';
import type { NavSectionId } from './shared';

interface TopBarProps {
  activeSection: NavSectionId;
  deviceModel: string;
  scanningMode: 'quick' | 'full' | null;
  onRunQuickScan: () => void;
  onRunFullScan: () => void;
  onOpenMobileMenu: () => void;
}

const SECTION_TITLES: Record<NavSectionId, string> = {
  dashboard: 'Painel Principal de Segurança',
  remotecontrol: 'Alguém Está Mexendo no Celular?',
  shielding: 'Blindagem do VigiaGuard',
  apps: 'Aplicativos Suspeitos',
  permissions: 'Relatório de Permissões',
  alerts: 'Histórico de Alertas',
  activity: 'Monitoramento de Atividades',
  recommendations: 'Central de Recomendações',
  remote: 'Painel Remoto Seguro',
  settings: 'Configurações de Segurança',
  blueprint: 'Arquitetura e Código Android',
};

export function TopBar({
  activeSection,
  deviceModel,
  scanningMode,
  onRunQuickScan,
  onRunFullScan,
  onOpenMobileMenu,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-20 flex items-center justify-between gap-2 sm:gap-8 h-16 px-4 sm:px-6 bg-white border-b border-slate-200">
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Abrir menu lateral"
          className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 -ml-1 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg shrink-0"
        >
          <Menu className="w-4 h-4" aria-hidden="true" />
          <span>Menu</span>
        </button>
        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="hidden md:inline text-slate-400 truncate max-w-[180px]">
            {deviceModel}
          </span>
          <span className="hidden md:inline text-slate-300" aria-hidden="true">
            /
          </span>
          <h1 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
            {SECTION_TITLES[activeSection]}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onRunQuickScan}
          disabled={scanningMode !== null}
          className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw
            className={`w-4 h-4 ${scanningMode === 'quick' ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>{scanningMode === 'quick' ? 'Verificando...' : 'Análise Rápida'}</span>
        </button>

        <button
          type="button"
          onClick={onRunFullScan}
          disabled={scanningMode !== null}
          className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-2 text-xs sm:text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
        >
          <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="sm:hidden">{scanningMode === 'full' ? 'Analisando...' : 'Analisar'}</span>
          <span className="hidden sm:inline">
            {scanningMode === 'full' ? 'Analisando...' : 'Análise Completa'}
          </span>
        </button>
      </div>
    </header>
  );
}
