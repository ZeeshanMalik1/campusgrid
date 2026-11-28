import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { connectDB, getDbStatus } from './config/db.js';
import { jsonStore } from './utils/jsonStore.js';
import User from './models/User.js';
import Course from './models/Course.js';
import Room from './models/Room.js';
import TimetableEntry from './models/TimetableEntry.js';
import Message from './models/Message.js';
import StudentTimetable from './models/StudentTimetable.js';

function loadEnvFiles() {
  for (const file of ['.env.local', '.env']) {
    const p = path.resolve(process.cwd(), file);
    if (!fs.existsSync(p)) continue;
    const lines = fs.readFileSync(p, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
      if (key && !process.env[key]) process.env[key] = val;
    }
  }
}

export const seedDatabase = async () => {
  loadEnvFiles();
  console.log('[Seed] Connecting to database...');
  await connectDB();
  const dbStatus = getDbStatus();

  const adminPass = await bcrypt.hash('Admin@123', 10);
  const teacherPass = await bcrypt.hash('Teacher@123', 10);
  const studentPass = await bcrypt.hash('Student@123', 10);

  const usersData = [
    { name: 'Dr. Sarah Mitchell', email: 'admin@campusgrid.edu', password: adminPass, role: 'admin', department: 'Software Engineering', employeeId: 'ADM-001' },
    { name: 'Dr. Asim Naseer', email: 'asim.naseer@campusgrid.edu', password: teacherPass, role: 'teacher', department: 'Software Engineering', employeeId: 'TCH-101' },
    { name: 'Prof. Ayesha Khan', email: 'ayesha.khan@campusgrid.edu', password: teacherPass, role: 'teacher', department: 'Software Engineering', employeeId: 'TCH-102' },
    { name: 'Mr. Bilal Ahmed', email: 'bilal.ahmed@campusgrid.edu', password: teacherPass, role: 'teacher', department: 'Computer Science', employeeId: 'TCH-103' },
    { name: 'Ms. Sana Tariq', email: 'sana.tariq@campusgrid.edu', password: teacherPass, role: 'teacher', department: 'Computer Science', employeeId: 'TCH-104' },
    { name: 'Dr. Usman Raza', email: 'usman.raza@campusgrid.edu', password: teacherPass, role: 'teacher', department: 'Software Engineering', employeeId: 'TCH-105' },
    { name: 'Ali Hassan', email: 'ali.hassan@student.campusgrid.edu', password: studentPass, role: 'student', rollNo: 'SE-2025-01', department: 'Software Engineering', section: 'BSSE Regular 1 · Fall 2025 · Sem#3' },
    { name: 'Zainab Fatima', email: 'zainab.fatima@student.campusgrid.edu', password: studentPass, role: 'student', rollNo: 'SE-2025-02', department: 'Software Engineering', section: 'BSSE Regular 1 · Fall 2025 · Sem#3' },
    { name: 'Hamza Malik', email: 'hamza.malik@student.campusgrid.edu', password: studentPass, role: 'student', rollNo: 'SE-2025-14', department: 'Software Engineering', section: 'BSSE Regular 2 · Fall 2025 · Sem#3' },
    { name: 'Hira Siddiqui', email: 'hira.siddiqui@student.campusgrid.edu', password: studentPass, role: 'student', rollNo: 'CS-2024-08', department: 'Computer Science', section: 'BSCS-SE Regular 1 · Fall 2025 · Sem#5' },
  ];

  const roomsData = [
    { number: 'CR-101', type: 'Lecture Hall', capacity: 60, building: 'Academic Block A', buildingCode: 'ABA', floor: 1, projector: true, computers: false },
    { number: 'CR-102', type: 'Lecture Hall', capacity: 60, building: 'Academic Block A', buildingCode: 'ABA', floor: 1, projector: true, computers: false },
    { number: 'CR-204', type: 'Lecture Hall', capacity: 80, building: 'Academic Block A', buildingCode: 'ABA', floor: 2, projector: true, computers: false },
    { number: 'SE-LAB-01', type: 'Lab', capacity: 45, building: 'Computing Block B', buildingCode: 'CBB', floor: 1, projector: true, computers: true },
    { number: 'SE-LAB-02', type: 'Lab', capacity: 45, building: 'Computing Block B', buildingCode: 'CBB', floor: 2, projector: true, computers: true },
    { number: 'SEM-301', type: 'Seminar', capacity: 35, building: 'Computing Block B', buildingCode: 'CBB', floor: 3, projector: true, computers: false },
  ];

  const coursesData = [
    { code: 'SE-201', title: 'Software Requirements Engineering', department: 'Software Engineering', credits: 3, enrollment: 42, requiredType: 'Lecture Hall', roomTypes: ['Lecture Hall', 'Seminar'] },
    { code: 'SE-204', title: 'Object-Oriented Analysis & Design', department: 'Software Engineering', credits: 3, enrollment: 40, requiredType: 'Lecture Hall', roomTypes: ['Lecture Hall'] },
    { code: 'CS-212', title: 'Data Structures & Algorithms', department: 'Computer Science', credits: 4, enrollment: 38, requiredType: 'Lecture Hall', roomTypes: ['Lecture Hall', 'Lab'] },
    { code: 'SE-305', title: 'Web Engineering & Full-Stack Systems', department: 'Software Engineering', credits: 3, enrollment: 36, requiredType: 'Lab', roomTypes: ['Lab'] },
    { code: 'CS-310', title: 'Database Management Systems', department: 'Computer Science', credits: 3, enrollment: 40, requiredType: 'Lab', roomTypes: ['Lab', 'Lecture Hall'] },
    { code: 'SE-320', title: 'Software Quality & Testing', department: 'Software Engineering', credits: 3, enrollment: 32, requiredType: 'Seminar', roomTypes: ['Seminar', 'Lecture Hall'] },
  ];

  const entriesData = [
    { courseCode: 'SE-201', courseTitle: 'Software Requirements Engineering', teacherName: 'Dr. Asim Naseer', teacherEmail: 'asim.naseer@campusgrid.edu', roomNumber: 'CR-101', day: 'Mon', startTime: '08:30', endTime: '10:00', section: 'BSSE Regular 1 · Fall 2025 · Sem#3', sessionType: 'Theory', isPublished: true, status: 'scheduled' },
    { courseCode: 'CS-212', courseTitle: 'Data Structures & Algorithms', teacherName: 'Mr. Bilal Ahmed', teacherEmail: 'bilal.ahmed@campusgrid.edu', roomNumber: 'CR-102', day: 'Mon', startTime: '10:30', endTime: '12:00', section: 'BSSE Regular 1 · Fall 2025 · Sem#3', sessionType: 'Theory', isPublished: true, status: 'scheduled' },
    { courseCode: 'SE-305', courseTitle: 'Web Engineering & Full-Stack Systems', teacherName: 'Prof. Ayesha Khan', teacherEmail: 'ayesha.khan@campusgrid.edu', roomNumber: 'SE-LAB-01', day: 'Mon', startTime: '13:30', endTime: '15:30', section: 'BSCS-SE Regular 1 · Fall 2025 · Sem#5', sessionType: 'Practical', isPublished: true, status: 'scheduled' },
    { courseCode: 'SE-204', courseTitle: 'Object-Oriented Analysis & Design', teacherName: 'Dr. Usman Raza', teacherEmail: 'usman.raza@campusgrid.edu', roomNumber: 'CR-204', day: 'Tue', startTime: '09:00', endTime: '10:30', section: 'BSSE Regular 1 · Fall 2025 · Sem#3', sessionType: 'Theory', isPublished: true, status: 'scheduled' },
    { courseCode: 'CS-310', courseTitle: 'Database Management Systems', teacherName: 'Ms. Sana Tariq', teacherEmail: 'sana.tariq@campusgrid.edu', roomNumber: 'SE-LAB-02', day: 'Tue', startTime: '11:00', endTime: '13:00', section: 'BSSE Regular 2 · Fall 2025 · Sem#3', sessionType: 'Practical', isPublished: true, status: 'scheduled' },
    { courseCode: 'SE-320', courseTitle: 'Software Quality & Testing', teacherName: 'Dr. Asim Naseer', teacherEmail: 'asim.naseer@campusgrid.edu', roomNumber: 'SEM-301', day: 'Tue', startTime: '14:00', endTime: '15:30', section: 'BSCS-SE Regular 1 · Fall 2025 · Sem#5', sessionType: 'Theory', isPublished: true, status: 'scheduled' },
    { courseCode: 'CS-212', courseTitle: 'Data Structures & Algorithms', teacherName: 'Mr. Bilal Ahmed', teacherEmail: 'bilal.ahmed@campusgrid.edu', roomNumber: 'SE-LAB-01', day: 'Wed', startTime: '08:30', endTime: '10:30', section: 'BSSE Regular 1 · Fall 2025 · Sem#3', sessionType: 'Practical', isPublished: true, status: 'scheduled' },
    { courseCode: 'SE-201', courseTitle: 'Software Requirements Engineering', teacherName: 'Dr. Asim Naseer', teacherEmail: 'asim.naseer@campusgrid.edu', roomNumber: 'CR-101', day: 'Wed', startTime: '11:00', endTime: '12:30', section: 'BSSE Regular 2 · Fall 2025 · Sem#3', sessionType: 'Theory', isPublished: true, status: 'scheduled' },
    { courseCode: 'SE-305', courseTitle: 'Web Engineering & Full-Stack Systems', teacherName: 'Prof. Ayesha Khan', teacherEmail: 'ayesha.khan@campusgrid.edu', roomNumber: 'CR-204', day: 'Thu', startTime: '09:00', endTime: '10:30', section: 'BSCS-SE Regular 1 · Fall 2025 · Sem#5', sessionType: 'Theory', isPublished: true, status: 'scheduled' },
    { courseCode: 'CS-310', courseTitle: 'Database Management Systems', teacherName: 'Ms. Sana Tariq', teacherEmail: 'sana.tariq@campusgrid.edu', roomNumber: 'CR-102', day: 'Thu', startTime: '11:00', endTime: '12:30', section: 'BSSE Regular 1 · Fall 2025 · Sem#3', sessionType: 'Theory', isPublished: true, status: 'scheduled' },
    { courseCode: 'SE-204', courseTitle: 'Object-Oriented Analysis & Design', teacherName: 'Dr. Usman Raza', teacherEmail: 'usman.raza@campusgrid.edu', roomNumber: 'CR-101', day: 'Thu', startTime: '14:00', endTime: '15:30', section: 'BSSE Regular 2 · Fall 2025 · Sem#3', sessionType: 'Theory', isPublished: true, status: 'scheduled' },
    { courseCode: 'SE-320', courseTitle: 'Software Quality & Testing', teacherName: 'Dr. Asim Naseer', teacherEmail: 'asim.naseer@campusgrid.edu', roomNumber: 'SEM-301', day: 'Fri', startTime: '09:00', endTime: '10:30', section: 'BSCS-SE Regular 1 · Fall 2025 · Sem#5', sessionType: 'Theory', isPublished: true, status: 'scheduled' },
    { courseCode: 'CS-310', courseTitle: 'Database Management Systems', teacherName: 'Ms. Sana Tariq', teacherEmail: 'sana.tariq@campusgrid.edu', roomNumber: 'SE-LAB-02', day: 'Fri', startTime: '10:30', endTime: '12:30', section: 'BSSE Regular 1 · Fall 2025 · Sem#3', sessionType: 'Practical', isPublished: true, status: 'scheduled' },
  ];

  const messagesData = [
    {
      fromName: 'Dr. Asim Naseer',
      fromRole: 'teacher',
      section: 'BSSE Regular 1 · Fall 2025 · Sem#3',
      subject: 'Welcome to Software Requirements Engineering',
      body: 'Please bring your SRS template guidelines to Monday morning class in CR-101.',
      channel: 'app',
      status: 'delivered',
    },
    {
      fromName: 'Prof. Ayesha Khan',
      fromRole: 'teacher',
      section: 'BSCS-SE Regular 1 · Fall 2025 · Sem#5',
      subject: 'Web Engineering Lab Setup',
      body: 'Ensure Node.js 20+ is installed before Thursday lab session in SE-LAB-01.',
      channel: 'app',
      status: 'delivered',
    },
  ];

  if (dbStatus.isMongoConnected) {
    console.log('[Seed] Connected to MongoDB. Clearing and seeding collections...');
    await Promise.all([
      User.deleteMany({}),
      Course.deleteMany({}),
      Room.deleteMany({}),
      TimetableEntry.deleteMany({}),
      Message.deleteMany({}),
      StudentTimetable.deleteMany({}),
    ]);

    const insertedUsers = await User.insertMany(usersData);
    const insertedRooms = await Room.insertMany(roomsData);
    const insertedCourses = await Course.insertMany(coursesData);

    const userByEmail = new Map(insertedUsers.map((u) => [u.email, u._id]));
    const roomByNumber = new Map(insertedRooms.map((r) => [r.number, r._id]));
    const courseByCode = new Map(insertedCourses.map((c) => [c.code, c._id]));

    const mongoEntries = entriesData.map((e) => ({
      ...e,
      course: courseByCode.get(e.courseCode) || null,
      teacher: userByEmail.get(e.teacherEmail) || null,
      room: roomByNumber.get(e.roomNumber) || null,
    }));
    await TimetableEntry.insertMany(mongoEntries);

    const teacherUser = insertedUsers.find((u) => u.email === 'asim.naseer@campusgrid.edu');
    const mongoMessages = messagesData.map((m) => ({
      ...m,
      from: teacherUser?._id || null,
    }));
    await Message.insertMany(mongoMessages);
    console.log(`[Seed] MongoDB seeded: ${insertedUsers.length} users, ${insertedCourses.length} courses, ${insertedRooms.length} rooms, ${mongoEntries.length} timetable entries.`);
  } else {
    console.log('[Seed] MongoDB not connected; seeding data.json only.');
  }

  const nowIso = new Date().toISOString();
  const makeId = (prefix, i) => `${prefix}_${i + 1}`;
  jsonStore.data = {
    users: usersData.map((u, i) => ({ _id: makeId('usr', i), ...u, createdAt: nowIso, updatedAt: nowIso })),
    courses: coursesData.map((c, i) => ({ _id: makeId('crs', i), ...c, createdAt: nowIso, updatedAt: nowIso })),
    rooms: roomsData.map((r, i) => ({ _id: makeId('rm', i), ...r, createdAt: nowIso, updatedAt: nowIso })),
    timetableEntries: entriesData.map((e, i) => ({ _id: makeId('tt', i), ...e, createdAt: nowIso, updatedAt: nowIso })),
    studentTimetables: [],
    messages: messagesData.map((m, i) => ({ _id: makeId('msg', i), ...m, createdAt: nowIso, updatedAt: nowIso })),
  };
  jsonStore.save();
  console.log('[Seed] data.json synced successfully.');
};

export const resetDatabase = seedDatabase;

if (process.argv[1]?.endsWith('seed.js')) {
  seedDatabase()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[Seed Error]:', err);
      process.exit(1);
    });
}
