import { runAstronomyAiTurn } from '../server/aiTutor.ts';
import { verifyAuthorizedAiCaller } from '../server/firebaseAuth.ts';
import type { ChatHistoryItem, ModelStateSnapshot } from '../src/astronomy/aiBridge.ts';

const MAX_BODY_BYTES = 64 * 1024;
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
        'GEMINI_API_KEY tanımlı değil. Lütfen Vercel Proje Ayarları > Environment Variables bölümünden GEMINI_API_KEY ekleyin.',
    };
  }
  if (/403|PERMISSION_DENIED|API_KEY_INVALID/i.test(rawMsg)) {
    return {
      status: 403,
      message:
        'Gemini API anahtarı geçersiz veya yetkisiz görünüyor. Lütfen Environment Variables ayarlarınızı kontrol edin.',
    };
  }
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(rawMsg)) {
    return {
      status: 429,
      message: 'Gemini API kullanım kotasına ulaşıldı. Lütfen kısa süre sonra tekrar deneyin.',
    };
  }
  return {
    status: 500,
    message: 'Yapay zeka servisine bağlanırken bir sorun oluştu. Lütfen tekrar deneyin.',
  };
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export async function POST(request: Request): Promise<Response> {
  const forwarded = request.headers.get('x-forwarded-for') ?? '';
  const clientIp = forwarded.split(',')[0]?.trim() || 'unknown';
  if (isRateLimited(clientIp)) {
    return jsonResponse(
      { error: 'Çok fazla istek gönderildi. Lütfen birkaç saniye bekleyip tekrar deneyin.' },
      429
    );
  }

  const authResult = await verifyAuthorizedAiCaller(
    request.headers.get('authorization') ?? undefined
  );
  if (!authResult.ok) {
    return jsonResponse({ error: authResult.error }, authResult.status);
  }

  const rawText = await request.text();
  if (rawText.length > MAX_BODY_BYTES) {
    return jsonResponse({ error: 'İstek boyutu çok büyük.' }, 413);
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return jsonResponse({ error: 'Geçersiz istek gövdesi.' }, 400);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: 'Geçersiz JSON formatı.' }, 400);
  }

  const rawMessage = typeof body.message === 'string' ? body.message.trim() : '';
  if (!rawMessage || rawMessage.length > 2000) {
    return jsonResponse({ error: 'Lütfen 1 ile 2000 karakter arasında bir soru yazın.' }, 400);
  }

  const history = sanitizeHistory(body.history);
  const currentState = (body.currentState ?? {}) as ModelStateSnapshot;

  try {
    const result = await runAstronomyAiTurn({
      message: rawMessage,
      history,
      currentState,
    });
    return jsonResponse(result, 200);
  } catch (err) {
    const mapped = mapGeminiErrorMessage(err);
    console.error('[api/chat] error:', err instanceof Error ? err.message : err);
    return jsonResponse({ error: mapped.message }, mapped.status);
  }
}
