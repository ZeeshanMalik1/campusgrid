import { DAYS, HOURS, byId, courses, rooms, teachers, validatePlacement } from './domain.js';

/**
 * In-browser greedy scheduler used in demo mode. It enforces the hard
 * constraints (teacher/room clashes, capacity, room type, weekly hours) and
 * scores soft constraints: room fit, teacher idle gaps, day balance and
 * inter-building travel. In production the same request goes to the
 * FastAPI / OR-Tools service via POST /api/timetable/generate.
 */
export function solve() {
  const out = [];
  let id = 1;
  for (const c of [...courses].sort((a, b) => b.enrollment - a.enrollment)) {
    const pool = teachers.filter((t) => t.dept === c.dept);
    const candidates = pool.length ? pool : teachers;
    for (let n = 0; n < (c.weeklyHours || 2); n++) {
      let best = null;
      for (const t of candidates) {
        if (out.filter((s) => s.teacherId === t.id).length >= t.maxHours) continue;
        for (const r of rooms.filter((x) => x.type === c.requiredType && x.capacity >= c.enrollment))
          for (const day of DAYS) for (const hour of HOURS) {
            const slot = { id: 0, courseId: c.id, teacherId: t.id, roomId: r.id, day, hour };
            if (validatePlacement(out, slot, {}).length) continue;
            const mine = out.filter((s) => s.teacherId === t.id && s.day === day);
            const gap = mine.length ? Math.min(...mine.map((s) => Math.abs(s.hour - hour))) - 1 : 0;
            const sameDay = out.filter((s) => s.courseId === c.id && s.day === day).length;
            const travel = mine.length && byId(rooms, mine[0].roomId).buildingId !== r.buildingId ? 3 : 0;
            const score = 10 * (1 - (r.capacity - c.enrollment) / r.capacity) - 4 * Math.max(0, gap) - 12 * sameDay
              - 8 * out.filter((s) => s.teacherId === t.id).length / t.maxHours - 3 * out.filter((s) => s.day === day).length / 20 - 0.01 * hour - travel;
            if (!best || score > best.score) best = { slot, score };
          }
      }
      if (best) out.push({ ...best.slot, id: id++ });
    }
  }
  return out;
}

export const expectedSessions = () => courses.reduce((a, c) => a + (c.weeklyHours || 2), 0);

export function idleHours(slots) {
  let total = 0;
  for (const t of teachers) for (const d of DAYS) {
    const h = slots.filter((s) => s.teacherId === t.id && s.day === d).map((s) => s.hour);
    if (h.length > 1) total += Math.max(...h) - Math.min(...h) + 1 - h.length;
  }
  return total;
}
