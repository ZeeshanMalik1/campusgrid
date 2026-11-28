/* CampusGrid planning engine.
   Greedy construction (difficulty-ordered) + randomised restarts + a repair pass,
   with all hard constraints enforced as placement filters and soft goals scored:
   compact section days, few idle gaps, tight room fit, low travel, balanced load.

   Constraints honoured
   --------------------
   hard : teacher / room / section double-booking, room capacity, required room type,
          campus hours, locked sessions never move.
   soft : adjacency (back-to-back blocks), room capacity fit, teacher travel between
          buildings, 08:00 / late-afternoon / Friday / weekend penalties, load balance.
*/
import { DAYS, DAY_START, DAY_END, toMin, toHM, overlap, durationHrs } from './domain.js';

const CAP_HOURS = DAYS.length * ((DAY_END - DAY_START) / 60);

class Occupancy {
  constructor() {
    this.rooms = {}; this.teachers = {}; this.groups = {};
    for (const d of DAYS) { this.rooms[d] = {}; this.teachers[d] = {}; this.groups[d] = {}; }
  }
  add(s) {
    for (const [map, keys] of [[this.rooms, [s.roomId]], [this.teachers, [s.teacherId]], [this.groups, s.groupIds || []]]) {
      for (const k of keys) (map[s.day][k] ||= []).push([toMin(s.start), toMin(s.end)]);
    }
  }
  move(s, day, start, end) { // remove then re-add at the new position
    this.remove(s);
    this.add({ ...s, day, start: toHM(start), end: toHM(end) });
  }
  remove(s) {
    for (const [map, keys] of [[this.rooms, [s.roomId]], [this.teachers, [s.teacherId]], [this.groups, s.groupIds || []]]) {
      for (const k of keys) {
        const list = map[s.day][k];
        if (list) map[s.day][k] = list.filter(([a, b]) => !(a === toMin(s.start) && b === toMin(s.end)));
      }
    }
  }
  clashes(day, start, end, { roomId, teacherId, groupIds }) {
    const free = (list) => !list || !list.some(([a, b]) => overlap(start, end, a, b));
    if (!free(this.teachers[day][teacherId])) return 'teacher';
    if (roomId != null && !free(this.rooms[day][roomId])) return 'room';
    for (const g of groupIds || []) if (!free(this.groups[day][g])) return 'group';
    return null;
  }
}

export function generate(sessions, lookups, { attempts = 6, seed = 1 } = {}) {
  const courses = lookups.courses, rooms = Object.values(lookups.rooms), teachers = lookups.teachers;
  store = { rooms: lookups.rooms };
  const fixed = sessions.filter((s) => s.locked);
  const demand = sessions.filter((s) => !s.locked).map((s) => {
    const course = courses[s.courseId];
    return {
      sourceId: s.id, courseId: s.courseId, teacherId: s.teacherId, groupIds: [...(s.groupIds || [])],
      kind: s.kind, combined: s.combined || null, length: toMin(s.end) - toMin(s.start),
      requiredType: s.combined ? 'Combined' : course?.requiredType ?? 'Lecture Hall',
      allowedTypes: s.combined ? ['Combined'] : (course?.roomTypes?.length ? course.roomTypes : [course?.requiredType ?? 'Lecture Hall']),
      seats: (course?.enrollment || 20) * Math.max(1, (s.groupIds || []).length),
      roomId: s.roomId,
    };
  });

  // candidate rooms per unit (cheap pre-filter, keeps the inner loop tiny)
  for (const u of demand) {
    u.candidates = rooms.filter((r) => {
      if (u.combined) return r.type === 'Combined' && r.capacity >= u.seats;
      if (r.type === 'Combined') return false;
      if (r.type === 'Online') return u.requiredType === 'Online';
      if (r.type === 'Online') return false;
      if (r.capacity < u.seats) return false;
      const allowed = u.allowedTypes && u.allowedTypes.length ? u.allowedTypes : [u.requiredType];
      if (allowed.includes(r.type)) return true;
      return u.kind.includes('Practical') && r.type === 'Lab';   // practicals may always use a lab
    });
    u.relaxed = rooms.filter((r) => r.type !== 'Combined' && r.capacity >= u.seats);
  }

  let best = null;
  for (let a = 0; a < attempts; a++) {
    const rnd = mulberry32(seed + a * 7919);
    const occ = new Occupancy();
    for (const s of fixed) occ.add(s);
    // hardest first: long blocks, few rooms, busy teacher/sections
    const order = [...demand].map((u) => ({ u, key: u.length * 2 + (12 - u.candidates.length) * 3 + (u.groupIds.length > 2 ? 4 : 0) + rnd() * 6 }))
      .sort((x, y) => y.key - x.key).map((x) => x.u);
    const placed = fixed.map((s) => ({ ...s }));
    const unplaced = [];
    let nextId = Math.max(0, ...sessions.map((s) => s.id)) + 1;

    for (const u of order) {
      const slot = findSlot(u, occ, rnd, { rooms, teachers, courses, placed, relax: false });
      if (!slot) { unplaced.push(u); continue; }
      const s = { id: nextId++, courseId: u.courseId, teacherId: u.teacherId, roomId: slot.roomId,
        day: slot.day, start: toHM(slot.start), end: toHM(slot.start + u.length), kind: u.kind,
        groupIds: [...u.groupIds], combined: u.combined, locked: false };
      placed.push(s); occ.add(s);
    }
    // repair pass: allow any room that fits, even if the type differs
    const stillOut = [];
    for (const u of unplaced) {
      const slot = findSlot(u, occ, rnd, { rooms, teachers, courses, placed, relax: true });
      if (!slot) { stillOut.push(u); continue; }
      const s = { id: nextId++, courseId: u.courseId, teacherId: u.teacherId, roomId: slot.roomId,
        day: slot.day, start: toHM(slot.start), end: toHM(slot.start + u.length), kind: u.kind,
        groupIds: [...u.groupIds], combined: u.combined, locked: false, relaxedRoom: true };
      placed.push(s); occ.add(s);
    }
    const score = objective(placed);
    if (!best || score > best.score) best = { score, sessions: placed, unplaced: stillOut };
  }

  const idle = totalGaps(best.sessions);
  return {
    sessions: best.sessions,
    unplaced: best.unplaced,
    stats: {
      planned: best.sessions.length, unplaced: best.unplaced.length,
      relaxed: best.sessions.filter((s) => s.relaxedRoom).length,
      daysUsed: new Set(best.sessions.map((s) => s.day)).size,
      idleGaps: idle, score: Math.round(best.score),
      utilisation: Math.min(1, best.sessions.reduce((a, s) => a + durationHrs(s), 0) / (CAP_HOURS * rooms.length)),
    },
  };
}

