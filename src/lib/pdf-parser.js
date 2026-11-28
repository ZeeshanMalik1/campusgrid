/* PDF timetable reader.
   Two strategies, tried in order:
   1. Room-grid layout (what universities actually print — a page per room,
      day columns, class blocks): text is read positionally, grouped into
      day columns and vertical blocks, then each block is parsed.
   2. Generic extraction: text lines are split into cells by x-gaps and run
      through the shared column mapper; if that yields nothing, a regex pass
      over the raw lines picks out "code + day + time" records.

   pdf.js is imported lazily so the app bundle (and server-side renders) never
   pay for it unless a PDF is actually uploaded.                                    */
import { tableToRows } from './parsers.js';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const DAY3 = { Monday: 'Mon', Tuesday: 'Tue', Wednesday: 'Wed', Thursday: 'Thu', Friday: 'Fri', Saturday: 'Sat', Sunday: 'Sun' };
const TIME = /\((\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})\)/;
const ROOM = /(AB-CR-NO-\d+|Multi-?room|[A-Z]{2,4}-L-?0?\d+|CR-?\s?\d+|HALL-?\s?\d+|Hall-\d+)/i;

let workerReady = false;
async function loadPdfjs() {
  const pdfjs = await import('pdfjs-dist');
  if (!workerReady) {
    try { pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString(); }
    catch { pdfjs.GlobalWorkerOptions.workerSrc = ''; }
    workerReady = true;
  }
  return pdfjs;
}

export async function parsePdfTimetable(bytes) {
  const pdfjs = await loadPdfjs();
  const doc = await pdfjs.getDocument({ data: bytes, isEvalSupported: false, useSystemFonts: false }).promise;
  const rows = [];
  const notes = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const items = content.items
      .filter((it) => typeof it.str === 'string' && it.str.trim() !== '')
      .map((it) => {
        const [vx, vy] = viewport.convertToViewportPoint(it.transform[4], it.transform[5]);
        return { str: it.str.replace(/\s+/g, ' '), x: vx, y: vy, w: it.width || it.str.length * 4, h: it.height || 8 };
      });
    if (!items.length) continue;

    const grid = parseGridPage(items, viewport);
    if (grid.length) { rows.push(...grid); continue; }
    const table = parseTablePage(items);
    if (table.length) { notes.push(`page ${p}: table`); rows.push(...table); continue; }
    const lines = parseLineRecords(items);
    if (lines.length) { notes.push(`page ${p}: lines`); rows.push(...lines); }
  }
  await doc.destroy();
  if (!rows.length) {
    throw new Error('No classes could be read from that PDF. If it is a scanned/image PDF, export it as CSV or Excel first.');
  }
  return rows;
}

/* ------------------------------------------------------- 1. room-grid pages */
/* Room labels are printed in the narrow left column, one block per room, and a
   page may cover two rooms (they are stacked vertically). Each class cell is
   matched to the label block above it; cells marked “Combined Class (n)” use the
   shared hall, exactly like the department prints them.                        */
const LABEL_ROOM = /(AB-CR-NO-\s?\d+|Multi-?room|Hall-?\s?\d+|Online|(?:(?:NAB|MAB|SSB|JB|OKM)[-\s]*)?(?:CR|L|LAB)-?\s?\d+)/gi;

const tidyRoom = (raw) => {
  // knock off the building prefix — the department names rooms “CR-224”, not “NAB CR-224”
  const t = raw.replace(/\s+/g, '').replace(/^(NAB|MAB|SSB|JB|OKM)-?/i, '');
  const out = t.replace(/^HALL-?(\d)/i, 'Hall-$1');
  return out.toUpperCase().startsWith('MULTI') ? 'Multi-room' : out;
};

function pageLabels(items) {
  const left = items.filter((it) => it.x < 76 && it.y > 30).sort((a, b) => a.y - b.y);
  const groups = [];
  for (const it of left) {
    const g = groups[groups.length - 1];
    if (g && it.y - g.y2 < 26) { g.items.push(it); g.y2 = it.y; }
    else groups.push({ items: [it], y1: it.y, y2: it.y });
  }
  return groups
    .map((g) => {
      const text = g.items.map((i) => i.str).join(' ');
      const hits = [...text.matchAll(LABEL_ROOM)].map((m) => tidyRoom(m[1]));
      return { y: g.y1, text, room: hits.length ? hits[hits.length - 1] : '' };
    })
    .filter((g) => g.room);
}

