import { NextResponse } from 'next/server';
import { connectDB, getDbStatus } from '@/server/config/db';
import TimetableEntry from '@/server/models/TimetableEntry';
import { jsonStore } from '@/server/utils/jsonStore';
import { detectConflicts } from '@/server/utils/conflict';

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const section = searchParams.get('section');
    const teacher = searchParams.get('teacher');
    const room = searchParams.get('room');
    const day = searchParams.get('day');

    await connectDB();
    const dbStatus = getDbStatus();
    let entries = [];

    if (dbStatus.isMongoConnected) {
      const query = { isPublished: true };
      if (section) query.section = section;
      if (teacher) query.teacherName = new RegExp(teacher, 'i');
      if (room) query.roomNumber = new RegExp(room, 'i');
      if (day) query.day = day;
      entries = await TimetableEntry.find(query).sort({ day: 1, startTime: 1 }).lean();
    } else {
      let list = jsonStore.getCollection('timetableEntries').filter((e) => e.isPublished !== false);
      if (section) list = list.filter((e) => e.section === section);
      if (teacher) list = list.filter((e) => e.teacherName?.toLowerCase().includes(teacher.toLowerCase()));
      if (room) list = list.filter((e) => e.roomNumber?.toLowerCase().includes(room.toLowerCase()));
      if (day) list = list.filter((e) => e.day === day);
      entries = list;
    }

    const conflicts = detectConflicts(entries);
    const all = dbStatus.isMongoConnected
      ? await TimetableEntry.find({ isPublished: true }).lean()
      : jsonStore.getCollection('timetableEntries');

    return NextResponse.json({
      success: true,
      count: entries.length,
      entries,
      conflicts,
      sections: [...new Set(all.map((e) => e.section).filter(Boolean))].sort(),
      teachers: [...new Set(all.map((e) => e.teacherName).filter(Boolean))].sort(),
      rooms: [...new Set(all.map((e) => e.roomNumber).filter(Boolean))].sort(),
    });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
