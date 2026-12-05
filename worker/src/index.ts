/**
 * AcademyFlow Cloudflare Worker API.
 * All D1 access goes through the typed `Database` wrapper with the `DB` binding.
 * No secrets in code: AUTH_TOKEN_SECRET and FRONTEND_ORIGIN are Worker configuration.
 */
import { Database, type Env, type StaffRow, type StudentRow } from './db';
import {
  authenticate, errorResponse, hashPassword, issueToken, json, preflight, requireRole,
  verifyPassword, withCors, type AuthUser,
} from './auth';

type Role = AuthUser['role'];
type Handler = (ctx: RequestContext) => Promise<Response>;

interface RequestContext {
  request: Request;
  env: Env;
  db: Database;
  url: URL;
  user: AuthUser | null;
  params: Record<string, string>;
}

interface RouteDef {
  method: string;
  pattern: RegExp;
  handler: Handler;
  roles?: Role[]; // presence requires auth; listed roles are allowed
}

const ALL_ROLES: Role[] = ['Attendance Tracker', 'Call Centre Operator', 'Administrator'];
const TRACKER_ONLY: Role[] = ['Attendance Tracker', 'Administrator'];
const OPERATOR_ONLY: Role[] = ['Call Centre Operator', 'Administrator'];
const ADMIN_ONLY: Role[] = ['Administrator'];

// Login throttle policy: lock the account for 15 minutes after 5 failed attempts.
const LOGIN_MAX_FAILURES = 5;
const LOGIN_LOCKOUT_MS = 15 * 60 * 1000;

const routes: RouteDef[] = [
  { method: 'GET', pattern: /^\/api\/health$/, handler: async () => json({ ok: true }) },

  // Auth
  { method: 'POST', pattern: /^\/api\/auth\/login$/, handler: login },

  // Students — read for all staff, writes for trackers/admins
  { method: 'GET', pattern: /^\/api\/classes$/, handler: listClasses, roles: ALL_ROLES },
  { method: 'GET', pattern: /^\/api\/class-sections$/, handler: listClassSections, roles: ALL_ROLES },
  { method: 'GET', pattern: /^\/api\/students$/, handler: listStudents, roles: ALL_ROLES },
  { method: 'POST', pattern: /^\/api\/students$/, handler: createStudent, roles: TRACKER_ONLY },
  { method: 'PATCH', pattern: /^\/api\/students\/(?<id>[\w-]+)$/, handler: updateStudent, roles: TRACKER_ONLY },
  { method: 'DELETE', pattern: /^\/api\/students\/(?<id>[\w-]+)$/, handler: deleteStudent, roles: ADMIN_ONLY },

  // Attendance
  { method: 'GET', pattern: /^\/api\/attendance\/(?<date>\d{4}-\d{2}-\d{2})$/, handler: marksForDate, roles: ALL_ROLES },
  { method: 'PUT', pattern: /^\/api\/attendance\/(?<date>\d{4}-\d{2}-\d{2})\/marks$/, handler: setMarks, roles: TRACKER_ONLY },
  { method: 'POST', pattern: /^\/api\/attendance\/(?<date>\d{4}-\d{2}-\d{2})\/sessions$/, handler: submitSession, roles: TRACKER_ONLY },
  { method: 'GET', pattern: /^\/api\/sessions\/(?<date>\d{4}-\d{2}-\d{2})$/, handler: sessionsForDate, roles: ALL_ROLES },

  // Verifications
  { method: 'PUT', pattern: /^\/api\/verifications\/(?<date>\d{4}-\d{2}-\d{2})\/(?<studentId>[\w-]+)$/, handler: setVerification, roles: TRACKER_ONLY },

  // Call jobs — operators work the queue; trackers/admins can view
  { method: 'GET', pattern: /^\/api\/call-jobs$/, handler: callJobs, roles: ALL_ROLES },
  { method: 'PATCH', pattern: /^\/api\/call-jobs\/(?<id>[\w-]+)$/, handler: updateCallJob, roles: OPERATOR_ONLY },
  { method: 'GET', pattern: /^\/api\/call-jobs\/(?<id>[\w-]+)\/events$/, handler: callJobEvents, roles: ALL_ROLES },

  // Staff management — admin only; password provisioning/reset included.
  { method: 'GET', pattern: /^\/api\/staff$/, handler: listStaff, roles: ADMIN_ONLY },
  { method: 'POST', pattern: /^\/api\/staff$/, handler: createStaff, roles: ADMIN_ONLY },
  { method: 'PATCH', pattern: /^\/api\/staff\/(?<id>[\w-]+)$/, handler: updateStaff, roles: ADMIN_ONLY },
  { method: 'PUT', pattern: /^\/api\/staff\/(?<id>[\w-]+)\/password$/, handler: resetStaffPassword, roles: ADMIN_ONLY },

  // Settings — admin only
  { method: 'GET', pattern: /^\/api\/settings$/, handler: getSettings, roles: ALL_ROLES },
  { method: 'PUT', pattern: /^\/api\/settings$/, handler: updateSettings, roles: ADMIN_ONLY },
];

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') return preflight(env, request);

    const url = new URL(request.url);
    const db = new Database(env.DB);
    const user = await authenticate(request, env);

    for (const route of routes) {
      const match = url.pathname.match(route.pattern);
      if (!match || route.method !== request.method) continue;

      if (route.roles) {
        if (!user) return withCors(errorResponse('Unauthorized', 401), env, request);
        const denied = requireRole(user, ...route.roles);
        if (denied) return withCors(denied, env, request);
      }

      try {
        const res = await route.handler({
          request, env, db, url, user,
          params: match.groups ?? {},
        });
        return withCors(res, env, request);
      } catch {
        // Log server-side; return a generic message to the client.
        console.error('handler error', url.pathname);
        return withCors(errorResponse('Internal server error', 500), env, request);
      }
    }

    return withCors(errorResponse('Not found', 404), env, request);
  },
} satisfies ExportedHandler<Env>;

