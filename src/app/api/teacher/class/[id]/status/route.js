import { NextResponse } from 'next/server';
import { connectDB, getDbStatus } from '@/server/config/db';
import TimetableEntry from '@/server/models/TimetableEntry';
import Message from '@/server/models/Message';
import { jsonStore } from '@/server/utils/jsonStore';
import { requireRole } from '@/server/utils/auth';

export async function PATCH(req, { params }) {
  const guard = await requireRole(req, 'teacher', 'admin');
  if (guard.response) return guard.response;

  try {
    const { id } = await params;
    const { status, reason } = await req.json();
    const teacherName = guard.user.name;

    await connectDB();
    const dbStatus = getDbStatus();

    const entry = dbStatus.isMongoConnected
      ? await TimetableEntry.findById(id).lean()
      : jsonStore.findById('timetableEntries', id);

    if (!entry) return NextResponse.json({ success: false, error: 'Class slot not found.' }, { status: 404 });

    if (guard.user.role !== 'admin' && entry.teacherName?.toLowerCase() !== teacherName?.toLowerCase()) {
      return NextResponse.json({ success: false, error: 'You can only update status for your own classes.' }, { status: 403 });
    }

    const updates = {
      status,
      leaveReason: status === 'not-held' ? reason || 'Class not held — teacher on leave' : null,
    };

    const updated = dbStatus.isMongoConnected
      ? await TimetableEntry.findByIdAndUpdate(id, updates, { new: true }).lean()
      : jsonStore.findByIdAndUpdate('timetableEntries', id, updates);

    if (status === 'not-held') {
      const noticeDoc = {
        from: guard.user._id || guard.user.id,
        fromName: teacherName,
        fromRole: 'teacher',
        section: entry.section,
        subject: `Class Called Off: ${entry.courseCode}`,
        body: `Dear students of ${entry.section}, your ${entry.courseCode} class scheduled on ${entry.day} ${entry.startTime}–${entry.endTime} (${entry.roomNumber}) is called off: ${updates.leaveReason}. Room has been freed.`,
        channel: 'app',
        status: 'delivered',
        createdAt: new Date().toISOString(),
      };
      if (dbStatus.isMongoConnected) await Message.create(noticeDoc);
      else jsonStore.create('messages', noticeDoc);
    }

    return NextResponse.json({ success: true, entry: updated });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
