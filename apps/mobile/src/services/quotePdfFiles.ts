import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { randomUUID } from 'expo-crypto';
import { decode } from 'base64-arraybuffer';
import { workflowRequest } from '../api/workflows';

const mimeType = 'application/pdf';
const encoding = { encoding: FileSystem.EncodingType.Base64 };
export type QuotePdf = {
  filename: string; base64: string; previewPages?: string[]; contentHash?: string; version?: number;
};
export type QuotePdfVersion = {
  version: number; created_at: string; total_amount: number | null; currency: string; filename: string;
};
export type QuotePdfAction = 'download' | 'share';
type Result = 'downloaded' | 'attachment-downloaded' | 'options-opened' | 'cancelled';
const validFilename = (value: unknown) => typeof value === 'string' && /^[\w-]{1,96}\.pdf$/.test(value);
const validHash = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const validVersionNumber = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
const validVersion = (row: any): row is QuotePdfVersion => row && validVersionNumber(row.version)
  && typeof row.created_at === 'string' && Number.isFinite(Date.parse(row.created_at))
  && (row.total_amount === null || typeof row.total_amount === 'number' && Number.isFinite(row.total_amount))
  && typeof row.currency === 'string' && /^[A-Z]{3}$/.test(row.currency) && validFilename(row.filename);

export async function fetchQuotePdf(owner: string, quoteId: string, includePreview = false, version?: number): Promise<QuotePdf> {
  const result = await workflowRequest({ owner }, 'quote-workflow', {
    action: 'download_quote_pdf', data: {
      quote_id: quoteId, ...(includePreview ? { include_preview: true } : {}), ...(version ? { version } : {}),
    },
  });
  if (result.quote_id !== quoteId || result.mime_type !== mimeType
    || !validFilename(result.filename) || result.version !== version
    || typeof result.base64 !== 'string' || !result.base64.startsWith('JVBERi0')
    || result.base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+=*$/.test(result.base64)) {
    throw new Error('No pudimos comprobar el archivo del presupuesto.');
  }
  if (includePreview) {
    const pages = result.preview_pages;
    if (!Array.isArray(pages) || !pages.length || !pages.every(page =>
      typeof page === 'string' && page.startsWith('<svg ') && page.endsWith('</svg>'))) {
      throw new Error('La vista previa del PDF no está disponible. Volvé a intentar.');
    }
    if (version === undefined && !validHash(result.content_hash)) {
      throw new Error('No pudimos identificar esta versión del PDF. Volvé a abrir la vista previa.');
    }
    return { filename: result.filename, base64: result.base64, previewPages: pages, contentHash: result.content_hash, version };
  }
  return { filename: result.filename, base64: result.base64 };
}

export async function fetchQuotePdfVersions(owner: string, quoteId: string, before?: number) {
  const result = await workflowRequest({ owner }, 'quote-workflow', {
    action: 'list_quote_pdf_versions', data: { quote_id: quoteId, ...(before ? { before_version: before } : {}) },
  });
  const { versions, next_before: nextBefore } = result;
  if (result.quote_id !== quoteId || !Array.isArray(versions) || !versions.every(validVersion)
    || !(nextBefore === null || validVersionNumber(nextBefore))) {
    throw new Error('No pudimos consultar las versiones del presupuesto.');
  }
  return { versions: versions as QuotePdfVersion[], nextBefore: nextBefore as number | null };
}

export async function saveQuotePdfVersion(owner: string, quoteId: string, contentHash?: string) {
  if (!validHash(contentHash)) throw new Error('Volvé a abrir la vista previa para compartir el PDF.');
  const result = await workflowRequest({ owner }, 'quote-workflow', {
    action: 'save_quote_pdf_version', data: { quote_id: quoteId, content_hash: contentHash },
  });
  if (result.quote_id !== quoteId || !validVersion(result.saved_version)) {
    throw new Error('No pudimos confirmar el guardado de la versión.');
  }
  return result.saved_version;
}

function downloadInBrowser(payload: Blob, filename: string) {
  const url = URL.createObjectURL(payload);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportQuotePdf(pdf: QuotePdf, mode: QuotePdfAction, confirmCurrent: () => Promise<void>): Promise<Result> {
  await confirmCurrent();
  if (Platform.OS === 'web') {
    const file = new File([decode(pdf.base64)], pdf.filename, { type: mimeType });
    if (mode === 'share' && navigator.share && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ title: 'Presupuesto UrbanFix', files: [file] });
        return 'options-opened';
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') return 'cancelled';
        if (!(error instanceof Error) || error.name !== 'NotAllowedError') throw error;
        await confirmCurrent();
      }
    }
    downloadInBrowser(file, pdf.filename);
    return mode === 'share' ? 'attachment-downloaded' : 'downloaded';
  }

  if (Platform.OS === 'android' && mode === 'download') {
    const { StorageAccessFramework: storage } = FileSystem;
    const folder = await storage.requestDirectoryPermissionsAsync();
    if (!folder.granted) return 'cancelled';
    await confirmCurrent();
    const uri = await storage.createFileAsync(folder.directoryUri, pdf.filename.slice(0, -4), mimeType);
    try {
      await confirmCurrent();
      await storage.writeAsStringAsync(uri, pdf.base64, encoding);
      return 'downloaded';
    } catch (error) {
      await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
      throw error;
    }
  }

  if (!FileSystem.cacheDirectory || !await Sharing.isAvailableAsync()) {
    throw new Error('No hay opciones disponibles para compartir archivos en este dispositivo.');
  }
  await confirmCurrent();
  const directory = `${FileSystem.cacheDirectory}urbanfix-quote-${randomUUID()}/`;
  await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
  const uri = directory + pdf.filename;
  try {
    await FileSystem.writeAsStringAsync(uri, pdf.base64, encoding);
    await confirmCurrent();
    await Sharing.shareAsync(uri, {
      mimeType,
      UTI: 'com.adobe.pdf',
      dialogTitle: mode === 'download' ? 'Guardar PDF' : 'Compartir PDF del presupuesto',
    });
    // A receiving app can still read the file after Android returns from its chooser.
    return 'options-opened';
  } catch (error) {
    await FileSystem.deleteAsync(directory, { idempotent: true }).catch(() => {});
    throw error;
  }
}
