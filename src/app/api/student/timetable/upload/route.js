import { NextResponse } from 'next/server';
import { connectDB, getDbStatus } from '@/server/config/db';
import StudentTimetable from '@/server/models/StudentTimetable';
import { jsonStore } from '@/server/utils/jsonStore';
import { optionalAuth } from '@/server/utils/auth';
import { detectConflicts } from '@/server/utils/conflict';
import { parseTimetableBuffer } from '@/server/utils/parser';

export async function POST(req) {
  try {
    const user = await optionalAuth(req);
    const formData = await req.formData();
    const file = formData.get('file');

    if (!file || typeof file === 'string') {
      return NextResponse.json({ success: false, error: 'No timetable file provided.' }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const { entries } = parseTimetableBuffer(buffer, file.name);

    if (!entries.length) {
      return NextResponse.json(
        { success: false, error: 'Could not extract classes from uploaded file. Please use the CSV/Excel template.' },
        { status: 400 }
      );
    }

    const conflicts = detectConflicts(entries, { isStudentTimetable: true });
    const studentId = user?._id || user?.id || 'guest_student';

    const doc = {
      student: studentId,
      studentName: user?.name || 'Guest Student',
      studentEmail: user?.email || '',
      rollNo: user?.rollNo || '',
      originalFileName: file.name,
      entries,
      conflicts,
      uploadedAt: new Date().toISOString(),
    };

    await connectDB();
    const dbStatus = getDbStatus();
    let saved;
    if (dbStatus.isMongoConnected) {
      await StudentTimetable.deleteMany({ student: studentId === 'guest_student' ? null : studentId });
      saved = await StudentTimetable.create({
        ...doc,
        student: studentId === 'guest_student' ? null : studentId,
      });
    } else {
      jsonStore.deleteMany('studentTimetables', { student: String(studentId) });
      saved = jsonStore.create('studentTimetables', doc);
    }

    return NextResponse.json({
      success: true,
      message: `Parsed ${entries.length} classes successfully. Found ${conflicts.length} time conflicts.`,
      timetable: saved,
      entries,
      conflicts,
      hasConflicts: conflicts.length > 0,
    });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
