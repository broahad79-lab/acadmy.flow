import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import {
  DEMO_TODAY,
  SAMPLE_CALL_JOBS,
  SAMPLE_STUDENTS,
  SAMPLE_STAFF,
  generateAttendanceForDate,
} from '../data/sampleData';
import type {
  AttendanceMark, AttendanceSession, AppSettings, CallJob, StaffMember, Student, VerificationStatus,
} from '../types';

interface AppState {
  students: Student[];
  staff: StaffMember[];
  attendance: Record<string, AttendanceMark>; // key: `${date}|${studentId}`
  sessions: AttendanceSession[];
  verifications: Record<string, VerificationStatus>; // key: `${date}|${studentId}`
  callJobs: CallJob[];
  settings: AppSettings;
  addStudent: (s: Omit<Student, 'id' | 'status'>) => void;
  updateStudent: (id: string, s: Omit<Student, 'id' | 'status'>) => void;
  importStudents: (rows: Omit<Student, 'id' | 'status'>[]) => number;
  removeStudent: (id: string) => void;
  setMark: (date: string, studentId: string, mark: AttendanceMark | null) => void;
  markAllForGroup: (date: string, studentIds: string[], mark: AttendanceMark) => void;
  isSessionSubmitted: (date: string, className: string, section: string) => boolean;
  submitSession: (date: string, className: string, section: string, rosterCount: number) => void;
  setVerification: (date: string, studentId: string, v: VerificationStatus) => void;
  setCallJobStatus: (jobId: string, status: CallJob['status']) => void;
  addNote: (jobId: string, note: string) => void;
  updateSettings: (s: Partial<AppSettings>) => void;
  getMark: (date: string, studentId: string) => AttendanceMark | undefined;
  addStaff: (s: Omit<StaffMember, 'id'>) => void;
  updateStaff: (id: string, s: Partial<Omit<StaffMember, 'id'>>) => void;
  setStaffStatus: (id: string, status: StaffMember['status']) => void;
}

const AppContext = createContext<AppState | null>(null);

function keyFor(date: string, studentId: string) {
  return `${date}|${studentId}`;
}

const CURRENT_USER = 'Laura Bennett'; // demo: signed-in attendance staff
const DEFAULT_SETTINGS: AppSettings = {
  attendanceDeadline: '08:30',
  deadlineGraceMinutes: '15',
  callHoursStart: '08:00',
  callHoursEnd: '17:00',
  maxCallAttempts: '3',
};

