import React from 'react';
import { CheckCircle2, Circle, LifeBuoy } from 'lucide-react';
import type { RecommendationItem } from '../engine/types';

interface RecommendationsViewProps {
  recommendations: RecommendationItem[];
  onToggleComplete: (id: string) => void;
  onInspectApp: (packageName: string) => void;
}

export function RecommendationsView({
  recommendations,
  onToggleComplete,
  onInspectApp,
}: RecommendationsViewProps) {
  const completedCount = recommendations.filter((r) => r.completed).length;

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Plano Guiado de Contenção e Recuperação
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Passos objetivos respeitando os fluxos oficiais de segurança do Android
          </p>
        </div>
        <span className="text-sm font-mono tabular-nums font-semibold text-slate-900">
          {completedCount} / {recommendations.length} concluídas
        </span>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
        {recommendations.map((rec) => (
          <div
            key={rec.id}
            className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
          >
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span
                  className={
                    rec.priority === 'Crítica'
                      ? 'font-semibold text-red-700'
                      : rec.priority === 'Alta'
                        ? 'font-semibold text-amber-700'
                        : 'font-medium text-blue-700'
                  }
                >
                  Prioridade {rec.priority}
                </span>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span className="text-slate-500 font-mono">{rec.androidPath}</span>
              </div>

              <h3
                className={`text-sm font-semibold ${
                  rec.completed ? 'line-through text-slate-400' : 'text-slate-900'
                }`}
              >
                {rec.title}
              </h3>

              <p className="text-sm text-slate-600 leading-relaxed">
                {rec.description}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {rec.targetPackage && (
                <button
                  type="button"
                  onClick={() => onInspectApp(rec.targetPackage!)}
                  className="px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                >
                  Ver App
                </button>
              )}
              <button
                type="button"
                onClick={() => onToggleComplete(rec.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                  rec.completed
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                    : 'bg-slate-900 border-slate-900 text-white hover:bg-slate-800'
                }`}
              >
                {rec.completed ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Concluído</span>
                  </>
                ) : (
                  <>
                    <Circle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Marcar Feito</span>
                  </>
                )}
              </button>
            </div>
          </div>
        ))}
      </section>

      {/* Android Safe Mode & Recovery Playbook */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <LifeBuoy className="w-5 h-5 text-slate-800" aria-hidden="true" />
          <h3 className="text-base font-semibold text-slate-900">
            Procedimento de Emergência: Modo de Segurança do Android
          </h3>
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">
          Use o Modo de Segurança caso um aplicativo espião utilize o Serviço de Acessibilidade para fechar a tela de Configurações ou impedir que você desative o Administrador do Dispositivo.
        </p>

        <ol className="list-decimal list-inside space-y-2 text-sm text-slate-700">
          <li>
            Pressione e segure o botão físico de <strong>Ligar/Desligar</strong> até aparecer o menu de energia na tela.
          </li>
          <li>
            Toque e <strong>mantenha pressionada</strong> a opção <strong>Desligar</strong> (ou Reiniciar) por 3 segundos até surgir o aviso <em>&quot;Reiniciar no modo de segurança&quot;</em>.
          </li>
          <li>
            Confirme em <strong>OK</strong>. O aparelho iniciará com o rótulo <em>&quot;Modo de segurança&quot;</em> no canto inferior — nenhum app de terceiro será executado.
          </li>
          <li>
            Acesse <strong>Configurações &gt; Segurança &gt; Apps de administração</strong>, desative o app suspeito e desinstale-o em seguida.
          </li>
          <li>
            Reinicie o celular normalmente, reative o <strong>Google Play Protect</strong> e altere as senhas da sua Conta Google e bancos a partir de um dispositivo limpo.
          </li>
        </ol>
      </section>
    </div>
  );
}
