import { courses, rooms, teachers, buildings, HOURS, DAYS } from './mock.js';

export const byId = (list, id) => list.find((x) => x.id === id);
export const fmtHour = (h, m = 0) =>
  `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

export const slotEnd = (hour) => hour + 1;

/**
 * Hard-constraint validation used by the Conflict Resolver. Mirrors the
 * database UNIQUE constraints plus capacity/room-type rules from the spec,
 * so a manual override is rejected instantly in the UI before an API call.
 * Returns an array of human-readable violations (empty = valid).
 */
export function validatePlacement(slots, slot, target) {
  const next = { ...slot, ...target };
  const course = byId(courses, next.courseId);
  const room = byId(rooms, next.roomId);
  const issues = [];
  const others = slots.filter((x) => x.id !== slot.id);

  if (others.some((x) => x.teacherId === next.teacherId && x.day === next.day && x.hour === next.hour)) {
    issues.push(`${byId(teachers, next.teacherId).name} is already teaching at that time.`);
  }
  if (others.some((x) => x.roomId === next.roomId && x.day === next.day && x.hour === next.hour)) {
    issues.push(`${room.number} is already booked at that time.`);
  }
  if (room.capacity < course.enrollment) {
    issues.push(`${room.number} seats ${room.capacity}; ${course.code} has ${course.enrollment} students.`);
  }
  if (course.requiredType !== room.type) {
    issues.push(`${course.code} needs a ${course.requiredType}, not a ${room.type}.`);
  }
  return issues;
}

/** Soft-constraint insight: idle gaps (hours) for a teacher on a given day. */
export function idleGaps(slots, teacherId, day) {
  const hrs = slots.filter((s) => s.teacherId === teacherId && s.day === day).map((s) => s.hour).sort((a, b) => a - b);
  if (hrs.length < 2) return 0;
  return hrs[hrs.length - 1] - hrs[0] + 1 - hrs.length;
}

export const weeklyHours = (slots, teacherId) => slots.filter((s) => s.teacherId === teacherId).length;

export function slotAt(slots, roomId, day, hour) {
  return slots.find((s) => s.roomId === roomId && s.day === day && s.hour === hour);
}

/** Room status at a moment: OCCUPIED | RESERVED (labs when free) | AVAILABLE */
export function roomStatus(slots, room, day, hour) {
  if (slotAt(slots, room.id, day, hour)) return 'OCCUPIED';
  if (room.type === 'Lab') return 'RESERVED';
  return 'AVAILABLE';
}

/**
 * Substitute ranking from the spec: (1) subject expertise, (2) building
 * proximity, (3) remaining weekly capacity. Weights are tunable.
 */
export function rankSubstitutes(slots, absentSlot, absentTeacherIds, now) {
  const course = byId(courses, absentSlot.courseId);
  const room = byId(rooms, absentSlot.roomId);
  return teachers
    .filter((t) => t.id !== absentSlot.teacherId && !absentTeacherIds.includes(t.id))
    .filter((t) => !slots.some((s) => s.teacherId === t.id && s.day === now.day && s.hour === now.hour))
    .map((t) => {
      const remaining = Math.max(0, t.maxHours - weeklyHours(slots, t.id));
      const subject = t.dept === course.dept ? 1 : 0;
      const proximity = t.homeBuilding === room.buildingId ? 1 : 0;
      const capacity = remaining / t.maxHours;
      const score = Math.round(subject * 50 + proximity * 30 + capacity * 20);
      return { teacher: t, score, subject: !!subject, sameBuilding: !!proximity, remaining };
    })
    .sort((a, b) => b.score - a.score);
}

export { buildings, rooms, teachers, courses, HOURS, DAYS };
