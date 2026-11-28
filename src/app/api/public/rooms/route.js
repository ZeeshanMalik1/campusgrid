import { NextResponse } from 'next/server';
import { connectDB, getDbStatus } from '@/server/config/db';
import Room from '@/server/models/Room';
import TimetableEntry from '@/server/models/TimetableEntry';
import { jsonStore } from '@/server/utils/jsonStore';

export async function GET() {
  try {
    await connectDB();
    const dbStatus = getDbStatus();
    const rooms = dbStatus.isMongoConnected ? await Room.find().sort({ number: 1 }).lean() : jsonStore.getCollection('rooms');
    const timetable = dbStatus.isMongoConnected
      ? await TimetableEntry.find({ isPublished: true }).lean()
      : jsonStore.getCollection('timetableEntries');
    return NextResponse.json({ success: true, count: rooms.length, rooms, timetable });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