function parseGridPage(items, viewport) {
  const headers = items.filter((it) => it.y < 46 && DAYS.includes(it.str.trim()));
  if (headers.length < 3) return [];
  const centres = headers.map((h) => ({ day: h.str.trim(), cx: h.x + h.w / 2 })).sort((a, b) => a.cx - b.cx);
  const bounds = centres.map((c, i) => {
    const lo = i === 0 ? Math.min(...centres.map((x) => x.cx)) - 60 : (centres[i - 1].cx + c.cx) / 2;
    const hi = i === centres.length - 1 ? viewport.width : (centres[i + 1].cx + c.cx) / 2;
    return { day: DAY3[c.day], lo, hi };
  });

  const labels = pageLabels(items);
  const roomFor = (top) => {
    const above = labels.filter((l) => l.y <= top + 8);
    if (above.length) return above[above.length - 1].room;
    return labels.length ? labels[0].room : '';
  };

  const rows = [];
  const seen = new Set();
  for (const col of bounds) {
    const inCol = items.filter((it) => it.y > 30 && it.x + it.w / 2 > col.lo && it.x + it.w / 2 < col.hi);
    for (const block of toBlocks(inCol)) {
      const parsed = parseBlock(block.lines, col.day, roomFor(block.top));
      if (!parsed) continue;
      const key = [parsed.course_code, parsed.day, parsed.start_time, parsed.end_time, parsed.room_number, parsed.teacher_name, parsed.group].join('|');
      if (seen.has(key)) continue;                                 // the same cell printed twice on the page
      seen.add(key);
      rows.push(parsed);
    }
  }
  return rows;
}

/** text items → lines → class blocks (a block is one printed class cell) */
function toBlocks(items) {
  const byLine = new Map();
  for (const it of items) {
    const key = Math.round(it.y / 2) * 2;
    const bucket = [...byLine.keys()].find((k) => Math.abs(k - key) <= 2);
    (byLine.get(bucket ?? key) || byLine.set(bucket ?? key, []).get(bucket ?? key)).push(it);
  }
  const lines = [...byLine.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([y, list]) => ({ y, text: list.sort((a, b) => a.x - b.x).map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim() }))
    .filter((l) => l.text);

  const blocks = [];
  let current = [];
  for (const line of lines) {
    if (current.length && line.y - current[current.length - 1].y > 12) { blocks.push(current); current = []; }
    current.push(line);
  }
  if (current.length) blocks.push(current);

  // a block with no time is a wrapped continuation of the next one
  const fixed = [];
  let carry = [];
  for (const block of blocks) {
    const text = block.map((l) => l.text).join(' ');
    if (!TIME.test(text)) carry.push(...block);
    else { fixed.push(carry.length ? [...carry, ...block] : block); carry = []; }
  }
  if (carry.length && fixed.length) fixed[fixed.length - 1].push(...carry);
  // the print engine repeats the cell header above and below the cell — drop the echoes
  return fixed.map((b) => {
    const seen = new Set();
    const out = [];
    for (const line of b) {
      const key = line.text.toLowerCase().replace(/\s+/g, ' ');
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(line.text);
    }
    return { lines: out, top: Math.min(...b.map((l) => l.y)), bottom: Math.max(...b.map((l) => l.y)) };
  });
}

/* One printed class cell → one row. The cell is read line by line because the
   print engine wraps freely: a course code can end a line (… #URCG-) and the
   number open the next one, and the cell header is repeated top and bottom. */
const PROGRAMME = /\b(BS|MS|BSCS|MSSE|BA|MA|PhD)\b/gi;
/** last programme word before the semester: “BS in Software Engineering Regular 1” */
function programmeStart(text) {
  let last = -1;
  const re = new RegExp(PROGRAMME.source, 'gi');
  let m;
  while ((m = re.exec(text)) !== null) last = m.index;
  return last;
}
const CODE_HASHED = /#\s*([A-Z]{2,6})\s*-?\s*(\d{2,4})/;
const CODE_BARE = /\b([A-Z]{2,6})\s*-\s*(\d{2,4})\b/;

