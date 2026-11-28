import { NextResponse } from 'next/server';
import { connectDB, getDbStatus } from '@/server/config/db';
import Message from '@/server/models/Message';
import { jsonStore } from '@/server/utils/jsonStore';
import { optionalAuth } from '@/server/utils/auth';

export async function GET(req) {
  try {
    const user = await optionalAuth(req);
    const studentId = user?._id || user?.id;
    const studentSection = user?.section;

    await connectDB();
    const dbStatus = getDbStatus();
    let messages = [];

    if (dbStatus.isMongoConnected) {
      const query = { $or: [{ to: studentId }, { toEmail: user?.email }] };
      if (studentSection) query.$or.push({ section: studentSection });
      messages = await Message.find(query).sort({ createdAt: -1 }).lean();
    } else {
      const all = jsonStore.getCollection('messages');
      messages = all.filter(
        (m) =>
          (studentId && String(m.to) === String(studentId)) ||
          (studentSection && m.section === studentSection) ||
          (user?.email && m.toEmail === user?.email)
      );
    }

    return NextResponse.json({ success: true, count: messages.length, messages });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
