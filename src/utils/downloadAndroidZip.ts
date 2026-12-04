import { buildZipBytes } from '../engine/zipBuilder';

interface AndroidSourceEntry {
  path: string;
  content: string;
}

interface FullSourceEntry {
  path: string;
  contentBase64: string;
}

function decodeBase64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function triggerZipDownload(zipBytes: Uint8Array, filename: string): boolean {
  if (zipBytes.length < 22 || zipBytes[0] !== 0x50 || zipBytes[1] !== 0x4b) {
    return false;
  }
  const arrayCopy = new Uint8Array(zipBytes.length);
  arrayCopy.set(zipBytes);
  const blob = new Blob([arrayCopy.buffer], { type: 'application/zip' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return true;
}

/**
 * Downloads source files as JSON from the backend and builds the .zip archive
 * directly in the browser so proxy/iframe redirects can never corrupt the file
 * into an HTML error page disguised as a .zip.
 */
export async function downloadAndroidProjectZip(): Promise<{
  ok: boolean;
  message: string;
}> {
  try {
    const res = await fetch('/api/android-sources');
    if (!res.ok) {
      return {
        ok: false,
        message: 'Não foi possível carregar os arquivos do aplicativo no servidor.',
      };
    }

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        message:
          'A resposta não veio no formato esperado. Recarregue a página e tente novamente.',
      };
    }

    const data = (await res.json()) as { files?: AndroidSourceEntry[] };
    const files = data.files ?? [];
    if (files.length === 0) {
      return {
        ok: false,
        message: 'Nenhum arquivo Android encontrado para compactar.',
      };
    }

    const zipBytes = buildZipBytes(
      files.map((f) => ({ path: f.path, content: f.content }))
    );

    if (!triggerZipDownload(zipBytes, 'android-app-vigiaguard.zip')) {
      return {
        ok: false,
        message: 'Erro ao montar o arquivo compactado (.zip).',
      };
    }

    return {
      ok: true,
      message: `Arquivo android-app-vigiaguard.zip baixado com sucesso (${files.length} arquivos).`,
    };
  } catch {
    return {
      ok: false,
      message: 'Erro de conexão ao baixar o projeto Android.',
    };
  }
}

export async function downloadFullProjectZip(): Promise<{
  ok: boolean;
  message: string;
}> {
  try {
    const res = await fetch('/api/full-sources');
    if (!res.ok) {
      return {
        ok: false,
        message: 'Não foi possível carregar os arquivos completos do projeto.',
      };
    }

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        message:
          'A resposta não veio no formato esperado. Recarregue a página e tente novamente.',
      };
    }

    const data = (await res.json()) as { files?: FullSourceEntry[] };
    const files = data.files ?? [];
    if (files.length === 0) {
      return {
        ok: false,
        message: 'Nenhum arquivo encontrado para compactar.',
      };
    }

    const zipBytes = buildZipBytes(
      files.map((f) => ({
        path: f.path,
        content: decodeBase64ToBytes(f.contentBase64),
      }))
    );

    if (!triggerZipDownload(zipBytes, 'vigiaguard-projeto-completo.zip')) {
      return {
        ok: false,
        message: 'Erro ao montar o arquivo compactado (.zip).',
      };
    }

    return {
      ok: true,
      message: `Arquivo vigiaguard-projeto-completo.zip baixado com sucesso (${files.length} arquivos, incluindo a pasta android-app).`,
    };
  } catch {
    return {
      ok: false,
      message: 'Erro de conexão ao baixar o projeto completo.',
    };
  }
}
