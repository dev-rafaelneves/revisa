import { blobToBase64 } from '../../services/geminiService';

export const MAX_COPILOT_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

export interface PreparedCopilotImage {
  fileName: string;
  mimeType: string;
  base64Data: string;
  previewDataUrl: string;
}

function resizeViaCanvas(
  dataUrl: string,
  maxDimension: number,
  quality: number,
): Promise<{ dataUrl: string; base64: string; mimeType: string } | null> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined' || typeof Image === 'undefined') {
      resolve(null);
      return;
    }

    let settled = false;
    const finish = (
      result: { dataUrl: string; base64: string; mimeType: string } | null,
    ) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };

    // Fallback seguro caso o ambiente (ex: jsdom ou formato não decodificável) não dispare onload/onerror
    const timer = setTimeout(() => finish(null), 350);

    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(
          1,
          maxDimension / Math.max(img.width || 1, img.height || 1),
        );
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(null);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const outUrl = canvas.toDataURL('image/jpeg', quality);
        const commaIdx = outUrl.indexOf(',');
        if (commaIdx < 0) {
          finish(null);
          return;
        }
        finish({
          dataUrl: outUrl,
          base64: outUrl.slice(commaIdx + 1),
          mimeType: 'image/jpeg',
        });
      } catch {
        finish(null);
      }
    };
    img.onerror = () => finish(null);
    img.src = dataUrl;
  });
}

/**
 * Prepara uma foto de câmera/galeria para envio ao Gemini e persistência leve
 * de miniatura no Firestore (com fallback limpo caso canvas não esteja disponível).
 */
export async function prepareCopilotImage(
  file: File,
): Promise<PreparedCopilotImage> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecione uma imagem válida (JPG, PNG ou WebP).');
  }
  if (file.size > MAX_COPILOT_IMAGE_BYTES) {
    throw new Error('A foto deve ter no máximo 10 MB.');
  }

  const rawBase64 = await blobToBase64(file);
  const rawMime = file.type || 'image/jpeg';
  const rawDataUrl = `data:${rawMime};base64,${rawBase64}`;

  // Tenta otimizar via canvas no navegador em paralelo (em jsdom cai limpo no fallback original)
  const [optimized, thumb] = await Promise.all([
    resizeViaCanvas(rawDataUrl, 1280, 0.82),
    resizeViaCanvas(rawDataUrl, 360, 0.72),
  ]);

  return {
    fileName: file.name,
    mimeType: optimized?.mimeType ?? rawMime,
    base64Data: optimized?.base64 ?? rawBase64,
    previewDataUrl:
      thumb?.dataUrl ??
      (rawDataUrl.length <= 180_000 ? rawDataUrl : rawDataUrl.slice(0, 180_000)),
  };
}
