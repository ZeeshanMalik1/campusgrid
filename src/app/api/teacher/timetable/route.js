import { NextResponse } from 'next/server';
import { connectDB, getDbStatus } from '@/server/config/db';
import TimetableEntry from '@/server/models/TimetableEntry';
import { jsonStore } from '@/server/utils/jsonStore';
import { requireRole } from '@/server/utils/auth';

export async function GET(req) {
  const guard = await requireRole(req, 'teacher', 'admin');
  if (guard.response) return guard.response;

  try {
    const teacherName = guard.user.name;
    const teacherEmail = guard.user.email;
    await connectDB();
    const dbStatus = getDbStatus();

    let entries = [];
    if (dbStatus.isMongoConnected) {
      entries = await TimetableEntry.find({
        $or: [
          { teacherName: new RegExp(`^${teacherName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
          { teacherEmail: teacherEmail?.toLowerCase() },
          { teacher: guard.user._id || guard.user.id },
        ],
      }).sort({ day: 1, startTime: 1 }).lean();
    } else {
      const all = jsonStore.getCollection('timetableEntries');
      entries = all.filter(
        (e) =>
          e.teacherName?.toLowerCase() === teacherName?.toLowerCase() ||
          (teacherEmail && e.teacherEmail?.toLowerCase() === teacherEmail.toLowerCase())
      );
    }

    const sections = [...new Set(entries.map((e) => e.section).filter(Boolean))];
    return NextResponse.json({ success: true, teacher: teacherName, count: entries.length, sections, entries });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
