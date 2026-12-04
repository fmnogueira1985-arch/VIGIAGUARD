import React, { useMemo, useState } from 'react';
import type { ActivityTelemetry } from '../engine/types';
import {
  AndroidLimitationNotice,
  formatDateTimeBr,
  RiskStatusInline,
} from './shared';

interface ActivityMonitorViewProps {
  activities: ActivityTelemetry[];
  onInspectApp: (packageName: string) => void;
}

const EVENT_LABELS: Record<ActivityTelemetry['eventType'], string> = {
  microfone: 'Microfone (AppOps)',
  camera: 'Câmera (AppOps)',
  localizacao_bg: 'Localização 2º Plano',
  bateria: 'Consumo de Bateria',
  dados_bg: 'Tráfego de Dados',
  servico_persistente: 'Serviço Persistente',
  config_seguranca: 'Configuração de Segurança',
};

export function ActivityMonitorView({
  activities,
  onInspectApp,
}: ActivityMonitorViewProps) {
  const [onlyBackground, setOnlyBackground] = useState(false);

  const visible = useMemo(() => {
    return activities.filter((a) => (!onlyBackground ? true : a.inBackground));
  }, [activities, onlyBackground]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200 rounded-xl p-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Telemetria de Sensores, Bateria e Rede
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Eventos obtidos via AppOpsManager, UsageStatsManager e NetworkStatsManager
          </p>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={onlyBackground}
            onChange={(e) => setOnlyBackground(e.target.checked)}
            className="rounded border-slate-300"
          />
          <span>Somente execuções em segundo plano</span>
        </label>
      </div>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-5 font-medium">Data / Hora</th>
                <th className="py-3 px-4 font-medium">Tipo de Evento</th>
                <th className="py-3 px-4 font-medium">Aplicativo</th>
                <th className="py-3 px-4 font-medium">Métrica</th>
                <th className="py-3 px-4 font-medium">Contexto</th>
                <th className="py-3 px-4 font-medium">Risco</th>
                <th className="py-3 px-5 font-medium text-right">Detalhe</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {visible.map((ev) => (
                <tr key={ev.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-5 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                    {formatDateTimeBr(ev.timestamp)}
                  </td>
                  <td className="py-3.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                    {EVENT_LABELS[ev.eventType]}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="font-medium text-slate-900">{ev.appName}</div>
                    <div className="font-mono text-[11px] text-slate-500">
                      {ev.packageName}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 font-mono tabular-nums text-slate-800 whitespace-nowrap">
                    {ev.metricValue}
                  </td>
                  <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                    {ev.inBackground ? 'Segundo plano' : 'Primeiro plano'}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <RiskStatusInline level={ev.riskLevel} />
                  </td>
                  <td className="py-3.5 px-5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onInspectApp(ev.packageName)}
                      className="text-xs font-medium text-slate-900 underline hover:text-slate-700"
                    >
                      Inspecionar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <AndroidLimitationNotice text="Nota técnica Android: a inspeção detalhada de consumo por pacote exige que o usuário conceda Acesso de Uso (PACKAGE_USAGE_STATS) nas Configurações. A análise de destinos externos sem root é realizada via metadados DNS de uma VpnService local opcional, sem interceptar conteúdo TLS de outros apps." />
    </div>
  );
}
