import { NextResponse } from 'next/server';
import { connectDB, getDbStatus } from '@/server/config/db';
import TimetableEntry from '@/server/models/TimetableEntry';
import User from '@/server/models/User';
import { jsonStore } from '@/server/utils/jsonStore';
import { requireRole } from '@/server/utils/auth';

export async function GET(req) {
  const guard = await requireRole(req, 'teacher', 'admin');
  if (guard.response) return guard.response;

  try {
    const teacherName = guard.user.name;
    await connectDB();
    const dbStatus = getDbStatus();

    let teacherEntries = [];
    if (dbStatus.isMongoConnected) {
      teacherEntries = await TimetableEntry.find({
        $or: [
          { teacherName: new RegExp(`^${teacherName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
          { teacherEmail: guard.user.email?.toLowerCase() },
        ],
      }).lean();
    } else {
      teacherEntries = jsonStore.getCollection('timetableEntries').filter(
        (e) => e.teacherName?.toLowerCase() === teacherName?.toLowerCase()
      );
    }

    const sections = [...new Set(teacherEntries.map((e) => e.section).filter(Boolean))];
    let students = [];
    if (dbStatus.isMongoConnected) {
      students = await User.find({ role: 'student', section: { $in: sections } }).select('-password').lean();
    } else {
      students = jsonStore
        .getCollection('users')
        .filter((u) => u.role === 'student' && sections.includes(u.section))
        .map(({ password: _, ...safe }) => safe);
    }

    return NextResponse.json({ success: true, sections, students });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
