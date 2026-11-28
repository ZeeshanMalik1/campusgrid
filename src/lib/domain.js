/* Domain rules for CampusGrid. Pure functions — no UI, no network, no hardcoded data.
   Time is handled as minutes-from-midnight; the college day runs 08:00–17:30. */

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const DAY_FULL = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' };
export const DAY_START = 8 * 60;          // 08:00
export const DAY_END = 17 * 60 + 30;      // last session may end 17:30
export const SLOT = 30;                   // grid granularity in minutes
export const GRID_HOURS = Array.from({ length: (DAY_END - DAY_START) / 60 + 1 }, (_, i) => DAY_START + i * 60);

export const toMin = (t = '00:00') => Number(String(t).slice(0, 2)) * 60 + Number(String(t).slice(3, 5));
export const toHM = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const fmtRange = (a, b) => `${a} – ${b}`;
export const overlap = (a1, a2, b1, b2) => a1 < b2 && b1 < a2;
export const durationHrs = (s) => Math.max(0, (toMin(s.end) - toMin(s.start)) / 60);
export const byId = (list, id) => list.find((x) => x.id === id);
export const index = (list = []) => Object.fromEntries(list.map((x) => [x.id, x]));
export const fmtHours = (h) => `${Math.round(h * 10) / 10}h`;

/* ---------------------------------------------------------------- conflicts */
/** Every hard-constraint violation in the timetable. Mirrors the DB UNIQUE
 *  constraints (teacher + room double-booking) plus group, capacity and
 *  room-type rules. Returns [] when the timetable is clean. */
export function findConflicts(sessions = [], lookups = {}) {
  const { teachers = {}, rooms = {}, courses = {}, groups = {} } = lookups;
  const out = [];
  const sorted = [...sessions].sort((a, b) => toMin(a.start) - toMin(b.start));
  const byDay = {};
  for (const s of sorted) (byDay[s.day] ||= []).push(s);

  for (const [day, list] of Object.entries(byDay)) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        if (toMin(b.start) >= toMin(a.end)) break;
        if (!overlap(toMin(a.start), toMin(a.end), toMin(b.start), toMin(b.end))) continue;
        if (a.teacherId && a.teacherId === b.teacherId)
          out.push({ type: 'teacher', day, severity: 'high', a, b, message: `${teachers[a.teacherId]?.name || 'Teacher'} is booked for two classes at once` });
        if (a.roomId && a.roomId === b.roomId && !a.combined && !b.combined)
          out.push({ type: 'room', day, severity: 'high', a, b, message: `${rooms[a.roomId]?.number || 'Room'} hosts two classes at once` });
        if (a.groupIds?.some((g) => b.groupIds?.includes(g)))
          out.push({ type: 'group', day, severity: 'medium', a, b, message: `${groups[a.groupIds.find((g) => b.groupIds.includes(g))]?.label || 'Section'} has two classes at once` });
      }
    }
  }
  for (const s of sessions) {
    const course = courses[s.courseId], room = rooms[s.roomId];
    if (!course || !room) continue;
    const need = seatsNeeded(course, s);
    const seats = needsRoom(course, s) ? room.capacity : Infinity;
    if (seats < need) out.push({ type: 'capacity', severity: 'medium', a: s, message: `${course.code} has ${need} students but ${room.number} seats ${room.capacity}` });
    const allowed = course.roomTypes?.length ? course.roomTypes : [course.requiredType];
    const practicalInLab = (s.kind || '').includes('Practical') && room.type === 'Lab';
    if (room.type !== 'Combined' && room.type !== 'Online' && !allowed.includes(room.type) && !s.combined && !s.relaxedRoom && !practicalInLab)
      out.push({ type: 'room-type', severity: 'low', a: s, message: `${course.code} is taught in ${allowed.join(' / ')} rooms; ${room.number} is a ${room.type}.` });
  }
  return out;
}

const needsRoom = (course, s) => !s.combined && course.requiredType !== 'Online';
/** Students actually in the room = section size × number of sections in that session. */
export const seatsNeeded = (course, s) => (course?.enrollment || 20) * Math.max(1, (s.groupIds?.length || 1));

/** Violations if `slot` (a moved/created session) is placed where it asks to be. */
export function validatePlacement(sessions, slot, { teachers = {}, rooms = {}, courses = {}, groups = {} } = {}) {
  const issues = [];
  const start = toMin(slot.start), end = toMin(slot.end);
  if (start < DAY_START) issues.push(`Campus opens at ${toHM(DAY_START)}.`);
  if (end > DAY_END) issues.push(`Campus closes at ${toHM(DAY_END)}.`);
  if (end <= start) issues.push('End time must be after the start time.');
  const others = sessions.filter((x) => x.id !== slot.id);
  for (const o of others) {
    if (o.day !== slot.day || !overlap(start, end, toMin(o.start), toMin(o.end))) continue;
    if (slot.teacherId && o.teacherId === slot.teacherId) issues.push(`${teachers[slot.teacherId]?.name || 'Teacher'} already teaches ${courses[o.courseId]?.code || 'a class'} then.`);
    if (slot.roomId && o.roomId === slot.roomId && !slot.combined && !o.combined) issues.push(`${rooms[slot.roomId]?.number || 'Room'} is already booked then.`);
    if (o.groupIds?.some((g) => slot.groupIds?.includes(g))) issues.push(`${groups[slot.groupIds.find((g) => o.groupIds.includes(g))]?.label || 'Section'} already has a class then.`);
  }
  const room = rooms[slot.roomId], course = courses[slot.courseId];
  if (room && course && !slot.combined && room.type !== 'Online') {
    const need = seatsNeeded(course, slot);
    if (room.capacity < need) issues.push(`${room.number} seats ${room.capacity}; this class has ${need} students.`);
    const allowed = course.roomTypes?.length ? course.roomTypes : [course.requiredType];
    if (room.type !== 'Combined' && !allowed.includes(room.type) && slot.kind !== 'Theory')
      issues.push(`${course.code} runs in ${allowed.join(' / ')} rooms — ${room.number} is a ${room.type}.`);
    else if (room.type !== 'Combined' && !allowed.includes(room.type) && slot.kind === 'Theory')
      issues.push(`${course.code} is taught in ${allowed.join(' / ')} rooms, not in the ${room.type} ${room.number}.`);
  }
  return issues;
}

