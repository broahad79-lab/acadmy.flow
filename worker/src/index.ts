/**
 * AcademyFlow Cloudflare Worker API foundation.
 * All D1 access goes through the typed `Database` wrapper with the `DB` binding.
 * No secrets in code: AUTH_TOKEN_SECRET comes from `wrangler secret put`.
 */
import { Database, type Env } from './db';
import { authenticate, errorResponse, json, preflight, requireRole, withCors, type AuthUser } from './auth';

type Handler = (ctx: RequestContext) => Promise<Response>;

interface RequestContext {
  request: Request;
  env: Env;
  db: Database;
  url: URL;
  user: AuthUser | null;
}

const routes: { method: string; pattern: RegExp; handler: Handler; auth?: boolean; roles?: AuthUser['role'][] }[] = [
  // Health check — public.
  { method: 'GET', pattern: /^\/api\/health$/, handler: async () => json({ ok: true }) },

  // Example authenticated reads (foundation only — extend per route needs).
  { method: 'GET', pattern: /^\/api\/students$/, handler: listStudents, auth: true },
  { method: 'GET', pattern: /^\/api\/sessions\/(?<date>\d{4}-\d{2}-\d{2})$/, handler: sessionsForDate, auth: true },
  { method: 'GET', pattern: /^\/api\/call-jobs$/, handler: callJobs, auth: true },
];

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') return preflight();

    const url = new URL(request.url);
    const db = new Database(env.DB);
    const user = await authenticate(request, env);

    for (const route of routes) {
      const match = url.pathname.match(route.pattern);
      if (!match || route.method !== request.method) continue;

      if (route.auth && !user) return withCors(errorResponse('Unauthorized', 401));
      if (route.roles && user) {
        const denied = requireRole(user, ...route.roles);
        if (denied) return withCors(denied);
      }

      try {
        const res = await route.handler({ request, env, db, url, user });
        return withCors(res);
      } catch {
        // Log server-side; return a generic message to the client.
        console.error('handler error', url.pathname);
        return withCors(errorResponse('Internal server error', 500));
      }
    }

    return withCors(errorResponse('Not found', 404));
  },
} satisfies ExportedHandler<Env>;

// ---- Handlers ----

async function listStudents({ db }: RequestContext): Promise<Response> {
  const rows = await db.query(
    'SELECT id, roll_number, name, class_id, section_id, parent_name, parent_phone, status FROM students ORDER BY roll_number'
  );
  return json(rows.results);
}

async function sessionsForDate({ db, url }: RequestContext): Promise<Response> {
  const date = url.pathname.split('/').pop() as string;
  const rows = await db.query(
    'SELECT * FROM attendance_sessions WHERE session_date = ?',
    date
  );
  return json(rows.results);
}

async function callJobs({ db, url }: RequestContext): Promise<Response> {
  const date = url.searchParams.get('date') ?? undefined;
  const rows = await db.activeCallJobs(date);
  return json(rows);
}