// ---- Helpers ----

async function readJson<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

/** Resolve the display class name + section for a student row. */
async function classLabel(db: Database, student: StudentRow): Promise<{ className: string; section: string }> {
  const section = await db.getClassSection(student.section_id);
  const cls = await db.getClass(student.class_id);
  return { className: cls?.name ?? '', section: section?.section ?? '' };
}

// ---- Auth ----

async function login({ request, env, db }: RequestContext): Promise<Response> {
  const body = await readJson<{ email?: unknown; password?: unknown }>(request);
  if (!isNonEmptyString(body?.email) || !isNonEmptyString(body?.password)) {
    return errorResponse('Email and password are required', 400);
  }

  const staff = await db.getStaffByEmail(body.email);

  // Rate limiting: clear expired lockouts, then reject locked accounts.
  await db.clearExpiredLockouts();
  if (staff) {
    const throttle = await db.getThrottle(staff.id);
    if (throttle?.locked_until && new Date(throttle.locked_until) > new Date()) {
      return errorResponse('Too many failed attempts. Try again later.', 429);
    }
  }

  // Same generic error whether the email or password is wrong (no user enumeration).
  if (!staff?.password_hash || !(await verifyPassword(body.password, staff.password_hash))) {
    if (staff) await db.recordLoginFailure(staff.id, LOGIN_MAX_FAILURES, LOGIN_LOCKOUT_MS);
    return errorResponse('Invalid email or password', 401);
  }
  if (staff.status !== 'active') {
    return errorResponse('This account is inactive. Ask an administrator to reactivate it.', 403);
  }

  await db.resetThrottle(staff.id);
  const token = await issueToken(staff.id, staff.token_version, env.AUTH_TOKEN_SECRET);
  await db.audit('auth', staff.id, 'auth.login', { id: staff.id, role: staff.role }, {});
  return json({ token, user: { id: staff.id, name: staff.name, role: staff.role } });
}

