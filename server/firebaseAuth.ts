import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ALLOWED_AI_EMAIL = 'bora1n@hotmail.com';

interface FirebaseAppletConfig {
  projectId?: string;
}

function loadProjectId(): string {
  const candidates = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(__dirname, '../firebase-applet-config.json'),
  ];
  const configPath = candidates.find((p) => fs.existsSync(p));
  if (!configPath) {
    throw new Error('FIREBASE_NOT_CONFIGURED');
  }
  const raw = fs.readFileSync(configPath, 'utf8');
  const parsed = JSON.parse(raw) as FirebaseAppletConfig;
  if (!parsed.projectId || parsed.projectId === 'remixed-project-id') {
    throw new Error('FIREBASE_NOT_CONFIGURED');
  }
  return parsed.projectId;
}

function getAdminAuth() {
  const projectId = loadProjectId();
  const adminApp = getApps().length > 0 ? getApp() : initializeApp({ projectId });
  return getAuth(adminApp);
}

export type AiAuthCheckResult =
  | { ok: true; uid: string; email: string }
  | { ok: false; status: 401 | 403 | 503; error: string };

/**
 * Cryptographically verifies the Firebase ID token sent in Authorization: Bearer <token>
 * (requires no IAM roles; verifies signature, expiry, and project audience locally against
 * Google public keys) and enforces strict allowlist access for bora1n@hotmail.com.
 */
export async function verifyAuthorizedAiCaller(
  authorizationHeader: string | undefined
): Promise<AiAuthCheckResult> {
  if (!authorizationHeader || !authorizationHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      status: 401,
      error: 'AI asistanını kullanmak için Google hesabınızla giriş yapmanız gerekiyor.',
    };
  }

  const idToken = authorizationHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 8192) {
    return {
      ok: false,
      status: 401,
      error: 'Geçersiz oturum belirteci. Lütfen Google hesabınızla tekrar giriş yapın.',
    };
  }

  let decoded;
  try {
    decoded = await getAdminAuth().verifyIdToken(idToken);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg === 'FIREBASE_NOT_CONFIGURED') {
      return {
        ok: false,
        status: 503,
        error: 'Kimlik doğrulama yapılandırması bulunamadı.',
      };
    }
    return {
      ok: false,
      status: 401,
      error: 'Oturumunuz doğrulanamadı veya süresi doldu. Lütfen Google ile tekrar giriş yapın.',
    };
  }

  const normalizedEmail = typeof decoded.email === 'string' ? decoded.email.trim().toLowerCase() : '';
  const isVerified = decoded.email_verified === true;

  if (!isVerified || normalizedEmail !== ALLOWED_AI_EMAIL) {
    return {
      ok: false,
      status: 403,
      error: 'Erişiminiz yok. Yapay zeka asistanı yalnızca yetkili Google hesabına açıktır.',
    };
  }

  return {
    ok: true,
    uid: decoded.uid,
    email: normalizedEmail,
  };
}
