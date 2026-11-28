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
    const studentSection = user?.section;
    const studentId = user?._id || user?.id;

    await connectDB();
    const dbStatus = getDbStatus();

    let personalTimetable = null;
    if (studentId) {
      if (dbStatus.isMongoConnected) {
        personalTimetable = await StudentTimetable.findOne({ student: studentId }).sort({ uploadedAt: -1 }).lean();
      } else {
        const list = jsonStore.find('studentTimetables', { student: String(studentId) });
        personalTimetable = list.length > 0 ? list[list.length - 1] : null;
      }
    }

    let sectionEntries = [];
    if (studentSection) {
      if (dbStatus.isMongoConnected) {
        sectionEntries = await TimetableEntry.find({ section: studentSection, isPublished: true }).sort({ day: 1, startTime: 1 }).lean();
      } else {
        sectionEntries = jsonStore
          .getCollection('timetableEntries')
          .filter((e) => e.section === studentSection && e.isPublished !== false);
      }
    }

    const activeEntries = personalTimetable?.entries?.length ? personalTimetable.entries : sectionEntries;
    const conflicts = detectConflicts(activeEntries, { isStudentTimetable: true });

    return NextResponse.json({
      success: true,
      hasPersonalTimetable: !!personalTimetable,
      personalTimetable,
      sectionEntries,
      activeEntries,
      conflicts,
      hasConflicts: conflicts.length > 0,
    });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