// ---- Staff provisioning (admin only) ----

interface StaffPayload {
  name?: unknown;
  role?: unknown;
  email?: unknown;
  phone?: unknown;
}

interface PasswordPayload {
  password?: unknown;
}

const VALID_ROLES: Role[] = ['Attendance Tracker', 'Call Centre Operator', 'Administrator'];

/** Minimum length + at least one letter and one digit. */
function isAcceptablePassword(v: unknown): v is string {
  return typeof v === 'string' && v.length >= 10 && /[a-zA-Z]/.test(v) && /\d/.test(v);
}

async function listStaff({ db }: RequestContext): Promise<Response> {
  // Password hashes never leave the server.
  return json(await db.listStaff());
}

async function createStaff({ request, db, user }: RequestContext): Promise<Response> {
  const body = await readJson<StaffPayload & { password?: unknown }>(request);
  if (!body || !isNonEmptyString(body.name) || !isNonEmptyString(body.email)
    || typeof body.role !== 'string' || !VALID_ROLES.includes(body.role as Role)) {
    return errorResponse('name, email and a valid role are required', 400);
  }
  if (!isAcceptablePassword(body.password)) {
    return errorResponse('Password must be at least 10 characters with letters and digits', 400);
  }

  const id = crypto.randomUUID();
  const passwordHash = await hashPassword(body.password);
  try {
    await db.createStaffWithPassword(id, {
      name: body.name.trim(),
      role: body.role,
      email: body.email.trim().toLowerCase(),
      phone: isNonEmptyString(body.phone) ? body.phone.trim() : null,
      password_hash: passwordHash,
    });
  } catch {
    return errorResponse('Could not create staff member (email already exists, or invalid role)', 409);
  }
  await db.audit('staff', id, 'staff.create', { id: user!.id, role: user!.role }, { email: body.email.trim().toLowerCase(), role: body.role });
  return json({ id }, 201);
}

interface StaffPatch {
  name?: unknown;
  role?: unknown;
  email?: unknown;
  phone?: unknown;
  status?: unknown;
}

async function updateStaff({ request, db, user, params }: RequestContext): Promise<Response> {
  const target = await db.getStaff(params.id);
  if (!target) return errorResponse('Staff member not found', 404);

  const body = await readJson<StaffPatch>(request);
  if (!body) return errorResponse('Invalid request body', 400);

  const next = {
    name: isNonEmptyString(body.name) ? body.name.trim() : target.name,
    role: typeof body.role === 'string' && VALID_ROLES.includes(body.role as Role) ? body.role : target.role,
    email: isNonEmptyString(body.email) ? body.email.trim().toLowerCase() : target.email,
    phone: isNonEmptyString(body.phone) ? body.phone.trim() : target.phone,
    status: body.status === 'on-leave' ? 'on-leave' : body.status === 'active' ? 'active' : target.status,
  };
  try {
    await db.run(
      'UPDATE staff SET name = ?, role = ?, email = ?, phone = ?, status = ? WHERE id = ?',
      next.name, next.role, next.email, next.phone, next.status, params.id
    );
  } catch {
    return errorResponse('Could not update staff member (email already exists, or invalid role)', 409);
  }
  await db.audit('staff', params.id, 'staff.update', { id: user!.id, role: user!.role }, { from: target.name, to: next.name });
  return json({ ok: true });
}

