import * as XLSX from 'xlsx';
import { courses, fmtHour, rooms, teachers, validatePlacement } from './domain.js';

const DAY = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri' };
export const COLUMNS = 'course_code, course_title, teacher_email, room_number, day, start_time, end_time (optional: enrollment, required_room_type)';

export const SAMPLE_ROWS = [
  ['PHY101', 'Mechanics', 'a.rahman@campus.edu', 'SCI-101', 'Mon', '09:00', '10:00', 95, 'Lecture Hall'],
  ['PHY101', 'Mechanics', 'a.rahman@campus.edu', 'SCI-101', 'Wed', '09:00', '10:00'],
  ['CS201', 'Data Structures', 'd.okafor@campus.edu', 'ENG-201', 'Tue', '10:00', '12:00', 80, 'Lecture Hall'],
  ['CS230', 'Systems Programming Lab', 't.hussain@campus.edu', 'ENG-C1', 'Thu', '13:00', '15:00', 40, 'Lab'],
  ['CHM110', 'Organic Chemistry Lab', 'm.lin@campus.edu', 'SCI-L1', 'Fri', '08:00', '10:00', 28, 'Lab'],
  ['DSN150', 'Visual Communication', 's.marin@campus.edu', 'ENG-D1', 'Wed', '11:00', '12:00', 22, 'Studio'],
].map((r) => ({ course_code: r[0], course_title: r[1], teacher_email: r[2], room_number: r[3], day: r[4], start_time: r[5], end_time: r[6], enrollment: r[7] ?? '', required_room_type: r[8] ?? '' }));

/** Reads the first sheet of a .csv/.xlsx/.xls file into rows with normalised column names. */
export async function readSheet(file) {
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const raw = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false });
  if (!raw.length) throw new Error('The file has no rows.');
  return raw.map((o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k.trim().toLowerCase().replace(/\s+/g, '_'), v])));
}

function parseTime(v) {
  const m = String(v).trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!m) return null;
  let h = +m[1];
  const ap = (m[3] || '').toLowerCase();
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  return h + +(m[2] || 0) / 60;
}

/**
 * Validates every row against the hard constraints and returns the resulting
 * slot list. Nothing is mutated: new courses are returned for the caller to add.
 */
export function buildTimetable(rows, base = []) {
  const out = [...base];
  const errors = [];
  const newCourses = [];
  let slotId = Math.max(0, ...base.map((s) => s.id)) + 1;
  let courseId = Math.max(0, ...courses.map((c) => c.id)) + 1;
  const g = (r, ...keys) => { for (const k of keys) if (r[k] !== undefined && String(r[k]).trim() !== '') return String(r[k]).trim(); return ''; };
  const known = () => [...courses, ...newCourses];

  rows.forEach((r, i) => {
    const line = i + 2;
    const fail = (m) => errors.push({ line, message: m });
    const code = g(r, 'course_code', 'code', 'course');
    const tv = g(r, 'teacher_email', 'teacher', 'email').toLowerCase();
    const rv = g(r, 'room_number', 'room').toLowerCase();
    const day = DAY[g(r, 'day').slice(0, 3).toLowerCase()];
    if (!code) return fail('Missing course_code.');
    const teacher = teachers.find((t) => tv && (t.email.toLowerCase() === tv || t.name.toLowerCase().includes(tv)));
    const room = rooms.find((x) => x.number.toLowerCase() === rv);
    if (!teacher) return fail(`Teacher “${tv || 'blank'}” not found.`);
    if (!room) return fail(`Room “${rv || 'blank'}” not found.`);
    if (!day) return fail(`Day “${g(r, 'day')}” must be Mon–Fri.`);
    const start = parseTime(g(r, 'start_time', 'start'));
    const end = parseTime(g(r, 'end_time', 'end'));
    if (start === null) return fail('start_time must look like 09:00.');
    const from = Math.floor(start);
    const to = end === null ? from + 1 : Math.ceil(end);
    if (to <= from || from < 8 || to > 16) return fail('Times must be between 08:00 and 16:00 and end after start.');
    let course = known().find((c) => c.code.toLowerCase() === code.toLowerCase());
    if (!course) {
      course = { id: courseId++, code, title: g(r, 'course_title', 'title') || code, dept: teacher.dept, enrollment: +g(r, 'enrollment') || 0, requiredType: g(r, 'required_room_type', 'room_type') || room.type, weeklyHours: 0 };
      newCourses.push(course);
    }
    for (let hour = from; hour < to; hour++) {
      const slot = { id: slotId++, courseId: course.id, teacherId: teacher.id, roomId: room.id, day, hour };
      const issues = validate(out, slot, [...courses, ...newCourses]);
      if (issues.length) errors.push({ line, message: `${code} ${day} ${fmtHour(hour)}: ${issues[0]}` });
      else { out.push(slot); if (newCourses.includes(course)) course.weeklyHours++; }
    }
  });
  return { slots: out, errors, newCourses, added: out.length - base.length };
}

// validatePlacement reads the shared `courses` list, so new courses are
// registered temporarily while a row is checked.
function validate(slots, slot, pool) {
  const extra = pool.filter((c) => !courses.includes(c));
  courses.push(...extra);
  try { return validatePlacement(slots, slot, {}); } finally { courses.splice(courses.length - extra.length, extra.length); }
}
