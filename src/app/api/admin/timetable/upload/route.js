import { NextResponse } from 'next/server';
import { connectDB, getDbStatus } from '@/server/config/db';
import TimetableEntry from '@/server/models/TimetableEntry';
import { jsonStore } from '@/server/utils/jsonStore';
import { requireRole } from '@/server/utils/auth';
import { detectConflicts } from '@/server/utils/conflict';
import { parseTimetableBuffer } from '@/server/utils/parser';

export async function POST(req) {
  const guard = await requireRole(req, 'admin');
  if (guard.response) return guard.response;

  try {
    const formData = await req.formData();
    const file = formData.get('file');
    const mode = formData.get('mode') || 'replace';

    if (!file || typeof file === 'string') {
      return NextResponse.json({ success: false, error: 'No file uploaded.' }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const { entries } = parseTimetableBuffer(buffer, file.name);

    if (!entries.length) {
      return NextResponse.json({ success: false, error: 'No valid timetable rows extracted from file.' }, { status: 400 });
    }

    await connectDB();
    const dbStatus = getDbStatus();
    let current = [];
    if (mode === 'add') {
      current = dbStatus.isMongoConnected ? await TimetableEntry.find().lean() : jsonStore.getCollection('timetableEntries');
    }

    const allEntries = [...current, ...entries.map((e) => ({ ...e, isPublished: true, status: 'scheduled' }))];
    const conflicts = detectConflicts(allEntries);

    if (dbStatus.isMongoConnected) {
      if (mode === 'replace') await TimetableEntry.deleteMany({});
      await TimetableEntry.insertMany(entries.map((e) => ({ ...e, isPublished: true, status: 'scheduled' })));
    } else {
      if (mode === 'replace') jsonStore.deleteMany('timetableEntries', {});
      for (const e of entries) {
        jsonStore.create('timetableEntries', { ...e, isPublished: true, status: 'scheduled' });
      }
    }

    return NextResponse.json({
      success: true,
      message: `Successfully processed ${entries.length} timetable entries (${mode} mode).`,
      count: entries.length,
      conflicts,
      hasConflicts: conflicts.length > 0,
    });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
