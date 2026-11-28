import { NextResponse } from 'next/server';
import { connectDB, getDbStatus } from '@/server/config/db';
import Course from '@/server/models/Course';
import { jsonStore } from '@/server/utils/jsonStore';

export async function GET() {
  try {
    await connectDB();
    const dbStatus = getDbStatus();
    const courses = dbStatus.isMongoConnected ? await Course.find().sort({ code: 1 }).lean() : jsonStore.getCollection('courses');
    return NextResponse.json({ success: true, count: courses.length, courses });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
