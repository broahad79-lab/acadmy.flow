import type { CallJob, ClassInfo, StaffMember, Student } from '../types';

// Local calendar date (not UTC) so the label never shifts a day across timezones.
function localDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const DEMO_TODAY = localDateKey(new Date());

export const CLASSES: ClassInfo[] = [
  { id: 'c6', name: 'Grade 6', sections: ['A', 'B'], classTeacher: 'Mrs. Sarah Whitfield', room: 'Room 101', studentCount: 48 },
  { id: 'c7', name: 'Grade 7', sections: ['A', 'B'], classTeacher: 'Mr. David Chen', room: 'Room 105', studentCount: 46 },
  { id: 'c8', name: 'Grade 8', sections: ['A', 'B', 'C'], classTeacher: 'Mrs. Anita Rao', room: 'Room 203', studentCount: 69 },
  { id: 'c9', name: 'Grade 9', sections: ['A', 'B'], classTeacher: 'Mr. James Okafor', room: 'Room 301', studentCount: 47 },
  { id: 'c10', name: 'Grade 10', sections: ['A', 'B'], classTeacher: 'Ms. Elena Petrova', room: 'Room 305', studentCount: 44 },
];

const FIRST_NAMES = [
  'Aarav', 'Maya', 'Liam', 'Sofia', 'Noah', 'Zara', 'Ethan', 'Aisha', 'Lucas', 'Amelia',
  'Kai', 'Priya', 'Omar', 'Isla', 'Daniel', 'Fatima', 'Leo', 'Grace', 'Yusuf', 'Nora',
  'Rohan', 'Chloe', 'Adam', 'Leah', 'Marcus', 'Anaya', 'Theo', 'Mia', 'Hassan', 'Ruby',
];
const LAST_NAMES = [
  'Sharma', 'Johnson', 'Garcia', 'Patel', 'Kim', 'Abdullah', 'Nguyen', 'Rossi', 'Khan', 'Thompson',
  'Silva', 'Mehta', 'Okafor', 'Andersson', 'Hassan', 'Brennan', 'Iyer', 'Moreau', 'Chen', 'Walker',
];

function pick<T>(arr: T[], i: number): T {
  return arr[i % arr.length];
}

const SECTION_COUNTS: { className: string; section: string; count: number }[] = [
  { className: 'Grade 6', section: 'A', count: 12 },
  { className: 'Grade 6', section: 'B', count: 10 },
  { className: 'Grade 7', section: 'A', count: 11 },
  { className: 'Grade 7', section: 'B', count: 10 },
  { className: 'Grade 8', section: 'A', count: 11 },
  { className: 'Grade 8', section: 'B', count: 10 },
  { className: 'Grade 8', section: 'C', count: 9 },
  { className: 'Grade 9', section: 'A', count: 11 },
  { className: 'Grade 9', section: 'B', count: 10 },
  { className: 'Grade 10', section: 'A', count: 10 },
  { className: 'Grade 10', section: 'B', count: 10 },
];

function generateStudents(): Student[] {
  const students: Student[] = [];
  let roll = 1;
  let i = 0;
  for (const g of SECTION_COUNTS) {
    for (let s = 1; s <= g.count; s++) {
      const first = pick(FIRST_NAMES, i * 7 + s * 3);
      const last = pick(LAST_NAMES, i * 5 + s * 2);
      students.push({
        id: `s${roll}`,
        rollNumber: String(roll).padStart(3, '0'),
        name: `${first} ${last}`,
        className: g.className,
        section: g.section,
        parentName: `${pick(LAST_NAMES, i * 3 + s)}, ${pick(['Mr.', 'Mrs.', 'Ms.'], roll)} ${pick(FIRST_NAMES, roll * 11)}`,
        parentPhone: `+1 (555) ${String(100 + (roll * 7) % 900).padStart(3, '0')}-${String(1000 + (roll * 137) % 9000).padStart(4, '0')}`,
        status: roll % 29 === 0 ? 'inactive' : 'active',
      });
      roll++;
      i++;
    }
  }
  return students;
}

