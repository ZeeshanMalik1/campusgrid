import { NextResponse } from 'next/server';
import { connectDB } from '@/server/config/db';
import { planTimetable } from '@/services/ai';

export async function POST(request) {
  try {
    connectDB();
    const body = await request.json();

    const { courses, teachers, rooms, constraints } = body || {};

    if (!courses || !Array.isArray(courses) || !teachers || !Array.isArray(teachers) || !rooms || !Array.isArray(rooms)) {
      return NextResponse.json(
        { error: 'Invalid input: courses, teachers, and rooms are required' },
        { status: 400 }
      );
    }

    const result = await planTimetable(courses, teachers, rooms);

    return NextResponse.json({
      success: true,
      data: result,
      source: result.timetable.length > 0 && result.timetable[0].aiGenerated ? 'openrouter-ai' : 'fallback-domain',
    });
  } catch (error) {
    console.error('[AI API] Error:', error.message);
    return NextResponse.json(
      { error: 'Failed to generate timetable', details: error.message },
      { status: 500 }
    );
  }
}