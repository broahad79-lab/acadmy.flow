import type { Env } from './db';

export interface AuthUser {
  id: string;
  name: string;
  role: 'Attendance Tracker' | 'Call Centre Operator' | 'Administrator';
}

export function json(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...extraHeaders },
  });
}

export function errorResponse(message: string, status: number): Response {
  // Generic messages only — never echo internal errors to clients.
  return json({ error: message }, status);
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*', // TODO: lock down to the deployed frontend origin
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

export function withCors(res: Response): Response {
  for (const [k, v] of Object.entries(CORS_HEADERS)) res.headers.set(k, v);
  return res;
}

export function preflight(): Response {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * Bearer-token guard. Verifies the token signature (HMAC-SHA256 of `userId:expiry`)
 * using the AUTH_TOKEN_SECRET secret. Returns null when the token is missing/invalid.
 * Role checks are done by callers via `requireRole`.
 */
export async function authenticate(
  request: Request,
  env: Env
): Promise<AuthUser | null> {
  const header = request.headers.get('Authorization');
  if (!header?.startsWith('Bearer ')) return null;
  const token = header.slice(7);

  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;

  const expectedSig = await hmac(payloadB64, env.AUTH_TOKEN_SECRET);
  if (!timingSafeEqual(sigB64, expectedSig)) return null;

  let payload: { userId: string; exp: number };
  try {
    payload = JSON.parse(atob(payloadB64));
  } catch {
    return null;
  }
  if (typeof payload.userId !== 'string' || typeof payload.exp !== 'number') return null;
  if (Date.now() >= payload.exp) return null;

  // Payload only carries the id; role is re-read from the DB on each request
  // so deactivated staff lose access immediately.
  const row = await env.DB.prepare(
    'SELECT id, name, role, status FROM staff WHERE id = ?'
  ).bind(payload.userId).first<{ id: string; name: string; role: AuthUser['role']; status: string }>();
  if (!row || row.status !== 'active') return null;

  return { id: row.id, name: row.name, role: row.role };
}

export function requireRole(user: AuthUser, ...allowed: AuthUser['role'][]): Response | null {
  if (allowed.includes(user.role)) return null;
  return errorResponse('Forbidden', 403);
}

async function hmac(message: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return btoa(String.fromCharCode(...new Uint8Array(sig)));
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