async function resetStaffPassword({ request, db, user, params }: RequestContext): Promise<Response> {
  const target = await db.getStaff(params.id);
  if (!target) return errorResponse('Staff member not found', 404);

  const body = await readJson<PasswordPayload>(request);
  if (!isAcceptablePassword(body?.password)) {
    return errorResponse('Password must be at least 10 characters with letters and digits', 400);
  }

  const passwordHash = await hashPassword(body.password);
  // Bump token_version so every token issued before the reset stops verifying.
  await db.run(
    'UPDATE staff SET password_hash = ?, token_version = token_version + 1 WHERE id = ?',
    passwordHash, params.id
  );
  // Invalidate any active sessions by force-locking nothing but recording the reset;
  // tokens remain valid until expiry — see report note on token revocation.
  await db.resetThrottle(params.id);
  await db.audit('staff', params.id, 'staff.password_reset', { id: user!.id, role: user!.role }, {});
  return json({ ok: true });
}

// ---- Students ----

interface StudentPayload {
  roll_number?: unknown;
  name?: unknown;
  class_id?: unknown;
  section_id?: unknown;
  parent_name?: unknown;
  parent_phone?: unknown;
  status?: unknown;
}

interface CreateStudentPayload extends StudentPayload {
  password?: unknown;
}

async function listClasses({ db }: RequestContext): Promise<Response> {
  const rows = await db.query('SELECT * FROM classes ORDER BY name');
  return json(rows.results);
}

async function listClassSections({ db }: RequestContext): Promise<Response> {
  const rows = await db.query('SELECT * FROM class_sections ORDER BY class_id, section');
  return json(rows.results);
}

async function listStudents({ db }: RequestContext): Promise<Response> {
  const rows = await db.query(
    'SELECT id, roll_number, name, class_id, section_id, parent_name, parent_phone, status FROM students ORDER BY roll_number'
  );
  return json(rows.results);
}