function parseBlock(lines, day, roomHint) {
  const raw = lines.join(' ').replace(/\s+/g, ' ').trim()
    .replace(/[\uf000-\uf8ff\u200b]/g, '');                       // icon glyphs from the print engine
  const combined = /Combined Class \((\d+)\)/i.exec(raw);
  const text = raw.replace(/Combined Class \(\d+\)/gi, '').replace(/\s+/g, ' ').trim();
  const t = TIME.exec(text);
  if (!t) return null;
  const start = `${String(+t[1]).padStart(2, '0')}:${t[2]}`;
  const end = `${String(+t[3]).padStart(2, '0')}:${t[4]}`;

  /* ---- course: an explicit #CODE is authoritative; otherwise the first code-like token ---- */
  const hashed = CODE_HASHED.exec(text);
  const bare = hashed || CODE_BARE.exec(text);
  if (!bare) return null;                                          // no course code printed → not a class cell
  const course = `${bare[1].toUpperCase()}-${bare[2]}`;
  const codeAt = bare.index;
  const codeLen = bare[0].length;

  /* ---- everything that is not the code, in reading order ---- */
  const before = text.slice(0, codeAt);
  const after = text.slice(codeAt + codeLen);
  const body = `${before} ${after}`.replace(/[#\-\u2013]+/g, ' ').replace(/\s+/g, ' ').trim();
  const bodyLines = (before.endsWith(' ') ? [before, after] : [body]).map((x) => x.trim());

  /* ---- title: the words on the code's line, else the line above it ---- */
  const codeLine = lines.find((l) => new RegExp(`#?\\s*${bare[1]}\\s*-?\\s*${bare[2]}`, 'i').test(l));
  let title = '';
  if (codeLine) {
    title = codeLine.replace(CODE_HASHED, ' ').replace(CODE_BARE, ' ').replace(/[#]+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  if (!title) {
    const idx = lines.findIndex((l) => l === codeLine);
    const neighbours = [lines[idx - 1], lines[idx + 1]].filter(Boolean);
    title = (neighbours.find((l) => l && !new RegExp(PROGRAMME.source, 'i').test(l) && !TIME.test(l) && !/^Combined Class/i.test(l)) || '').trim();
  }

  /* ---- group label: from the first programme word up to “Semester#N” ---- */
  const semIdx = text.search(/Semester\s*#?\s*\d+/i);
  let group = '';
  let teacher = '';
  if (semIdx > -1) {
    const semEnd = /Semester\s*#?\s*\d+\s*(?:Practical|Lab|Theoretical)?/i.exec(text.slice(semIdx));
    const upto = semIdx + (semEnd ? semEnd[0].length : 0);
    const start = programmeStart(text.slice(0, semIdx));
    group = text.slice(start > -1 ? start : semIdx, upto).trim();
    /* the teacher is what follows the last section line — a cell may print a second
       section after it (the combined halls do), so cut at the next programme word */
    let tail = text.slice(upto).replace(TIME, ' ').trim();
    const nextSection = /\b(BS|MS|BSCS|MSSE|BA|MA|PhD|Specialization|Semester)\b/i.exec(tail);
    if (nextSection && nextSection.index > 1) tail = tail.slice(0, nextSection.index).trim();
    const head = start > -1 ? text.slice(0, start) : '';
    teacher = [tail, head].find((x) => x && x.length < 46 && /^[A-Za-z]/.test(x) && !/Combined Class/i.test(x)) || '';
  } else {
    teacher = after.replace(TIME, ' ').trim().slice(0, 46);
  }
  /* drop the title / code fragments that the header lines contribute to the teacher cell */
  teacher = teacher
    .replace(new RegExp(course.replace('-', '\\s*-?\\s*'), 'i'), ' ')
    .replace(/\b(Theory|Practical|Lab)\b/gi, ' ')
    .replace(/\s+/g, ' ').trim();
  if (title && teacher.toLowerCase().startsWith(title.toLowerCase())) teacher = teacher.slice(title.length).trim();
  if (title && title.toLowerCase() === teacher.toLowerCase()) teacher = '';

  /* the room: an explicit hall/online token inside the cell wins, then the
     “Combined Class (n)” annotation (those run in the shared hall), then the
     page's room label for this position */
  const inCell = /(Multi-?room|Online|AB-CR-NO-\s?\d+)/i.exec(text);
  const room = inCell ? tidyRoom(inCell[1])
    : combined ? 'Multi-room'
      : (roomHint || (ROOM.exec(text) ? tidyRoom(ROOM.exec(text)[1]) : 'Multi-room'));

  return {
    course_code: course,
    course_title: title,
    teacher_name: teacher.replace(/[,\s]+$/, ''),
    room_number: room,
    day,
    start_time: start,
    end_time: end,
    group: group.replace(/\s+/g, ' '),
    session_type: /practical|\blab\b/i.test(raw) ? 'Practical' : 'Theory',
    combined_id: combined ? combined[1] : '',
  };
}

/* ----------------------------------------------------- 2. tabular PDF pages */
function parseTablePage(items) {
  const byLine = new Map();
  for (const it of items) {
    const key = Math.round(it.y / 3) * 3;
    const bucket = [...byLine.keys()].find((k) => Math.abs(k - key) <= 3);
    (byLine.get(bucket ?? key) || byLine.set(bucket ?? key, []).get(bucket ?? key)).push(it);
  }
  const grid = [...byLine.entries()].sort((a, b) => a[0] - b[0]).map(([, list]) => {
    const sorted = list.sort((a, b) => a.x - b.x);
    const cells = [];
    let cell = '';
    let prevEnd = null;
    for (const it of sorted) {
      if (prevEnd !== null && it.x - prevEnd > 12) { cells.push(cell.trim()); cell = ''; }
      cell += (cell ? ' ' : '') + it.str;
      prevEnd = it.x + it.w;
    }
    if (cell.trim()) cells.push(cell.trim());
    return cells;
  });
  const rows = tableToRows(grid);
  const usable = rows.filter((r) => r.course_code || r.day);
  return usable.length >= 3 ? usable : [];
}

/* ----------------------------------------------- 3. last-resort line records */
function parseLineRecords(items) {
  const byLine = new Map();
  for (const it of items) {
    const key = Math.round(it.y / 3) * 3;
    const bucket = [...byLine.keys()].find((k) => Math.abs(k - key) <= 3);
    (byLine.get(bucket ?? key) || byLine.set(bucket ?? key, []).get(bucket ?? key)).push(it);
  }
  const lines = [...byLine.entries()].sort((a, b) => a[0] - b[0])
    .map(([, list]) => list.sort((a, b) => a.x - b.x).map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim());
  const out = [];
  const record = /([A-Z]{2,6})\s*-?\s*(\d{2,4})[\s\S]*?(Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*[,\s]+(\d{1,2}[:.]\d{2})\s*[-–to]{1,2}\s*(\d{1,2}[:.]\d{2})/i;
  for (const line of lines) {
    const m = record.exec(line);
    if (!m) continue;
    const room = ROOM.exec(line);
    const time = (v) => v.replace('.', ':').padStart(5, '0');
    out.push({
      course_code: `${m[1].toUpperCase()}-${m[2]}`,
      course_title: line.slice(0, m.index).trim(),
      teacher_name: /(?:Mr\.|Ms\.|Mrs\.|Dr\.|Prof\.)\s?[A-Z][A-Za-z.]+(?:\s[A-Z][A-Za-z.]+)*/.exec(line)?.[0] || '',
      room_number: room ? room[1].toUpperCase() : '',
      day: m[3].slice(0, 3).replace(/^./, (c) => c.toUpperCase()),
      start_time: time(m[4]),
      end_time: time(m[5]),
      group: '',
      session_type: /lab|practical/i.test(line) ? 'Practical' : 'Theory',
      combined_id: '',
    });
  }
  return out.length >= 3 ? out : [];
}

/* Diagnostic helper (not used by the app): dump the class-cell text of one page. */
export async function debugPage(bytes, n) {
  const pdfjs = await loadPdfjs();
  const doc = await pdfjs.getDocument({ data: bytes, isEvalSupported: false, useSystemFonts: false }).promise;
  const page = await doc.getPage(n);
  const viewport = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const items = content.items.filter((it) => typeof it.str === 'string' && it.str.trim() !== '').map((it) => {
    const [vx, vy] = viewport.convertToViewportPoint(it.transform[4], it.transform[5]);
    return { str: it.str.replace(/\s+/g, ' '), x: vx, y: vy, w: it.width || it.str.length * 4 };
  });
  const headers = items.filter((it) => it.y < 46 && DAYS.includes(it.str.trim()));
  const centres = headers.map((h) => ({ day: h.str.trim(), cx: h.x + h.w / 2 })).sort((a, b) => a.cx - b.cx);
  const bounds = centres.map((c, i) => ({
    day: DAY3[c.day],
    lo: i === 0 ? Math.min(...centres.map((x) => x.cx)) - 60 : (centres[i - 1].cx + c.cx) / 2,
    hi: i === centres.length - 1 ? viewport.width : (centres[i + 1].cx + c.cx) / 2,
  }));
  const label = items.filter((it) => it.x < 110 && it.y > 30).sort((a, b) => a.y - b.y);
  const out = [];
  for (const col of bounds) {
    const inCol = items.filter((it) => it.y > 30 && it.x + it.w / 2 > col.lo && it.x + it.w / 2 < col.hi);
    for (const block of toBlocks(inCol)) out.push({ day: col.day, lines: block.lines });
  }
  await doc.destroy();
  out.left = label.map((i) => `${i.str}@${Math.round(i.x)},${Math.round(i.y)}`);
  return out;
}
