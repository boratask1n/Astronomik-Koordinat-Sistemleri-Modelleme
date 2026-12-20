import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { runAstronomyAiTurn } from './server/aiTutor.ts';
import { verifyAuthorizedAiCaller } from './server/firebaseAuth.ts';
import type { ChatHistoryItem, ModelStateSnapshot } from './src/astronomy/aiBridge.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Lightweight per-IP sliding-window rate limiter for /api/chat
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 28;
const rateBuckets = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const prev = rateBuckets.get(ip) ?? [];
  const fresh = prev.filter((ts) => now - ts < RATE_WINDOW_MS);
  if (fresh.length >= RATE_MAX_REQUESTS) {
    rateBuckets.set(ip, fresh);
    return true;
  }
  fresh.push(now);
  rateBuckets.set(ip, fresh);
  if (rateBuckets.size > 500) {
    // Periodic cleanup of stale entries
    for (const [k, v] of rateBuckets.entries()) {
      if (v.every((ts) => now - ts >= RATE_WINDOW_MS)) {
        rateBuckets.delete(k);
      }
    }
  }
  return false;
}

function sanitizeHistory(raw: unknown): ChatHistoryItem[] {
  if (!Array.isArray(raw)) return [];
  const out: ChatHistoryItem[] = [];
  for (const entry of raw.slice(-16)) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    if ((rec.role === 'user' || rec.role === 'assistant') && typeof rec.text === 'string') {
      const trimmed = rec.text.trim();
      if (trimmed.length > 0) {
        out.push({ role: rec.role, text: trimmed.slice(0, 2200) });
      }
    }
  }
  return out;
}

function mapGeminiErrorMessage(err: unknown): { status: number; message: string } {
  const rawMsg = err instanceof Error ? err.message : String(err);
  if (rawMsg === 'MISSING_API_KEY') {
    return {
      status: 503,
      message:
        'GEMINI_API_KEY tanımlı değil. Lütfen AI Studio içindeki Settings > Secrets panelinden API anahtarınızı kontrol edin.',
    };
  }
  if (/403|PERMISSION_DENIED|API_KEY_INVALID/i.test(rawMsg)) {
    return {
      status: 403,
      message:
        'Gemini API anahtarı geçersiz veya yetkisiz görünüyor. Lütfen Settings > Secrets panelinden anahtarınızı kontrol edin.',
    };
  }
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(rawMsg)) {
    return {
      status: 429,
      message:
        'Gemini API kullanım kotasına ulaşıldı. Lütfen kısa süre sonra tekrar deneyin veya Settings > Secrets panelinden faturalandırmalı bir anahtar seçin.',
    };
  }
  return {
    status: 500,
    message: 'Yapay zeka servisine bağlanırken bir sorun oluştu. Lütfen tekrar deneyin.',
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/chat', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        error: 'Çok fazla istek gönderildi. Lütfen birkaç saniye bekleyip tekrar deneyin.',
      });
      return;
    }

    const authResult = await verifyAuthorizedAiCaller(req.header('authorization'));
    if (!authResult.ok) {
      res.status(authResult.status).json({ error: authResult.error });
      return;
    }

    const body = req.body;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Geçersiz istek gövdesi.' });
      return;
    }

    const rawMessage = typeof body.message === 'string' ? body.message.trim() : '';
    if (!rawMessage || rawMessage.length > 2000) {
      res.status(400).json({ error: 'Lütfen 1 ile 2000 karakter arasında bir soru yazın.' });
      return;
    }

    const history = sanitizeHistory(body.history);
    const currentState = (body.currentState ?? {}) as ModelStateSnapshot;

    try {
      const result = await runAstronomyAiTurn({
        message: rawMessage,
        history,
        currentState,
      });
      res.json(result);
    } catch (err) {
      const mapped = mapGeminiErrorMessage(err);
      console.error('[api/chat] error:', err instanceof Error ? err.message : err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build artifacts not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[server] Gök Küresi Modeli running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[server] fatal startup error:', err);
  process.exit(1);
});
