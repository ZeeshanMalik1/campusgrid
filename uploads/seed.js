// Loads demo buildings, rooms, teachers, courses, timetable and users.  Run: npm run seed
import 'dotenv/config';
import pg from 'pg';
import bcrypt from 'bcryptjs';
import { buildings, rooms, teachers, courses, initialSlots } from '../seed-data.js';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const hh = (n) => `${String(n).padStart(2, '0')}:00`;

const c = await pool.connect();
try {
  await c.query('BEGIN');
  await c.query('TRUNCATE check_ins, absences, timetable_slots, users, courses, teachers, rooms, buildings RESTART IDENTITY CASCADE');
  for (const b of buildings) await c.query('INSERT INTO buildings(id,name,code,floors) VALUES ($1,$2,$3,$4)', [b.id, b.name, b.code, b.floors]);
  for (const r of rooms) await c.query('INSERT INTO rooms(id,building_id,room_number,capacity,room_type,has_projector,has_computers,x_coordinate,y_coordinate,width,height) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',
    [r.id, r.buildingId, r.number, r.capacity, r.type, r.projector, r.computers, r.x, r.y, r.w, r.h]);
  for (const t of teachers) { const parts = t.name.split(' '); await c.query('INSERT INTO teachers(id,first_name,last_name,email,department,max_weekly_hours,home_building_id) VALUES ($1,$2,$3,$4,$5,$6,$7)',
    [t.id, parts.slice(0, -1).join(' '), parts.at(-1), t.email, t.dept, t.maxHours, t.homeBuilding]); }
  for (const k of courses) await c.query('INSERT INTO courses(id,course_code,title,department,enrollment,required_room_type,weekly_lecture_hours) VALUES ($1,$2,$3,$4,$5,$6,$7)',
    [k.id, k.code, k.title, k.dept, k.enrollment, k.requiredType, k.weeklyHours]);
  for (const s of initialSlots) await c.query('INSERT INTO timetable_slots(course_id,teacher_id,room_id,day_of_week,start_time,end_time,is_ai_generated) VALUES ($1,$2,$3,$4,$5,$6,false)',
    [s.courseId, s.teacherId, s.roomId, s.day, hh(s.hour), hh(s.hour + 1)]);
  const users = [['admin@campus.edu', 'admin123', 'admin', 'Admin Office', null], ['a.rahman@campus.edu', 'teacher123', 'teacher', 'Dr. Amina Rahman', 1], ['student@campus.edu', 'student123', 'student', 'Student', null]];
  for (const [e, p, role, name, tid] of users) await c.query('INSERT INTO users(email,password_hash,role,name,teacher_id) VALUES ($1,$2,$3,$4,$5)', [e, await bcrypt.hash(p, 10), role, name, tid]);
  await c.query(`SELECT setval('rooms_id_seq',(SELECT max(id) FROM rooms)), setval('teachers_id_seq',(SELECT max(id) FROM teachers)), setval('courses_id_seq',(SELECT max(id) FROM courses)), setval('buildings_id_seq',(SELECT max(id) FROM buildings))`);
  await c.query('COMMIT');
  console.log('Seeded. Logins: admin@campus.edu/admin123, a.rahman@campus.edu/teacher123, student@campus.edu/student123');
} catch (e) { await c.query('ROLLBACK'); console.error(e); process.exitCode = 1; } finally { c.release(); await pool.end(); }
