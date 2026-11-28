import { NextResponse } from 'next/server';
import { SAMPLE_TIMETABLE_CSV } from '@/server/utils/parser';

export async function GET() {
  return new NextResponse(SAMPLE_TIMETABLE_CSV, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv',
      'Content-Disposition': 'attachment; filename="timetable_template.csv"',
    },
  });
}
