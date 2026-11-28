/* File import — accepts almost anything an administrator might receive.
   Supported: .csv .tsv .txt .xlsx .xls .ods .json .ics .docx .pdf
   Every parser returns the same normalised row shape:
   { course_code, course_title, teacher_email, teacher_name, room_number, day,
     start_time, end_time, group, session_type, combined_id }                          */
import * as XLSX from 'xlsx';
import { unzipSync, strFromU8 } from 'fflate';
import { parsePdfTimetable } from './pdf-parser.js';

export const EXTENSIONS = ['csv', 'tsv', 'txt', 'xlsx', 'xls', 'ods', 'json', 'ics', 'docx', 'pdf'];
export const ACCEPT = EXTENSIONS.map((e) => `.${e}`).join(',');

export const FORMAT_NOTES = {
  csv: 'Comma separated — first row must be the header.',
  tsv: 'Tab separated (also sniffs ; and | delimiters).',
  txt: 'Plain text table or an exported timetable — the delimiter is auto-detected.',
  xlsx: 'Excel workbook — the first sheet is read.',
  xls: 'Legacy Excel workbook.',
  ods: 'OpenDocument spreadsheet.',
  json: 'Either the CampusGrid export (objects with course/session fields) or a generic array of objects.',
  ics: 'iCalendar — each weekly VEVENT becomes one class (Monday of the week it starts).',
  docx: 'Word document — every table is scanned for timetable columns.',
  pdf: 'Printed timetable — room-per-page grids (like the department PDF) are read positionally, otherwise rows are detected from text lines.',
};

/* ------------------------------------------------------------------ sniffing */
const DAY_WORDS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

export function detectExtension(name = '') {
  const m = /\.([a-z0-9]+)$/i.exec(name.trim());
  return m ? m[1].toLowerCase() : '';
}

