import { NextResponse } from 'next/server';
import { connectDB, getDbStatus } from '@/server/config/db';
import TimetableEntry from '@/server/models/TimetableEntry';
import { jsonStore } from '@/server/utils/jsonStore';
import { requireRole } from '@/server/utils/auth';
import { detectConflicts } from '@/server/utils/conflict';

export async function GET(req) {
  const guard = await requireRole(req, 'admin');
  if (guard.response) return guard.response;

  try {
    await connectDB();
    const dbStatus = getDbStatus();
    const entries = dbStatus.isMongoConnected
      ? await TimetableEntry.find().sort({ day: 1, startTime: 1 }).lean()
      : jsonStore.getCollection('timetableEntries');
    const conflicts = detectConflicts(entries);
    return NextResponse.json({
      success: true,
      count: entries.length,
      entries,
      conflicts,
      hasConflicts: conflicts.length > 0,
    });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