async function createStudent({ request, db, user }: RequestContext): Promise<Response> {
  const body = await readJson<StudentPayload>(request);
  if (!body || !isNonEmptyString(body.roll_number) || !isNonEmptyString(body.name)
    || !isNonEmptyString(body.class_id) || !isNonEmptyString(body.section_id)) {
    return errorResponse('roll_number, name, class_id and section_id are required', 400);
  }
  const status = body.status === 'inactive' ? 'inactive' : 'active';
  const id = crypto.randomUUID();
  try {
    await db.run(
      `INSERT INTO students (id, roll_number, name, class_id, section_id, parent_name, parent_phone, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      id, body.roll_number.trim(), body.name.trim(), body.class_id, body.section_id,
      isNonEmptyString(body.parent_name) ? body.parent_name.trim() : null,
      isNonEmptyString(body.parent_phone) ? body.parent_phone.trim() : null,
      status
    );
  } catch {
    return errorResponse('Could not create student (duplicate roll number for this class/section, or invalid class/section)', 409);
  }
  await db.audit('staff', id, 'student.create', { id: user!.id, role: user!.role }, { roll_number: body.roll_number });
  return json({ id }, 201);
}

async function updateStudent({ request, db, user, params }: RequestContext): Promise<Response> {
  const existing = await db.getStudent(params.id);
  if (!existing) return errorResponse('Student not found', 404);

  const body = await readJson<StudentPayload>(request);
  if (!body) return errorResponse('Invalid request body', 400);

  const next = {
    roll_number: isNonEmptyString(body.roll_number) ? body.roll_number.trim() : existing.roll_number,
    name: isNonEmptyString(body.name) ? body.name.trim() : existing.name,
    class_id: isNonEmptyString(body.class_id) ? body.class_id : existing.class_id,
    section_id: isNonEmptyString(body.section_id) ? body.section_id : existing.section_id,
    parent_name: isNonEmptyString(body.parent_name) ? body.parent_name.trim() : existing.parent_name,
    parent_phone: isNonEmptyString(body.parent_phone) ? body.parent_phone.trim() : existing.parent_phone,
    status: body.status === 'inactive' || body.status === 'active' ? body.status : existing.status,
  };
  try {
    await db.run(
      `UPDATE students SET roll_number = ?, name = ?, class_id = ?, section_id = ?,
         parent_name = ?, parent_phone = ?, status = ? WHERE id = ?`,
      next.roll_number, next.name, next.class_id, next.section_id,
      next.parent_name, next.parent_phone, next.status, params.id
    );
  } catch {
    return errorResponse('Could not update student (duplicate roll number for this class/section, or invalid class/section)', 409);
  }
  await db.audit('staff', params.id, 'student.update', { id: user!.id, role: user!.role }, { from: existing, to: next });
  return json({ ok: true });
}

async function deleteStudent({ db, user, params }: RequestContext): Promise<Response> {
  const existing = await db.getStudent(params.id);
  if (!existing) return errorResponse('Student not found', 404);
  try {
    await db.run('DELETE FROM students WHERE id = ?', params.id);
  } catch {
    return errorResponse('Could not delete student (attendance history references this student)', 409);
  }
  await db.audit('staff', params.id, 'student.delete', { id: user!.id, role: user!.role }, { roll_number: existing.roll_number });
  return json({ ok: true });
}

// ---- Attendance ----

async function marksForDate({ db, params }: RequestContext): Promise<Response> {
  const rows = await db.marksForDate(params.date);
  return json(rows);
}

interface MarksPayload {
  marks?: unknown; // { studentId: 'present' | 'absent' }
}

async function setMarks({ request, db, user, params }: RequestContext): Promise<Response> {
  const body = await readJson<MarksPayload>(request);
  const marks = body?.marks;
  if (!marks || typeof marks !== 'object') return errorResponse('marks object is required', 400);

  const entries = Object.entries(marks as Record<string, unknown>).filter(([sid, mark]) =>
    isNonEmptyString(sid) && (mark === 'present' || mark === 'absent')
  );
  if (entries.length === 0) return errorResponse('No valid marks provided', 400);

  // Lockout is enforced by DB triggers, but check first for a clean 409.
  for (const [studentId] of entries) {
    const student = await db.getStudent(studentId);
    if (!student) return errorResponse('Unknown student in marks', 400);
    if (await db.isSessionSubmitted(params.date, student.class_id, student.section_id)) {
      return errorResponse('Attendance is locked for this class and section', 409);
    }
  }

  // Transactional write: all marks are stored, or none are. A session submitted
  // concurrently trips the DB lockout trigger, which surfaces as a 409 below.
  try {
    const statements = entries.map(([studentId, mark]) =>
      db.prepare(
        `INSERT INTO attendance_records (id, student_id, record_date, mark, marked_by)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (student_id, record_date)
         DO UPDATE SET mark = excluded.mark, marked_by = excluded.marked_by, marked_at = datetime('now')`
      ).bind(crypto.randomUUID(), studentId, params.date, mark as string, user!.id)
    );
    await db.batch(statements);
  } catch {
    const stillUnlocked = await Promise.all(
      entries.map(async ([studentId]) => {
        const student = await db.getStudent(studentId);
        return student ? !(await db.isSessionSubmitted(params.date, student.class_id, student.section_id)) : true;
      })
    );
    if (stillUnlocked.some((unlocked) => !unlocked)) {
      return errorResponse('Attendance is locked for this class and section', 409);
    }
    return errorResponse('Could not save attendance marks', 500);
  }
  await db.audit('attendance_record', params.date, 'attendance.set_marks', { id: user!.id, role: user!.role }, { count: entries.length });
  return json({ ok: true, count: entries.length });
}

interface SubmitPayload {
  class_id?: unknown;
  section_id?: unknown;
  roster_count?: unknown;
  present_count?: unknown;
  absent_count?: unknown;
  unmarked_count?: unknown;
}

async function submitSession({ request, db, user, params }: RequestContext): Promise<Response> {
  const body = await readJson<SubmitPayload>(request);
  if (!body || !isNonEmptyString(body.class_id) || !isNonEmptyString(body.section_id)) {
    return errorResponse('class_id and section_id are required', 400);
  }
  const roster = Number(body.roster_count);
  const present = Number(body.present_count ?? 0);
  const absent = Number(body.absent_count ?? 0);
  const unmarked = Number(body.unmarked_count ?? 0);
  if (![roster, present, absent, unmarked].every((n) => Number.isInteger(n) && n >= 0)) {
    return errorResponse('Counts must be non-negative integers', 400);
  }
  if (await db.isSessionSubmitted(params.date, body.class_id, body.section_id)) {
    return errorResponse('Session already submitted for this date, class and section', 409);
  }

  const id = crypto.randomUUID();
  try {
    await db.run(
      `INSERT INTO attendance_sessions (id, session_date, class_id, section_id, submitted_by,
         roster_count, present_count, absent_count, unmarked_count)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, params.date, body.class_id, body.section_id, user!.id,
      roster, present, absent, unmarked
    );
  } catch {
    return errorResponse('Could not submit session (incomplete counts or already submitted)', 409);
  }

  // Link the submitted marks to the session for the audit trail.
  await db.run(
    `UPDATE attendance_records SET session_id = ?
     WHERE record_date = ? AND student_id IN (SELECT id FROM students WHERE class_id = ? AND section_id = ?)`,
    id, params.date, body.class_id, body.section_id
  );
  await db.audit('attendance_session', id, 'session.submit', { id: user!.id, role: user!.role }, {
    date: params.date, class_id: body.class_id, section_id: body.section_id, roster, present, absent, unmarked,
  });
  return json({ id }, 201);
}

