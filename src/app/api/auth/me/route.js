import { NextResponse } from 'next/server';
import { authenticateRequest } from '@/server/utils/auth';

export async function GET(req) {
  const auth = await authenticateRequest(req);
  if (auth.error) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  return NextResponse.json({ success: true, user: auth.user });
}
