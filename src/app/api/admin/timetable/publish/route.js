import { NextResponse } from 'next/server';
import { connectDB, getDbStatus } from '@/server/config/db';
import TimetableEntry from '@/server/models/TimetableEntry';
import { jsonStore } from '@/server/utils/jsonStore';
import { requireRole } from '@/server/utils/auth';

export async function POST(req) {
  const guard = await requireRole(req, 'admin');
  if (guard.response) return guard.response;

  try {
    const body = await req.json().catch(() => ({}));
    const isPublished = body.isPublished !== undefined ? body.isPublished : true;

    await connectDB();
    const dbStatus = getDbStatus();

    if (dbStatus.isMongoConnected) {
      await TimetableEntry.updateMany({}, { isPublished });
    } else {
      const all = jsonStore.getCollection('timetableEntries');
      all.forEach((e) => { e.isPublished = isPublished; });
      jsonStore.save();
    }

    return NextResponse.json({
      success: true,
      message: `Master timetable ${isPublished ? 'published' : 'unpublished'} successfully.`,
      isPublished,
    });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
