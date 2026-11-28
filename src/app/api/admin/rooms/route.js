import { NextResponse } from 'next/server';
import { connectDB, getDbStatus } from '@/server/config/db';
import Room from '@/server/models/Room';
import { jsonStore } from '@/server/utils/jsonStore';
import { requireRole } from '@/server/utils/auth';

export async function GET(req) {
  const guard = await requireRole(req, 'admin');
  if (guard.response) return guard.response;

  try {
    await connectDB();
    const dbStatus = getDbStatus();
    const rooms = dbStatus.isMongoConnected ? await Room.find().sort({ number: 1 }).lean() : jsonStore.getCollection('rooms');
    return NextResponse.json({ success: true, count: rooms.length, rooms });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req) {
  const guard = await requireRole(req, 'admin');
  if (guard.response) return guard.response;

  try {
    const { number, type, capacity, building, floor, projector, computers } = await req.json();
    if (!number) return NextResponse.json({ success: false, error: 'Room number is required.' }, { status: 400 });

    const doc = {
      number: number.toUpperCase().trim(),
      type: type || 'Lecture Hall',
      capacity: Number(capacity) || 60,
      building: building || '',
      buildingCode: '',
      floor: Number(floor) || 1,
      projector: Boolean(projector),
      computers: Boolean(computers),
    };

    await connectDB();
    const dbStatus = getDbStatus();
    const room = dbStatus.isMongoConnected ? await Room.create(doc) : jsonStore.create('rooms', doc);
    return NextResponse.json({ success: true, room }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
