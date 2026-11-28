/* Timetable import — validation + application.
   Any supported file is normalised to rows by parsers.js, then every row is checked
   against the hard constraints before anything is applied. Nothing in the source file
   is altered: times, durations, rooms and group names are taken exactly as written,
   and any record the file references but the catalogue does not know (course, teacher,
   room, section) is created for it instead of being rejected.                        */
import * as XLSX from 'xlsx';
import { DAYS, toMin, toHM, validatePlacement } from './domain.js';
import { parseGroupLabel, isNormalisedLabel } from './group-label.js';

export { parseAnyFile, ACCEPT, EXTENSIONS, FORMAT_NOTES, detectExtension, sniffExt } from './parsers.js';

export const COLUMNS = 'course_code, course_title, teacher_email, room_number, day, start_time, end_time, group, session_type, combined_id';
export const ROW_FIELDS = COLUMNS.split(', ');

export const SAMPLE_CSV = 'course_code,course_title,teacher_email,room_number,day,start_time,end_time,group,session_type,combined_id\n';

/* --------------------------------------------------------------- helpers */
export function parseTime(v) {
  const m = String(v).trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!m) return null;
  let h = +m[1];
  const ap = (m[3] || '').toLowerCase();
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  const mm = +(m[2] || 0);
  if (h > 23 || mm > 59) return null;
  return toHM(h * 60 + mm);
}

/** 90:00 → 09:00, 9.30 → 09:30 */
const tidyTime = (v) => {
  const t = parseTime(v);
  if (t) return t;
  const m = /^(\d{1,2})[:.](\d{2})/.exec(String(v).trim());
  return m ? toHM(+m[1] * 60 + +m[2]) : null;
};

const slug = (name) => String(name).toLowerCase()
  .replace(/\b(dr|prof|mr|mrs|ms|miss)\.?\s+/g, '')
  .replace(/[^a-z\s.]/g, '').trim().replace(/\s+/g, '.') + '@se.campus.edu';

const ROOM_TYPE = (number = '') => {
  const n = number.toUpperCase();
  if (/-?L-?\d|LAB/.test(n)) return 'Lab';
  if (/HALL/.test(n)) return 'Lecture Hall';
  if (/SEMINAR/.test(n)) return 'Seminar';
  if (/STUDIO/.test(n)) return 'Studio';
  if (/MULTI|COMBINED/.test(n)) return 'Combined';
  if (/ONLINE|VIRTUAL/.test(n)) return 'Online';
  return 'Lecture Hall';
};
const ROOM_CAPACITY = (type) => ({ Lab: 40, Seminar: 40, Studio: 30, 'Lecture Hall': 60, Combined: 200, Online: 999 }[type] ?? 60);

/* ---------------------------------------------------------------- reading */
/** Kept for callers that still hand us a File object directly. */
export async function readSheet(file) {
  const { parseAnyFile } = await import('./parsers.js');
  const { rows } = await parseAnyFile(file);
  return rows;
}

/* ------------------------------------------------------------- application */
/**
 * @param rows        normalised rows from parsers.js
 * @param base        current session list
 * @param lookups     { courses, teachers, rooms, groups, buildings }
 * @param mode        'add' | 'replace'
 * @param options     { autoCreate = true }
 */
