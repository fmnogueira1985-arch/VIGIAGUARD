import React from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Info,
  ShieldAlert,
} from 'lucide-react';
import type { RiskLevel } from '../engine/types';

export type NavSectionId =
  | 'dashboard'
  | 'remotecontrol'
  | 'shielding'
  | 'apps'
  | 'permissions'
  | 'alerts'
  | 'activity'
  | 'recommendations'
  | 'remote'
  | 'settings'
  | 'blueprint';

export function formatDateTimeBr(iso: string): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function getRiskTextClasses(level: RiskLevel): string {
  switch (level) {
    case 'Crítico':
      return 'text-red-700 font-semibold';
    case 'Alto':
      return 'text-amber-700 font-semibold';
    case 'Moderado':
      return 'text-blue-700 font-medium';
    case 'Baixo':
      return 'text-emerald-700 font-medium';
  }
}

export function RiskStatusInline({
  level,
  score,
}: {
  level: RiskLevel;
  score?: number;
}) {
  const Icon =
    level === 'Crítico'
      ? AlertOctagon
      : level === 'Alto'
        ? ShieldAlert
        : level === 'Moderado'
          ? AlertTriangle
          : CheckCircle2;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs ${getRiskTextClasses(level)}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{level}</span>
      {typeof score === 'number' && (
        <span className="font-mono tabular-nums text-slate-500 font-normal">
          ({score}/100)
        </span>
      )}
    </span>
  );
}

export function AndroidLimitationNotice({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-3 p-4 bg-slate-100/80 border border-slate-200 rounded-lg text-sm text-slate-700">
      <Info className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" aria-hidden="true" />
      <p className="leading-relaxed">{text}</p>
    </div>
  );
}
