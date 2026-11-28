import { NextResponse } from 'next/server';
import { connectDB, getDbStatus } from '@/server/config/db';
import User from '@/server/models/User';
import { jsonStore } from '@/server/utils/jsonStore';

export async function GET() {
  try {
    await connectDB();
    const dbStatus = getDbStatus();
    const userCount = dbStatus.isMongoConnected
      ? await User.countDocuments()
      : jsonStore.getCollection('users').length;
    return NextResponse.json({ success: true, needsSetup: userCount === 0 });
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