/** Look at the bytes, not just the name, so a mis-labelled file still imports. */
export function sniffExt(name, bytes) {
  const named = detectExtension(name);
  const head = bytes && bytes.length ? new TextDecoder('utf-8', { fatal: false }).decode(bytes.slice(0, 400)) : '';
  if (head.startsWith('%PDF-')) return 'pdf';
  if (head.startsWith('PK')) return ['xlsx', 'docx', 'ods'].includes(named) ? named : 'xlsx';
  if (/^BEGIN:VCALENDAR/i.test(head)) return 'ics';
  if (/^\s*[[{]/.test(head)) return 'json';
  if (/<w:document|<w:tbl/i.test(head)) return 'docx';
  return named || (head.includes('\t') ? 'tsv' : 'csv');
}

/* ------------------------------------------------------------------- shared */
const clean = (v) => String(v ?? '').replace(/\u200b/g, '').trim();
const normKey = (k) => clean(k).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

const HEADER_ALIASES = {
  course_code: ['course_code', 'code', 'course', 'course_no', 'course_number', 'subject_code', 'coursecode', 'subject'],
  course_title: ['course_title', 'title', 'course_name', 'subject_title', 'description', 'name', 'summary'],
  teacher_email: ['teacher_email', 'teacher', 'email', 'instructor_email', 'instructor', 'tutor', 'lecturer', 'faculty', 'teacher_name'],
  room_number: ['room_number', 'room', 'room_no', 'roomnumber', 'location', 'venue', 'hall', 'lab'],
  day: ['day', 'day_of_week', 'weekday', 'days'],
  start_time: ['start_time', 'start', 'from', 'begin', 'starts', 'time_from'],
  end_time: ['end_time', 'end', 'to', 'finish', 'ends', 'time_to'],
  group: ['group', 'class', 'section', 'class_group', 'batch', 'program', 'programme', 'class_section'],
  session_type: ['session_type', 'type', 'kind', 'activity'],
  combined_id: ['combined_id', 'combined', 'merge_id', 'group_id'],
  enrollment: ['enrollment', 'enrolment', 'students', 'capacity', 'strength'],
  required_room_type: ['required_room_type', 'room_type', 'space_type'],
};

function mapHeader(row) {
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    const nk = normKey(k);
    const target = Object.entries(HEADER_ALIASES).find(([, list]) => list.includes(nk))?.[0];
    if (target && out[target] === undefined) out[target] = clean(v);
  }
  return out;
}

const looksLikeDay = (s) => DAY_WORDS.some((d) => d.startsWith(clean(s).slice(0, 3).toLowerCase()) && clean(s).length >= 3);
const looksLikeTime = (s) => /^\d{1,2}([:.]\d{2})?\s*(am|pm)?$/i.test(clean(s)) || /^\d{1,2}[:.]\d{2}\s*[-–]\s*\d{1,2}[:.]\d{2}$/.test(clean(s));

/* ------------------------------------------------------- csv / tsv / xlsx … */
export function rowsFromDelimited(text) {
  const wb = XLSX.read(text, { type: 'string', raw: false });
  return sheetToObjects(wb);
}
export function rowsFromWorkbook(bytes) {
  const wb = XLSX.read(bytes, { type: 'array', cellDates: false });
  return sheetToObjects(wb);
}
function sheetToObjects(wb) {
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const grid = XLSX.utils.sheet_to_json(sheet, { header: 1, blankrows: false, defval: '' });
  return tableToRows(grid);
}

/** Finds the header row anywhere in the first 12 rows, then maps the rest. */
export function tableToRows(grid) {
  const rows = grid.map((r) => r.map(clean)).filter((r) => r.some((c) => c !== ''));
  if (!rows.length) return [];
  let headerIdx = rows.findIndex((r) => r.filter((c) => c).length >= 3 && r.some((c) => /course|code|subject|title/i.test(c)));
  if (headerIdx < 0) headerIdx = 0;
  const header = rows[headerIdx];
  const body = rows.slice(headerIdx + 1).filter((r) => r.some((c) => c !== ''));
  const objs = body.map((r) => Object.fromEntries(header.map((h, i) => [h || `col${i}`, r[i] ?? ''])));
  return objs.map(mapHeader).filter((o) => Object.values(o).some((v) => v !== ''));
}

/* ------------------------------------------------------------------- json */
export function rowsFromJson(rawText) {
  const data = JSON.parse(rawText);
  const list = Array.isArray(data) ? data : (data.sessions || data.rows || data.classes || data.data || data.items);
  if (!Array.isArray(list)) throw new Error('The JSON must be an array of class objects (or contain a “sessions” array).');
  // CampusGrid export: ids instead of names → resolve through the embedded registries
  const teachers = byId(data.teachers), rooms = byId(data.rooms), courses = byId(data.courses), groups = byId(data.groups);
  const hasIds = list.some((r) => r.courseId || r.roomId || r.teacherId);
  if (!hasIds) return list.map((r) => mapHeader(r)).filter((o) => Object.values(o).some((v) => v !== ''));
  return list.map((r) => ({
    course_code: courses[r.courseId]?.code || clean(r.course_code || r.code),
    course_title: courses[r.courseId]?.title || clean(r.title),
    teacher_name: teachers[r.teacherId]?.name || clean(r.teacher),
    teacher_email: teachers[r.teacherId]?.email || '',
    room_number: rooms[r.roomId]?.number || clean(r.room),
    day: clean(r.day),
    start_time: clean(r.start),
    end_time: clean(r.end),
    group: (r.groupIds || []).map((g) => groups[g]?.label).filter(Boolean).join(' + ') || clean(r.group),
    session_type: clean(r.kind),
    combined_id: r.combined ? String(r.combined) : '',
  }));
}
const byId = (list) => Object.fromEntries((list || []).map((x) => [x.id, x]));

/* -------------------------------------------------------------------- ics */
export function rowsFromIcs(text) {
  const events = text.replace(/\r\n[ \t]/g, '').split(/BEGIN:VEVENT/i).slice(1).map((chunk) => chunk.split(/END:VEVENT/i)[0]);
  const get = (chunk, key) => {
    const m = new RegExp(`^${key}[^:]*:(.*)$`, 'im').exec(chunk);
    return m ? m[1].trim() : '';
  };
  const rows = [];
  for (const ev of events) {
    const summary = get(ev, 'SUMMARY');
    const desc = get(ev, 'DESCRIPTION');
    const location = get(ev, 'LOCATION');
    const start = get(ev, 'DTSTART');
    const end = get(ev, 'DTEND');
    const parse = (v) => {
      const m = /(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/.exec(v);
      if (!m) return null;
      const date = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
      return { date, time: m[4] ? `${m[4]}:${m[5]}` : '', weekday: date.getUTCDay() };
    };
    const s = parse(start), e = parse(end);
    if (!s) continue;
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const code = /([A-Z]{2,6})[-\s]?(\d{2,4})/.exec(`${summary} ${desc}`);
    const room = /([A-Z]{2,4}[- ]?(?:L-?|CR-?)?[A-Z]?\d{1,3})\b/.exec(location) || /Room[:\s]+([^,;]+)/i.exec(desc);
    const group = /(BSSE|MSSE|BSCS)[^|,;]*/.exec(`${desc} ${summary}`);
    rows.push({
      course_code: code ? `${code[1]}-${code[2]}` : '',
      course_title: clean(summary).replace(/#?\s*[A-Z]{2,6}[- ]?\d{2,4}/, '').trim() || summary,
      teacher_name: /(?:Teacher|Instructor|Lecturer)[:\s]+([^,;|]+)/i.exec(desc)?.[1]?.trim() || '',
      room_number: room ? clean(room[1] || room[0]) : '',
      day: days[s.weekday] ?? '',
      start_time: s.time || '08:00',
      end_time: e?.time || '',
      group: group ? clean(group[0]) : '',
      session_type: /lab|practical/i.test(summary) ? 'Practical' : 'Theory',
      combined_id: '',
    });
  }
  return rows;
}

/* ------------------------------------------------------------------- docx */
export function rowsFromDocx(bytes) {
  const files = unzipSync(new Uint8Array(bytes));
  const xml = files['word/document.xml'] ? strFromU8(files['word/document.xml']) : '';
  if (!xml) throw new Error('That .docx has no word/document.xml — is it a Word file?');
  const tables = [...xml.matchAll(/<w:tbl[\s\S]*?<\/w:tbl>/g)].map((m) => m[0]);
  if (!tables.length) throw new Error('No table found in the document. Paste the timetable into a table (or save it as CSV) and try again.');
  const out = [];
  for (const table of tables) {
    const grid = [...table.matchAll(/<w:tr[\s\S]*?<\/w:tr>/g)].map((row) =>
      [...row[0].matchAll(/<w:tc[\s\S]*?<\/w:tc>/g)].map((cell) =>
        [...cell[0].matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)].map((t) => t[1]).join(' ')
          .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"')));
    if (grid.length > 1) out.push(...tableToRows(grid));
  }
  return out;
}

/* --------------------------------------------------------------- dispatcher */
export async function parseAnyFile(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const ext = sniffExt(file.name, bytes);
  const decoder = () => new TextDecoder('utf-8', { fatal: false }).decode(bytes);

  switch (ext) {
    case 'pdf': {
      const rows = await parsePdfTimetable(bytes);
      return { rows, format: 'pdf', note: `${rows.length} classes read from the printed grid` };
    }
    case 'docx': return { rows: rowsFromDocx(bytes), format: 'docx', note: 'tables scanned in the document' };
    case 'json': {
      const rows = rowsFromJson(decoder());
      return { rows, format: 'json', note: `${rows.length} class objects` };
    }
    case 'ics': {
      const rows = rowsFromIcs(decoder());
      return { rows, format: 'ics', note: `${rows.length} calendar events` };
    }
    case 'tsv':
    case 'txt': {
      const text = decoder();
      const rows = text.includes('\t') || !text.includes(',') ? tableToRows(text.split(/\r?\n/).map((l) => l.split('\t'))) : rowsFromDelimited(text);
      return { rows, format: ext, note: `${rows.length} rows` };
    }
    case 'xlsx':
    case 'xls':
    case 'ods': {
      const rows = rowsFromWorkbook(bytes);
      return { rows, format: ext, note: `${rows.length} rows from the first sheet` };
    }
    default: {
      const rows = rowsFromDelimited(decoder());
      return { rows, format: 'csv', note: `${rows.length} rows` };
    }
  }
}
