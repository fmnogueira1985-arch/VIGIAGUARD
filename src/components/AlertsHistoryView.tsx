import React, { useMemo, useState } from 'react';
import { Check, CheckCircle2 } from 'lucide-react';
import type { RiskLevel, SecurityAlert } from '../engine/types';
import { formatDateTimeBr, RiskStatusInline } from './shared';

interface AlertsHistoryViewProps {
  alerts: SecurityAlert[];
  onAcknowledge: (id: string) => void;
  onInspectApp: (packageName: string) => void;
}

export function AlertsHistoryView({
  alerts,
  onAcknowledge,
  onInspectApp,
}: AlertsHistoryViewProps) {
  const [severityFilter, setSeverityFilter] = useState<'Todos' | RiskLevel>('Todos');
  const [onlyPending, setOnlyPending] = useState(false);

  const filtered = useMemo(() => {
    return alerts.filter((a) => {
      if (severityFilter !== 'Todos' && a.severity !== severityFilter) return false;
      if (onlyPending && a.acknowledged) return false;
      return true;
    });
  }, [alerts, severityFilter, onlyPending]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200 rounded-xl p-4">
        <div
          role="group"
          aria-label="Filtrar alertas por severidade"
          className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
        >
          {(['Todos', 'Crítico', 'Alto', 'Moderado'] as const).map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setSeverityFilter(lvl)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                severityFilter === lvl
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={onlyPending}
            onChange={(e) => setOnlyPending(e.target.checked)}
            className="rounded border-slate-300"
          />
          <span>Somente alertas não confirmados</span>
        </label>
      </div>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            Registro Cronológico de Alertas
          </h2>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {filtered.length} alerta(s)
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Nenhum alerta encontrado para o filtro selecionado.
          </div>
        ) : (
          <ul className="divide-y divide-slate-200">
            {filtered.map((alert) => (
              <li key={alert.id} className="p-5 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <h3 className="text-sm font-semibold text-slate-900">
                      {alert.title}
                    </h3>
                    <RiskStatusInline level={alert.severity} />
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    {formatDateTimeBr(alert.timestamp)}
                  </span>
                </div>

                <p className="text-sm text-slate-700">{alert.description}</p>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="text-xs font-mono text-slate-500">
                    <span>{alert.appName}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{alert.evidence}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onInspectApp(alert.packageName)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                    >
                      Inspecionar Pacote
                    </button>
                    {alert.acknowledged ? (
                      <span className="inline-flex items-center gap-1 text-xs text-emerald-700 font-medium px-2">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Confirmado</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onAcknowledge(alert.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Confirmar Leitura</span>
                      </button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
