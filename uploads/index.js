import 'dotenv/config';
import http from 'http';
import express from 'express';
import cors from 'cors';
import { Server } from 'socket.io';
import pg from 'pg';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import XLSX from 'xlsx';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const SECRET = process.env.JWT_SECRET || 'dev-secret';
const AI_URL = process.env.AI_ENGINE_URL || 'http://localhost:8000';
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const hh = (n) => `${String(n).padStart(2, '0')}:00`;

const app = express();
app.use(cors({ origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : true }));
app.use(express.json());
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : true } });
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
const wrap = (fn) => (req, res) => fn(req, res).catch((e) => { console.error(e); res.status(500).json({ error: 'Server error' }); });

// --- Auth (JWT + RBAC) -----------------------------------------------------
const auth = (...roles) => (req, res, next) => {
  try {
    req.user = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), SECRET);
    if (roles.length && !roles.includes(req.user.role)) return res.status(403).json({ error: 'Not allowed for your role.' });
    next();
  } catch { res.status(401).json({ error: 'Please sign in.' }); }
};

app.post('/api/auth/login', wrap(async (req, res) => {
  const { email = '', password = '' } = req.body;
  const { rows: [u] } = await pool.query('SELECT * FROM users WHERE lower(email)=lower($1)', [email]);
  if (!u || !(await bcrypt.compare(password, u.password_hash))) return res.status(401).json({ error: 'Email or password is incorrect.' });
  const user = { id: u.id, role: u.role, name: u.name, teacherId: u.teacher_id };
  res.json({ token: jwt.sign(user, SECRET, { expiresIn: '12h' }), user });
}));

// --- Read model (shapes match the React app) ------------------------------
const Q = {
  buildings: 'SELECT id, name, code, floors FROM buildings ORDER BY id',
  rooms: `SELECT id, building_id AS "buildingId", room_number AS number, capacity, room_type AS type, has_projector AS projector,
          has_computers AS computers, x_coordinate AS x, y_coordinate AS y, width AS w, height AS h FROM rooms ORDER BY id`,
  teachers: `SELECT id, first_name || ' ' || last_name AS name, department AS dept, email, max_weekly_hours AS "maxHours", home_building_id AS "homeBuilding" FROM teachers ORDER BY id`,
  courses: `SELECT id, course_code AS code, title, department AS dept, enrollment, required_room_type AS "requiredType",
            (weekly_lecture_hours + weekly_lab_hours) AS "weeklyHours" FROM courses ORDER BY id`,
  slots: `SELECT id, course_id AS "courseId", teacher_id AS "teacherId", room_id AS "roomId", day_of_week AS day,
          EXTRACT(HOUR FROM start_time)::int AS hour FROM timetable_slots ORDER BY id`,
};
const loadAll = async (db = pool) => Object.fromEntries(await Promise.all(Object.entries(Q).map(async ([k, q]) => [k, (await db.query(q)).rows])));
app.get('/api/bootstrap', auth(), wrap(async (_req, res) => res.json(await loadAll())));