export const SAMPLE_STUDENTS: Student[] = generateStudents();

export const SAMPLE_STAFF: StaffMember[] = [
  { id: 'st1', name: 'Laura Bennett', role: 'Attendance Tracker', email: 'laura.bennett@academyflow.io', phone: '+1 (555) 201-4477', status: 'active' },
  { id: 'st2', name: 'Miguel Santos', role: 'Attendance Tracker', email: 'miguel.santos@academyflow.io', phone: '+1 (555) 201-4482', status: 'active' },
  { id: 'st3', name: 'Priya Nair', role: 'Call Centre Operator', email: 'priya.nair@academyflow.io', phone: '+1 (555) 201-4490', status: 'active' },
  { id: 'st4', name: 'Robert Hale', role: 'Administrator', email: 'robert.hale@academyflow.io', phone: '+1 (555) 201-4501', status: 'active' },
  { id: 'st5', name: 'Amina Diallo', role: 'Attendance Tracker', email: 'amina.diallo@academyflow.io', phone: '+1 (555) 201-4512', status: 'active' },
  { id: 'st6', name: 'Tom Weaver', role: 'Call Centre Operator', email: 'tom.weaver@academyflow.io', phone: '+1 (555) 201-4520', status: 'active' },
];

export const SAMPLE_CALL_JOBS: CallJob[] = [
  { id: 'j1', studentId: 's104', studentName: 'Noah Garcia', className: 'Grade 8', section: 'A', parentName: 'Garcia, Mrs. Elena', parentPhone: '+1 (555) 218-0093', status: 'pending', attempts: 0, lastCallTime: null, note: '' },
  { id: 'j2', studentId: 's117', studentName: 'Zara Khan', className: 'Grade 9', section: 'A', parentName: 'Khan, Mr. Imran', parentPhone: '+1 (555) 241-5567', status: 'calling', attempts: 1, lastCallTime: '09:12 AM', note: 'Rang once, no answer.' },
  { id: 'j3', studentId: 's133', studentName: 'Omar Hassan', className: 'Grade 6', section: 'B', parentName: 'Hassan, Mrs. Layla', parentPhone: '+1 (555) 266-8821', status: 'completed', attempts: 2, lastCallTime: '08:47 AM', note: 'Parent confirmed sick leave with doctor note.' },
  { id: 'j4', studentId: 's078', studentName: 'Amelia Rossi', className: 'Grade 7', section: 'A', parentName: 'Rossi, Mr. Marco', parentPhone: '+1 (555) 190-3345', status: 'pending', attempts: 0, lastCallTime: null, note: '' },
  { id: 'j5', studentId: 's145', studentName: 'Yusuf Abdullah', className: 'Grade 10', section: 'B', parentName: 'Abdullah, Mrs. Halima', parentPhone: '+1 (555) 273-1140', status: 'no-answer', attempts: 3, lastCallTime: '09:31 AM', note: 'Three attempts, voicemail each time.' },
  { id: 'j6', studentId: 's061', studentName: 'Leo Thompson', className: 'Grade 6', section: 'A', parentName: 'Thompson, Ms. Karen', parentPhone: '+1 (555) 188-7742', status: 'completed', attempts: 1, lastCallTime: '08:15 AM', note: 'Family emergency, will return tomorrow.' },
];

// Deterministic pseudo-random marks so the demo feels realistic but stable.
export function generateAttendanceForDate(students: Student[], date: string): Record<string, 'present' | 'absent'> {
  const marks: Record<string, 'present' | 'absent'> = {};
  let seed = 0;
  for (let k = 0; k < date.length; k++) seed = (seed * 31 + date.charCodeAt(k)) % 100000;
  const total = students.length;
  students.forEach((s, idx) => {
    const v = (seed + idx * 37) % 100;
    // ~12% absent overall
    marks[s.id] = v < 12 ? 'absent' : 'present';
  });
  void total;
  return marks;
}
