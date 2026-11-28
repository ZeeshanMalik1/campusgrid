import { NextResponse } from 'next/server';
import { connectDB, getDbStatus } from '@/server/config/db';
import TimetableEntry from '@/server/models/TimetableEntry';
import { jsonStore } from '@/server/utils/jsonStore';
import { requireRole } from '@/server/utils/auth';

export async function PUT(req, { params }) {
  const guard = await requireRole(req, 'admin');
  if (guard.response) return guard.response;

  try {
    const { id } = await params;
    const body = await req.json();
    await connectDB();
    const dbStatus = getDbStatus();
    const updated = dbStatus.isMongoConnected
      ? await TimetableEntry.findByIdAndUpdate(id, body, { new: true }).lean()
      : jsonStore.findByIdAndUpdate('timetableEntries', id, body);
    return NextResponse.json({ success: true, entry: updated });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(req, { params }) {
  const guard = await requireRole(req, 'admin');
  if (guard.response) return guard.response;

  try {
    const { id } = await params;
    await connectDB();
    const dbStatus = getDbStatus();
    if (dbStatus.isMongoConnected) await TimetableEntry.findByIdAndDelete(id);
    else jsonStore.findByIdAndDelete('timetableEntries', id);
    return NextResponse.json({ success: true, message: 'Timetable entry deleted.' });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