async function sessionsForDate({ db, params }: RequestContext): Promise<Response> {
  const rows = await db.query('SELECT * FROM attendance_sessions WHERE session_date = ?', params.date);
  return json(rows.results);
}

// ---- Verifications ----

interface VerificationPayload {
  status?: unknown; // 'pending' | 'verified-absent' | 'verified-present'
}

async function setVerification({ request, db, user, params }: RequestContext): Promise<Response> {
  const body = await readJson<VerificationPayload>(request);
  const status = body?.status;
  if (status !== 'pending' && status !== 'verified-absent' && status !== 'verified-present') {
    return errorResponse('status must be pending, verified-absent or verified-present', 400);
  }
  const student = await db.getStudent(params.studentId);
  if (!student) return errorResponse('Student not found', 404);

  const existing = await db.getVerification(params.studentId, params.date);
  try {
    if (existing) {
      await db.run(
        `UPDATE verifications SET status = ?, verified_by = ?, verified_at = datetime('now')
         WHERE student_id = ? AND verification_date = ?`,
        status, user!.id, params.studentId, params.date
      );
    } else {
      await db.run(
        'INSERT INTO verifications (id, student_id, verification_date, status, verified_by) VALUES (?, ?, ?, ?, ?)',
        crypto.randomUUID(), params.studentId, params.date, status, user!.id
      );
    }
  } catch {
    return errorResponse('Could not save verification', 409);
  }

  // INSERT as verified-absent and UPDATE to verified-absent both create/restore jobs.
  if (status === 'verified-absent') {
    const { className, section } = await classLabel(db, student);
    await db.upsertCallJobForVerifiedAbsent(student, className, section, params.date);
  }
  // Undo (verified-absent -> anything else): the DB trigger cancels a pending job;
  // a job already started or completed is historical and stays as is.

  await db.audit('verification', `${params.studentId}:${params.date}`,
    existing ? 'verification.update' : 'verification.create',
    { id: user!.id, role: user!.role },
    { from: existing?.status ?? null, to: status }
  );
  return json({ ok: true });
}

// ---- Call jobs ----

async function callJobs({ db, url }: RequestContext): Promise<Response> {
  const date = url.searchParams.get('date') ?? undefined;
  const rows = await db.activeCallJobs(date);
  return json(rows);
}

interface CallJobPatch {
  status?: unknown;
  note?: unknown;
}