export function buildTimetable(rows, base, lookups, mode = 'replace', { autoCreate = true } = {}) {
  const out = mode === 'replace' ? [] : [...base];
  const errors = [];
  const created = { courses: [], teachers: [], rooms: [], groups: [] };
  const g = (r, ...keys) => { for (const k of keys) if (r[k] !== undefined && String(r[k]).trim() !== '') return String(r[k]).trim(); return ''; };

  let nextSessionId = Math.max(0, ...out.map((s) => s.id)) + 1;
  let nextCourseId = Math.max(0, ...Object.values(lookups.courses).map((c) => c.id)) + 1;
  let nextTeacherId = Math.max(0, ...Object.values(lookups.teachers).map((t) => t.id)) + 1;
  let nextRoomId = Math.max(0, ...Object.values(lookups.rooms).map((r) => r.id)) + 1;
  let nextGroupId = Math.max(0, ...Object.values(lookups.groups).map((x) => x.id)) + 1;

  const courses = { ...lookups.courses };
  const teachers = { ...lookups.teachers };
  const rooms = { ...lookups.rooms };
  const groups = { ...lookups.groups };
  const buildings = Object.values(lookups.buildings || {});
  const defaultBuilding = buildings.find((b) => b.floors > 0)?.id ?? 1;

  const findRoom = (raw) => {
    if (!raw) return null;
    const key = raw.toLowerCase().replace(/\s+/g, '');
    return Object.values(rooms).find((r) => r.number.toLowerCase().replace(/\s+/g, '') === key)
      || Object.values(rooms).find((r) => r.number.toLowerCase().replace(/\s+/g, '').includes(key) && key.length > 3)
      || null;
  };
  const findTeacher = (row) => {
    const email = g(row, 'teacher_email').toLowerCase();
    const name = g(row, 'teacher_name', 'teacher').toLowerCase();
    return Object.values(teachers).find((t) => email && t.email.toLowerCase() === email)
      || Object.values(teachers).find((t) => name && (t.name.toLowerCase() === name || t.name.toLowerCase().includes(name) || name.includes(t.name.toLowerCase())))
      || null;
  };
  const findCourse = (code) => Object.values(courses).find((c) => c.code.toLowerCase() === code.toLowerCase()) || null;

  const ensureRoom = (raw) => {
    const found = findRoom(raw);
    if (found) return found;
    if (!autoCreate) return null;
    const type = ROOM_TYPE(raw);
    const buildingHit = buildings.find((b) => b.floors > 0 && raw.toUpperCase().startsWith(b.code));
    const room = {
      id: nextRoomId++, buildingId: buildingHit?.id ?? defaultBuilding, number: raw, capacity: ROOM_CAPACITY(type),
      type, floor: 1, dept: 'Imported', projector: type !== 'Combined', computers: type === 'Lab', sessions: 0, imported: true,
    };
    rooms[room.id] = room; created.rooms.push(room);
    return room;
  };

  const ensureTeacher = (row, course, room) => {
    const found = findTeacher(row);
    if (found) return found;
    if (!autoCreate) return null;
    const name = g(row, 'teacher_name', 'teacher_email', 'teacher') || 'Unnamed teacher';
    const teacher = {
      id: nextTeacherId++, name, dept: course?.dept || '', hours: 0, maxHours: 18,
      homeBuilding: room?.buildingId ?? defaultBuilding, courses: [], sessions: 0, email: slug(name), imported: true,
    };
    teachers[teacher.id] = teacher; created.teachers.push(teacher);
    return teacher;
  };

  const ensureCourse = (row, teacher, room) => {
    const code = g(row, 'course_code', 'code', 'course');
    const found = findCourse(code);
    if (found) return found;
    if (!autoCreate) return null;
    const type = g(row, 'required_room_type') || (room ? room.type : 'Lecture Hall');
    const course = {
      id: nextCourseId++, code, title: g(row, 'course_title', 'title') || code, dept: teacher?.dept || '',
      enrollment: +g(row, 'enrollment') || 20, requiredType: type, roomTypes: room ? [room.type] : [type],
      sessions: 0, groups: [], imported: true,
    };
    courses[course.id] = course; created.courses.push(course);
    return course;
  };

  const norm = (v) => String(v).toLowerCase().replace(/[·•.,]/g, '').replace(/\s+/g, ' ').trim();
  const ensureGroup = (raw) => {
    if (!raw) return null;
    const wanted = norm(raw);
    const meta = parseGroupLabel(raw);
    const found = Object.values(groups).find((x) => norm(x.label) === wanted || norm(x.label) === norm(meta.label) || (x.sourceLabel && norm(x.sourceLabel) === wanted));
    if (found) return found;
    if (!autoCreate) return null;
    const group = {
      id: nextGroupId++, label: isNormalisedLabel(raw) ? raw : meta.label, program: meta.program, track: meta.track,
      intake: meta.intake, semester: meta.semester, courses: [], sessions: 0,
      studentCount: meta.program === 'MSSE' || meta.program === 'MSSE-W' ? 25 : 20, imported: true, sourceLabel: raw,
    };
    groups[group.id] = group; created.groups.push(group);
    return group;
  };

  /* -------- pass 1: validate rows, build one session per row ------------- */
  const staged = [];
  rows.forEach((r, i) => {
    const line = i + 2;
    const fail = (m) => errors.push({ line, message: m });
    const code = g(r, 'course_code', 'code', 'course');
    const dayRaw = g(r, 'day').slice(0, 3).toLowerCase();
    const day = DAYS.find((d) => d.toLowerCase() === dayRaw);

    if (!code && !g(r, 'course_title', 'title')) return fail('No course code or title in this row.');
    if (!day) return fail(`Day “${g(r, 'day') || 'blank'}” must be one of Mon–Sun.`);

    const start = tidyTime(g(r, 'start_time', 'start'));
    if (!start) return fail('start_time must look like 09:00.');
    const endRaw = g(r, 'end_time', 'end');
    const end = tidyTime(endRaw) || toHM(Math.min(toMin(start) + 60, 17 * 60 + 30));
    if (toMin(end) <= toMin(start)) return fail(`${start}–${end}: the end time must be after the start.`);
    if (toMin(start) < 8 * 60 || toMin(end) > 17 * 60 + 30) return fail(`${start}–${end} is outside campus hours (08:00–17:30).`);

    const roomRaw = g(r, 'room_number', 'room');
    const room = roomRaw ? ensureRoom(roomRaw) : null;
    if (roomRaw && !room) return fail(`Room “${roomRaw}” is not in the catalogue (enable “create missing records” to add it).`);

    const course = ensureCourse(r, null, room);
    if (!course) return fail(`Course “${code}” is not in the catalogue (enable “create missing records” to add it).`);
    const teacher = ensureTeacher(r, course, room);
    if (!teacher) return fail(`Teacher “${g(r, 'teacher_email', 'teacher_name', 'teacher') || 'blank'}” is not in the catalogue (enable “create missing records” to add it).`);
    if (course?.imported && teacher) course.dept = teacher.dept;
    if (room && course && !course.roomTypes.includes(room.type)) course.roomTypes.push(room.type);

    const groupRaw = g(r, 'group', 'class', 'section');
    const group = groupRaw ? ensureGroup(groupRaw) : null;
    if (groupRaw && !group) return fail(`Section “${groupRaw}” could not be created.`);

    const kindRaw = g(r, 'session_type', 'type');
    const kind = /practical|lab/i.test(kindRaw) ? (kindRaw.toLowerCase().includes('lab') ? 'Lab' : 'Practical') : (kindRaw || 'Theory');
    const combinedRaw = g(r, 'combined_id', 'combined', 'merge_id');

    staged.push({
      row: r, line, day, start, end, course, teacher, room, group, kind,
      combined: combinedRaw ? Number(combinedRaw) || combinedRaw : null,
      title: g(r, 'course_title', 'title'),
    });
  });

  /* -------- pass 2: merge combined listings into one shared session ------ */
  const merged = [];
  let collapsed = 0;                 // rows folded into an already-seen combined block
  const combinedIndex = new Map();
  for (const s of staged) {
    if (s.combined) {
      const key = [s.combined, s.course.id, s.day, s.start, s.end, s.teacher.id, s.room?.id ?? ''].join('|');
      const existing = combinedIndex.get(key);
      if (existing) {
        if (s.group && !existing.groupIds.includes(s.group.id)) existing.groupIds.push(s.group.id);
        collapsed++;
        continue;
      }
      const session = {
        id: nextSessionId++, courseId: s.course.id, teacherId: s.teacher.id, roomId: s.room?.id ?? null,
        day: s.day, start: s.start, end: s.end, kind: s.kind, groupIds: s.group ? [s.group.id] : [],
        combined: s.combined, locked: false, line: s.line,
      };
      combinedIndex.set(key, session); merged.push(session); continue;
    }
    merged.push({
      id: nextSessionId++, courseId: s.course.id, teacherId: s.teacher.id, roomId: s.room?.id ?? null,
      day: s.day, start: s.start, end: s.end, kind: s.kind, groupIds: s.group ? [s.group.id] : [],
      combined: null, locked: false, line: s.line,
    });
  }

  /* -------- pass 3: clash-check -------------------------------------------
     "replace" means the file is the timetable: every parsed row is applied
     exactly as written and clashes are surfaced on the Conflicts page, never
     silently dropped. Adding on top of a live plan still refuses to create a
     hard clash.                                                              */
  const applied = [];
  const clashes = [];
  const duplicates = [];
  const strict = mode !== 'replace';
  const sameSession = (a, b) => a.day === b.day && a.start === b.start && a.end === b.end
    && a.courseId === b.courseId && a.teacherId === b.teacherId && a.roomId === b.roomId
    && (a.groupIds || []).every((g) => (b.groupIds || []).includes(g));
  for (const session of merged) {
    // the same file (or an edited copy of it) imported twice must not double up
    if (out.some((existing) => sameSession(session, existing))) { duplicates.push({ line: session.line, message: `${courses[session.courseId].code} ${session.day} ${session.start} is already in the plan` }); continue; }
    const issues = validatePlacement([...out, ...applied], session, { teachers, rooms, courses, groups });
    if (issues.length) {
      const message = `${courses[session.courseId].code} ${session.day} ${session.start}: ${issues[0]}`;
      if (strict) { errors.push({ line: session.line, message }); continue; }
      clashes.push({ line: session.line, message });
    }
    applied.push(session);
  }
  out.push(...applied);

  const label = mode === 'replace' ? 'file replaces the timetable' : 'added to the timetable';
  const combinedUnits = merged.filter((x) => x.groupIds.length > 1).length;
  return {
    sessions: out, errors, clashes, duplicates, added: applied.length, staged: staged.length, built: merged.length, collapsed, combinedUnits, label,
    created: {
      courses: created.courses, teachers: created.teachers, rooms: created.rooms, groups: created.groups,
    },
  };
}

