// Seed data mirroring the PostgreSQL schema in the architecture document.
// Replace with live data by implementing the functions in api.js.

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
export const HOURS = [8, 9, 10, 11, 12, 13, 14, 15];

export const buildings = [
  { id: 1, name: 'Science Block', code: 'SCI', floors: 2 },
  { id: 2, name: 'Engineering Block', code: 'ENG', floors: 2 },
];

// x/y are floor-plan grid units (PostGIS point equivalents); w/h are footprint.
export const rooms = [
  { id: 1, buildingId: 1, number: 'SCI-101', capacity: 120, type: 'Lecture Hall', projector: true, computers: false, x: 0, y: 0, w: 3, h: 2 },
  { id: 2, buildingId: 1, number: 'SCI-102', capacity: 40, type: 'Seminar', projector: true, computers: false, x: 3, y: 0, w: 2, h: 2 },
  { id: 3, buildingId: 1, number: 'SCI-L1', capacity: 30, type: 'Lab', projector: false, computers: false, x: 0, y: 2, w: 2, h: 2 },
  { id: 4, buildingId: 1, number: 'SCI-L2', capacity: 30, type: 'Lab', projector: true, computers: true, x: 2, y: 2, w: 3, h: 2 },
  { id: 5, buildingId: 2, number: 'ENG-201', capacity: 90, type: 'Lecture Hall', projector: true, computers: false, x: 0, y: 0, w: 3, h: 2 },
  { id: 6, buildingId: 2, number: 'ENG-C1', capacity: 45, type: 'Lab', projector: true, computers: true, x: 3, y: 0, w: 2, h: 2 },
  { id: 7, buildingId: 2, number: 'ENG-S1', capacity: 35, type: 'Seminar', projector: true, computers: false, x: 0, y: 2, w: 2, h: 2 },
  { id: 8, buildingId: 2, number: 'ENG-D1', capacity: 25, type: 'Studio', projector: false, computers: true, x: 2, y: 2, w: 3, h: 2 },
];

export const teachers = [
  { id: 1, name: 'Dr. Amina Rahman', dept: 'Physics', email: 'a.rahman@campus.edu', maxHours: 18, homeBuilding: 1 },
  { id: 2, name: 'Prof. Daniel Okafor', dept: 'Computer Science', email: 'd.okafor@campus.edu', maxHours: 16, homeBuilding: 2 },
  { id: 3, name: 'Dr. Mei Lin', dept: 'Chemistry', email: 'm.lin@campus.edu', maxHours: 20, homeBuilding: 1 },
  { id: 4, name: 'Mr. Tariq Hussain', dept: 'Computer Science', email: 't.hussain@campus.edu', maxHours: 20, homeBuilding: 2 },
  { id: 5, name: 'Ms. Sofia Marin', dept: 'Design', email: 's.marin@campus.edu', maxHours: 14, homeBuilding: 2 },
  { id: 6, name: 'Dr. Hamza Ali', dept: 'Physics', email: 'h.ali@campus.edu', maxHours: 20, homeBuilding: 1 },
];

export const courses = [
  { id: 1, code: 'PHY101', weeklyHours: 3, title: 'Mechanics', dept: 'Physics', enrollment: 95, requiredType: 'Lecture Hall' },
  { id: 2, code: 'CHM110', weeklyHours: 2, title: 'Organic Chemistry Lab', dept: 'Chemistry', enrollment: 28, requiredType: 'Lab' },
  { id: 3, code: 'CS201', weeklyHours: 3, title: 'Data Structures', dept: 'Computer Science', enrollment: 80, requiredType: 'Lecture Hall' },
  { id: 4, code: 'CS230', weeklyHours: 2, title: 'Systems Programming Lab', dept: 'Computer Science', enrollment: 40, requiredType: 'Lab' },
  { id: 5, code: 'DSN150', weeklyHours: 2, title: 'Visual Communication', dept: 'Design', enrollment: 22, requiredType: 'Studio' },
  { id: 6, code: 'PHY220', weeklyHours: 2, title: 'Optics Seminar', dept: 'Physics', enrollment: 32, requiredType: 'Seminar' },
];

let n = 0;
const s = (courseId, teacherId, roomId, day, hour) => ({ id: ++n, courseId, teacherId, roomId, day, hour });

export const initialSlots = [
  s(1, 1, 1, 'Mon', 9), s(1, 1, 1, 'Wed', 9), s(1, 1, 1, 'Tue', 10),
  s(2, 3, 3, 'Mon', 10), s(2, 3, 3, 'Thu', 11),
  s(3, 2, 5, 'Mon', 10), s(3, 2, 5, 'Wed', 10), s(3, 2, 5, 'Tue', 8), s(3, 4, 5, 'Fri', 9),
  s(4, 4, 6, 'Mon', 11), s(4, 4, 6, 'Tue', 10),
  s(5, 5, 8, 'Mon', 10), s(5, 5, 8, 'Tue', 13),
  s(6, 6, 2, 'Mon', 10), s(6, 6, 2, 'Thu', 14),
];
