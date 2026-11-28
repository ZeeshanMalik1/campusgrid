import { NextResponse } from 'next/server';
import { connectDB, getDbStatus } from '@/server/config/db';
import Course from '@/server/models/Course';
import { jsonStore } from '@/server/utils/jsonStore';
import { requireRole } from '@/server/utils/auth';

export async function GET(req) {
  const guard = await requireRole(req, 'admin');
  if (guard.response) return guard.response;

  try {
    await connectDB();
    const dbStatus = getDbStatus();
    const courses = dbStatus.isMongoConnected ? await Course.find().sort({ code: 1 }).lean() : jsonStore.getCollection('courses');
    return NextResponse.json({ success: true, count: courses.length, courses });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req) {
  const guard = await requireRole(req, 'admin');
  if (guard.response) return guard.response;

  try {
    const { code, title, department, credits, enrollment, requiredType } = await req.json();
    if (!code || !title) return NextResponse.json({ success: false, error: 'Code and title required.' }, { status: 400 });

    const doc = {
      code: code.toUpperCase().trim(),
      title: title.trim(),
      department: department || '',
      credits: Number(credits) || 3,
      enrollment: Number(enrollment) || 40,
      requiredType: requiredType || 'Lecture Hall',
      roomTypes: [requiredType || 'Lecture Hall'],
    };

    await connectDB();
    const dbStatus = getDbStatus();
    const course = dbStatus.isMongoConnected ? await Course.create(doc) : jsonStore.create('courses', doc);
    return NextResponse.json({ success: true, course }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
