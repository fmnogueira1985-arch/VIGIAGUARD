import React from 'react';
import {
  Activity,
  Bell,
  BookOpen,
  KeyRound,
  LayoutDashboard,
  Lock,
  Radio,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import type { NavSectionId } from './shared';

interface SidebarNavProps {
  activeSection: NavSectionId;
  onSelectSection: (id: NavSectionId) => void;
  criticalCount: number;
  remoteControlIssueCount: number;
  unacknowledgedAlerts: number;
  pendingRecommendations: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavItem {
  id: NavSectionId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  count?: number;
}

export function SidebarNav({
  activeSection,
  onSelectSection,
  criticalCount,
  remoteControlIssueCount,
  unacknowledgedAlerts,
  pendingRecommendations,
  mobileOpen,
  onCloseMobile,
}: SidebarNavProps) {
  const primaryItems: NavItem[] = [
    { id: 'dashboard', label: 'Painel Principal', icon: LayoutDashboard },
    {
      id: 'remotecontrol',
      label: 'Controle Remoto?',
      icon: Smartphone,
      count: remoteControlIssueCount,
    },
    {
      id: 'shielding',
      label: 'Blindagem do App',
      icon: ShieldCheck,
    },
    {
      id: 'apps',
      label: 'Aplicativos Suspeitos',
      icon: ShieldAlert,
      count: criticalCount,
    },
    { id: 'permissions', label: 'Relatório de Permissões', icon: KeyRound },
    {
      id: 'alerts',
      label: 'Histórico de Alertas',
      icon: Bell,
      count: unacknowledgedAlerts,
    },
    { id: 'activity', label: 'Monitoramento de Atividades', icon: Activity },
    {
      id: 'recommendations',
      label: 'Central de Recomendações',
      icon: Lock,
      count: pendingRecommendations,
    },
  ];

  const systemItems: NavItem[] = [
    { id: 'remote', label: 'Painel Remoto Seguro', icon: Radio },
    { id: 'settings', label: 'Configurações de Segurança', icon: Settings },
    { id: 'blueprint', label: 'Projeto Android & Kotlin', icon: BookOpen },
  ];

  const handleNav = (id: NavSectionId) => {
    onSelectSection(id);
    onCloseMobile();
  };

  const navContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-[280px]">
      <div className="flex items-center justify-between px-5 h-16 border-b border-slate-200 shrink-0">
        <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
          VigiaGuard
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Fechar menu de navegação"
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav aria-label="Navegação principal" className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        <div>
          <p className="px-3 mb-2 text-xs font-medium text-slate-400">
            Detecção e Resposta
          </p>
          <ul className="space-y-1">
            {primaryItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleNav(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm rounded-lg transition-colors text-left ${
                      isActive
                        ? 'bg-slate-900 text-white font-medium'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {typeof item.count === 'number' && item.count > 0 && (
                      <span
                        className={`text-xs font-mono tabular-nums shrink-0 ${
                          isActive ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {item.count}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="pt-4 border-t border-slate-200">
          <p className="px-3 mb-2 text-xs font-medium text-slate-400">
            Remoto e Engenharia
          </p>
          <ul className="space-y-1">
            {systemItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleNav(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm rounded-lg transition-colors text-left ${
                      isActive
                        ? 'bg-slate-900 text-white font-medium'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </nav>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0 sticky top-0 h-screen">{navContent}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-50 h-full">{navContent}</div>
        </div>
      )}
    </>
  );
}