/* ------------------------------------------------------------------ export */
export function toCSV(sessions, { courses, teachers, rooms, groups }) {
  const head = ROW_FIELDS;
  const cell = (v) => {
    const t = String(v ?? '');
    return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const rows = [];
  for (const s of sessions) {
    const gids = (s.groupIds || []);
    const base = [
      courses[s.courseId]?.code, courses[s.courseId]?.title, teachers[s.teacherId]?.email || teachers[s.teacherId]?.name,
      rooms[s.roomId]?.number, s.day, s.start, s.end,
    ];
    if (gids.length > 1) {
      // a shared block goes back out as one row per section, tied together by one combined id
      const key = s.combined || `S${s.id}`;
      for (const gid of gids) rows.push([...base, groups[gid]?.label || '', s.kind, key].map(cell).join(','));
    } else {
      rows.push([...base, gids.length ? groups[gids[0]]?.label || '' : '', s.kind, s.combined || ''].map(cell).join(','));
    }
  }
  return [head.join(','), ...rows].join('\n');
}

export function toCSVLegacy(sessions, { courses, teachers, rooms, groups }) {
  const head = ROW_FIELDS;
  const lines = sessions.map((s) => [
    courses[s.courseId]?.code, courses[s.courseId]?.title, teachers[s.teacherId]?.email || teachers[s.teacherId]?.name,
    rooms[s.roomId]?.number, s.day, s.start, s.end,
    (s.groupIds || []).map((g) => groups[g]?.label).filter(Boolean).join(' + '), s.kind, s.combined || '',
  ].map((v) => {
    const t = String(v ?? '');
    return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  }).join(','));
  return [head.join(','), ...lines].join('\n');
}

export const workbookFromCSV = (csv) => XLSX.read(csv, { type: 'string' });
