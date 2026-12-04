import React, { useMemo, useState } from 'react';
import { SENSITIVE_PERMISSIONS } from '../engine/riskScorer';
import type { ScoredAppReport } from '../engine/types';
import { RiskStatusInline } from './shared';

interface PermissionsReportViewProps {
  apps: ScoredAppReport[];
  onInspectApp: (packageName: string) => void;
}

export function PermissionsReportView({ apps, onInspectApp }: PermissionsReportViewProps) {
  const [selectedPermission, setSelectedPermission] = useState<string>('ALL');

  const permissionBreakdown = useMemo(() => {
    return SENSITIVE_PERMISSIONS.map((spec) => {
      const holders = apps.filter((app) => {
        if (
          spec.permission === 'android.permission.BIND_ACCESSIBILITY_SERVICE' &&
          app.isAccessibilityEnabled
        ) {
          return true;
        }
        if (
          spec.permission === 'android.permission.BIND_DEVICE_ADMIN' &&
          app.isDeviceAdminActive
        ) {
          return true;
        }
        if (
          spec.permission === 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE' &&
          app.isNotificationListenerActive
        ) {
          return true;
        }
        if (
          spec.permission === 'android.permission.SYSTEM_ALERT_WINDOW' &&
          app.canDrawOverlays
        ) {
          return true;
        }
        return app.permissions.includes(spec.permission);
      });
      return {
        ...spec,
        holders,
      };
    });
  }, [apps]);

  const visiblePermissions = useMemo(() => {
    if (selectedPermission === 'ALL') return permissionBreakdown;
    return permissionBreakdown.filter((p) => p.permission === selectedPermission);
  }, [permissionBreakdown, selectedPermission]);

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Auditoria de Permissões Sensíveis
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Mapeamento de privilégios críticos declarados ou ativos no dispositivo
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="perm-filter" className="text-xs font-medium text-slate-600">
              Filtrar permissão:
            </label>
            <select
              id="perm-filter"
              value={selectedPermission}
              onChange={(e) => setSelectedPermission(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900"
            >
              <option value="ALL">Todas as permissões monitoradas</option>
              {SENSITIVE_PERMISSIONS.map((spec) => (
                <option key={spec.permission} value={spec.permission}>
                  {spec.labelPt}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <div className="space-y-4">
        {visiblePermissions.map((item) => (
          <section
            key={item.permission}
            className="bg-white border border-slate-200 rounded-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    {item.labelPt}
                  </h3>
                  <span className="text-xs font-mono text-slate-500">
                    {item.permission}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1">{item.reasonPt}</p>
              </div>
              <span className="text-xs font-mono tabular-nums font-medium text-slate-700 shrink-0">
                {item.holders.length} aplicativo(s)
              </span>
            </div>

            {item.holders.length === 0 ? (
              <p className="px-5 py-4 text-xs text-slate-500">
                Nenhum aplicativo analisado possui esta permissão concedida.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-5 font-medium">Aplicativo</th>
                      <th className="py-2.5 px-4 font-medium">Pacote</th>
                      <th className="py-2.5 px-4 font-medium">Origem</th>
                      <th className="py-2.5 px-4 font-medium">Risco</th>
                      <th className="py-2.5 px-5 font-medium text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {item.holders.map((app) => (
                      <tr key={app.packageName} className="hover:bg-slate-50/70">
                        <td className="py-3 px-5 font-medium text-slate-900">
                          {app.appName}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600">
                          {app.packageName}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600">
                          {app.installerSource}
                        </td>
                        <td className="py-3 px-4">
                          <RiskStatusInline level={app.riskLevel} score={app.riskScore} />
                        </td>
                        <td className="py-3 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => onInspectApp(app.packageName)}
                            className="text-xs font-medium text-slate-900 underline hover:text-slate-700 whitespace-nowrap"
                          >
                            Ver evidências
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
