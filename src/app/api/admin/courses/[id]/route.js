import { NextResponse } from 'next/server';
import { connectDB, getDbStatus } from '@/server/config/db';
import Course from '@/server/models/Course';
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
      ? await Course.findByIdAndUpdate(id, body, { new: true }).lean()
      : jsonStore.findByIdAndUpdate('courses', id, body);
    return NextResponse.json({ success: true, course: updated });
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
    if (dbStatus.isMongoConnected) await Course.findByIdAndDelete(id);
    else jsonStore.findByIdAndDelete('courses', id);
    return NextResponse.json({ success: true, message: 'Course deleted.' });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
