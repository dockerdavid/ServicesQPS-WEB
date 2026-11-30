/**
 * Preparación de imágenes en el cliente antes de subir:
 *  - HEIC/HEIF (iPhone) → JPEG con heic2any (import dinámico, pesa ~1 MB)
 *  - redimensiona a máx. 2000 px por lado y re-codifica a JPEG 0.85
 *    (también elimina EXIF/GPS del archivo que sale del teléfono)
 *  - heurísticas de calidad: borrosa (varianza del laplaciano) y reflejos
 * PDFs se suben tal cual (permiso de trabajo / carta del banco).
 */

export const MAX_SIDE = 2000;
export const JPEG_QUALITY = 0.85;
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export interface PreparedImage {
  blob: Blob;
  filename: string;
  width: number;
  height: number;
  quality: { blurry: boolean; glare: boolean; dark: boolean };
}

const isHeic = async (file: File) => {
  if (/image\/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name)) return true;
  try {
    const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
    const brand = String.fromCharCode(...head.slice(4, 12));
    return /^ftyp(heic|heix|hevc|hevx|mif1|msf1|heis)/.test(brand);
  } catch {
    return false;
  }
};

const loadImage = (blob: Blob) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('decode'));
    };
    img.src = url;
  });

const toBlob = (canvas: HTMLCanvasElement, q: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode'))), 'image/jpeg', q),
  );

/** Heurísticas sobre una versión reducida (≤ 400 px). */
export const analyzeQuality = (source: CanvasImageSource, w: number, h: number) => {
  const scale = Math.min(1, 400 / Math.max(w, h));
  const cw = Math.max(1, Math.round(w * scale));
  const ch = Math.max(1, Math.round(h * scale));
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { blurry: false, glare: false, dark: false };
  ctx.drawImage(source, 0, 0, cw, ch);
  const { data } = ctx.getImageData(0, 0, cw, ch);
  const gray = new Float32Array(cw * ch);
  let bright = 0;
  let sum = 0;
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const g = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    gray[p] = g;
    sum += g;
    if (g > 245) bright++;
  }
  let lapSum = 0;
  let lapSq = 0;
  let n = 0;
  for (let y = 1; y < ch - 1; y++) {
    for (let x = 1; x < cw - 1; x++) {
      const i = y * cw + x;
      const lap = 4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - cw] - gray[i + cw];
      lapSum += lap;
      lapSq += lap * lap;
      n++;
    }
  }
  const mean = n ? lapSum / n : 0;
  const variance = n ? lapSq / n - mean * mean : 0;
  const avg = sum / gray.length;
  return {
    blurry: variance < 60,
    glare: bright / gray.length > 0.06,
    dark: avg < 45,
  };
};

export const prepareImage = async (file: File): Promise<PreparedImage> => {
  let source: Blob = file;
  if (await isHeic(file)) {
    const { default: heic2any } = await import('heic2any');
    const out = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.92 });
    source = Array.isArray(out) ? out[0] : out;
  }

  const img = await loadImage(source);
  const w0 = img.naturalWidth;
  const h0 = img.naturalHeight;
  const scale = Math.min(1, MAX_SIDE / Math.max(w0, h0));
  const width = Math.round(w0 * scale);
  const height = Math.round(h0 * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.fillStyle = '#fff'; // PNG con transparencia → fondo blanco
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let blob = await toBlob(canvas, JPEG_QUALITY);
  if (blob.size > MAX_UPLOAD_BYTES) blob = await toBlob(canvas, 0.7);

  const base = (file.name || 'photo').replace(/\.[^.]+$/, '').replace(/[^\w-]/g, '_').slice(0, 40) || 'photo';
  return {
    blob,
    filename: `${base}.jpg`,
    width,
    height,
    quality: analyzeQuality(canvas, width, height),
  };
};

export const isPdf = (file: File) => file.type === 'application/pdf' || /\.pdf$/i.test(file.name);

export const formatBytes = (n: number) =>
  n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
