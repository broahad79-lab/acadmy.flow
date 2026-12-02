/**
 * Typed D1 access layer for the AcademyFlow Worker.
 * Shared row types mirror src/types.ts but are DB-shaped (normalized).
 * No secrets live here: D1 is reached via the `DB` binding configured in wrangler.toml.
 */

export interface Env {
  DB: D1Database;
  AUTH_TOKEN_SECRET: string; // set via `wrangler secret put`, never in code
}

// ---- DB row types (snake_case mirrors the schema) ----

export interface ClassRow {
  id: string;
  name: string;
  class_teacher: string | null;
  room: string | null;
}

export interface ClassSectionRow {
  id: string;
  class_id: string;
  section: string;
}

export interface StaffRow {
  id: string;
  name: string;
  role: 'Attendance Tracker' | 'Call Centre Operator' | 'Administrator';
  email: string;
  phone: string | null;
  status: 'active' | 'on-leave';
  password_hash: string | null;
}

export interface StudentRow {
  id: string;
  roll_number: string;
  name: string;
  class_id: string;
  section_id: string;
  parent_name: string | null;
  parent_phone: string | null;
  status: 'active' | 'inactive';
}

export interface AttendanceSessionRow {
  id: string;
  session_date: string;
  class_id: string;
  section_id: string;
  submitted_by: string;
  submitted_at: string;
  roster_count: number;
  present_count: number;
  absent_count: number;
  unmarked_count: number;
}

export interface AttendanceRecordRow {
  id: string;
  session_id: string | null;
  student_id: string;
  record_date: string;
  mark: 'present' | 'absent';
  marked_by: string | null;
  marked_at: string;
}

export interface VerificationRow {
  id: string;
  student_id: string;
  verification_date: string;
  status: 'pending' | 'verified-absent' | 'verified-present';
  verified_by: string | null;
  verified_at: string;
}

export interface CallJobRow {
  id: string;
  student_id: string;
  job_date: string;
  status: 'pending' | 'calling' | 'completed' | 'no-answer' | 'cancelled';
  attempts: number;
  last_call_at: string | null;
  note: string;
}

export interface CallNoteRow {
  id: string;
  job_id: string;
  author_id: string | null;
  note: string;
}

export interface SettingsRow {
  id: 'app';
  attendance_deadline: string;
  deadline_grace_minutes: number;
  call_hours_start: string;
  call_hours_end: string;
  max_call_attempts: number;
}

// ---- Typed helpers over the raw D1 binding ----

export class Database {
  constructor(private db: D1Database) {}

  async query<T>(sql: string, ...params: unknown[]): Promise<D1Result<T>> {
    return this.db.prepare(sql).bind(...params).all<T>();
  }

  async first<T>(sql: string, ...params: unknown[]): Promise<T | null> {
    const row = await this.db.prepare(sql).bind(...params).first<T>();
    return row ?? null;
  }

  async run(sql: string, ...params: unknown[]): Promise<D1Result> {
    return this.db.prepare(sql).bind(...params).run();
  }

  batch(statements: D1PreparedStatement[]): Promise<D1Result[]> {
    return this.db.batch(statements);
  }

  prepare(sql: string): D1PreparedStatement {
    return this.db.prepare(sql);
  }

  // Common domain queries used by the API routes.

  getSettings(): Promise<SettingsRow | null> {
    return this.first<SettingsRow>('SELECT * FROM settings WHERE id = ?', 'app');
  }

  getStudentByRoll(classId: string, sectionId: string, roll: string): Promise<StudentRow | null> {
    return this.first<StudentRow>(
      'SELECT * FROM students WHERE class_id = ? AND section_id = ? AND roll_number = ?',
      classId, sectionId, roll
    );
  }

  isSessionSubmitted(date: string, classId: string, sectionId: string): Promise<boolean> {
    return this.first<{ one: 1 }>(
      'SELECT 1 AS one FROM attendance_sessions WHERE session_date = ? AND class_id = ? AND section_id = ?',
      date, classId, sectionId
    ).then((r) => r !== null);
  }

  marksForDate(date: string): Promise<AttendanceRecordRow[]> {
    return this.query<AttendanceRecordRow>(
      'SELECT * FROM attendance_records WHERE record_date = ?',
      date
    ).then((r) => r.results);
  }

  activeCallJobs(date?: string): Promise<CallJobRow[]> {
    const sql = date
      ? 'SELECT * FROM call_jobs WHERE job_date = ? ORDER BY created_at DESC'
      : 'SELECT * FROM call_jobs ORDER BY created_at DESC';
    return (date ? this.query<CallJobRow>(sql, date) : this.query<CallJobRow>(sql)).then((r) => r.results);
  }
}
