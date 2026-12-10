import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const PRIMARY_MODEL = process.env.GEMINI_MODEL || 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.1-flash-lite';
const MAX_MESSAGES = 30;
const MAX_TOTAL_CHARS = 25000;
const MAX_IMAGES_PER_MESSAGE = 4;
const MAX_TOTAL_IMAGES = 10;
const MAX_IMAGE_BASE64_LENGTH = 6 * 1024 * 1024;
const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

interface IncomingImage {
  mimeType: string;
  data: string;
}

interface IncomingMessage {
  role: 'user' | 'assistant';
  content: string;
  images?: IncomingImage[];
}

type GeminiPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function parseGeminiError(err: unknown): { status: number; code: string; message: string } {
  const errObj = err as { status?: number; message?: string };
  const rawMessage = errObj?.message || 'Server error while calling Gemini';
  let status = typeof errObj?.status === 'number' ? errObj.status : 502;
  let code = 'UPSTREAM_ERROR';
  let message = rawMessage;

  try {
    const parsed = JSON.parse(rawMessage) as {
      error?: { code?: number; status?: string; message?: string };
    };
    if (parsed?.error) {
      if (typeof parsed.error.code === 'number') status = parsed.error.code;
      if (typeof parsed.error.status === 'string') code = parsed.error.status;
      if (typeof parsed.error.message === 'string') message = parsed.error.message;
    }
  } catch {
    if (rawMessage.includes('RESOURCE_EXHAUSTED') || status === 429) {
      status = 429;
      code = 'RESOURCE_EXHAUSTED';
    } else if (rawMessage.includes('API_KEY_INVALID')) {
      status = 400;
      code = 'API_KEY_INVALID';
    } else if (rawMessage.includes('PERMISSION_DENIED') || status === 403) {
      status = 403;
      code = 'PERMISSION_DENIED';
    }
  }

  return { status, code, message };
}

async function generateWithFallback(
  ai: GoogleGenAI,
  contents: Array<{ role: 'user' | 'model'; parts: GeminiPart[] }>,
  jsonMode: boolean,
): Promise<string> {
  const config = jsonMode ? { responseMimeType: 'application/json' } : undefined;

  try {
    const response = await ai.models.generateContent({
      model: PRIMARY_MODEL,
      contents,
      config,
    });
    return response.text?.trim() ?? '';
  } catch (err: unknown) {
    const parsed = parseGeminiError(err);
    if (parsed.status === 429 && PRIMARY_MODEL !== FALLBACK_MODEL) {
      const fallbackResponse = await ai.models.generateContent({
        model: FALLBACK_MODEL,
        contents,
        config,
      });
      return fallbackResponse.text?.trim() ?? '';
    }
    throw err;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.post('/api/ai', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(500).json({
        code: 'MISSING_API_KEY',
        error: 'GEMINI_API_KEY is not configured on the server.',
      });
    }

    const body = req.body as { messages?: unknown; json?: unknown } | undefined;
    if (!body || !Array.isArray(body.messages) || body.messages.length === 0) {
      return res.status(400).json({ error: 'messages must be a non-empty array' });
    }
    if (body.messages.length > MAX_MESSAGES) {
      return res.status(400).json({ error: 'Too many messages' });
    }

    let totalChars = 0;
    let totalImages = 0;
    const contents: Array<{ role: 'user' | 'model'; parts: GeminiPart[] }> = [];

    for (const rawMsg of body.messages) {
      const m = rawMsg as Partial<IncomingMessage> | null;
      if (!m || (m.role !== 'user' && m.role !== 'assistant')) {
        return res.status(400).json({ error: 'role must be user or assistant' });
      }

      const contentText = typeof m.content === 'string' ? m.content : '';
      const rawImages = Array.isArray(m.images) ? m.images : [];

      if (rawImages.length > MAX_IMAGES_PER_MESSAGE) {
        return res.status(400).json({ error: 'Too many images in a single message' });
      }

      const parts: GeminiPart[] = [];
      for (const img of rawImages) {
        if (
          !img ||
          typeof img.mimeType !== 'string' ||
          typeof img.data !== 'string' ||
          !ALLOWED_IMAGE_MIMES.has(img.mimeType) ||
          img.data.length === 0
        ) {
          return res.status(400).json({ error: 'Invalid image attachment' });
        }
        if (img.data.length > MAX_IMAGE_BASE64_LENGTH) {
          return res.status(413).json({ error: 'Image attachment is too large' });
        }
        totalImages += 1;
        if (totalImages > MAX_TOTAL_IMAGES) {
          return res.status(400).json({ error: 'Too many total images in request' });
        }
        parts.push({
          inlineData: {
            mimeType: img.mimeType,
            data: img.data,
          },
        });
      }

      if (contentText.trim()) {
        totalChars += contentText.length;
        parts.push({ text: contentText });
      }

      if (parts.length === 0) {
        return res.status(400).json({ error: 'Each message needs text or at least one image' });
      }

      contents.push({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts,
      });
    }

    if (totalChars > MAX_TOTAL_CHARS) {
      return res.status(413).json({ error: 'Input is too long' });
    }

    if (contents[contents.length - 1].role !== 'user') {
      return res.status(400).json({ error: 'The last message must be from the user' });
    }

    try {
      const text = await generateWithFallback(ai, contents, body.json === true);
      if (!text) {
        return res.status(502).json({ error: 'Empty response returned from Gemini' });
      }
      return res.status(200).json({ text });
    } catch (err: unknown) {
      const parsed = parseGeminiError(err);
      const httpStatus =
        parsed.status === 429
          ? 429
          : parsed.status >= 400 && parsed.status < 500
            ? parsed.status
            : 502;
      return res.status(httpStatus).json({
        code: parsed.code,
        error: parsed.message,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
