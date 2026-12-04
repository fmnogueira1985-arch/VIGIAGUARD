import React, { useEffect, useState } from 'react';
import { Check, Code2, Copy, Download } from 'lucide-react';
import { ANDROID_DELIVERABLE_SECTIONS } from '../data/architectureDocs';
import {
  downloadAndroidProjectZip,
  downloadFullProjectZip,
} from '../utils/downloadAndroidZip';

interface AndroidSourceFile {
  path: string;
  language: string;
  content: string;
}

export function AndroidBlueprintView() {
  const [sources, setSources] = useState<AndroidSourceFile[]>([]);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [loadingSources, setLoadingSources] = useState(true);
  const [copied, setCopied] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [zipFeedback, setZipFeedback] = useState<{ ok: boolean; message: string } | null>(
    null
  );
  const [workflowYaml, setWorkflowYaml] = useState<string>('');
  const [copiedWorkflow, setCopiedWorkflow] = useState(false);

  const handleDownloadAllZip = async (mode: 'android' | 'full') => {
    setDownloadingZip(true);
    setZipFeedback(null);
    try {
      const result =
        mode === 'full'
          ? await downloadFullProjectZip()
          : await downloadAndroidProjectZip();
      setZipFeedback(result);
    } finally {
      setDownloadingZip(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch('/api/android-sources')
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        const files = (data.files || []) as AndroidSourceFile[];
        setSources(files);
        if (files.length > 0) {
          setSelectedPath(files[0].path);
        }
      })
      .finally(() => {
        if (active) setLoadingSources(false);
      });

    fetch('/api/github-workflow')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data?.content) return;
        setWorkflowYaml(data.content as string);
      })
      .catch(() => {
        // Opcional: segue normalmente se indisponível
      });

    return () => {
      active = false;
    };
  }, []);

  const selectedFile = sources.find((f) => f.path === selectedPath) || null;

  const handleCopy = async () => {
    if (!selectedFile) return;
    await navigator.clipboard.writeText(selectedFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleCopyWorkflow = async () => {
    if (!workflowYaml) return;
    await navigator.clipboard.writeText(workflowYaml);
    setCopiedWorkflow(true);
    setTimeout(() => setCopiedWorkflow(false), 2000);
  };

  const handleDownload = () => {
    if (!selectedFile) return;
    const blob = new Blob([selectedFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = selectedFile.path.split('/').pop() || 'source.kt';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      {/* Architecture & Limitations Overview (Sections 1-8 and 10) */}
      <section className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-slate-900">
                Especificação Técnica e Projeto Android Completo (Kotlin + Jetpack Compose)
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">
                Para gerar o arquivo instalável (<code className="font-mono font-semibold">.apk</code>) na nuvem pelo GitHub sem instalar o Android Studio, clique em <strong>Baixar Tudo (Site + Android .zip)</strong> (já inclui a automação <code className="font-mono">.github/workflows/build-apk.yml</code>).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                disabled={downloadingZip}
                onClick={() => void handleDownloadAllZip('full')}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap transition-colors"
              >
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {downloadingZip ? 'Gerando .zip...' : 'Baixar Tudo (Site + Android .zip)'}
                </span>
              </button>
              <button
                type="button"
                disabled={downloadingZip}
                onClick={() => void handleDownloadAllZip('android')}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 text-xs sm:text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap transition-colors"
              >
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Baixar Só Android Studio (.zip)</span>
              </button>
            </div>
          </div>
          {zipFeedback && (
            <p
              role="status"
              className={`text-xs font-medium ${
                zipFeedback.ok ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              {zipFeedback.message}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Opção Recomendada (Sem Android Studio): Gerar o APK grátis no GitHub
              </h3>
              {workflowYaml && (
                <button
                  type="button"
                  onClick={() => void handleCopyWorkflow()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
                >
                  {copiedWorkflow ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                      <span>Automação copiada</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copiar automação (.yml)</span>
                    </>
                  )}
                </button>
              )}
            </div>
            <ol className="list-decimal list-inside text-sm text-slate-700 space-y-1.5 leading-relaxed">
              <li>
                Baixe <strong>Baixar Tudo (Site + Android .zip)</strong> e extraia o arquivo <code className="font-mono">vigiaguard-projeto-completo.zip</code> no seu computador.
              </li>
              <li>
                Crie uma conta gratuita no <strong>github.com</strong>, clique no <strong>+</strong> no topo → <strong>New repository</strong>, dê o nome <code className="font-mono">vigiaguard</code> e clique em <strong>Create repository</strong>.
              </li>
              <li>
                Clique em <strong>uploading an existing file</strong> e arraste <strong>tudo o que está dentro</strong> da pasta <code className="font-mono">vigiaguard</code> extraída (mostre pastas ocultas para incluir a pasta <code className="font-mono">.github</code>) e clique em <strong>Commit changes</strong>.
              </li>
              <li>
                Entre na aba <strong>Actions</strong> do GitHub, clique em <strong>Gerar APK Android (VigiaGuard)</strong> → <strong>Run workflow</strong> e aguarde o sinal verde (3 a 5 min).
              </li>
              <li>
                Role até <strong>Artifacts</strong> no final da página, baixe <code className="font-mono">vigiaguard-android-apk</code>, passe o arquivo <code className="font-mono">app-debug.apk</code> para o celular e toque nele para instalar.
              </li>
            </ol>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900">
              Opção Alternativa: Compilar no computador com Android Studio
            </h3>
            <ol className="list-decimal list-inside text-sm text-slate-700 space-y-1.5 leading-relaxed">
              <li>
                <strong>Extraia o arquivo baixado:</strong> clique com o botão direito em <code className="font-mono">android-app-vigiaguard.zip</code> no computador e escolha <strong>Extrair tudo</strong>. Vai surgir a pasta <strong>android-app</strong>.
              </li>
              <li>
                <strong>Abra no Android Studio:</strong> instale o programa gratuito Android Studio no computador, clique em <strong>Open</strong> (Abrir) e selecione a pasta <strong>android-app</strong>. Aguarde a barra lá embaixo terminar de carregar.
              </li>
              <li>
                <strong>Ligue a Depuração USB no celular:</strong> vá em <em>Configurações → Sobre o telefone</em> e toque 7 vezes em <em>Número da versão</em>; depois abra <em>Opções do desenvolvedor</em> e ligue <em>Depuração USB</em>.
              </li>
              <li>
                <strong>Instale no celular:</strong> conecte o cabo USB (aceite na tela do celular) e clique no botão verde <strong>▶ (Play)</strong> no topo do Android Studio — ou clique em <em>Build → Build APK(s)</em> para gerar o arquivo <code className="font-mono">.apk</code>. Ao terminar, desligue a Depuração USB.
              </li>
            </ol>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {ANDROID_DELIVERABLE_SECTIONS.map((sec) => (
            <article
              key={sec.id}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
            >
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-slate-900">
                  {sec.number}. {sec.title}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {sec.summary}
                </p>
              </div>
              <ul className="space-y-1.5 text-xs text-slate-700 leading-relaxed pt-1">
                {sec.bullets.map((b, idx) => (
                  <li key={idx}>• {b}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      {/* Section 09: Functional Android Kotlin Source Explorer */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Code2 className="w-4 h-4 text-slate-800" aria-hidden="true" />
              <span>09. Código-Fonte Funcional Android (Kotlin / Compose / Room / WorkManager)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Arquivos reais disponíveis no diretório <code className="font-mono">android-app/</code> deste projeto
            </p>
          </div>
          {selectedFile && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copiar</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Baixar Arquivo</span>
              </button>
            </div>
          )}
        </div>

        {loadingSources ? (
          <div className="p-8 text-sm text-slate-500">
            Carregando arquivos-fonte Kotlin...
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50/60 p-3 space-y-1">
              {sources.map((file) => {
                const isSelected = file.path === selectedPath;
                const fileName = file.path.split('/').pop();
                return (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => setSelectedPath(file.path)}
                    className={`w-full text-left px-3 py-2 rounded-lg transition-colors ${
                      isSelected
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-700 hover:bg-slate-200/60'
                    }`}
                  >
                    <div className="text-xs font-semibold truncate">{fileName}</div>
                    <div
                      className={`text-[11px] font-mono truncate ${
                        isSelected ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {file.path}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-8 p-4 overflow-x-auto bg-slate-950 text-slate-100">
              {selectedFile ? (
                <pre className="text-xs font-mono leading-relaxed whitespace-pre">
                  <code>{selectedFile.content}</code>
                </pre>
              ) : (
                <p className="text-xs text-slate-400">
                  Selecione um arquivo para visualizar o código-fonte.
                </p>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