// --- Slot placement: app-level rules + DB UNIQUE constraints as final guard -
async function placeSlot(db, s, ai = false) {
  const { rows: [m] } = await db.query(
    `SELECT co.enrollment, co.required_room_type, r.capacity, r.room_type FROM courses co, rooms r WHERE co.id=$1 AND r.id=$2`, [s.courseId, s.roomId]);
  if (!m) return 'Unknown course or room.';
  if (m.capacity < m.enrollment) return `Room seats ${m.capacity}; the course has ${m.enrollment} students.`;
  if (m.required_room_type && m.required_room_type !== m.room_type) return `Course needs a ${m.required_room_type}, not a ${m.room_type}.`;
  await db.query('SAVEPOINT place');
  try {
    await db.query(`INSERT INTO timetable_slots(course_id,teacher_id,room_id,day_of_week,start_time,end_time,is_ai_generated) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [s.courseId, s.teacherId, s.roomId, s.day, hh(s.hour), hh(s.hour + 1), ai]);
    await db.query('RELEASE SAVEPOINT place');
    return null;
  } catch (e) {
    await db.query('ROLLBACK TO SAVEPOINT place');
    if (e.code === '23505') return 'The teacher or room is already booked at that time.';
    throw e;
  }
}

app.patch('/api/timetable-slots/:id', auth('admin'), wrap(async (req, res) => {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const { rows: [old] } = await c.query('SELECT * FROM timetable_slots WHERE id=$1', [req.params.id]);
    if (!old) { await c.query('ROLLBACK'); return res.status(404).json({ error: 'Class not found.' }); }
    await c.query('DELETE FROM timetable_slots WHERE id=$1', [old.id]);
    const next = { courseId: old.course_id, teacherId: old.teacher_id, roomId: req.body.roomId ?? old.room_id, day: req.body.day ?? old.day_of_week, hour: req.body.hour ?? +old.start_time.slice(0, 2) };
    const err = await placeSlot(c, next);
    if (err) { await c.query('ROLLBACK'); return res.status(409).json({ error: err }); }
    await c.query('COMMIT');
    io.emit('timetable:updated');
    res.json({ ok: true });
  } finally { c.release(); }
}));

// --- Timetable file import (CSV / XLSX) ------------------------------------
const num = (v) => { const m = String(v).trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i); if (!m) return null; let h = +m[1]; const ap = (m[3] || '').toLowerCase(); if (ap === 'pm' && h < 12) h += 12; if (ap === 'am' && h === 12) h = 0; return h + +(m[2] || 0) / 60; };

app.post('/api/timetable/import', auth('admin'), upload.single('file'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Attach a .csv or .xlsx file.' });
  const mode = req.body.mode === 'add' ? 'add' : 'replace';
  let rows;
  try {
    const wb = XLSX.read(req.file.buffer, { type: 'buffer' });
    rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false })
      .map((o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k.trim().toLowerCase().replace(/\s+/g, '_'), String(v).trim()])));
  } catch { return res.status(400).json({ error: 'Could not read that file.' }); }
  if (!rows.length) return res.status(400).json({ error: 'The file has no rows.' });

  const c = await pool.connect();
  const errors = [];
  let added = 0;
  try {
    await c.query('BEGIN');
    if (mode === 'replace') await c.query('DELETE FROM timetable_slots');
    const { teachers, rooms } = await loadAll(c);
    for (const [i, r] of rows.entries()) {
      const line = i + 2, fail = (m) => errors.push({ line, message: m });
      const code = r.course_code || r.code || r.course;
      const tv = (r.teacher_email || r.teacher || r.email || '').toLowerCase();
      const rv = (r.room_number || r.room || '').toLowerCase();
      const day = DAYS.find((d) => d.toLowerCase() === (r.day || '').slice(0, 3).toLowerCase());
      if (!code) { fail('Missing course_code.'); continue; }
      const t = teachers.find((x) => tv && (x.email.toLowerCase() === tv || x.name.toLowerCase().includes(tv)));
      const room = rooms.find((x) => x.number.toLowerCase() === rv);
      if (!t) { fail(`Teacher “${tv || 'blank'}” not found.`); continue; }
      if (!room) { fail(`Room “${rv || 'blank'}” not found.`); continue; }
      if (!day) { fail(`Day “${r.day}” must be Mon–Fri.`); continue; }
      const st = num(r.start_time || r.start), en = num(r.end_time || r.end);
      if (st === null) { fail('start_time must look like 09:00.'); continue; }
      const from = Math.floor(st), to = en === null ? from + 1 : Math.ceil(en);
      if (to <= from || from < 8 || to > 16) { fail('Times must be between 08:00 and 16:00 and end after start.'); continue; }
      await c.query(`INSERT INTO courses(course_code,title,department,enrollment,required_room_type,weekly_lecture_hours)
                     VALUES ($1,$2,$3,$4,$5,0) ON CONFLICT (course_code) DO NOTHING`,
        [code, r.course_title || r.title || code, t.dept, +r.enrollment || 0, r.required_room_type || r.room_type || room.type]);
      const { rows: [co] } = await c.query('SELECT id FROM courses WHERE lower(course_code)=lower($1)', [code]);
      for (let h = from; h < to; h++) {
        const err = await placeSlot(c, { courseId: co.id, teacherId: t.id, roomId: room.id, day, hour: h });
        if (err) fail(`${code} ${day} ${hh(h)}: ${err}`); else added++;
      }
    }
    if (!added) { await c.query('ROLLBACK'); return res.status(422).json({ error: 'No valid rows to import.', details: errors }); }
    await c.query(`UPDATE courses co SET weekly_lecture_hours = s.n FROM (SELECT course_id, count(*)::int n FROM timetable_slots GROUP BY course_id) s WHERE s.course_id = co.id AND co.weekly_lecture_hours = 0`);
    await c.query('COMMIT');
  } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  io.emit('timetable:updated');
  res.json({ added, errors });
}));

// --- AI generation (FastAPI + OR-Tools) -----------------------------------
app.post('/api/timetable/generate', auth('admin'), wrap(async (_req, res) => {
  const data = await loadAll();
  let result;
  try {
    const r = await fetch(`${AI_URL}/solve`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ courses: data.courses, rooms: data.rooms, teachers: data.teachers, days: DAYS, hours: [8, 9, 10, 11, 12, 13, 14, 15] }) });
    if (!r.ok) throw new Error(await r.text());
    result = await r.json();
  } catch (e) { return res.status(502).json({ error: 'The AI engine is not reachable.' }); }
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    await c.query('DELETE FROM timetable_slots');
    for (const s of result.slots) { const err = await placeSlot(c, s, true); if (err) throw new Error(err); }
    await c.query('COMMIT');
  } catch (e) { await c.query('ROLLBACK'); return res.status(500).json({ error: `Solver output rejected: ${e.message}` }); } finally { c.release(); }
  io.emit('timetable:updated');
  res.json(result.stats);
}));

// --- Absence + check-ins (live tracking) -----------------------------------
app.post('/api/absences', auth('teacher', 'admin'), wrap(async (req, res) => {
  const teacherId = req.user.role === 'teacher' ? req.user.teacherId : req.body.teacherId;
  await pool.query('INSERT INTO absences(teacher_id, day_of_week) VALUES ($1,$2)', [teacherId, req.body.day]);
  io.emit('teacher:absent', { teacherId, day: req.body.day });
  res.json({ ok: true });
}));

// Called by RFID / Wi-Fi gateways or the teacher's phone.
app.post('/api/checkins', auth('teacher', 'admin'), wrap(async (req, res) => {
  const { slotId, source = 'mobile' } = req.body;
  const { rows: [s] } = await pool.query('SELECT teacher_id FROM timetable_slots WHERE id=$1', [slotId]);
  if (!s) return res.status(404).json({ error: 'Class not found.' });
  await pool.query('INSERT INTO check_ins(slot_id, teacher_id, source) VALUES ($1,$2,$3)', [slotId, s.teacher_id, source]);
  io.emit('checkin', { slotId });
  res.json({ ok: true });
}));

// Every minute: classes 10+ minutes in with no check-in raise UNATTENDED_ROOM.
setInterval(async () => {
  const now = new Date(), day = DAYS[now.getDay() - 1];
  if (!day || now.getHours() < 8 || now.getHours() > 15 || now.getMinutes() < 10) return;
  try {
    const { rows } = await pool.query(`
      SELECT s.id AS "slotId", s.room_id AS "roomId", s.teacher_id AS "teacherId" FROM timetable_slots s
      WHERE s.day_of_week=$1 AND EXTRACT(HOUR FROM s.start_time)=$2
        AND NOT EXISTS (SELECT 1 FROM check_ins c WHERE c.slot_id=s.id AND c.checked_in_at::date = CURRENT_DATE)`, [day, now.getHours()]);
    rows.forEach((r) => io.emit('room:unattended', r));
  } catch (e) { console.error('tracker', e.message); }
}, 60_000);

app.get('/api/health', (_req, res) => res.json({ ok: true }));
server.listen(process.env.PORT || 4000, () => console.log(`API on :${process.env.PORT || 4000}`));