export function AppProvider({ children }: { children: ReactNode }) {
  const [students, setStudents] = useState<Student[]>(SAMPLE_STUDENTS);
  const [staff, setStaff] = useState<StaffMember[]>(SAMPLE_STAFF);
  const [attendance, setAttendance] = useState<Record<string, AttendanceMark>>(() => {
    const marks = generateAttendanceForDate(SAMPLE_STUDENTS, DEMO_TODAY);
    const rec: Record<string, AttendanceMark> = {};
    for (const [sid, m] of Object.entries(marks)) rec[keyFor(DEMO_TODAY, sid)] = m;
    return rec;
  });
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [verifications, setVerifications] = useState<Record<string, VerificationStatus>>({});
  const [callJobs, setCallJobs] = useState<CallJob[]>(SAMPLE_CALL_JOBS);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  const value = useMemo<AppState>(() => {
    const findStudent = (id: string) => students.find((s) => s.id === id);

    const createCallJob = (student: Student, date: string): CallJob => ({
      id: `j${date}-${student.id}-${Date.now()}`,
      studentId: student.id,
      studentName: student.name,
      className: student.className,
      section: student.section,
      parentName: student.parentName || 'Not provided',
      parentPhone: student.parentPhone || 'Not provided',
      status: 'pending',
      attempts: 0,
      lastCallTime: null,
      note: `Auto-created: absence verified on ${date}.`,
    });

    return {
      students,
      staff,
      attendance,
      sessions,
      verifications,
      callJobs,
      settings,
      addStudent: (s) => {
        setStudents((prev) => {
          const student: Student = { ...s, id: `s${Date.now()}`, status: 'active' };
          return [student, ...prev];
        });
      },
      updateStudent: (id, s) => {
        setStudents((prev) => prev.map((st) => (st.id === id ? { ...st, ...s } : st)));
      },
      // Never overwrites or deletes existing students — only appends rows that
      // passed duplicate-roll validation on the caller side.
      importStudents: (rows) => {
        const inserted = rows.length;
        if (inserted > 0) {
          setStudents((prev) => [
            ...rows.map((s, i) => ({ ...s, id: `s${Date.now()}-${i}`, status: 'active' as const })),
            ...prev,
          ]);
        }
        return inserted;
      },
      removeStudent: (id) => setStudents((prev) => prev.filter((s) => s.id !== id)),
      setMark: (date, studentId, mark) => {
        setAttendance((prev) => {
          const next = { ...prev };
          const k = keyFor(date, studentId);
          if (mark === null) delete next[k];
          else next[k] = mark;
          return next;
        });
      },
      markAllForGroup: (date, ids, mark) => {
        setAttendance((prev) => {
          const next = { ...prev };
          for (const id of ids) next[keyFor(date, id)] = mark;
          return next;
        });
      },
      isSessionSubmitted: (date, className, section) =>
        sessions.some((s) => s.date === date && s.className === className && s.section === section),
      submitSession: (date, className, section, rosterCount) => {
        if (sessions.some((s) => s.date === date && s.className === className && s.section === section)) return;
        const group = students.filter(
          (s) => s.className === className && s.section === section && s.status === 'active'
        );
        const totals = {
          present: group.filter((s) => attendance[keyFor(date, s.id)] === 'present').length,
          absent: group.filter((s) => attendance[keyFor(date, s.id)] === 'absent').length,
          unmarked: group.filter((s) => !attendance[keyFor(date, s.id)]).length,
          roster: rosterCount,
        };
        setSessions((prev) => [
          ...prev,
          {
            id: `sess-${date}-${className}-${section}`.replace(/\s/g, ''),
            date,
            className,
            section,
            submittedBy: CURRENT_USER,
            submittedAt: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
            totals,
          },
        ]);
      },
      setVerification: (date, studentId, v) => {
        setVerifications((prev) => ({ ...prev, [keyFor(date, studentId)]: v }));
        // Workflow rule: only Verified Absent becomes eligible for parent call jobs.
        const student = findStudent(studentId);
        if (v === 'verified-absent' && student) {
          setCallJobs((prev) => {
            const exists = prev.some((j) => j.studentId === studentId && j.note.includes(date));
            if (exists) return prev;
            return [createCallJob(student, date), ...prev];
          });
        }
        // Undoing a verification cancels the auto-created job, but only while it
        // is still untouched (never started) — initiated or completed calls are
        // historical records and are always preserved.
        if (v !== 'verified-absent') {
          setCallJobs((prev) =>
            prev.map((j) =>
              j.studentId === studentId && j.note.includes(date) && j.status === 'pending'
                ? { ...j, status: 'completed' as const, note: `${j.note} [Cancelled ${date}: verification undone]` }
                : j
            )
          );
        }
      },
      setCallJobStatus: (jobId, status) => {
        setCallJobs((prev) =>
          prev.map((j) => {
            if (j.id !== jobId) return j;
            const now = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
            if (status === 'completed' || status === 'no-answer') {
              return { ...j, status, attempts: j.attempts + 1, lastCallTime: now };
            }
            return { ...j, status, lastCallTime: status === 'calling' ? now : j.lastCallTime };
          })
        );
      },
      addNote: (jobId, note) => {
        setCallJobs((prev) => prev.map((j) => (j.id === jobId ? { ...j, note } : j)));
      },
      updateSettings: (s) => setSettings((prev) => ({ ...prev, ...s })),
      getMark: (date, studentId) => attendance[keyFor(date, studentId)],
      addStaff: (s) => {
        setStaff((prev) => [
          ...prev,
          { ...s, id: `st${Date.now()}` },
        ]);
      },
      updateStaff: (id, s) => {
        setStaff((prev) => prev.map((st) => (st.id === id ? { ...st, ...s } : st)));
      },
      setStaffStatus: (id, status) => {
        setStaff((prev) => prev.map((st) => (st.id === id ? { ...st, status } : st)));
      },
    };
  }, [students, staff, attendance, sessions, verifications, callJobs, settings]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppState {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