async function updateCallJob({ request, db, user, params }: RequestContext): Promise<Response> {
  const job = await db.getCallJob(params.id);
  if (!job) return errorResponse('Call job not found', 404);

  const body = await readJson<CallJobPatch>(request);
  if (!body) return errorResponse('Invalid request body', 400);

  const VALID = ['pending', 'calling', 'completed', 'no-answer', 'cancelled'] as const;
  let status = job.status;
  let attempts = job.attempts;
  let lastCallAt = job.last_call_at;

  if (body.status !== undefined) {
    if (typeof body.status !== 'string' || !VALID.includes(body.status as typeof VALID[number])) {
      return errorResponse('Invalid status', 400);
    }
    status = body.status as typeof VALID[number];
    if (status === 'completed' || status === 'no-answer') {
      attempts += 1;
      lastCallAt = new Date().toISOString();
    } else if (status === 'calling') {
      lastCallAt = new Date().toISOString();
    }
  }

  const note = isNonEmptyString(body.note) ? body.note : job.note;
  try {
    await db.run(
      "UPDATE call_jobs SET status = ?, attempts = ?, last_call_at = ?, note = ? WHERE id = ?",
      status, attempts, lastCallAt, note, params.id
    );
  } catch {
    return errorResponse('Could not update call job', 409);
  }

  await db.audit('call_job', params.id,
    status !== job.status ? `call_job.${status}` : 'call_job.note',
    { id: user!.id, role: user!.role },
    { from: job.status, to: status, attempts, note: note !== job.note ? note : undefined }
  );
  return json({ ok: true });
}

async function callJobEvents({ db, params }: RequestContext): Promise<Response> {
  const rows = await db.query(
    'SELECT * FROM audit_events WHERE entity_type = ? AND entity_id = ? ORDER BY created_at ASC',
    'call_job', params.id
  );
  return json(rows.results);
}

// ---- Settings ----

async function getSettings({ db }: RequestContext): Promise<Response> {
  const row = await db.getSettings();
  if (!row) return errorResponse('Settings not initialised', 500);
  return json(row);
}

interface SettingsPayload {
  attendance_deadline?: unknown;
  deadline_grace_minutes?: unknown;
  call_hours_start?: unknown;
  call_hours_end?: unknown;
  max_call_attempts?: unknown;
}

async function updateSettings({ request, db, user }: RequestContext): Promise<Response> {
  const current = await db.getSettings();
  if (!current) return errorResponse('Settings not initialised', 500);

  const body = await readJson<SettingsPayload>(request);
  if (!body) return errorResponse('Invalid request body', 400);

  const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
  const next = {
    attendance_deadline: isNonEmptyString(body.attendance_deadline) && TIME.test(body.attendance_deadline)
      ? body.attendance_deadline : current.attendance_deadline,
    deadline_grace_minutes: Number.isInteger(body.deadline_grace_minutes) && Number(body.deadline_grace_minutes) >= 0
      ? Number(body.deadline_grace_minutes) : current.deadline_grace_minutes,
    call_hours_start: isNonEmptyString(body.call_hours_start) && TIME.test(body.call_hours_start)
      ? body.call_hours_start : current.call_hours_start,
    call_hours_end: isNonEmptyString(body.call_hours_end) && TIME.test(body.call_hours_end)
      ? body.call_hours_end : current.call_hours_end,
    max_call_attempts: Number.isInteger(body.max_call_attempts) && Number(body.max_call_attempts) >= 0
      ? Number(body.max_call_attempts) : current.max_call_attempts,
  };
  await db.run(
    `UPDATE settings SET attendance_deadline = ?, deadline_grace_minutes = ?,
       call_hours_start = ?, call_hours_end = ?, max_call_attempts = ? WHERE id = 'app'`,
    next.attendance_deadline, next.deadline_grace_minutes,
    next.call_hours_start, next.call_hours_end, next.max_call_attempts
  );
  await db.audit('settings', 'app', 'settings.update', { id: user!.id, role: user!.role }, { from: current, to: next });
  return json(next);
}
