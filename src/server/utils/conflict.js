/**
 * Time and conflict calculation utilities.
 * Time format: "HH:mm" (24-hour)
 */

export const toMinutes = (timeStr) => {
  if (!timeStr || typeof timeStr !== 'string') return 0;
  const parts = timeStr.trim().split(':');
  const hours = parseInt(parts[0], 10) || 0;
  const minutes = parseInt(parts[1], 10) || 0;
  return hours * 60 + minutes;
};

export const toTimeString = (minutes) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

export const hasOverlap = (start1, end1, start2, end2) => {
  const s1 = typeof start1 === 'number' ? start1 : toMinutes(start1);
  const e1 = typeof end1 === 'number' ? end1 : toMinutes(end1);
  const s2 = typeof start2 === 'number' ? start2 : toMinutes(start2);
  const e2 = typeof end2 === 'number' ? end2 : toMinutes(end2);
  return s1 < e2 && s2 < e1;
};

export const detectConflicts = (entries = [], extra = {}) => {
  const conflicts = [];
  const count = entries.length;

  for (let i = 0; i < count; i++) {
    for (let j = i + 1; j < count; j++) {
      const a = entries[i];
      const b = entries[j];
      if (a.day !== b.day) continue;

      const aStart = a.startTime || a.start;
      const aEnd = a.endTime || a.end;
      const bStart = b.startTime || b.start;
      const bEnd = b.endTime || b.end;

      if (!hasOverlap(aStart, aEnd, bStart, bEnd)) continue;

      const aTeacher = (a.teacherName || a.teacherEmail || a.teacherId || '').toLowerCase().trim();
      const bTeacher = (b.teacherName || b.teacherEmail || b.teacherId || '').toLowerCase().trim();
      if (aTeacher && bTeacher && aTeacher === bTeacher) {
        conflicts.push({
          type: 'teacher',
          day: a.day,
          severity: 'high',
          message: `Teacher ${a.teacherName || aTeacher} is double-booked on ${a.day} (${aStart}–${aEnd} & ${bStart}–${bEnd}).`,
          a,
          b,
        });
      }

      const aRoom = (a.roomNumber || a.room || a.roomId || '').toLowerCase().trim();
      const bRoom = (b.roomNumber || b.room || b.roomId || '').toLowerCase().trim();
      if (aRoom && bRoom && aRoom === bRoom && !aRoom.includes('online') && !aRoom.includes('combined')) {
        conflicts.push({
          type: 'room',
          day: a.day,
          severity: 'high',
          message: `Room ${a.roomNumber || aRoom} is double-booked on ${a.day} (${aStart}–${aEnd} & ${bStart}–${bEnd}).`,
          a,
          b,
        });
      }

      const aSection = (a.section || a.group || '').toLowerCase().trim();
      const bSection = (b.section || b.group || '').toLowerCase().trim();
      if (aSection && bSection && aSection === bSection) {
        conflicts.push({
          type: 'section',
          day: a.day,
          severity: 'medium',
          message: `Section ${a.section || aSection} has clashing classes on ${a.day} (${a.courseCode} and ${b.courseCode}).`,
          a,
          b,
        });
      }

      if (extra.isStudentTimetable) {
        conflicts.push({
          type: 'student',
          day: a.day,
          severity: 'high',
          message: `Time conflict between ${a.courseCode} (${aStart}–${aEnd}) and ${b.courseCode} (${bStart}–${bEnd}) on ${a.day}.`,
          a,
          b,
        });
      }
    }
  }

  return conflicts;
};