/* ------------------------------------------------------------- utilisation */
export function teacherLoad(sessions, teacherId) {
  const mine = sessions.filter((s) => s.teacherId === teacherId);
  const hours = mine.reduce((a, s) => a + durationHrs(s), 0);
  const byDay = DAYS.map((d) => ({ day: d, sessions: mine.filter((s) => s.day === d) }));
  let gaps = 0;
  for (const { sessions: list } of byDay) {
    const h = list.map((s) => toMin(s.start)).sort((a, b) => a - b);
    const e = list.map((s) => toMin(s.end)).sort((a, b) => a - b);
    if (h.length > 1) gaps += (e[e.length - 1] - h[0]) / 60 - list.reduce((a, s) => a + durationHrs(s), 0);
  }
  return { sessions: mine.length, hours, byDay, gaps: Math.max(0, gaps) };
}
export function roomLoad(sessions, roomId) {
  const mine = sessions.filter((s) => s.roomId === roomId);
  const busy = mine.reduce((a, s) => a + durationHrs(s), 0);
  const open = (DAYS.length) * ((DAY_END - DAY_START) / 60);
  return { sessions: mine.length, busy, free: open - busy, utilisation: busy / open };
}
export const utilisation = (sessions, roomCount = 0) => {
  if (!roomCount) return 0;
  const open = DAYS.length * ((DAY_END - DAY_START) / 60) * roomCount;
  const busy = sessions.filter((s) => !s.combined).reduce((a, s) => a + durationHrs(s), 0);
  return Math.min(1, busy / open);
};
export function peakHours(sessions) {
  const out = {};
  for (const s of sessions) {
    for (let m = toMin(s.start); m < toMin(s.end); m += 30) {
      const k = toHM(m); out[k] = (out[k] || 0) + 1;
    }
  }
  return out;
}

/* ------------------------------------------------------------------ helpers */
export function sessionsFor(sessions, { groupId, teacherId, roomId, program, day, groups = [] } = {}) {
  return sessions.filter((s) =>
    (!groupId || s.groupIds?.includes(groupId)) &&
    (!teacherId || s.teacherId === teacherId) &&
    (!roomId || s.roomId === roomId) &&
    (!day || s.day === day) &&
    (!program || s.groupIds?.some((g) => groups.find((x) => x.id === g)?.program === program)));
}

/** Substitute ranking: subject expertise, building proximity, spare capacity. */
export function rankSubstitutes(sessions, slot, absent, { teachers = {}, rooms = {}, courses = {} } = {}) {
  const course = courses[slot.courseId], room = rooms[slot.roomId];
  return Object.values(teachers)
    .filter((t) => t.id !== slot.teacherId && !absent.includes(t.id))
    .filter((t) => !sessions.some((s) => s.teacherId === t.id && s.day === slot.day && s.id !== slot.id &&
      overlap(toMin(s.start), toMin(s.end), toMin(slot.start), toMin(slot.end))))
    .map((t) => {
      const load = teacherLoad(sessions, t.id);
      const remaining = Math.max(0, (t.maxHours || 18) - load.hours);
      const subject = (t.courses || []).includes(course?.code) ? 1 : (t.dept && t.dept === course?.dept ? 0.6 : 0);
      const proximity = t.homeBuilding && t.homeBuilding === room?.buildingId ? 1 : 0;
      const spare = Math.min(1, remaining / 8);
      const score = Math.round(subject * 50 + proximity * 25 + spare * 25);
      return { teacher: t, score, subject: subject === 1, sameDept: subject > 0, sameBuilding: !!proximity, remaining: Math.round(remaining * 10) / 10, load: load.hours };
    })
    .sort((a, b) => b.score - a.score);
}

export function freeRooms(sessions, { day, start, end, seats = 0, type, rooms = [] }) {
  const busyIds = new Set(sessions.filter((s) => s.day === day && overlap(toMin(start), toMin(end), toMin(s.start), toMin(s.end))).map((s) => s.roomId));
  return rooms.filter((r) => !busyIds.has(r.id) && r.capacity >= seats && (!type || r.type === type) && r.type !== 'Combined');
}

export const utilization = utilisation;
