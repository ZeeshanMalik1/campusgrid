import { NextResponse } from 'next/server';
import { connectDB, getDbStatus } from '@/server/config/db';
import TimetableEntry from '@/server/models/TimetableEntry';
import Message from '@/server/models/Message';
import User from '@/server/models/User';
import { jsonStore } from '@/server/utils/jsonStore';
import { requireRole } from '@/server/utils/auth';

export async function GET(req) {
  const guard = await requireRole(req, 'teacher', 'admin');
  if (guard.response) return guard.response;

  try {
    const teacherId = guard.user._id || guard.user.id;
    const teacherName = guard.user.name;
    await connectDB();
    const dbStatus = getDbStatus();

    let messages = [];
    if (dbStatus.isMongoConnected) {
      messages = await Message.find({
        $or: [{ from: teacherId }, { fromName: teacherName }],
      }).sort({ createdAt: -1 }).lean();
    } else {
      const all = jsonStore.getCollection('messages');
      messages = all.filter(
        (m) => String(m.from) === String(teacherId) || m.fromName?.toLowerCase() === teacherName?.toLowerCase()
      );
    }

    return NextResponse.json({ success: true, count: messages.length, messages });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req) {
  const guard = await requireRole(req, 'teacher', 'admin');
  if (guard.response) return guard.response;

  try {
    const { section, studentId, body, subject = '', channel = 'app' } = await req.json();
    const teacherName = guard.user.name;

    if (!body || (!section && !studentId)) {
      return NextResponse.json(
        { success: false, error: 'Message body and target recipient (section or studentId) are required.' },
        { status: 400 }
      );
    }

    await connectDB();
    const dbStatus = getDbStatus();
    let teacherEntries = [];

    if (dbStatus.isMongoConnected) {
      teacherEntries = await TimetableEntry.find({
        $or: [
          { teacherName: new RegExp(`^${teacherName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
          { teacherEmail: guard.user.email?.toLowerCase() },
        ],
      }).lean();
    } else {
      teacherEntries = jsonStore.getCollection('timetableEntries').filter(
        (e) => e.teacherName?.toLowerCase() === teacherName?.toLowerCase()
      );
    }

    const allowedSections = [...new Set(teacherEntries.map((e) => e.section).filter(Boolean))];
    let targetStudent = null;

    if (studentId) {
      targetStudent = dbStatus.isMongoConnected
        ? await User.findById(studentId).lean()
        : jsonStore.findById('users', studentId);

      if (!targetStudent) {
        return NextResponse.json({ success: false, error: 'Target student not found.' }, { status: 404 });
      }
      if (targetStudent.section && !allowedSections.includes(targetStudent.section)) {
        return NextResponse.json(
          {
            success: false,
            error: `Forbidden: You do not teach student's section (${targetStudent.section}). Teachers can only message students of their own classes.`,
          },
          { status: 403 }
        );
      }
    }

    if (section && !allowedSections.includes(section)) {
      return NextResponse.json(
        {
          success: false,
          error: `Forbidden: You do not teach section "${section}". Allowed sections: ${allowedSections.join(', ')}`,
        },
        { status: 403 }
      );
    }

    const doc = {
      from: guard.user._id || guard.user.id,
      fromName: teacherName,
      fromRole: 'teacher',
      to: targetStudent ? targetStudent._id : null,
      toName: targetStudent ? targetStudent.name : null,
      toEmail: targetStudent ? targetStudent.email : null,
      section: section || targetStudent?.section || null,
      subject: subject || (section ? `Notice for ${section}` : 'Direct Teacher Message'),
      body,
      channel,
      status: 'delivered',
      createdAt: new Date().toISOString(),
    };

    const savedMessage = dbStatus.isMongoConnected
      ? await Message.create(doc)
      : jsonStore.create('messages', doc);

    return NextResponse.json({ success: true, message: 'Message delivered successfully.', data: savedMessage }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
