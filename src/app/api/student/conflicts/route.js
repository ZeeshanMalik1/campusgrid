import { NextResponse } from 'next/server';
import { connectDB, getDbStatus } from '@/server/config/db';
import TimetableEntry from '@/server/models/TimetableEntry';
import StudentTimetable from '@/server/models/StudentTimetable';
import { jsonStore } from '@/server/utils/jsonStore';
import { optionalAuth } from '@/server/utils/auth';
import { detectConflicts } from '@/server/utils/conflict';

export async function GET(req) {
  try {
    const user = await optionalAuth(req);
    const studentId = user?._id || user?.id || 'guest_student';
    const studentSection = user?.section;

    await connectDB();
    const dbStatus = getDbStatus();
    let entries = [];

    if (studentId) {
      let pt;
      if (dbStatus.isMongoConnected) {
        pt = await StudentTimetable.findOne({ student: studentId === 'guest_student' ? null : studentId }).lean();
      } else {
        const list = jsonStore.find('studentTimetables', { student: String(studentId) });
        pt = list[list.length - 1];
      }
      if (pt?.entries?.length) entries = pt.entries;
    }

    if (!entries.length && studentSection) {
      if (dbStatus.isMongoConnected) {
        entries = await TimetableEntry.find({ section: studentSection }).lean();
      } else {
        entries = jsonStore.getCollection('timetableEntries').filter((e) => e.section === studentSection);
      }
    }

    const conflicts = detectConflicts(entries, { isStudentTimetable: true });
    return NextResponse.json({ success: true, count: conflicts.length, conflicts });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
