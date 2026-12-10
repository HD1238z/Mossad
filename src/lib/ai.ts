import type { ChatMessage, ImageAttachment } from '../types';

export const SYS_PROMPT =
  'انت شريك مذاكرة لطالب الصف الثالث الثانوي المصري (الشعبة العلمية: علمي علوم وعلمي رياضة) وفق المنهج المصري المطور 2026-2027. اتكلم بالمصري، مختصر ومباشر. المرجع كتب الوزارة المصرية للصف الثالث الثانوي، ولو مش متأكد قول كده.';

export class AiApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code = 'UPSTREAM_ERROR') {
    super(message);
    this.name = 'AiApiError';
    this.status = status;
    this.code = code;
  }
}

export function formatAiErrorArabic(err: unknown, fallbackMessage: string): string {
  if (err instanceof AiApiError) {
    if (err.code === 'MISSING_API_KEY') {
      return 'مفتاح GEMINI_API_KEY مش متضبط على السيرفر. أضفه في Settings > Secrets.';
    }
    if (err.status === 413) {
      return 'حجم الصور المرفوعة كبير جداً. جرّب ترفع صور أقل أو بحجم أصغر.';
    }
    if (err.status === 429 || err.code === 'RESOURCE_EXHAUSTED') {
      return 'تم استهلاك الحد المجاني اليومي لمفتاح Gemini API (429). استنى فترة أو اختار مفتاح مفعّل عليه الفوترة من Settings > Secrets.';
    }
    if (
      err.status === 400 ||
      err.status === 403 ||
      err.code === 'API_KEY_INVALID' ||
      err.code === 'PERMISSION_DENIED'
    ) {
      return 'مفتاح Gemini API غير صالح أو محتاج صلاحية. راجعه في Settings > Secrets.';
    }
  }
  return fallbackMessage;
}

export async function callAi(
  input: string | ChatMessage[],
  json = false,
  images?: ImageAttachment[],
): Promise<string> {
  const messages: ChatMessage[] =
    typeof input === 'string'
      ? [
          {
            role: 'user',
            content: input,
            ...(images && images.length > 0 ? { images } : {}),
          },
        ]
      : input;

  const response = await fetch('/api/ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages, json }),
  });

  let data: { text?: string; error?: string; code?: string } = {};
  try {
    data = (await response.json()) as { text?: string; error?: string; code?: string };
  } catch {
    // Response was not JSON
  }

  if (!response.ok) {
    throw new AiApiError(
      data.error || `HTTP ${response.status}`,
      response.status,
      data.code || 'UPSTREAM_ERROR',
    );
  }

  return data.text || '';
}

export async function callAiJson<T>(
  input: string | ChatMessage[],
  images?: ImageAttachment[],
): Promise<T> {
  const raw = await callAi(input, true, images);
  const cleaned = raw.replace(/```json|```/g, '').trim();
  return JSON.parse(cleaned) as T;
}
