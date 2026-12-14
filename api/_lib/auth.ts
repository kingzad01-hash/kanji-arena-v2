import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ApiRequest, getHeader } from './http.js';

export const SUPER_GM_EMAIL = 'kingzad01@gmail.com';

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
}

export class ApiAuthError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 401) {
    super(message);
    this.name = 'ApiAuthError';
    this.statusCode = statusCode;
  }
}

function cleanEnvValue(raw?: string): string {
  if (!raw) return '';
  return raw.trim().replace(/^['"]|['"]$/g, '').trim();
}

function readConfigProjectId(): string {
  const candidates = [path.resolve(process.cwd(), 'firebase-applet-config.json')];
  try {
    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    candidates.push(path.resolve(currentDir, '../../firebase-applet-config.json'));
  } catch {
    // ignore URL resolution edge cases
  }
  for (const configPath of candidates) {
    try {
      if (!fs.existsSync(configPath)) continue;
      const raw = fs.readFileSync(configPath, 'utf8');
      const parsed = JSON.parse(raw) as { projectId?: string };
      if (parsed.projectId) return cleanEnvValue(parsed.projectId);
    } catch {
      // ignore unreadable config fallback
    }
  }
  return '';
}

function resolveFirebaseProjectId(): string {
  return (
    cleanEnvValue(process.env.FIREBASE_PROJECT_ID) ||
    cleanEnvValue(process.env.VITE_FIREBASE_PROJECT_ID) ||
    cleanEnvValue(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID) ||
    readConfigProjectId()
  );
}

const JWK_ENDPOINT =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

interface JwkCacheState {
  keys: Record<string, crypto.JsonWebKey>;
  expiresAtMs: number;
}

let jwkCache: JwkCacheState | null = null;

function decodeBase64Url(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64');
}

async function fetchFirebaseJwks(forceRefresh = false): Promise<Record<string, crypto.JsonWebKey>> {
  const now = Date.now();
  if (!forceRefresh && jwkCache && jwkCache.expiresAtMs > now) {
    return jwkCache.keys;
  }

  const resp = await fetch(JWK_ENDPOINT);
  if (!resp.ok) {
    throw new ApiAuthError('Gagal memverifikasi kunci publik Firebase Auth.', 503);
  }

  const payload = (await resp.json()) as { keys?: Array<crypto.JsonWebKey & { kid?: string }> };
  const map: Record<string, crypto.JsonWebKey> = {};
  for (const jwk of payload.keys ?? []) {
    if (jwk.kid) {
      map[jwk.kid] = jwk;
    }
  }

  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const ttlMs = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) * 1000 : 3600_000;
  jwkCache = {
    keys: map,
    expiresAtMs: now + ttlMs,
  };
  return map;
}

export async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseUser> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new ApiAuthError('Format token autentikasi tidak valid.', 401);
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  let header: { alg?: string; kid?: string };
  let payload: {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
  };

  try {
    header = JSON.parse(decodeBase64Url(headerB64).toString('utf8'));
    payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf8'));
  } catch {
    throw new ApiAuthError('Token autentikasi tidak dapat dibaca.', 401);
  }

  if (header.alg !== 'RS256' || !header.kid) {
    throw new ApiAuthError('Algoritma atau ID kunci token tidak valid.', 401);
  }

  let keys = await fetchFirebaseJwks(false);
  let jwk = keys[header.kid];
  if (!jwk) {
    keys = await fetchFirebaseJwks(true);
    jwk = keys[header.kid];
  }
  if (!jwk) {
    throw new ApiAuthError('Kunci tanda tangan Firebase tidak ditemukan.', 401);
  }

  const publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, 'utf8');
  const signature = decodeBase64Url(signatureB64);

  const isSignatureValid = crypto.verify('RSA-SHA256', signingInput, publicKey, signature);
  if (!isSignatureValid) {
    throw new ApiAuthError('Tanda tangan token autentikasi tidak valid.', 401);
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec - 30) {
    throw new ApiAuthError('Sesi Google Anda telah kedaluwarsa. Silakan masuk kembali.', 401);
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new ApiAuthError('Waktu penerbitan token tidak valid.', 401);
  }

  const expectedProjectId = resolveFirebaseProjectId();
  if (expectedProjectId) {
    const expectedIssuer = `https://securetoken.google.com/${expectedProjectId}`;
    if (payload.aud !== expectedProjectId || payload.iss !== expectedIssuer) {
      throw new ApiAuthError(
        `Token tidak cocok dengan proyek aplikasi ini (server: ${expectedProjectId}, token: ${String(
          payload.aud || '-'
        )}). Pastikan FIREBASE_PROJECT_ID / VITE_FIREBASE_PROJECT_ID sesuai.`,
        401
      );
    }
  }
  if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) {
    throw new ApiAuthError('Identitas pengguna di token tidak valid.', 401);
  }
  if (payload.email_verified !== true) {
    throw new ApiAuthError('Akun Google belum terverifikasi email.', 403);
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : '',
    displayName: typeof payload.name === 'string' ? payload.name : '',
    emailVerified: true,
  };
}

export async function requireFirebaseAuth(
  req: ApiRequest,
  expectedUid?: string
): Promise<VerifiedFirebaseUser> {
  const authHeader = getHeader(req, 'authorization');
  if (!authHeader || !authHeader.toLowerCase().startsWith('bearer ')) {
    throw new ApiAuthError('Token autentikasi Google diperlukan.', 401);
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new ApiAuthError('Token autentikasi kosong.', 401);
  }

  const verified = await verifyFirebaseIdToken(token);
  if (expectedUid && verified.uid !== expectedUid) {
    throw new ApiAuthError('Anda tidak memiliki izin mengakses data pengguna lain.', 403);
  }
  return verified;
}

export function isSuperGmEmail(email?: string | null): boolean {
  return Boolean(email && email.trim().toLowerCase() === SUPER_GM_EMAIL);
}