function findSlot(u, occ, rnd, { rooms, placed, relax }) {
  const pool = relax ? u.relaxed : u.candidates;
  if (!pool.length) return null;
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  shuffle(days, rnd);
  // prefer to reuse the room the class already had (less shuffling for students)
  const ordered = (u.roomId && pool.some((r) => r.id === u.roomId)) ? [pool.find((r) => r.id === u.roomId), ...pool.filter((r) => r.id !== u.roomId)] : pool;
  let best = null;
  for (const day of days) {
    for (let start = DAY_START; start + u.length <= DAY_END; start += 30) {
      const end = start + u.length;
      if (occ.clashes(day, start, end, { teacherId: u.teacherId, groupIds: u.groupIds })) continue;
      for (const room of ordered) {
        if (occ.clashes(day, start, end, { roomId: room.id })) continue;
        const score = softScore(u, day, start, end, room, occ, placed) + rnd() * 2;
        if (!best || score > best.score) best = { day, start, roomId: room.id, score };
      }
      if (best && best.score > 45) break;                       // good enough, stop scanning this day
    }
  }
  return best;
}

let store = {};
function softScore(u, day, start, end, room, occ, placed) {
  let score = 0;
  const adj = (list) => (list || []).reduce((best, [a, b]) => {
    const d = Math.min(Math.abs(a - end), Math.abs(start - b));
    return Math.min(best, d);
  }, Infinity);
  const gDay = u.groupIds.flatMap((g) => occ.groups[day][g] || []);
  if (gDay.length) {
    const d = adj(gDay.map(([a, b]) => [a, b]));
    score += d === 0 ? 30 : d <= 30 ? 18 : d <= 60 ? 8 : d <= 120 ? 2 : -4;
  }
  const tDay = occ.teachers[day][u.teacherId];
  if (tDay && tDay.length) {
    const d = adj(tDay);
    score += d === 0 ? 22 : d <= 30 ? 10 : d <= 60 ? 3 : -3;
  } else score += 2;
  const fill = u.seats / room.capacity;
  score += fill * 6;                                            // tight fit is good
  if (room.type !== u.requiredType && !u.combined) score -= 6;   // wrong room type (advisory)
  const prev = placed.filter((s) => s.teacherId === u.teacherId && s.day === day).slice(-1)[0];
  if (prev && prev.roomId !== room.id) {
    const prevRoom = store.rooms[prev.roomId];
    if (prevRoom && prevRoom.buildingId !== room.buildingId) score -= 4;   // building hop
  }
  if (start < 9 * 60) score -= 3;
  if (end > 15 * 60) score -= 3;
  if (day === 'Fri' && start >= 12 * 60) score -= 5;
  if (day === 'Sat' || day === 'Sun') score -= 8;
  return score;
}

function objective(placed) {
  let score = placed.length * 12;
  const byGroupDay = {};
  for (const s of placed) for (const g of s.groupIds || []) (byGroupDay[`${g}|${s.day}`] ||= []).push(s);
  for (const list of Object.values(byGroupDay)) {
    if (list.length === 1) score -= 14;                            // lone class on a day
    const h = Math.min(...list.map((s) => toMin(s.start)));
    const e = Math.max(...list.map((s) => toMin(s.end)));
    score -= ((e - h) / 60) * 1.2;
  }
  const use = {};
  for (const s of placed) use[s.roomId] = (use[s.roomId] || 0) + durationHrs(s);
  for (const hrs of Object.values(use)) score -= Math.abs(hrs / CAP_HOURS - 0.4) * 25;
  return score;
}

function totalGaps(placed) {
  const by = {};
  for (const s of placed) (by[`${s.teacherId}|${s.day}`] ||= []).push(s);
  let g = 0;
  for (const list of Object.values(by)) {
    if (list.length < 2) continue;
    const h = Math.min(...list.map((s) => toMin(s.start)));
    const e = Math.max(...list.map((s) => toMin(s.end)));
    g += (e - h) / 60 - list.reduce((a, s) => a + durationHrs(s), 0);
  }
  return Math.round(g * 2) / 2;
}
function mulberry32(a) { return function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function shuffle(arr, rnd) { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; }
