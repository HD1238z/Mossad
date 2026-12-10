import type { ImageAttachment } from '../types';

export const MAX_IMAGE_ATTACHMENTS = 4;
const MAX_DIMENSION = 1600;
const RAW_PASSTHROUGH_BYTES = 700 * 1024;
const SUPPORTED_PASSTHROUGH_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('فشل قراءة الصورة'));
      }
    };
    reader.onerror = () => reject(new Error('فشل قراءة الصورة'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('صيغة الصورة غير مدعومة'));
    img.src = src;
  });
}

function stripDataUrlPrefix(dataUrl: string): { mimeType: string; data: string } {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    throw new Error('تنسيق الصورة غير صالح');
  }
  return {
    mimeType: match[1],
    data: match[2],
  };
}

export async function fileToImageAttachment(file: File): Promise<ImageAttachment> {
  if (!file.type.startsWith('image/')) {
    throw new Error(`الملف «${file.name || 'المرفق'}» ليس صورة صالحة.`);
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const { naturalWidth: w, naturalHeight: h } = img;

    if (
      w <= MAX_DIMENSION &&
      h <= MAX_DIMENSION &&
      file.size <= RAW_PASSTHROUGH_BYTES &&
      SUPPORTED_PASSTHROUGH_TYPES.has(file.type)
    ) {
      const dataUrl = await readFileAsDataUrl(file);
      const { mimeType, data } = stripDataUrlPrefix(dataUrl);
      return { mimeType, data, name: file.name };
    }

    const scale = Math.min(1, MAX_DIMENSION / Math.max(w, h, 1));
    const targetW = Math.max(1, Math.round(w * scale));
    const targetH = Math.max(1, Math.round(h * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      const dataUrl = await readFileAsDataUrl(file);
      const { mimeType, data } = stripDataUrlPrefix(dataUrl);
      return { mimeType, data, name: file.name };
    }

    // Fill white background so transparent PNGs render legibly as JPEG
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.86);
    const { mimeType, data } = stripDataUrlPrefix(compressedDataUrl);
    return { mimeType, data, name: file.name };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function filesToImageAttachments(
  fileList: FileList | File[],
  existingCount: number,
  maxCount = MAX_IMAGE_ATTACHMENTS,
): Promise<{ added: ImageAttachment[]; error: string | null }> {
  const files = Array.from(fileList);
  if (files.length === 0) {
    return { added: [], error: null };
  }

  const remainingSlots = Math.max(0, maxCount - existingCount);
  if (remainingSlots === 0) {
    return {
      added: [],
      error: `الحد الأقصى للصور المرفقة في المرة الواحدة هو ${maxCount} صور.`,
    };
  }

  const sliced = files.slice(0, remainingSlots);
  const added: ImageAttachment[] = [];
  let error: string | null =
    files.length > remainingSlots
      ? `تم أخذ أول ${remainingSlots} صور فقط (الحد الأقصى ${maxCount} صور).`
      : null;

  for (const file of sliced) {
    try {
      const attachment = await fileToImageAttachment(file);
      added.push(attachment);
    } catch (err: unknown) {
      error =
        err instanceof Error
          ? err.message
          : 'تعذّر تجهيز إحدى الصور المرفوعة.';
    }
  }

  return { added, error };
}

export function imageAttachmentToSrc(img: ImageAttachment): string {
  return `data:${img.mimeType};base64,${img.data}`;
}
