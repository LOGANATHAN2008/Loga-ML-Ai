import {
  AttachmentItem,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS_PER_MESSAGE,
  ModelCapabilities,
} from '../types/ember';

export interface AttachmentParseResult {
  items: AttachmentItem[];
  error: string | null;
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error || new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.max(1, Math.round(kb))} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function isSupportedFile(file: File): 'image' | 'pdf' | 'text' | null {
  const mime = (file.type || '').toLowerCase();
  if (
    mime.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|bmp|heic|heif)$/i.test(file.name)
  ) {
    return 'image';
  }
  if (mime.includes('pdf') || /\.pdf$/i.test(file.name)) return 'pdf';
  if (
    mime.startsWith('text/') ||
    /\.(md|txt|ts|tsx|js|jsx|json|py|css|html|csv|sql|yaml|yml)$/i.test(file.name)
  ) {
    return 'text';
  }
  return null;
}

/**
 * Normalizes large camera photos (resizing > 1600px / compressing > 1.2MB) and
 * pads tiny < 32px images so multimodal APIs (including Groq Vision's 4MB & 32px rules)
 * accept every user photo reliably.
 */
async function normalizeImageForUpload(
  file: File,
  rawDataUrl: string,
): Promise<{ dataUrl: string; mimeType: string }> {
  const fallbackMime = file.type || 'image/jpeg';
  if (typeof document === 'undefined') {
    return { dataUrl: rawDataUrl, mimeType: fallbackMime };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      const maxDim = 1600;
      const needsShrink = w > maxDim || h > maxDim || file.size > 1_200_000;
      const needsPad = w > 0 && h > 0 && (w < 32 || h < 32);

      if (!needsShrink && !needsPad) {
        resolve({ dataUrl: rawDataUrl, mimeType: fallbackMime });
        return;
      }

      let outW = w;
      let outH = h;
      if (needsPad) {
        outW = Math.max(64, w);
        outH = Math.max(64, h);
      } else if (w > maxDim || h > maxDim) {
        const scale = Math.min(maxDim / w, maxDim / h);
        outW = Math.max(32, Math.round(w * scale));
        outH = Math.max(32, Math.round(h * scale));
      }

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ dataUrl: rawDataUrl, mimeType: fallbackMime });
        return;
      }
      ctx.drawImage(img, 0, 0, outW, outH);
      const outMime = fallbackMime === 'image/png' && !needsShrink ? 'image/png' : 'image/jpeg';
      const compressed = canvas.toDataURL(outMime, 0.85);
      resolve({ dataUrl: compressed, mimeType: outMime });
    };
    img.onerror = () => resolve({ dataUrl: rawDataUrl, mimeType: fallbackMime });
    img.src = rawDataUrl;
  });
}

export async function processSelectedFiles(
  fileList: FileList | File[],
  existingCount: number,
  capabilities?: ModelCapabilities,
): Promise<AttachmentParseResult> {
  const files = Array.from(fileList);
  const items: AttachmentItem[] = [];
  const errors: string[] = [];

  for (const file of files) {
    if (existingCount + items.length >= MAX_ATTACHMENTS_PER_MESSAGE) {
      errors.push(`Maximum ${MAX_ATTACHMENTS_PER_MESSAGE} attachments per message.`);
      break;
    }

    if (file.size > MAX_ATTACHMENT_BYTES) {
      errors.push(`"${file.name}" exceeds the 10 MB limit (${formatBytes(file.size)}).`);
      continue;
    }

    const kind = isSupportedFile(file);
    if (!kind) {
      errors.push(`"${file.name}" is not a supported image, PDF, or text file.`);
      continue;
    }

    if (kind === 'image' && capabilities && !capabilities.images) {
      errors.push(
        capabilities.reasons.images ||
          `"${file.name}" cannot be attached: the selected model does not support images.`,
      );
      continue;
    }

    if (kind === 'pdf' && capabilities && !capabilities.pdf) {
      errors.push(
        capabilities.reasons.pdf ||
          `"${file.name}" cannot be attached: the selected model does not support PDF documents.`,
      );
      continue;
    }

    try {
      if (kind === 'text') {
        const raw = await file.text();
        items.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          mimeType: file.type || 'text/plain',
          sizeBytes: file.size,
          sizeLabel: formatBytes(file.size),
          kind,
          previewText: raw.slice(0, 24000),
        });
      } else {
        const rawDataUrl = await readAsDataUrl(file);
        const normalized =
          kind === 'image'
            ? await normalizeImageForUpload(file, rawDataUrl)
            : { dataUrl: rawDataUrl, mimeType: file.type || 'application/pdf' };
        const commaIdx = normalized.dataUrl.indexOf(',');
        const dataBase64 = commaIdx >= 0 ? normalized.dataUrl.slice(commaIdx + 1) : '';
        items.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          mimeType: normalized.mimeType,
          sizeBytes: file.size,
          sizeLabel: formatBytes(file.size),
          kind,
          dataBase64,
          dataUrl: kind === 'image' ? normalized.dataUrl : undefined,
        });
      }
    } catch {
      errors.push(`Could not read "${file.name}".`);
    }
  }

  return {
    items,
    error: errors.length > 0 ? errors[0] : null,
  };
}
