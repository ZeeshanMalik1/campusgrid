import * as XLSX from 'xlsx';

export const SAMPLE_TIMETABLE_CSV = 'course_code,course_title,teacher_name,room_number,day,start_time,end_time,section\n';

const normalizeDay = (val = '') => {
  const str = String(val).trim().toLowerCase();
  const map = {
    mon: 'Mon', monday: 'Mon',
    tue: 'Tue', tuesday: 'Tue',
    wed: 'Wed', wednesday: 'Wed',
    thu: 'Thu', thursday: 'Thu',
    fri: 'Fri', friday: 'Fri',
    sat: 'Sat', saturday: 'Sat',
    sun: 'Sun', sunday: 'Sun',
  };
  return map[str] || (val ? String(val).trim() : 'Mon');
};

const normalizeTime = (val = '') => {
  if (!val) return '08:00';
  const str = String(val).trim();
  if (typeof val === 'number') {
    const totalMinutes = Math.round(val * 24 * 60);
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  const match = str.match(/^(\d{1,2})[:.](\d{2})\s*(am|pm)?$/i);
  if (match) {
    let h = parseInt(match[1], 10);
    const m = parseInt(match[2], 10);
    const ap = (match[3] || '').toLowerCase();
    if (ap === 'pm' && h < 12) h += 12;
    if (ap === 'am' && h === 12) h = 0;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  return str;
};

export const parseTimetableBuffer = (buffer, filename = '') => {
  const ext = filename.split('.').pop()?.toLowerCase();
  let rawRows = [];

  if (ext === 'csv' || ext === 'tsv' || ext === 'txt') {
    const content = buffer.toString('utf8');
    const workbook = XLSX.read(content, { type: 'string' });
    const sheetName = workbook.SheetNames[0];
    rawRows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: '' });
  } else {
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    rawRows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: '' });
  }

  const entries = [];
  const errors = [];

  rawRows.forEach((row) => {
    const getVal = (...keys) => {
      for (const k of keys) {
        for (const rowKey of Object.keys(row)) {
          if (rowKey.toLowerCase().replace(/[^a-z0-9]/g, '') === k.toLowerCase().replace(/[^a-z0-9]/g, '')) {
            const v = String(row[rowKey]).trim();
            if (v) return v;
          }
        }
      }
      return '';
    };

    const courseCode = getVal('coursecode', 'course', 'subject', 'code');
    const courseTitle = getVal('coursetitle', 'title', 'subjectname', 'coursename') || courseCode;
    const teacherName = getVal('teachername', 'teacher', 'instructor', 'faculty', 'teacheremail') || 'Staff';
    const roomNumber = getVal('roomnumber', 'room', 'roomno', 'hall', 'lab') || 'TBA';
    const rawDay = getVal('day', 'weekday');
    const rawStart = getVal('starttime', 'start', 'from', 'time');
    const rawEnd = getVal('endtime', 'end', 'to');
    const section = getVal('section', 'class', 'group', 'classgroup') || 'General';

    if (!courseCode) return;

    const day = normalizeDay(rawDay);
    const startTime = normalizeTime(rawStart || '08:00');
    const endTime = normalizeTime(rawEnd || '10:00');

    entries.push({
      courseCode,
      courseTitle,
      teacherName,
      roomNumber,
      day,
      startTime,
      endTime,
      section,
    });
  });

  return { entries, errors };
};
