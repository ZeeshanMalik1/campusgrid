import { NextResponse } from 'next/server';
import { connectDB, getDbStatus } from '@/server/config/db';
import TimetableEntry from '@/server/models/TimetableEntry';
import { jsonStore } from '@/server/utils/jsonStore';
import { requireRole } from '@/server/utils/auth';
import { detectConflicts } from '@/server/utils/conflict';

export async function POST(req) {
  const guard = await requireRole(req, 'admin');
  if (guard.response) return guard.response;

  try {
    const { courseCode, courseTitle, teacherName, teacherEmail, roomNumber, day, startTime, endTime, section, sessionType } = await req.json();

    if (!courseCode || !teacherName || !roomNumber || !day || !startTime || !endTime || !section) {
      return NextResponse.json(
        { success: false, error: 'All fields (courseCode, teacher, room, day, startTime, endTime, section) are required.' },
        { status: 400 }
      );
    }

    const candidate = {
      courseCode: courseCode.trim().toUpperCase(),
      courseTitle: courseTitle?.trim() || courseCode,
      teacherName: teacherName.trim(),
      teacherEmail: teacherEmail?.trim() || '',
      roomNumber: roomNumber.trim().toUpperCase(),
      day,
      startTime,
      endTime,
      section: section.trim(),
      sessionType: sessionType || 'Theory',
      isPublished: true,
      status: 'scheduled',
    };

    await connectDB();
    const dbStatus = getDbStatus();
    const existing = dbStatus.isMongoConnected ? await TimetableEntry.find().lean() : jsonStore.getCollection('timetableEntries');
    const conflicts = detectConflicts([...existing, candidate]);
    const hardConflicts = conflicts.filter((c) => c.severity === 'high');

    const created = dbStatus.isMongoConnected
      ? await TimetableEntry.create(candidate)
      : jsonStore.create('timetableEntries', candidate);

    return NextResponse.json(
      {
        success: true,
        entry: created,
        warning: hardConflicts.length > 0 ? hardConflicts[0].message : null,
        conflicts,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
