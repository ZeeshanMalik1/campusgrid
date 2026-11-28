import { NextResponse } from 'next/server';
import { connectDB, getDbStatus } from '@/server/config/db';

export async function GET() {
  await connectDB();
  return NextResponse.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    database: getDbStatus(),
  });
}
